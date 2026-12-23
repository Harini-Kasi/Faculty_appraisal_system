import { getDbPool } from "../config/db.js";
import {
  HOD_QUESTION_SET_VERSION,
  TUTOR_SECTION_TITLE,
  TUTOR_REFERENCE_INSTRUCTION,
} from "../scripts/migrateHodTutorQuestions.js";

export const DEFAULT_APPRAISAL_CYCLE = process.env.APPRAISAL_CYCLE || "2025-26";

export const TUTORSHIP_LABELS = {
  NON_TUTOR: "Non-Tutor",
  YEAR_2: "Second Year Tutor",
  YEAR_3: "Third Year Tutor",
  YEAR_4: "Fourth Year Tutor",
};

const ROUND2 = (n) => Math.round(Number(n || 0) * 100) / 100;

/**
 * Normalize stored tutorship value into one of:
 *   NON_TUTOR | YEAR_2 | YEAR_3 | YEAR_4
 * Never silently defaults missing, null, blank, or unrecognized values to NON_TUTOR.
 */
export function normalizeTutorshipCategory(rawTutorship) {
  if (rawTutorship === null || rawTutorship === undefined) {
    return {
      category: null,
      label: "Missing Tutorship",
      status: "MISSING",
      rawValue: "",
      isValid: false,
      error: "Tutorship is not assigned/recorded for this appraisal cycle.",
    };
  }

  const raw = String(rawTutorship).trim();
  if (!raw) {
    return {
      category: null,
      label: "Missing Tutorship",
      status: "MISSING",
      rawValue: "",
      isValid: false,
      error: "Tutorship is not assigned/recorded for this appraisal cycle.",
    };
  }

  const upper = raw.toUpperCase().replace(/\s+/g, " ");

  // Explicit Year 2 representations
  if (
    upper === "2" ||
    upper === "II" ||
    upper === "2ND" ||
    upper === "SECOND" ||
    upper === "II YEAR" ||
    upper === "II YR" ||
    upper === "2ND YEAR" ||
    upper === "2ND YR" ||
    upper === "SECOND YEAR" ||
    upper === "YEAR 2" ||
    upper === "YEAR_2" ||
    upper === "SECOND YEAR TUTOR" ||
    upper === "II YEAR TUTOR"
  ) {
    return {
      category: "YEAR_2",
      label: TUTORSHIP_LABELS.YEAR_2,
      status: "VALID",
      rawValue: raw,
      isValid: true,
      error: null,
    };
  }

  // Explicit Year 3 representations
  if (
    upper === "3" ||
    upper === "III" ||
    upper === "3RD" ||
    upper === "THIRD" ||
    upper === "III YEAR" ||
    upper === "III YR" ||
    upper === "3RD YEAR" ||
    upper === "3RD YR" ||
    upper === "THIRD YEAR" ||
    upper === "YEAR 3" ||
    upper === "YEAR_3" ||
    upper === "THIRD YEAR TUTOR" ||
    upper === "III YEAR TUTOR"
  ) {
    return {
      category: "YEAR_3",
      label: TUTORSHIP_LABELS.YEAR_3,
      status: "VALID",
      rawValue: raw,
      isValid: true,
      error: null,
    };
  }

  // Explicit Year 4 representations
  if (
    upper === "4" ||
    upper === "IV" ||
    upper === "4TH" ||
    upper === "FOURTH" ||
    upper === "IV YEAR" ||
    upper === "IV YR" ||
    upper === "4TH YEAR" ||
    upper === "4TH YR" ||
    upper === "FOURTH YEAR" ||
    upper === "FINAL" ||
    upper === "FINAL YEAR" ||
    upper === "YEAR 4" ||
    upper === "YEAR_4" ||
    upper === "FOURTH YEAR TUTOR" ||
    upper === "IV YEAR TUTOR"
  ) {
    return {
      category: "YEAR_4",
      label: TUTORSHIP_LABELS.YEAR_4,
      status: "VALID",
      rawValue: raw,
      isValid: true,
      error: null,
    };
  }

  // Explicit Non-Tutor representations (including 1st Year, PG, Not applicable, None, 0, 5)
  if (
    upper === "NONE" ||
    upper === "NO" ||
    upper === "NA" ||
    upper === "N/A" ||
    upper === "NOT APPLICABLE" ||
    upper === "NOT_APPLICABLE" ||
    upper === "NON TUTOR" ||
    upper === "NON-TUTOR" ||
    upper === "NON_TUTOR" ||
    upper === "0" ||
    upper === "5" ||
    upper === "PG" ||
    upper === "PG TUTOR" ||
    upper === "1" ||
    upper === "I" ||
    upper === "1ST" ||
    upper === "FIRST" ||
    upper === "I YEAR" ||
    upper === "I YR" ||
    upper === "1ST YEAR" ||
    upper === "FIRST YEAR"
  ) {
    return {
      category: "NON_TUTOR",
      label: TUTORSHIP_LABELS.NON_TUTOR,
      status: "VALID",
      rawValue: raw,
      isValid: true,
      error: null,
    };
  }

  return {
    category: null,
    label: "Unrecognized Tutorship",
    status: "INVALID",
    rawValue: raw,
    isValid: false,
    error: `Unrecognized tutorship value "${raw}" for this appraisal cycle. Valid values include Second Year / II Year, Third Year / III Year, Fourth Year / IV Year, or Not applicable / None.`,
  };
}

