import { getDbPool } from "../config/db.js";

function resolveAp1TutorshipKey(tutorship) {
  const val = String(tutorship || "").trim().toUpperCase();
  if (val === "II YEAR" || val === "III YEAR" || val === "2" || val === "3" || val === "II" || val === "III") {
    return "II_III";
  }
  if (val === "IV YEAR" || val === "4" || val === "IV") {
    return "IV";
  }
  return null;
}

function normalizeDepartment(department) {
  const val = String(department || "").trim();
  const upper = val.toUpperCase().replace(/\s+/g, "");
  if (upper === "SH" || upper === "S&H") return "S&H";
  return val;
}

function normalizeDesignation(designation) {
  const val = String(designation || "").trim();
  if (val.toUpperCase() === "AP4") return "APSG";
  return val;
}

export async function loadQuestionsFor(department, designation, tutorshipOrOptions) {
  const db = await getDbPool();
  const isOptionsObj =
    typeof tutorshipOrOptions === "object" && tutorshipOrOptions !== null;
  const tutorship = isOptionsObj ? tutorshipOrOptions.tutorship : tutorshipOrOptions;
  const sectionCode = isOptionsObj ? tutorshipOrOptions.sectionCode : undefined;
  const normDept = normalizeDepartment(department);
  const normDesig = normalizeDesignation(designation);

  let [qRows] = await db.query(
    `SELECT * FROM questions WHERE department = ? AND designation = ? ORDER BY order_index ASC, id ASC`,
    [normDept, normDesig]
  );

  if (qRows.length === 0 && normDept !== "S&H") {
    [qRows] = await db.query(
      `SELECT * FROM questions WHERE department = 'Engineering' AND designation = ? ORDER BY order_index ASC, id ASC`,
      [normDesig]
    );
  }

  if (qRows.length === 0) {
    [qRows] = await db.query(
      `SELECT * FROM questions WHERE designation = ? ORDER BY order_index ASC, id ASC`,
      [normDesig]
    );
  }

  // Enforce section-level filtering across all departments and designations when requested
  if (sectionCode) {
    const targetSec = String(sectionCode).trim().toUpperCase();
    qRows = qRows.filter(
      (q) => String(q.section_code || "").trim().toUpperCase() === targetSec
    );
  }

  // Tutorship-year filtering (for tutor-conditional items when tutorship is supplied)
  if (tutorship !== undefined) {
    const tutKey = resolveAp1TutorshipKey(tutorship);
    qRows = qRows.filter((q) => {
      if (!q.tutorship_year) return true;
      return tutKey !== null && q.tutorship_year === tutKey;
    });
  }

  const result = [];
  for (const q of qRows) {
    const [options] = await db.query(
      "SELECT id, text, score FROM options WHERE question_id = ? ORDER BY order_index ASC, id ASC",
      [q.id]
    );
    result.push({ ...q, options });
  }
  return result;
}

export async function saveAdminQuestions(department, designation, questions) {
  const db = await getDbPool();
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [existingQRows] = await connection.query(
      "SELECT id FROM questions WHERE department = ? AND designation = ?",
      [department, designation]
    );
    const existingQIds = new Set(existingQRows.map((r) => r.id));
    const keptQIds = new Set();

    for (let index = 0; index < questions.length; index++) {
      const q = questions[index];
      const payload = [
        department,
        designation,
        q.sectionCode || "",
        q.sectionLabel || "",
        q.subsectionCode || "",
        q.subsectionLabel || "",
        q.groupCode || "",
        q.groupLabel || "",
        q.tutorshipYear || null,
        q.text,
        q.weightage,
        index,
      ];

      const incomingId = Number(q.id);
      let questionId;
      if (incomingId > 0 && existingQIds.has(incomingId)) {
        questionId = incomingId;
        await connection.query(
          `UPDATE questions SET
             department = ?, designation = ?, section_code = ?, section_label = ?,
             subsection_code = ?, subsection_label = ?, group_code = ?, group_label = ?,
             tutorship_year = ?, text = ?, weightage = ?, order_index = ?
           WHERE id = ${questionId}`,
          payload
        );
      } else {
        const [qRes] = await connection.query(
          `INSERT INTO questions
             (department, designation, section_code, section_label, subsection_code,
              subsection_label, group_code, group_label, tutorship_year, text, weightage, order_index)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          payload
        );
        questionId = qRes.insertId;
      }
      keptQIds.add(questionId);

      const [existingOptRows] = await connection.query(
        "SELECT id FROM options WHERE question_id = ?",
        [questionId]
      );
      const existingOptIds = new Set(existingOptRows.map((r) => r.id));
      const keptOptIds = new Set();

      const options = q.options || [];
      for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        const incomingOptId = Number(opt.id);
        if (incomingOptId > 0 && existingOptIds.has(incomingOptId)) {
          await connection.query(
            "UPDATE options SET text = ?, score = ?, order_index = ? WHERE id = ? AND question_id = ?",
            [opt.text, opt.score, i, incomingOptId, questionId]
          );
          keptOptIds.add(incomingOptId);
        } else {
          const [optRes] = await connection.query(
            "INSERT INTO options (question_id, text, score, order_index) VALUES (?, ?, ?, ?)",
            [questionId, opt.text, opt.score, i]
          );
          keptOptIds.add(optRes.insertId);
        }
      }

      for (const id of existingOptIds) {
        if (!keptOptIds.has(id)) {
          await connection.query("DELETE FROM options WHERE id = ?", [id]);
        }
      }
    }

    for (const id of existingQIds) {
      if (!keptQIds.has(id)) {
        await connection.query("DELETE FROM questions WHERE id = ?", [id]);
      }
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}
