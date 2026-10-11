import { getDbPool } from "../config/db.js";

/**
 * Normalize tutorship string into standardized year code.
 * Handles representations such as:
 * - "2nd Year", "II Year", "2", "II", "SECOND" -> "2" (2nd Year UG Tutor)
 * - "3rd Year", "III Year", "3", "III", "THIRD" -> "3" (3rd Year UG Tutor)
 * - "Final Year", "IV Year", "4th Year", "4", "IV", "FINAL" -> "4" (Final Year UG Tutor)
 * - "PG", "Not applicable", "0", "5", etc. -> "5" (Non-UG Tutor)
 */
export function normalizeTutorshipCode(tutorship) {
  if (!tutorship) return "5";
  const str = String(tutorship).trim().toUpperCase();

  // If PG or Not Applicable or None or 0 or 5
  if (
    str.includes("PG") ||
    str.includes("NOT") ||
    str.includes("NONE") ||
    str === "0" ||
    str === "5"
  ) {
    return "5"; // Non-UG tutor -> Normal 4 questions (EVAL12)
  }

  // 2nd Year / II Year / 2
  if (
    str === "2" ||
    str === "II" ||
    str.includes("2ND") ||
    str.includes("II YEAR") ||
    str.includes("SECOND")
  ) {
    return "2";
  }

  // 3rd Year / III Year / 3
  if (
    str === "3" ||
    str === "III" ||
    str.includes("3RD") ||
    str.includes("III YEAR") ||
    str.includes("THIRD")
  ) {
    return "3";
  }

  // Final Year / IV Year / 4 / 4th Year
  if (
    str === "4" ||
    str === "IV" ||
    str.includes("FINAL") ||
    str.includes("4TH") ||
    str.includes("IV YEAR") ||
    str.includes("FOURTH")
  ) {
    return "4";
  }

  // 1st Year / I Year (checked after II and III)
  if (
    str === "1" ||
    str === "I" ||
    str.includes("1ST") ||
    str === "I YEAR" ||
    str.includes("FIRST")
  ) {
    return "1";
  }

  return "5";
}

/**
 * Determine HOD Evaluation template (EVAL1..EVAL12) based on faculty department, designation, and tutorship.
 * Business Rule:
 * IF faculty is a UG Tutor for 2nd Year ("2"), 3rd Year ("3"), or Final Year ("4"):
 *   -> display TUTOR HOD QUESTION SET (EVAL1 / 10 questions)
 * ELSE (Not a tutor, PG tutor, 1st year tutor, etc.):
 *   -> display EXISTING NORMAL 4 HOD QUESTIONS (EVAL12)
 */
export function determineHodTemplate(department, designation, tutorship) {
  const tutCode = normalizeTutorshipCode(tutorship);

  if (["2", "3", "4"].includes(tutCode)) {
    return "EVAL1";
  }

  return "EVAL12";
}

/**
 * Get HOD questions & options for a given template code (EVAL1..EVAL12).
 */
export async function getHodQuestionsByTemplate(templateCode) {
  const db = await getDbPool();
  const [qRows] = await db.query(
    `SELECT id, department, designation, section_code, section_label,
            subsection_code, subsection_label, group_code, group_label,
            text, weightage, order_index
     FROM questions
     WHERE designation = 'HOD' AND group_code = ?
     ORDER BY order_index ASC, id ASC`,
    [templateCode]
  );

  const questions = [];
  let maxPossibleScore = 0;

  for (const q of qRows) {
    const [options] = await db.query(
      `SELECT id, question_id, text, score, order_index
       FROM options
       WHERE question_id = ?
       ORDER BY order_index ASC, id ASC`,
      [q.id]
    );

    const maxOptScore = options.reduce((max, opt) => Math.max(max, opt.score), 0);
    maxPossibleScore += (maxOptScore || 5) * (q.weightage || 1);

    questions.push({
      id: q.id,
      department: q.department,
      designation: q.designation,
      sectionCode: q.section_code,
      sectionLabel: q.section_label,
      subsectionCode: q.subsection_code,
      subsectionLabel: q.subsection_label,
      groupCode: q.group_code,
      groupLabel: q.group_label,
      text: q.text,
      weightage: q.weightage,
      orderIndex: q.order_index,
      options: options.map((opt) => ({
        id: opt.id,
        questionId: opt.question_id,
        text: opt.text,
        score: opt.score,
        orderIndex: opt.order_index,
      })),
    });
  }

  return { questions, maxPossibleScore };
}

/**
 * Calculate total HPE raw score and percentage from user answers & question bank.
 */
export function calculateHpeScore(questions, answers) {
  let rawScore = 0;
  let maxScore = 0;

  const answersMap = new Map();
  if (Array.isArray(answers)) {
    for (const a of answers) {
      answersMap.set(Number(a.questionId), a);
    }
  } else if (answers && typeof answers === "object") {
    for (const [qId, a] of Object.entries(answers)) {
      answersMap.set(Number(qId), typeof a === "object" ? a : { selectedOptionId: a });
    }
  }

  for (const q of questions) {
    const w = Number(q.weightage || 1);
    const maxOptScore = q.options.reduce((max, opt) => Math.max(max, opt.score), 0) || 5;
    maxScore += maxOptScore * w;

    const ans = answersMap.get(Number(q.id));
    if (ans) {
      let optScore = 0;
      if (ans.selectedOptionId) {
        const foundOpt = q.options.find((opt) => Number(opt.id) === Number(ans.selectedOptionId));
        if (foundOpt) optScore = Number(foundOpt.score);
      } else if (ans.score !== undefined && ans.score !== null) {
        optScore = Number(ans.score);
      }
      rawScore += optScore * w;
    }
  }

  const percentage = maxScore > 0 ? (rawScore / maxScore) * 100 : 0;
  return {
    rawScore: Number(rawScore.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    percentage: Number(percentage.toFixed(2)),
  };
}