/**
 * Legacy helper compatibility wrapper.
 */
export function normalizeTutorshipCode(tutorship) {
  const norm = normalizeTutorshipCategory(tutorship);
  if (norm.category === "YEAR_2") return "2";
  if (norm.category === "YEAR_3") return "3";
  if (norm.category === "YEAR_4") return "4";
  if (norm.category === "NON_TUTOR") return "5";
  return "";
}

export function determineHodTemplate(department, designation, tutorship) {
  const norm = normalizeTutorshipCategory(tutorship);
  return norm.category || "UNKNOWN";
}

/**
 * Resolve authoritative tutorship strictly for the selected (username, appraisalCycle).
 * Checks cycle-specific submission & appraisal_cycle_status records first,
 * and falls back to faculty_academic_details ONLY for the active default cycle.
 */
export async function resolveFacultyTutorshipForCycle(username, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;

  const [subRows] = await db.query(
    `SELECT tutorship FROM submissions
     WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
     ORDER BY is_submitted DESC, id DESC LIMIT 1`,
    [username, DEFAULT_APPRAISAL_CYCLE, cycle]
  );

  if (subRows.length > 0 && String(subRows[0].tutorship || "").trim() !== "") {
    const rawTut = String(subRows[0].tutorship).trim();
    return {
      ...normalizeTutorshipCategory(rawTut),
      source: "submission",
      appraisalCycle: cycle,
    };
  }

  const [cycleRows] = await db.query(
    `SELECT tutorship FROM appraisal_cycle_status
     WHERE username = ? AND appraisal_cycle = ? LIMIT 1`,
    [username, cycle]
  );

  if (cycleRows.length > 0 && String(cycleRows[0].tutorship || "").trim() !== "") {
    const rawTut = String(cycleRows[0].tutorship).trim();
    return {
      ...normalizeTutorshipCategory(rawTut),
      source: "appraisal_cycle_status",
      appraisalCycle: cycle,
    };
  }

  if (cycle === DEFAULT_APPRAISAL_CYCLE) {
    const [acadRows] = await db.query(
      "SELECT tutorship FROM faculty_academic_details WHERE username = ? LIMIT 1",
      [username]
    );
    if (acadRows.length > 0 && String(acadRows[0].tutorship || "").trim() !== "") {
      const rawTut = String(acadRows[0].tutorship).trim();
      return {
        ...normalizeTutorshipCategory(rawTut),
        source: "faculty_academic_details",
        appraisalCycle: cycle,
      };
    }
  }

  return {
    ...normalizeTutorshipCategory(""),
    source: "none",
    appraisalCycle: cycle,
  };
}

