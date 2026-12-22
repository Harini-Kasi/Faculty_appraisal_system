import { getDbPool } from "../config/db.js";
import {
  AP2_LEVEL2_QUESTIONS,
  AP3_LEVEL3_QUESTIONS,
  APSG_LEVEL4_QUESTIONS,
  ASSOCIATE_PROFESSOR_LEVEL5_QUESTIONS,
  PROFESSOR_LEVEL6_QUESTIONS,
} from "./data/engineeringLevelsData.js";
import {
  SH_LEVEL1_QUESTIONS,
  SH_LEVEL2_QUESTIONS,
  SH_LEVEL3_QUESTIONS,
  SH_LEVEL4_QUESTIONS,
  SH_LEVEL5_QUESTIONS,
} from "./data/shLevelsData.js";

export const LEVEL_QUESTION_SETS = [
  // Engineering (uploaded PDFs Level-2 through Level-6; AP1 is handled by migrateAp1Questions.js)
  { department: "Engineering", designation: "AP2", questions: AP2_LEVEL2_QUESTIONS },
  { department: "Engineering", designation: "AP3", questions: AP3_LEVEL3_QUESTIONS },
  { department: "Engineering", designation: "APSG", questions: APSG_LEVEL4_QUESTIONS },
  { department: "Engineering", designation: "Associate Professor", questions: ASSOCIATE_PROFESSOR_LEVEL5_QUESTIONS },
  { department: "Engineering", designation: "Professor", questions: PROFESSOR_LEVEL6_QUESTIONS },

  // Science & Humanities (S&H SQL datasets SH_Level1..5)
  { department: "S&H", designation: "SH1", questions: SH_LEVEL1_QUESTIONS },
  { department: "S&H", designation: "AP1", questions: SH_LEVEL1_QUESTIONS },
  { department: "S&H", designation: "SH2", questions: SH_LEVEL2_QUESTIONS },
  { department: "S&H", designation: "AP2", questions: SH_LEVEL2_QUESTIONS },
  { department: "S&H", designation: "SH3", questions: SH_LEVEL3_QUESTIONS },
  { department: "S&H", designation: "AP3", questions: SH_LEVEL3_QUESTIONS },
  { department: "S&H", designation: "SH4", questions: SH_LEVEL4_QUESTIONS },
  { department: "S&H", designation: "APSG", questions: SH_LEVEL4_QUESTIONS },
  { department: "S&H", designation: "Associate Professor", questions: SH_LEVEL5_QUESTIONS },
];

async function isLevelSynced(db, department, designation, desired) {
  const [existing] = await db.query(
    `SELECT id, section_code, subsection_code, subsection_label, group_code, group_label, tutorship_year, text, weightage
     FROM questions
     WHERE department = ? AND designation = ?
     ORDER BY order_index ASC, id ASC`,
    [department, designation]
  );

  if (existing.length !== desired.length) return false;

  for (let i = 0; i < desired.length; i++) {
    const e = existing[i];
    const d = desired[i];
    if (
      (e.section_code || "") !== (d.section_code || "") ||
      (e.subsection_code || "") !== (d.subsection_code || "") ||
      (e.subsection_label || "") !== (d.subsection_label || "") ||
      (e.group_code || "") !== (d.group_code || "") ||
      (e.group_label || null) !== (d.group_label || null) ||
      (e.tutorship_year || null) !== (d.tutorship_year || null) ||
      (e.text || "") !== (d.text || "") ||
      Math.abs(Number(e.weightage) - Number(d.weightage)) > 0.001
    ) {
      return false;
    }
  }

  // Verify all 6 options (including Not Applicable = 0) exist for every question
  const qIds = existing.map((r) => r.id);
  if (qIds.length > 0) {
    const [optCounts] = await db.query(
      `SELECT question_id, COUNT(*) AS cnt,
              MAX(CASE WHEN LOWER(text) = 'not applicable' AND score = 0 THEN 1 ELSE 0 END) AS has_na
       FROM options WHERE question_id IN (?) GROUP BY question_id`,
      [qIds]
    );
    if (optCounts.length !== qIds.length) return false;
    if (optCounts.some((c) => Number(c.cnt) !== 6 || Number(c.has_na) !== 1)) return false;
  }

  return true;
}