/**
 * Retrieve database-driven HOD questions, exact options, raw option scores,
 * applicability weightages, and maximum scores for a tutorship category.
 */
export async function getHodQuestionsByCategory(
  tutorshipCategory,
  appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
  questionSetVersion = HOD_QUESTION_SET_VERSION
) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;

  const [rows] = await db.query(
    `SELECT
       q.id AS question_id,
       q.question_code,
       q.section_title,
       q.question_text,
       q.evaluation_type,
       q.question_set_version,
       a.tutorship_category,
       a.appraisal_cycle AS app_cycle,
       a.weightage,
       a.max_weighted_score,
       a.weightage_verified,
       a.display_order
     FROM hod_eval_applicability a
     INNER JOIN hod_eval_questions q ON q.id = a.question_id
     WHERE q.is_active = 1
       AND q.question_set_version = ?
       AND a.tutorship_category = ?
       AND a.appraisal_cycle IN (?, 'ALL')
     ORDER BY a.display_order ASC, (a.appraisal_cycle = ?) DESC, q.display_order ASC, q.id ASC`,
    [questionSetVersion, tutorshipCategory, cycle, cycle]
  );

  // Dedupe by question_id prioritizing exact cycle match over 'ALL'
  const seenQids = new Set();
  const uniqueRows = [];
  for (const r of rows) {
    if (!seenQids.has(r.question_id)) {
      seenQids.add(r.question_id);
      uniqueRows.push(r);
    }
  }

  const questions = [];
  let maxPossibleScore = 0;
  let verifiedBaseMaxScore = 0;
  const pendingWeightageQuestions = [];

  for (const r of uniqueRows) {
    const [optRows] = await db.query(
      `SELECT id, question_id, option_text, raw_score, display_order
       FROM hod_eval_options
       WHERE question_id = ?
       ORDER BY display_order ASC, id ASC`,
      [r.question_id]
    );

    const options = optRows.map((o) => ({
      id: o.id,
      questionId: o.question_id,
      text: o.option_text,
      score: ROUND2(o.raw_score),
      rawScore: ROUND2(o.raw_score),
      orderIndex: o.display_order,
    }));

    const weightageVerified = Boolean(r.weightage_verified) && r.weightage !== null;
    const weightage = weightageVerified ? ROUND2(r.weightage) : null;
    const maxOptRaw = options.reduce((mx, o) => Math.max(mx, o.rawScore), 0);
    const maxWeightedScore = weightageVerified
      ? ROUND2(r.max_weighted_score !== null ? r.max_weighted_score : maxOptRaw * weightage)
      : null;

    if (weightageVerified) {
      maxPossibleScore = ROUND2(maxPossibleScore + maxWeightedScore);
      verifiedBaseMaxScore = ROUND2(verifiedBaseMaxScore + maxWeightedScore);
    } else {
      pendingWeightageQuestions.push({
        questionId: r.question_id,
        questionCode: r.question_code,
        questionText: r.question_text,
      });
    }

    questions.push({
      id: r.question_id,
      questionCode: r.question_code,
      sectionTitle: r.section_title,
      text: r.question_text,
      questionText: r.question_text,
      evaluationType: r.evaluation_type,
      tutorshipCategory: r.tutorship_category,
      questionSetVersion: r.question_set_version,
      weightage,
      maxWeightedScore,
      weightageVerified,
      orderIndex: r.display_order,
      options,
    });
  }

  const weightagePending = pendingWeightageQuestions.length > 0;

  return {
    questions,
    questionSetVersion,
    tutorshipCategory,
    tutorshipLabel: TUTORSHIP_LABELS[tutorshipCategory] || tutorshipCategory,
    sectionTitle: uniqueRows[0]?.section_title || (tutorshipCategory === "NON_TUTOR" ? "HOD Evaluation" : TUTOR_SECTION_TITLE),
    referenceInstruction: tutorshipCategory === "NON_TUTOR" ? "" : TUTOR_REFERENCE_INSTRUCTION,
    weightagePending,
    scoringEnabled: !weightagePending,
    pendingWeightageQuestions,
    pendingMessage: weightagePending
      ? "Entrepreneurship question ('Students as future Entrepreneurs. Only for IV Year Mentors') weightage is unverified across source configurations (old FPA had wf=2 in EVAL2/EVAL11 vs wf=1 in EVAL9, and official 24.10.2024 PDFs omit it). Confirm its approved weightage before finalizing Fourth-Year Tutor evaluation scores."
      : null,
    verifiedBaseMaxScore,
    maxPossibleScore: weightagePending ? null : maxPossibleScore,
  };
}

/**
 * Compatibility helper if an old script calls getHodQuestionsByTemplate(templateCode).
 */
export async function getHodQuestionsByTemplate(templateCode) {
  if (["NON_TUTOR", "YEAR_2", "YEAR_3", "YEAR_4"].includes(templateCode)) {
    return getHodQuestionsByCategory(templateCode);
  }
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
    maxPossibleScore = ROUND2(maxPossibleScore + (maxOptScore || 5) * (q.weightage || 1));

    questions.push({
      id: q.id,
      groupCode: q.group_code,
      text: q.text,
      weightage: ROUND2(q.weightage),
      orderIndex: q.order_index,
      options: options.map((opt) => ({
        id: opt.id,
        questionId: opt.question_id,
        text: opt.text,
        score: ROUND2(opt.score),
        rawScore: ROUND2(opt.score),
        orderIndex: opt.order_index,
      })),
    });
  }

  return { questions, maxPossibleScore };
}

/**
 * Reconstruct preserved historical questions & responses for a saved evaluation snapshot
 * without overwriting or regenerating them from newer configs.
 */
export async function getStoredEvaluationSnapshot(evaluationRow) {
  if (!evaluationRow) return null;
  const db = await getDbPool();

  const [respRows] = await db.query(
    `SELECT * FROM hod_evaluation_responses WHERE evaluation_id = ? ORDER BY id ASC`,
    [evaluationRow.id]
  );

  if (respRows.length === 0) {
    return null;
  }

  const questions = [];
  const savedAnswers = [];
  let maxPossibleScore = 0;

  for (let idx = 0; idx < respRows.length; idx++) {
    const r = respRows[idx];
    const [optRows] = await db.query(
      `SELECT id, question_id, option_text, raw_score, display_order
       FROM hod_eval_options
       WHERE question_id = ?
       ORDER BY display_order ASC, id ASC`,
      [r.question_id]
    );

    const options = optRows.length > 0
      ? optRows.map((o) => ({
          id: o.id,
          questionId: o.question_id,
          text: o.option_text,
          score: ROUND2(o.raw_score),
          rawScore: ROUND2(o.raw_score),
          orderIndex: o.display_order,
        }))
      : [
          {
            id: r.selected_option_id,
            questionId: r.question_id,
            text: r.selected_option_text,
            score: ROUND2(r.raw_score),
            rawScore: ROUND2(r.raw_score),
            orderIndex: 1,
          },
        ];

    maxPossibleScore = ROUND2(maxPossibleScore + Number(r.max_weighted_score || 0));

    questions.push({
      id: r.question_id,
      questionCode: r.question_code,
      sectionTitle: r.tutorship_category === "NON_TUTOR" ? "HOD Evaluation" : TUTOR_SECTION_TITLE,
      text: r.question_text,
      questionText: r.question_text,
      evaluationType: r.tutorship_category === "NON_TUTOR" ? "NON_TUTOR" : "TUTOR",
      tutorshipCategory: r.tutorship_category,
      questionSetVersion: r.question_set_version,
      weightage: ROUND2(r.applied_weightage),
      maxWeightedScore: ROUND2(r.max_weighted_score),
      weightageVerified: true,
      orderIndex: idx + 1,
      options,
    });

    savedAnswers.push({
      questionId: r.question_id,
      questionCode: r.question_code,
      selectedOptionId: r.selected_option_id,
      selectedOptionText: r.selected_option_text,
      score: ROUND2(r.raw_score),
      rawScore: ROUND2(r.raw_score),
      appliedWeightage: ROUND2(r.applied_weightage),
      weightedScore: ROUND2(r.weighted_score),
      maxWeightedScore: ROUND2(r.max_weighted_score),
    });
  }

  return {
    questions,
    savedAnswers,
    maxPossibleScore,
    tutorshipCategory: evaluationRow.tutorship_category || respRows[0].tutorship_category,
    tutorshipLabel: TUTORSHIP_LABELS[evaluationRow.tutorship_category || respRows[0].tutorship_category] || "",
    questionSetVersion: evaluationRow.question_set_version || respRows[0].question_set_version,
  };
}