async function upsertLevelQuestionSet(db, department, designation, desired) {
  if (await isLevelSynced(db, department, designation, desired)) {
    return { status: "skipped", count: desired.length };
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      `SELECT id FROM questions WHERE department = ? AND designation = ? ORDER BY order_index ASC, id ASC`,
      [department, designation]
    );

    const existingIds = existingRows.map((r) => r.id);

    for (let i = 0; i < desired.length; i++) {
      const q = desired[i];
      let qId;

      if (i < existingIds.length) {
        qId = existingIds[i];
        await conn.query(
          `UPDATE questions
           SET section_code = ?, section_label = ?,
               subsection_code = ?, subsection_label = ?,
               group_code = ?, group_label = ?,
               tutorship_year = ?, text = ?, weightage = ?, order_index = ?
           WHERE id = ?`,
          [
            q.section_code,
            q.section_label,
            q.subsection_code || null,
            q.subsection_label || null,
            q.group_code || null,
            q.group_label || null,
            q.tutorship_year || null,
            q.text,
            q.weightage,
            i,
            qId,
          ]
        );
      } else {
        const [ins] = await conn.query(
          `INSERT INTO questions
           (department, designation, section_code, section_label,
            subsection_code, subsection_label, group_code, group_label,
            tutorship_year, text, weightage, order_index)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            department,
            designation,
            q.section_code,
            q.section_label,
            q.subsection_code || null,
            q.subsection_label || null,
            q.group_code || null,
            q.group_label || null,
            q.tutorship_year || null,
            q.text,
            q.weightage,
            i,
          ]
        );
        qId = ins.insertId;
      }

      // Preserve existing option IDs in-place (important for saved drafts/submissions)
      const [existingOpts] = await conn.query(
        `SELECT id FROM options WHERE question_id = ? ORDER BY order_index ASC, id ASC`,
        [qId]
      );
      for (let oi = 0; oi < q.options.length; oi++) {
        const opt = q.options[oi];
        if (oi < existingOpts.length) {
          await conn.query(
            `UPDATE options SET text = ?, score = ?, order_index = ? WHERE id = ?`,
            [opt.text, opt.score, oi, existingOpts[oi].id]
          );
        } else {
          await conn.query(
            `INSERT INTO options (question_id, text, score, order_index) VALUES (?, ?, ?, ?)`,
            [qId, opt.text, opt.score, oi]
          );
        }
      }
      for (let oi = q.options.length; oi < existingOpts.length; oi++) {
        await conn.query(`DELETE FROM options WHERE id = ?`, [existingOpts[oi].id]);
      }
    }

    // Remove surplus placeholder rows only (never occurs when expanding, handles shrinking sets cleanly)
    if (existingIds.length > desired.length) {
      const surplusIds = existingIds.slice(desired.length);
      await conn.query(`DELETE FROM options WHERE question_id IN (?)`, [surplusIds]);
      await conn.query(`DELETE FROM questions WHERE id IN (?)`, [surplusIds]);
    }

    await conn.commit();
    return { status: "migrated", count: desired.length };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function ensureShDesignations(db) {
  const shDesigs = [
    ["SH1", "S&H Assistant Professor (Level 1)"],
    ["SH2", "S&H Assistant Professor (Level 2)"],
    ["SH3", "S&H Assistant Professor (Level 3 / Ph.D)"],
    ["SH4", "S&H Assistant Professor (Level 4 / SG)"],
  ];
  const [rows] = await db.query(`SELECT desig_code FROM designations`);
  const existingCodes = new Set(rows.map((r) => r.desig_code));
  for (const [code, name] of shDesigs) {
    if (!existingCodes.has(code)) {
      await db.query(`INSERT INTO designations (desig_code, desig_name) VALUES (?, ?)`, [code, name]);
    }
  }
}

export async function migrateAllLevelQuestions(existingPool) {
  const db = existingPool || (await getDbPool());

  // Normalize legacy AP4 designation to APSG if any rows remain
  await db.query(`UPDATE faculty SET designation = 'APSG' WHERE designation = 'AP4'`);
  await db.query(`UPDATE submissions SET designation = 'APSG' WHERE designation = 'AP4'`);
  await ensureShDesignations(db);

  // Sanity-check Section A WF sums against each document's authoritative total before touching DB
  for (const { department, designation, questions } of LEVEL_QUESTION_SETS) {
    const secA = questions.filter((q) => q.section_code === "A");
    const wfSum = Math.round(secA.reduce((acc, q) => acc + Number(q.weightage), 0) * 100) / 100;
    const expectedSum =
      department === "S&H" && (designation === "SH4" || designation === "APSG") ? 19 : 20;
    if (wfSum !== expectedSum) {
      throw new Error(
        `Invalid Section A weightage sum (${wfSum}) for ${department}/${designation}; expected ${expectedSum}.`
      );
    }
  }

  let migratedCount = 0;
  let skippedCount = 0;
  for (const { department, designation, questions } of LEVEL_QUESTION_SETS) {
    const res = await upsertLevelQuestionSet(db, department, designation, questions);
    if (res.status === "migrated") migratedCount++;
    else skippedCount++;
  }

  if (migratedCount > 0) {
    console.log(
      `[migrateAllLevelQuestions] Migrated ${migratedCount} level question sets (${skippedCount} already up to date).`
    );
  }

  // Ensure any remaining non-HOD appraisal questions (e.g., S&H Professor placeholder)
  // also include "Not Applicable" (score = 0) idempotently.
  const [missingNa] = await db.query(
    `SELECT q.id, COALESCE(MAX(o.order_index), -1) + 1 AS next_idx
     FROM questions q
     LEFT JOIN options o ON o.question_id = q.id
     WHERE q.designation <> 'HOD'
     GROUP BY q.id
     HAVING SUM(CASE WHEN LOWER(o.text) = 'not applicable' THEN 1 ELSE 0 END) = 0`
  );
  for (const row of missingNa) {
    await db.query(
      `INSERT INTO options (question_id, text, score, order_index) VALUES (?, 'Not Applicable', 0, ?)`,
      [row.id, Number(row.next_idx)]
    );
  }
}

// Allow direct CLI execution: node backend/scripts/migrateAllLevelQuestions.js
if (process.argv[1] && process.argv[1].endsWith("migrateAllLevelQuestions.js")) {
  migrateAllLevelQuestions()
    .then(() => {
      console.log("Multi-level question migration complete.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Multi-level question migration failed:", err);
      process.exit(1);
    });
}