/**
 * Strictly validate submitted HOD answers against authoritative DB questions, options,
 * weightages, and tutorship category. Computes exact DECIMAL scores server-side.
 */
export function validateAndScoreHodEvaluation({
  questionSet,
  answers,
  submittedCategory,
  submittedWeightageCheck = true,
  isSubmitted = false,
}) {
  const {
    questions,
    tutorshipCategory,
    weightagePending,
    pendingMessage,
    questionSetVersion,
  } = questionSet;

  if (submittedCategory && String(submittedCategory).trim() !== tutorshipCategory) {
    const err = new Error(
      `Tutorship category mismatch: expected "${tutorshipCategory}", received "${submittedCategory}".`
    );
    err.status = 400;
    throw err;
  }

  if (weightagePending) {
    const err = new Error(
      pendingMessage ||
        "Final scoring and submission are disabled for this fourth-year evaluation until the Entrepreneurship weightage is verified."
    );
    err.status = 400;
    throw err;
  }

  if (!Array.isArray(answers)) {
    const err = new Error("Evaluation answers must be provided as an array.");
    err.status = 400;
    throw err;
  }

  const questionById = new Map(questions.map((q) => [Number(q.id), q]));
  const seenQuestionIds = new Set();
  const validatedResponses = [];

  for (const ans of answers) {
    if (!ans || typeof ans !== "object") {
      const err = new Error("Invalid answer item format.");
      err.status = 400;
      throw err;
    }

    const qId = Number(ans.questionId);
    const q = questionById.get(qId);
    if (!q) {
      const err = new Error(
        `Invalid question ID ${ans.questionId}: does not belong to tutorship category ${tutorshipCategory}.`
      );
      err.status = 400;
      throw err;
    }

    if (seenQuestionIds.has(qId)) {
      const err = new Error(`Duplicate answer submitted for question ${q.questionCode || qId}.`);
      err.status = 400;
      throw err;
    }
    seenQuestionIds.add(qId);

    const optId = Number(ans.selectedOptionId);
    const opt = q.options.find((o) => Number(o.id) === optId);
    if (!opt) {
      const err = new Error(
        `Invalid option ID ${ans.selectedOptionId} for question ${q.questionCode || qId}.`
      );
      err.status = 400;
      throw err;
    }

    // Reject client-side tampering on weightage, raw score, or weighted score if explicitly passed
    if (submittedWeightageCheck) {
      if (ans.weightage !== undefined && ans.weightage !== null) {
        if (Math.abs(Number(ans.weightage) - Number(q.weightage)) > 0.001) {
          const err = new Error(
            `Manipulated weightage rejected for question ${q.questionCode}: expected ${q.weightage}, got ${ans.weightage}.`
          );
          err.status = 400;
          throw err;
        }
      }
      if (ans.appliedWeightage !== undefined && ans.appliedWeightage !== null) {
        if (Math.abs(Number(ans.appliedWeightage) - Number(q.weightage)) > 0.001) {
          const err = new Error(
            `Manipulated weightage rejected for question ${q.questionCode}.`
          );
          err.status = 400;
          throw err;
        }
      }
      const clientRawScore =
        ans.rawScore !== undefined && ans.rawScore !== null
          ? Number(ans.rawScore)
          : ans.score !== undefined && ans.score !== null
          ? Number(ans.score)
          : null;
      if (clientRawScore !== null && Math.abs(clientRawScore - Number(opt.rawScore)) > 0.001) {
        const err = new Error(
          `Manipulated option score rejected for question ${q.questionCode}: expected ${opt.rawScore}, got ${clientRawScore}.`
        );
        err.status = 400;
        throw err;
      }
      if (ans.weightedScore !== undefined && ans.weightedScore !== null) {
        const expectedWeighted = ROUND2(opt.rawScore * q.weightage);
        if (Math.abs(Number(ans.weightedScore) - expectedWeighted) > 0.001) {
          const err = new Error(
            `Manipulated weighted score rejected for question ${q.questionCode}: expected ${expectedWeighted}, got ${ans.weightedScore}.`
          );
          err.status = 400;
          throw err;
        }
      }
    }

    const weightedScore = ROUND2(Number(opt.rawScore) * Number(q.weightage));
    const maxWeightedScore = ROUND2(q.maxWeightedScore);

    validatedResponses.push({
      questionId: q.id,
      questionCode: q.questionCode,
      questionText: q.questionText,
      selectedOptionId: opt.id,
      selectedOptionText: opt.text,
      rawScore: ROUND2(opt.rawScore),
      appliedWeightage: ROUND2(q.weightage),
      weightedScore,
      maxWeightedScore,
      questionSetVersion,
    });
  }

  if (isSubmitted && seenQuestionIds.size !== questions.length) {
    const missingCodes = questions
      .filter((q) => !seenQuestionIds.has(Number(q.id)))
      .map((q) => q.questionCode)
      .join(", ");
    const err = new Error(
      `Please complete all required HOD evaluation questions before submitting. Missing: ${missingCodes}`
    );
    err.status = 400;
    throw err;
  }

  const rawScore = ROUND2(validatedResponses.reduce((sum, r) => sum + r.weightedScore, 0));
  const maxScore = ROUND2(questions.reduce((sum, q) => sum + Number(q.maxWeightedScore || 0), 0));
  const percentage = maxScore > 0 ? ROUND2((rawScore / maxScore) * 100) : 0;

  return {
    validatedResponses,
    rawScore,
    maxScore,
    percentage,
    tutorshipCategory,
    questionSetVersion,
  };
}

/**
 * Legacy helper compatibility wrapper for score calculation.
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
    const w = q.weightage !== null && q.weightage !== undefined ? Number(q.weightage) : 0;
    const maxOptScore = (q.options || []).reduce((max, opt) => Math.max(max, Number(opt.score || 0)), 0) || 5;
    maxScore += maxOptScore * w;

    const ans = answersMap.get(Number(q.id));
    if (ans) {
      let optScore = 0;
      if (ans.selectedOptionId) {
        const foundOpt = (q.options || []).find((opt) => Number(opt.id) === Number(ans.selectedOptionId));
        if (foundOpt) optScore = Number(foundOpt.score);
      } else if (ans.score !== undefined && ans.score !== null) {
        optScore = Number(ans.score);
      }
      rawScore += optScore * w;
    }
  }

  rawScore = ROUND2(rawScore);
  maxScore = ROUND2(maxScore);
  const percentage = maxScore > 0 ? ROUND2((rawScore / maxScore) * 100) : 0;

  return {
    rawScore,
    maxScore,
    percentage,
  };
}
