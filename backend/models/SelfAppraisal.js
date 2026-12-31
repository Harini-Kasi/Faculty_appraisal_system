import { getDbPool } from "../config/db.js";
import { loadQuestionsFor } from "./Question.js";
import {
  normalizeTutorshipCategory,
  resolveFacultyTutorshipForCycle,
  getHodQuestionsByCategory,
  getStoredEvaluationSnapshot,
  TUTORSHIP_LABELS,
  DEFAULT_APPRAISAL_CYCLE as SERVICE_DEFAULT_CYCLE,
} from "../services/hodTemplateService.js";

export const MAX_API_SCORE = 70;
export const DEFAULT_APPRAISAL_CYCLE = process.env.APPRAISAL_CYCLE || "2025-26";

export function calculateApiScore(rawTotal, rawMax) {
  const safeTotal = Number(rawTotal) || 0;
  const safeMax = Number(rawMax) || 0;
  if (safeMax <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, safeTotal / safeMax));
  return Math.round(ratio * MAX_API_SCORE * 100) / 100;
}

export function deriveSubmissionStatus(row) {
  if (!row) return "Not Submitted";
  const raw = String(row.submission_status || row.status || "").trim();
  if (["Not Submitted", "Submitted", "Reopened", "Resubmitted"].includes(raw)) {
    return raw;
  }
  return Number(row.is_submitted) === 1 ? "Submitted" : "Not Submitted";
}

const SUBMISSION_PRIORITY_ORDER =
  "CASE WHEN is_submitted = 1 OR submission_status IN ('Submitted', 'Resubmitted') THEN 3 WHEN submission_status = 'Reopened' THEN 2 ELSE 1 END DESC, id DESC";

const ELIGIBLE_FACULTY_SQL_CONDITIONS = [
  "LOWER(TRIM(f.role)) = 'faculty'",
  "f.username != 'admin'",
  "COALESCE(TRIM(f.designation), '') != ''",
  "LOWER(TRIM(f.designation)) NOT IN ('admin', 'principal', 'dean')",
];

export function isStatusLocked(status) {
  return status === "Submitted" || status === "Resubmitted";
}

export function formatSubmission(row, fallbackAcad = null) {
  let parsedAnswers = [];
  try {
    parsedAnswers = JSON.parse(row.answers_json || "[]");
  } catch {
    parsedAnswers = [];
  }
  const hasStr = (v) => v !== null && v !== undefined && String(v).trim() !== "";
  const hasNum = (v) => v !== null && v !== undefined && !Number.isNaN(Number(v));
  const submissionStatus = deriveSubmissionStatus(row);
  const resolvedAchievements =
    row.additional_achievements !== null && row.additional_achievements !== undefined
      ? row.additional_achievements
      : (fallbackAcad?.achievements ?? "");

  return {
    id: row.id,
    username: row.username,
    staffName: row.staff_name,
    department: row.department,
    designation: row.designation,
    appraisalCycle: row.appraisal_cycle || DEFAULT_APPRAISAL_CYCLE,
    submissionStatus,
    isLocked: isStatusLocked(submissionStatus) || Number(row.is_submitted) === 1,
    totalScore: row.total_score,
    maxScore: row.max_score,
    apiScore: row.api_score,
    submittedAt: row.submitted_at,
    reopenedAt: row.reopened_at || "",
    reopenedBy: row.reopened_by || "",
    reopenReason: row.reopen_reason || "",
    resubmittedAt: row.resubmitted_at || "",
    reopenCount: Number(row.reopen_count || 0),
    needsEvalReview: Boolean(row.needs_eval_review),
    isDraft: Boolean(row.is_draft),
    isSubmitted: Boolean(row.is_submitted),
    isVerified: Boolean(row.is_verified),
    verifiedBy: row.verified_by || "",
    verificationRemarks: row.verification_remarks || "",
    verifiedAt: row.verified_at || "",
    additionalAchievements: resolvedAchievements,
    answers: parsedAnswers,
    details: {
      areaOfSpecialization: hasStr(row.area_of_specialization)
        ? row.area_of_specialization
        : (fallbackAcad?.area_of_specialization ?? ""),
      teachingExperience: hasNum(row.teaching_experience)
        ? row.teaching_experience
        : (fallbackAcad?.teaching_experience ?? null),
      industryExperience: hasNum(row.industry_experience)
        ? row.industry_experience
        : (fallbackAcad?.industry_experience ?? null),
      coursesTaughtOdd: hasStr(row.courses_taught_odd)
        ? row.courses_taught_odd
        : (fallbackAcad?.courses_taught_odd ?? ""),
      coursesTaughtEven: hasStr(row.courses_taught_even)
        ? row.courses_taught_even
        : (fallbackAcad?.courses_taught_even ?? ""),
      ugProjectsGuided: hasNum(row.ug_projects_guided)
        ? row.ug_projects_guided
        : (fallbackAcad?.ug_projects_guided ?? null),
      pgProjectsGuided: hasNum(row.pg_projects_guided)
        ? row.pg_projects_guided
        : (fallbackAcad?.pg_projects_guided ?? null),
      tutorship: hasStr(row.tutorship)
        ? row.tutorship
        : (fallbackAcad?.tutorship ?? ""),
      additionalAchievements: resolvedAchievements,
    },
  };
}

async function syncCycleStatus(executor, payload) {
  const {
    username,
    appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
    submissionId = null,
    status,
    submittedAt = "",
    reopenedAt = "",
    reopenedBy = "",
    reopenReason = "",
    resubmittedAt = "",
    reopenCount = 0,
    tutorship = undefined,
    updatedAt = new Date().toISOString(),
  } = payload;

  const tutVal = tutorship !== undefined ? String(tutorship || "").trim() : null;

  await executor.query(
    `INSERT INTO appraisal_cycle_status
       (username, appraisal_cycle, submission_id, status, submitted_at, reopened_at, reopened_by, reopen_reason, resubmitted_at, reopen_count, tutorship, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, ''), ?)
     ON DUPLICATE KEY UPDATE
       submission_id = VALUES(submission_id),
       status = VALUES(status),
       submitted_at = VALUES(submitted_at),
       reopened_at = VALUES(reopened_at),
       reopened_by = VALUES(reopened_by),
       reopen_reason = VALUES(reopen_reason),
       resubmitted_at = VALUES(resubmitted_at),
       reopen_count = VALUES(reopen_count),
       tutorship = CASE WHEN ? IS NOT NULL THEN ? ELSE tutorship END,
       updated_at = VALUES(updated_at)`,
    [
      username,
      appraisalCycle,
      submissionId,
      status,
      submittedAt,
      reopenedAt,
      reopenedBy,
      reopenReason,
      resubmittedAt,
      Number(reopenCount || 0),
      tutVal,
      updatedAt,
      tutVal,
      tutVal,
    ]
  );
}

async function recordSubmissionAudit(executor, entry) {
  await executor.query(
    `INSERT INTO submission_audit_logs
       (submission_id, username, appraisal_cycle, action, previous_status, new_status, actor_username, actor_role, reason, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.submissionId || null,
      entry.username,
      entry.appraisalCycle || DEFAULT_APPRAISAL_CYCLE,
      entry.action,
      entry.previousStatus || "",
      entry.newStatus,
      entry.actorUsername,
      entry.actorRole,
      entry.reason || "",
      entry.metadata ? JSON.stringify(entry.metadata) : null,
      entry.createdAt || new Date().toISOString(),
    ]
  );
}

export async function saveDraftSubmission(
  username,
  answers,
  details,
  appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
  additionalAchievements = undefined
) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const [faculties] = await db.query("SELECT * FROM faculty WHERE username = ?", [username]);
  if (faculties.length === 0) throw new Error("Faculty record not found.");
  const faculty = faculties[0];

  const [existingRows] = await db.query(
    `SELECT * FROM submissions
     WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
     ORDER BY ${SUBMISSION_PRIORITY_ORDER} LIMIT 1`,
    [username, DEFAULT_APPRAISAL_CYCLE, cycle]
  );
  const existing = existingRows[0] || null;
  const currentStatus = deriveSubmissionStatus(existing);

  if (existing && (isStatusLocked(currentStatus) || Number(existing.is_submitted) === 1)) {
    const err = new Error(
      "Your appraisal has been submitted. You can view your responses, but modifications require reopening by Admin or VAdmin."
    );
    err.status = 403;
    throw err;
  }

  const resolvedAchievements = String(
    additionalAchievements !== undefined
      ? (additionalAchievements ?? "")
      : (details?.additionalAchievements ?? existing?.additional_achievements ?? "")
  );

  const questions = await loadQuestionsFor(faculty.department, faculty.designation, {
    sectionCode: "A",
  });
  const answerByQid = new Map((answers || []).map((a) => [a.questionId, a]));

  let totalScore = 0;
  let maxScore = 0;
  const lineItems = [];

  for (const q of questions) {
    const maxOptionScore = Math.max(...q.options.map((o) => o.score), 0);
    maxScore += maxOptionScore * q.weightage;

    const ans = answerByQid.get(q.id);
    const evidence = (ans?.evidence || "").trim();
    const option = ans ? q.options.find((o) => o.id === Number(ans.optionId)) : null;

    const questionScore = option ? Math.round(option.score * q.weightage * 100) / 100 : 0;
    if (option) totalScore += questionScore;

    lineItems.push({
      questionId: q.id,
      questionText: q.text,
      sectionLabel: q.section_label,
      subsectionLabel: q.subsection_label,
      groupLabel: q.group_label,
      weightage: q.weightage,
      selectedOption: option ? option.text : "",
      optionId: option ? option.id : null,
      optionScore: option ? option.score : 0,
      questionScore,
      evidence,
    });
  }

  const rawTotal = Math.round(totalScore * 100) / 100;
  const rawMax = Math.round(maxScore * 100) / 100;
  const apiScore = calculateApiScore(rawTotal, rawMax);
  const normalizedMax = questions.length > 0 ? MAX_API_SCORE : 0;
  const now = new Date().toISOString();
  const nextStatus = currentStatus === "Reopened" ? "Reopened" : "Not Submitted";
  const preservedSubmittedAt = existing?.submitted_at || now;

  if (existing) {
    await db.query(
      `UPDATE submissions SET
         staff_name=?, department=?, designation=?, total_score=?, max_score=?, api_score=?,
         answers_json=?, submitted_at=?, is_draft=1, is_submitted=0,
         appraisal_cycle=?, submission_status=?,
         area_of_specialization=?, teaching_experience=?, industry_experience=?,
         courses_taught_odd=?, courses_taught_even=?, ug_projects_guided=?, pg_projects_guided=?, tutorship=?,
         additional_achievements=?
       WHERE id=?`,
      [
        faculty.name,
        faculty.department,
        faculty.designation,
        apiScore,
        normalizedMax,
        apiScore,
        JSON.stringify(lineItems),
        nextStatus === "Reopened" ? preservedSubmittedAt : now,
        cycle,
        nextStatus,
        String(details?.areaOfSpecialization || "").trim(),
        Number(details?.teachingExperience || 0),
        Number(details?.industryExperience || 0),
        String(details?.coursesTaughtOdd || "").trim(),
        String(details?.coursesTaughtEven || "").trim(),
        Number(details?.ugProjectsGuided || 0),
        Number(details?.pgProjectsGuided || 0),
        String(details?.tutorship || "").trim(),
        resolvedAchievements,
        existing.id,
      ]
    );
    await syncCycleStatus(db, {
      username: faculty.username,
      appraisalCycle: cycle,
      submissionId: existing.id,
      status: nextStatus,
      submittedAt: existing.submitted_at || "",
      reopenedAt: existing.reopened_at || "",
      reopenedBy: existing.reopened_by || "",
      reopenReason: existing.reopen_reason || "",
      resubmittedAt: existing.resubmitted_at || "",
      reopenCount: existing.reopen_count || 0,
      tutorship: details?.tutorship !== undefined ? String(details.tutorship || "").trim() : undefined,
      updatedAt: now,
    });
    return {
      id: existing.id,
      appraisalCycle: cycle,
      totalScore: apiScore,
      maxScore: normalizedMax,
      apiScore,
      rawTotalScore: rawTotal,
      rawMaxScore: rawMax,
      additionalAchievements: resolvedAchievements,
      submissionStatus: nextStatus,
      isDraft: true,
    };
  } else {
    const [res] = await db.query(
      `INSERT INTO submissions (
         username, staff_name, department, designation, total_score, max_score, api_score, answers_json, submitted_at,
         is_draft, is_submitted, appraisal_cycle, submission_status,
         area_of_specialization, teaching_experience, industry_experience,
         courses_taught_odd, courses_taught_even, ug_projects_guided, pg_projects_guided, tutorship, additional_achievements
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        faculty.username,
        faculty.name,
        faculty.department,
        faculty.designation,
        apiScore,
        normalizedMax,
        apiScore,
        JSON.stringify(lineItems),
        now,
        cycle,
        nextStatus,
        String(details?.areaOfSpecialization || "").trim(),
        Number(details?.teachingExperience || 0),
        Number(details?.industryExperience || 0),
        String(details?.coursesTaughtOdd || "").trim(),
        String(details?.coursesTaughtEven || "").trim(),
        Number(details?.ugProjectsGuided || 0),
        Number(details?.pgProjectsGuided || 0),
        String(details?.tutorship || "").trim(),
        resolvedAchievements,
      ]
    );
    await syncCycleStatus(db, {
      username: faculty.username,
      appraisalCycle: cycle,
      submissionId: res.insertId,
      status: nextStatus,
      tutorship: details?.tutorship !== undefined ? String(details.tutorship || "").trim() : undefined,
      updatedAt: now,
    });
    return {
      id: res.insertId,
      appraisalCycle: cycle,
      totalScore: apiScore,
      maxScore: normalizedMax,
      apiScore,
      rawTotalScore: rawTotal,
      rawMaxScore: rawMax,
      additionalAchievements: resolvedAchievements,
      submissionStatus: nextStatus,
      isDraft: true,
    };
  }
}

export async function processSubmission(username, answers, details, actorInfo = {}) {
  const db = await getDbPool();
  const appraisalCycle = String(actorInfo.appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const actorUsername = actorInfo.actorUsername || username;
  const actorRole = actorInfo.actorRole || "faculty";

  const [faculties] = await db.query("SELECT * FROM faculty WHERE username = ?", [username]);
  if (faculties.length === 0) throw new Error("Faculty record not found.");
  const faculty = faculties[0];

  if (!Array.isArray(answers) || answers.length === 0) {
    throw new Error("No answers submitted.");
  }

  const questions = await loadQuestionsFor(faculty.department, faculty.designation, {
    sectionCode: "A",
  });
  if (questions.length === 0) {
    throw new Error("No evaluation form exists for your department/designation.");
  }

  const answerByQid = new Map(answers.map((a) => [a.questionId, a]));
  let totalScore = 0;
  let maxScore = 0;
  const lineItems = [];

  for (const q of questions) {
    const maxOptionScore = Math.max(...q.options.map((o) => o.score), 0);
    maxScore += maxOptionScore * q.weightage;

    const ans = answerByQid.get(q.id);
    const rawEvidence = (ans?.evidence || "").trim();
    const option = ans ? q.options.find((o) => o.id === Number(ans.optionId)) : null;
    const isNotApplicable =
      option &&
      (Number(option.score) === 0 ||
        String(option.text || "").trim().toLowerCase() === "not applicable");
    const evidence = rawEvidence || (isNotApplicable ? "Not Applicable" : "");

    if (!option || !evidence) {
      throw new Error("Please answer every question and provide evidence before submitting.");
    }

    const questionScore = Math.round(option.score * q.weightage * 100) / 100;
    totalScore += questionScore;

    lineItems.push({
      questionId: q.id,
      questionText: q.text,
      sectionLabel: q.section_label,
      subsectionLabel: q.subsection_label,
      groupLabel: q.group_label,
      weightage: q.weightage,
      selectedOption: option.text,
      optionId: option.id,
      optionScore: option.score,
      questionScore,
      evidence,
    });
  }

  const rawTotal = Math.round(totalScore * 100) / 100;
  const rawMax = Math.round(maxScore * 100) / 100;
  const apiScore = calculateApiScore(rawTotal, rawMax);
  const normalizedMax = questions.length > 0 ? MAX_API_SCORE : 0;
  const now = new Date().toISOString();

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      `SELECT * FROM submissions
       WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
       ORDER BY ${SUBMISSION_PRIORITY_ORDER} LIMIT 1 FOR UPDATE`,
      [username, DEFAULT_APPRAISAL_CYCLE, appraisalCycle]
    );
    const existing = existingRows[0] || null;
    const previousStatus = deriveSubmissionStatus(existing);

    if (existing && (isStatusLocked(previousStatus) || Number(existing.is_submitted) === 1)) {
      const err = new Error(
        "Your appraisal has already been submitted and is locked. Contact Admin or VAdmin if modifications are required."
      );
      err.status = 403;
      throw err;
    }

    const isResubmission = previousStatus === "Reopened";
    const newStatus = isResubmission ? "Resubmitted" : "Submitted";
    const submittedAt = isResubmission && existing?.submitted_at ? existing.submitted_at : now;
    const resubmittedAt = isResubmission ? now : (existing?.resubmitted_at || "");
    const reopenCount = Number(existing?.reopen_count || 0);

    let submissionId;
    let flaggedEvalReview = Number(existing?.needs_eval_review || 0);

    if (isResubmission) {
      const reviewNote = `Self-appraisal resubmitted by ${faculty.username} after reopen (${now}). Please review updated responses.`;
      const [hRes] = await conn.query(
        "UPDATE hod_evaluations SET needs_review = 1, review_flag_reason = ? WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ? AND COALESCE(is_legacy_snapshot, 0) = 0",
        [reviewNote, username, DEFAULT_APPRAISAL_CYCLE, appraisalCycle]
      );
      const [pRes] = await conn.query("UPDATE principal_evaluations SET needs_review = 1, review_flag_reason = ? WHERE username = ?", [reviewNote, username]);
      const [rRes] = await conn.query("UPDATE reviewer_evaluations SET needs_review = 1, review_flag_reason = ? WHERE username = ?", [reviewNote, username]);
      const [dRes] = await conn.query("UPDATE dean_verifications SET needs_review = 1, review_flag_reason = ? WHERE username = ?", [reviewNote, username]);
      if ((hRes.affectedRows + pRes.affectedRows + rRes.affectedRows + dRes.affectedRows) > 0) {
        flaggedEvalReview = 1;
      }
    }

    const resolvedAchievements = String(
      actorInfo.additionalAchievements !== undefined
        ? (actorInfo.additionalAchievements ?? "")
        : (details?.additionalAchievements ?? existing?.additional_achievements ?? "")
    );

    if (existing) {
      submissionId = existing.id;
      await conn.query(
        `UPDATE submissions SET
           staff_name=?, department=?, designation=?, total_score=?, max_score=?, api_score=?,
           answers_json=?, submitted_at=?, resubmitted_at=?, is_draft=0, is_submitted=1,
           appraisal_cycle=?, submission_status=?, needs_eval_review=?,
           area_of_specialization=?, teaching_experience=?, industry_experience=?,
           courses_taught_odd=?, courses_taught_even=?, ug_projects_guided=?, pg_projects_guided=?, tutorship=?,
           additional_achievements=?
         WHERE id=?`,
        [
          faculty.name,
          faculty.department,
          faculty.designation,
          apiScore,
          normalizedMax,
          apiScore,
          JSON.stringify(lineItems),
          submittedAt,
          resubmittedAt,
          appraisalCycle,
          newStatus,
          flaggedEvalReview,
          String(details?.areaOfSpecialization || "").trim(),
          Number(details?.teachingExperience || 0),
          Number(details?.industryExperience || 0),
          String(details?.coursesTaughtOdd || "").trim(),
          String(details?.coursesTaughtEven || "").trim(),
          Number(details?.ugProjectsGuided || 0),
          Number(details?.pgProjectsGuided || 0),
          String(details?.tutorship || "").trim(),
          resolvedAchievements,
          submissionId,
        ]
      );
      await conn.query(
        "DELETE FROM submissions WHERE username = ? AND is_draft = 1 AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ? AND id != ?",
        [username, DEFAULT_APPRAISAL_CYCLE, appraisalCycle, submissionId]
      );
    } else {
      const [res] = await conn.query(
        `INSERT INTO submissions (
           username, staff_name, department, designation, total_score, max_score, api_score, answers_json,
           submitted_at, resubmitted_at, is_draft, is_submitted, appraisal_cycle, submission_status,
           area_of_specialization, teaching_experience, industry_experience,
           courses_taught_odd, courses_taught_even, ug_projects_guided, pg_projects_guided, tutorship, additional_achievements
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          faculty.username,
          faculty.name,
          faculty.department,
          faculty.designation,
          apiScore,
          normalizedMax,
          apiScore,
          JSON.stringify(lineItems),
          submittedAt,
          resubmittedAt,
          appraisalCycle,
          newStatus,
          String(details?.areaOfSpecialization || "").trim(),
          Number(details?.teachingExperience || 0),
          Number(details?.industryExperience || 0),
          String(details?.coursesTaughtOdd || "").trim(),
          String(details?.coursesTaughtEven || "").trim(),
          Number(details?.ugProjectsGuided || 0),
          Number(details?.pgProjectsGuided || 0),
          String(details?.tutorship || "").trim(),
          resolvedAchievements,
        ]
      );
      submissionId = res.insertId;
    }

    await syncCycleStatus(conn, {
      username: faculty.username,
      appraisalCycle,
      submissionId,
      status: newStatus,
      submittedAt,
      reopenedAt: existing?.reopened_at || "",
      reopenedBy: existing?.reopened_by || "",
      reopenReason: existing?.reopen_reason || "",
      resubmittedAt,
      reopenCount,
      tutorship: details?.tutorship !== undefined ? String(details.tutorship || "").trim() : undefined,
      updatedAt: now,
    });

    await recordSubmissionAudit(conn, {
      submissionId,
      username: faculty.username,
      appraisalCycle,
      action: isResubmission ? "RESUBMITTED" : "SUBMITTED",
      previousStatus,
      newStatus,
      actorUsername,
      actorRole,
      reason: isResubmission ? "Faculty resubmitted reopened appraisal" : "Initial appraisal submission",
      metadata: { apiScore, maxScore: normalizedMax, rawTotalScore: rawTotal, rawMaxScore: rawMax },
      createdAt: now,
    });

    await conn.commit();

    return {
      id: submissionId,
      appraisalCycle,
      submissionStatus: newStatus,
      isLocked: true,
      totalScore: apiScore,
      maxScore: normalizedMax,
      apiScore,
      rawTotalScore: rawTotal,
      rawMaxScore: rawMax,
      additionalAchievements: resolvedAchievements,
      submittedAt,
      resubmittedAt,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getFacultyAppraisalCycles(username) {
  const db = await getDbPool();
  const [subCycles] = await db.query(
    "SELECT DISTINCT COALESCE(NULLIF(appraisal_cycle, ''), ?) AS c FROM submissions WHERE username = ?",
    [DEFAULT_APPRAISAL_CYCLE, username]
  );
  const [acsCycles] = await db.query(
    "SELECT DISTINCT appraisal_cycle AS c FROM appraisal_cycle_status WHERE username = ? AND appraisal_cycle IS NOT NULL AND appraisal_cycle != ''",
    [username]
  );
  const set = new Set([DEFAULT_APPRAISAL_CYCLE]);
  [...subCycles, ...acsCycles].forEach((r) => {
    if (r.c) set.add(String(r.c).trim());
  });
  const rest = Array.from(set).filter((c) => c !== DEFAULT_APPRAISAL_CYCLE).sort().reverse();
  return { defaultCycle: DEFAULT_APPRAISAL_CYCLE, cycles: [DEFAULT_APPRAISAL_CYCLE, ...rest] };
}

export async function getAppraisalStatus(username, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const [faculties] = await db.query(
    "SELECT username, name, department, designation, role FROM faculty WHERE username = ?",
    [username]
  );
  if (faculties.length === 0) return null;

  const [acadRows] = await db.query("SELECT * FROM faculty_academic_details WHERE username = ? LIMIT 1", [username]);
  const fallbackAcad = cycle === DEFAULT_APPRAISAL_CYCLE ? (acadRows[0] || null) : null;

  const [subRows] = await db.query(
    `SELECT * FROM submissions
     WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
     ORDER BY ${SUBMISSION_PRIORITY_ORDER} LIMIT 1`,
    [username, DEFAULT_APPRAISAL_CYCLE, cycle]
  );
  const [cycleRows] = await db.query(
    "SELECT * FROM appraisal_cycle_status WHERE username = ? AND appraisal_cycle = ? LIMIT 1",
    [username, cycle]
  );
  const [auditRows] = await db.query(
    "SELECT * FROM submission_audit_logs WHERE username = ? AND appraisal_cycle = ? ORDER BY id DESC",
    [username, cycle]
  );
  const [hodRows] = await db.query(
    "SELECT is_submitted, needs_review, review_flag_reason FROM hod_evaluations WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ? AND COALESCE(is_legacy_snapshot, 0) = 0",
    [username, DEFAULT_APPRAISAL_CYCLE, cycle]
  );
  const [priRows] = await db.query("SELECT is_submitted, needs_review, review_flag_reason FROM principal_evaluations WHERE username = ?", [username]);
  const [revRows] = await db.query("SELECT is_submitted, needs_review, review_flag_reason FROM reviewer_evaluations WHERE username = ?", [username]);
  const [deanRows] = await db.query("SELECT is_verified, needs_review, review_flag_reason FROM dean_verifications WHERE username = ?", [username]);

  const submission = subRows[0] ? formatSubmission(subRows[0], fallbackAcad) : null;
  const cycleRow = cycleRows[0] || null;
  const status = submission
    ? submission.submissionStatus
    : deriveSubmissionStatus(cycleRow);

  return {
    username,
    faculty: faculties[0],
    appraisalCycle: cycle,
    status,
    isLocked: isStatusLocked(status) || Boolean(submission?.isSubmitted),
    submittedAt: submission?.submittedAt || cycleRow?.submitted_at || "",
    reopenedAt: submission?.reopenedAt || cycleRow?.reopened_at || "",
    reopenedBy: submission?.reopenedBy || cycleRow?.reopened_by || "",
    reopenReason: submission?.reopenReason || cycleRow?.reopen_reason || "",
    resubmittedAt: submission?.resubmittedAt || cycleRow?.resubmitted_at || "",
    reopenCount: submission?.reopenCount ?? Number(cycleRow?.reopen_count || 0),
    additionalAchievements: submission?.additionalAchievements ?? "",
    submission,
    evaluationReviewFlags: {
      hodNeedsReview: Boolean(hodRows[0]?.needs_review),
      principalNeedsReview: Boolean(priRows[0]?.needs_review),
      reviewerNeedsReview: Boolean(revRows[0]?.needs_review),
      deanNeedsReview: Boolean(deanRows[0]?.needs_review),
      reviewFlagReason:
        hodRows[0]?.review_flag_reason ||
        deanRows[0]?.review_flag_reason ||
        priRows[0]?.review_flag_reason ||
        revRows[0]?.review_flag_reason ||
        "",
    },
    auditHistory: auditRows.map((a) => ({
      id: a.id,
      action: a.action,
      previousStatus: a.previous_status,
      newStatus: a.new_status,
      actorUsername: a.actor_username,
      actorRole: a.actor_role,
      reason: a.reason || "",
      createdAt: a.created_at,
    })),
  };
}

export async function getSubmissionAuditHistory(username, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const [rows] = await db.query(
    "SELECT * FROM submission_audit_logs WHERE username = ? AND appraisal_cycle = ? ORDER BY id DESC",
    [username, appraisalCycle]
  );
  return rows.map((a) => ({
    id: a.id,
    submissionId: a.submission_id,
    username: a.username,
    appraisalCycle: a.appraisal_cycle,
    action: a.action,
    previousStatus: a.previous_status,
    newStatus: a.new_status,
    actorUsername: a.actor_username,
    actorRole: a.actor_role,
    reason: a.reason || "",
    createdAt: a.created_at,
  }));
}

export async function getDraftSubmission(username, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const [rows] = await db.query(
    `SELECT * FROM submissions
     WHERE username = ? AND is_draft = 1 AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
     ORDER BY ${SUBMISSION_PRIORITY_ORDER} LIMIT 1`,
    [username, DEFAULT_APPRAISAL_CYCLE, cycle]
  );
  if (rows.length === 0) return null;
  const [acadRows] = await db.query("SELECT * FROM faculty_academic_details WHERE username = ? LIMIT 1", [username]);
  return formatSubmission(rows[0], cycle === DEFAULT_APPRAISAL_CYCLE ? (acadRows[0] || null) : null);
}

export async function getSubmissionsByUsername(username) {
  const db = await getDbPool();
  const [acadRows] = await db.query("SELECT * FROM faculty_academic_details WHERE username = ? LIMIT 1", [username]);
  const fallbackAcad = acadRows[0] || null;
  const [rows] = await db.query(
    `SELECT * FROM submissions
     WHERE username = ?
       AND (is_submitted = 1 OR submission_status IN ('Submitted', 'Reopened', 'Resubmitted'))
     ORDER BY id DESC`,
    [username]
  );
  return rows.map((r) => formatSubmission(r, (r.appraisal_cycle || DEFAULT_APPRAISAL_CYCLE) === DEFAULT_APPRAISAL_CYCLE ? fallbackAcad : null));
}

export async function getLatestSubmission(staffId) {
  const db = await getDbPool();
  const [acadRows] = await db.query("SELECT * FROM faculty_academic_details WHERE username = ? LIMIT 1", [staffId]);
  const fallbackAcad = acadRows[0] || null;
  const [rows] = await db.query(
    "SELECT * FROM submissions WHERE username = ? AND is_submitted = 1 ORDER BY id DESC LIMIT 1",
    [staffId]
  );
  if (rows.length === 0) {
    const [drafts] = await db.query(
      "SELECT * FROM submissions WHERE username = ? AND is_draft = 1 ORDER BY id DESC LIMIT 1",
      [staffId]
    );
    if (drafts.length === 0) return null;
    return formatSubmission(drafts[0], fallbackAcad);
  }
  return formatSubmission(rows[0], fallbackAcad);
}

export async function getCombinedAppraisalDetails(staffId, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const [faculties] = await db.query("SELECT username, name, department, designation, role, email, phone FROM faculty WHERE username = ?", [staffId]);
  if (faculties.length === 0) return null;

  const faculty = faculties[0];

  const [academic] = await db.query("SELECT * FROM faculty_academic_details WHERE username = ?", [staffId]);
  const [submissions] = await db.query(
    "SELECT * FROM submissions WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ? ORDER BY is_submitted DESC, id DESC LIMIT 1",
    [staffId, DEFAULT_APPRAISAL_CYCLE, appraisalCycle]
  );
  const [hodEval] = await db.query(
    `SELECT * FROM hod_evaluations
     WHERE username = ?
       AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
       AND (? = 'LEGACY' OR COALESCE(is_legacy_snapshot, 0) = 0)
     ORDER BY is_submitted DESC, id DESC LIMIT 1`,
    [staffId, DEFAULT_APPRAISAL_CYCLE, appraisalCycle, appraisalCycle]
  );
  let hodResponses = [];
  if (hodEval[0]) {
    const [respRows] = await db.query(
      "SELECT * FROM hod_evaluation_responses WHERE evaluation_id = ? ORDER BY id ASC",
      [hodEval[0].id]
    );
    hodResponses = respRows;
  }
  const [principalEval] = await db.query("SELECT * FROM principal_evaluations WHERE username = ?", [staffId]);
  const [reviewerEval] = await db.query("SELECT * FROM reviewer_evaluations WHERE username = ?", [staffId]);
  const [deanVerify] = await db.query("SELECT * FROM dean_verifications WHERE username = ?", [staffId]);

  return {
    faculty,
    appraisalCycle,
    academicDetails: academic[0] || null,
    selfAppraisal: submissions.length > 0 ? formatSubmission(submissions[0], appraisalCycle === DEFAULT_APPRAISAL_CYCLE ? (academic[0] || null) : null) : null,
    hodEvaluation: hodEval[0] ? { ...hodEval[0], responses: hodResponses } : null,
    principalEvaluation: normalizePrincipalEvalRow(principalEval[0] || null),
    reviewerEvaluation: reviewerEval[0] || null,
    deanVerification: deanVerify[0] || null,
  };
}

export async function getHodFacultyList(deptFilter, sessionUsername, sessionRole, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  let department = deptFilter;
  if (!department && sessionRole === "hod") {
    const [fac] = await db.query("SELECT department FROM faculty WHERE username = ?", [sessionUsername]);
    department = fac[0]?.department;
  }
  const [rows] = await db.query(
    `SELECT f.username, f.name, f.department, f.designation,
            COALESCE(s.is_submitted, 0) AS self_submitted, COALESCE(s.total_score, 0) AS self_score,
            COALESCE(acs.status, COALESCE(s.submission_status, IF(s.is_submitted = 1, 'Submitted', 'Not Submitted'))) AS submission_status,
            s.tutorship AS sub_tutorship,
            acs.tutorship AS cycle_tutorship,
            fad.tutorship AS acad_tutorship,
            COALESCE(h.is_submitted, 0) AS hod_submitted,
            COALESCE(h.hpe, 0) AS hod_score,
            COALESCE(h.max_score, 100) AS hod_max_score,
            COALESCE(h.percentage, 0) AS hod_percentage,
            h.tutorship_category AS hod_tutorship_category,
            h.question_set_version AS hod_question_set_version,
            COALESCE(h.is_legacy_snapshot, 0) AS is_legacy_snapshot,
            COALESCE(h.needs_review, 0) AS hod_needs_review, h.review_flag_reason AS hod_review_reason
     FROM faculty f
     LEFT JOIN appraisal_cycle_status acs ON f.username = acs.username AND acs.appraisal_cycle = ?
     LEFT JOIN submissions s ON s.id = (
       SELECT s2.id FROM submissions s2
       WHERE s2.username = f.username AND COALESCE(NULLIF(s2.appraisal_cycle, ''), ?) = ?
       ORDER BY s2.is_submitted DESC, s2.id DESC LIMIT 1
     )
     LEFT JOIN faculty_academic_details fad ON f.username = fad.username
     LEFT JOIN hod_evaluations h
       ON f.username = h.username
      AND COALESCE(NULLIF(h.appraisal_cycle, ''), ?) = ?
      AND (? = 'LEGACY' OR COALESCE(h.is_legacy_snapshot, 0) = 0)
     WHERE (? IS NULL OR f.department = ?) AND f.role = 'faculty'
     ORDER BY f.name ASC`,
    [cycle, DEFAULT_APPRAISAL_CYCLE, cycle, DEFAULT_APPRAISAL_CYCLE, cycle, cycle, department || null, department || null]
  );

  return rows.map((row) => {
    const rawTutorship =
      String(row.sub_tutorship || "").trim() ||
      String(row.cycle_tutorship || "").trim() ||
      (cycle === SERVICE_DEFAULT_CYCLE ? String(row.acad_tutorship || "").trim() : "");
    const tutInfo = normalizeTutorshipCategory(rawTutorship);
    return {
      username: row.username,
      name: row.name,
      department: row.department,
      designation: row.designation,
      appraisal_cycle: cycle,
      self_submitted: row.self_submitted,
      self_score: row.self_score,
      submission_status: row.submission_status,
      tutorship_raw: rawTutorship,
      tutorship_category: row.hod_tutorship_category || tutInfo.category,
      tutorship_label: row.hod_tutorship_category
        ? (normalizeTutorshipCategory(row.hod_tutorship_category).label || tutInfo.label)
        : tutInfo.label,
      tutorship_status: tutInfo.status,
      hod_submitted: row.hod_submitted,
      hod_score: Number(row.hod_score || 0),
      hod_max_score: Number(row.hod_max_score || 100),
      hod_percentage: Number(row.hod_percentage || 0),
      hod_question_set_version: row.hod_question_set_version || "",
      is_legacy_snapshot: Boolean(row.is_legacy_snapshot),
      hod_needs_review: row.hod_needs_review,
      hod_review_reason: row.hod_review_reason,
    };
  });
}

export async function saveHodEvaluation(body, evaluatorUsername) {
  const db = await getDbPool();
  const {
    username,
    appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
    tutorshipCategory = "",
    tutorshipRaw = "",
    questionSetVersion = "HOD_TUTOR_V2",
    templateCode,
    answersJson,
    validatedResponses = [],
    h1, h2, h3, h4, h5, h6,
    h7, h8, h9, h10, h11, h12, h13,
    hpe,
    maxScore = 100,
    percentage = 0,
    remarks,
    isSubmitted,
  } = body || {};
  if (!username) throw new Error("Faculty username is required.");

  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  if (cycle === "LEGACY") {
    const err = new Error(
      "Historical legacy HOD evaluations are read-only and cannot be modified. Switch to the active appraisal cycle (e.g., 2025-26) to evaluate this faculty member."
    );
    err.status = 403;
    throw err;
  }
  const now = new Date().toISOString();
  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      `SELECT * FROM hod_evaluations
       WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ? AND COALESCE(is_legacy_snapshot, 0) = 0
       FOR UPDATE`,
      [username, DEFAULT_APPRAISAL_CYCLE, cycle]
    );
    const existing = existingRows[0] || null;

    if (existing && Number(existing.is_legacy_snapshot) === 1) {
      const err = new Error(
        "This historical legacy HOD evaluation is preserved in read-only mode to prevent overwriting finalized records from an earlier question set."
      );
      err.status = 403;
      throw err;
    }

    if (existing && Number(existing.is_submitted) === 1 && Number(existing.needs_review) === 0) {
      const err = new Error(
        "HOD evaluation for this appraisal cycle is already submitted and locked."
      );
      err.status = 403;
      throw err;
    }

    const effectiveTemplate = templateCode || tutorshipCategory || "NON_TUTOR";
    const serializedAnswers = answersJson || JSON.stringify(validatedResponses || []);
    const submittedAt = isSubmitted ? now : existing?.submitted_at || "";

    let evaluationId;
    if (existing) {
      evaluationId = existing.id;
      await conn.query(
        `UPDATE hod_evaluations SET
           evaluator_username=?, appraisal_cycle=?, template_code=?, tutorship_category=?, tutorship_raw=?,
           question_set_version=?, answers_json=?, h1=?, h2=?, h3=?, h4=?, h5=?, h6=?, h7=?, h8=?, h9=?, h10=?, h11=?, h12=?, h13=?,
           hpe=?, max_score=?, percentage=?, remarks=?, is_submitted=?, submitted_at=?, updated_at=?,
           is_legacy_snapshot=0, needs_review=0, review_flag_reason=''
         WHERE id=?`,
        [
          evaluatorUsername,
          cycle,
          effectiveTemplate,
          tutorshipCategory,
          tutorshipRaw,
          questionSetVersion,
          serializedAnswers,
          h1 || "", h2 || "", h3 || "", h4 || "", h5 || "", h6 || "",
          h7 || "", h8 || "", h9 || "", h10 || "", h11 || "", h12 || "", h13 || "",
          Number(hpe || 0),
          Number(maxScore || 0),
          Number(percentage || 0),
          remarks || "",
          isSubmitted ? 1 : 0,
          submittedAt,
          now,
          evaluationId,
        ]
      );
    } else {
      const [insRes] = await conn.query(
        `INSERT INTO hod_evaluations
           (username, evaluator_username, appraisal_cycle, template_code, tutorship_category, tutorship_raw,
            question_set_version, answers_json, h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h12, h13,
            hpe, max_score, percentage, remarks, is_submitted, submitted_at, updated_at, is_legacy_snapshot)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          username,
          evaluatorUsername,
          cycle,
          effectiveTemplate,
          tutorshipCategory,
          tutorshipRaw,
          questionSetVersion,
          serializedAnswers,
          h1 || "", h2 || "", h3 || "", h4 || "", h5 || "", h6 || "",
          h7 || "", h8 || "", h9 || "", h10 || "", h11 || "", h12 || "", h13 || "",
          Number(hpe || 0),
          Number(maxScore || 0),
          Number(percentage || 0),
          remarks || "",
          isSubmitted ? 1 : 0,
          submittedAt,
          now,
        ]
      );
      evaluationId = insRes.insertId;
    }

    if (Array.isArray(validatedResponses)) {
      await conn.query("DELETE FROM hod_evaluation_responses WHERE evaluation_id = ?", [evaluationId]);
      for (const r of validatedResponses) {
        await conn.query(
          `INSERT INTO hod_evaluation_responses
             (evaluation_id, faculty_id, appraisal_cycle, hod_evaluator_id, tutorship_category,
              question_id, question_code, question_text, selected_option_id, selected_option_text,
              raw_score, applied_weightage, weighted_score, max_weighted_score, question_set_version,
              created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            evaluationId,
            username,
            cycle,
            evaluatorUsername,
            tutorshipCategory,
            r.questionId,
            r.questionCode,
            r.questionText,
            r.selectedOptionId,
            r.selectedOptionText,
            Number(r.rawScore),
            Number(r.appliedWeightage),
            Number(r.weightedScore),
            Number(r.maxWeightedScore),
            r.questionSetVersion || questionSetVersion,
            now,
            now,
          ]
        );
      }
    }

    await conn.commit();
    return { username, evaluationId, appraisalCycle: cycle };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getHodEvaluation(username, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  if (cycle === "LEGACY") {
    const [legacyRows] = await db.query(
      `SELECT * FROM hod_evaluations
       WHERE username = ? AND appraisal_cycle = 'LEGACY'
       ORDER BY id DESC LIMIT 1`,
      [username]
    );
    return legacyRows.length > 0 ? legacyRows[0] : null;
  }
  const [rows] = await db.query(
    `SELECT * FROM hod_evaluations
     WHERE username = ?
       AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
       AND COALESCE(is_legacy_snapshot, 0) = 0
     ORDER BY id DESC LIMIT 1`,
    [username, DEFAULT_APPRAISAL_CYCLE, cycle]
  );
  return rows.length > 0 ? rows[0] : null;
}

const PRINCIPAL_CRITERIA_KEYS = ["p1", "p2", "p3", "p4"];
const PRINCIPAL_ALL_CRITERIA_KEYS = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10"];
const PRINCIPAL_ELIGIBLE_DESIGNATIONS = new Set(["professor", "associate professor"]);
const PRINCIPAL_CRITERION_MIN = 0;
const PRINCIPAL_CRITERION_MAX = 10;
const PRINCIPAL_TOTAL_MAX = 100;
const PRINCIPAL_CRITERION_WEIGHTAGE =
  Math.round((PRINCIPAL_TOTAL_MAX / (PRINCIPAL_CRITERIA_KEYS.length * PRINCIPAL_CRITERION_MAX)) * 100) / 100; // 2.5

const PRINCIPAL_CRITERIA_META = [
  { key: "p1", code: "P1", label: "Strategic Leadership & Vision" },
  { key: "p2", code: "P2", label: "Research & Innovation Impact" },
  { key: "p3", code: "P3", label: "Academic Excellence & Quality" },
  { key: "p4", code: "P4", label: "Institutional Growth Contribution" },
];

export function isPrincipalEligibleDesignation(designation) {
  return PRINCIPAL_ELIGIBLE_DESIGNATIONS.has(String(designation || "").trim().toLowerCase());
}

function isStrictPrincipalInt(raw) {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw >= PRINCIPAL_CRITERION_MIN && raw <= PRINCIPAL_CRITERION_MAX;
  }
  if (typeof raw === "string") {
    return /^(10|[0-9])$/.test(raw.trim());
  }
  return false;
}

function hasAllPrincipalCriteria(row) {
  if (!row || typeof row !== "object") return false;
  return PRINCIPAL_CRITERIA_KEYS.every((key) => isStrictPrincipalInt(row[key]));
}

export function calculatePrincipalTotalScore(values = {}) {
  const sum = PRINCIPAL_CRITERIA_KEYS.reduce((acc, key) => {
    const raw = values[key];
    if (!isStrictPrincipalInt(raw)) return acc;
    return acc + Number(raw);
  }, 0);
  const rawMax = PRINCIPAL_CRITERIA_KEYS.length * PRINCIPAL_CRITERION_MAX; // 40
  return Math.round(((sum / rawMax) * PRINCIPAL_TOTAL_MAX) * 100) / 100;
}

function normalizePrincipalEvalRow(row) {
  if (!row) return null;
  if (!hasAllPrincipalCriteria(row)) return row;
  return {
    ...row,
    total_score: calculatePrincipalTotalScore(row),
  };
}

function validateAndParsePrincipalCriteria(body = {}) {
  const parsed = {};
  for (const key of PRINCIPAL_CRITERIA_KEYS) {
    const raw = body[key];
    if (raw === "" || raw === null || raw === undefined) {
      throw new Error(`All four Principal criteria (P1–P4) are required (${key.toUpperCase()} is missing).`);
    }
    if (!isStrictPrincipalInt(raw)) {
      throw new Error(`${key.toUpperCase()} must be an integer between ${PRINCIPAL_CRITERION_MIN} and ${PRINCIPAL_CRITERION_MAX}.`);
    }
    parsed[key] = String(Number(raw));
  }
  for (const key of PRINCIPAL_ALL_CRITERIA_KEYS.slice(PRINCIPAL_CRITERIA_KEYS.length)) {
    const raw = body[key];
    if (raw !== undefined && raw !== null && raw !== "") {
      if (!isStrictPrincipalInt(raw)) {
        throw new Error(`${key.toUpperCase()} must be an integer between ${PRINCIPAL_CRITERION_MIN} and ${PRINCIPAL_CRITERION_MAX}.`);
      }
      parsed[key] = String(Number(raw));
    } else {
      parsed[key] = "";
    }
  }
  return parsed;
}

export async function getPrincipalFacultyList(dept, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const normalizedDept = String(dept || "").trim();
  const isAllDepts = !normalizedDept || normalizedDept.toUpperCase() === "ALL" || normalizedDept.toUpperCase() === "ALL DEPARTMENTS";
  const deptClause = isAllDepts ? "" : "AND f.department = ?";
  const orderClause = isAllDepts ? "ORDER BY f.department ASC, f.name ASC" : "ORDER BY f.name ASC";
  const params = isAllDepts ? [appraisalCycle] : [appraisalCycle, normalizedDept];

  const [rows] = await db.query(
    `SELECT f.username, f.name, f.department, f.designation,
            COALESCE(s.is_submitted, 0) AS self_submitted, COALESCE(s.total_score, 0) AS self_score,
            COALESCE(acs.status, COALESCE(s.submission_status, IF(s.is_submitted = 1, 'Submitted', 'Not Submitted'))) AS submission_status,
            COALESCE(p.is_submitted, 0) AS principal_submitted, COALESCE(p.total_score, 0) AS principal_score,
            p.p1 AS principal_p1, p.p2 AS principal_p2, p.p3 AS principal_p3, p.p4 AS principal_p4,
            COALESCE(p.needs_review, 0) AS principal_needs_review, p.review_flag_reason AS principal_review_reason
     FROM faculty f
     LEFT JOIN appraisal_cycle_status acs ON f.username = acs.username AND acs.appraisal_cycle = ?
     LEFT JOIN submissions s ON s.id = (
       SELECT s2.id FROM submissions s2 WHERE s2.username = f.username ORDER BY s2.is_submitted DESC, s2.id DESC LIMIT 1
     )
     LEFT JOIN principal_evaluations p ON f.username = p.username
     WHERE f.role = 'faculty'
       ${deptClause}
       AND LOWER(TRIM(f.designation)) IN ('professor', 'associate professor')
     ${orderClause}`,
    params
  );
  return rows.map((row) => {
    const criteria = {
      p1: row.principal_p1,
      p2: row.principal_p2,
      p3: row.principal_p3,
      p4: row.principal_p4,
    };
    const principalScore = hasAllPrincipalCriteria(criteria)
      ? calculatePrincipalTotalScore(criteria)
      : Number(row.principal_score || 0);
    const { principal_p1, principal_p2, principal_p3, principal_p4, ...rest } = row;
    return {
      ...rest,
      principal_score: principalScore,
    };
  });
}

export async function savePrincipalEvaluation(body, evaluatorUsername) {
  const db = await getDbPool();
  const { username, remarks, isSubmitted } = body || {};
  if (!username) throw new Error("Faculty username is required.");

  const [faculties] = await db.query(
    "SELECT username, designation, role FROM faculty WHERE username = ?",
    [username]
  );
  if (faculties.length === 0) {
    const err = new Error("Faculty record not found.");
    err.status = 404;
    throw err;
  }
  const facDesig = String(faculties[0].designation || "").trim().toLowerCase();
  if (faculties[0].role !== "faculty" || !PRINCIPAL_ELIGIBLE_DESIGNATIONS.has(facDesig)) {
    const err = new Error("Principal evaluation is restricted to Professor and Associate Professor faculty.");
    err.status = 400;
    throw err;
  }

  // Independently validate P1–P4 (and optional P5–P10) and calculate Total Principal Score on the backend
  const criteria = validateAndParsePrincipalCriteria(body);
  const calculatedTotalScore = calculatePrincipalTotalScore(criteria);
  const now = new Date().toISOString();

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [existing] = await conn.query(
      "SELECT id, is_submitted FROM principal_evaluations WHERE username = ? FOR UPDATE",
      [username]
    );

    if (existing.length > 0 && Number(existing[0].is_submitted) === 1) {
      const err = new Error("Principal evaluation has already been submitted and is locked.");
      err.status = 403;
      throw err;
    }

    const payload = [
      evaluatorUsername,
      criteria.p1, criteria.p2, criteria.p3, criteria.p4, criteria.p5,
      criteria.p6, criteria.p7, criteria.p8, criteria.p9, criteria.p10,
      calculatedTotalScore, remarks || "", isSubmitted ? 1 : 0, now, now, username
    ];

    if (existing.length > 0) {
      await conn.query(
        `UPDATE principal_evaluations SET
           evaluator_username=?, p1=?, p2=?, p3=?, p4=?, p5=?, p6=?, p7=?, p8=?, p9=?, p10=?,
           total_score=?, remarks=?, is_submitted=?, submitted_at=?, updated_at=?, needs_review=0, review_flag_reason=''
         WHERE username=?`,
        payload
      );
    } else {
      await conn.query(
        `INSERT INTO principal_evaluations
           (evaluator_username, p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, total_score, remarks, is_submitted, submitted_at, updated_at, username)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        payload
      );
    }

    await conn.commit();
    return { username, totalScore: calculatedTotalScore, isSubmitted: Boolean(isSubmitted) };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getPrincipalEvaluation(username) {
  const db = await getDbPool();
  const [rows] = await db.query("SELECT * FROM principal_evaluations WHERE username = ?", [username]);
  return normalizePrincipalEvalRow(rows.length > 0 ? rows[0] : null);
}

function isHodRowSubmitted(row) {
  if (!row) return false;
  return Number(row.is_submitted) === 1 || Boolean(String(row.submitted_at || "").trim());
}

function isPrincipalRowSubmitted(row) {
  if (!row) return false;
  return Number(row.is_submitted) === 1 || Boolean(String(row.submitted_at || "").trim());
}

function buildPrincipalSectionPayload(designation, priEval) {
  if (!isPrincipalEligibleDesignation(designation)) {
    return { eligible: false };
  }
  const submitted = isPrincipalRowSubmitted(priEval);
  const questions = PRINCIPAL_CRITERIA_META.map((meta) => {
    const rawMark = submitted && isStrictPrincipalInt(priEval[meta.key]) ? Number(priEval[meta.key]) : null;
    const awardedMarks = rawMark !== null ? Math.round(rawMark * PRINCIPAL_CRITERION_WEIGHTAGE * 100) / 100 : null;
    const maxWeightedMarks = Math.round(PRINCIPAL_CRITERION_MAX * PRINCIPAL_CRITERION_WEIGHTAGE * 100) / 100;
    return {
      code: meta.code,
      questionText: meta.label,
      minMark: PRINCIPAL_CRITERION_MIN,
      maxMark: PRINCIPAL_CRITERION_MAX,
      selectedRating: rawMark,
      weightage: PRINCIPAL_CRITERION_WEIGHTAGE,
      awardedMarks,
      maxWeightedMarks,
    };
  });
  return {
    eligible: true,
    isSubmitted: submitted,
    totalScore: submitted ? calculatePrincipalTotalScore(priEval) : null,
    maxScore: PRINCIPAL_TOTAL_MAX,
    remarks: priEval?.remarks || "",
    submittedAt: priEval?.submitted_at || "",
    questions,
  };
}

export async function getPrincipalLedgerDetails(username, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;

  const [faculties] = await db.query(
    "SELECT username, name, department, designation, role FROM faculty WHERE username = ?",
    [username]
  );
  if (faculties.length === 0) return null;
  const faculty = faculties[0];

  const hodEval = await getHodEvaluation(username, cycle);
  const hodSubmitted = isHodRowSubmitted(hodEval);

  let hodQuestions = [];
  let hodMaxScore = hodEval?.max_score !== null && hodEval?.max_score !== undefined ? Number(hodEval.max_score) : null;
  let tutorshipLabel = hodEval?.tutorship_category
    ? (TUTORSHIP_LABELS[hodEval.tutorship_category] || hodEval.tutorship_category)
    : "";
  let hodSectionTitle = hodEval?.tutorship_category === "NON_TUTOR" ? "HOD Evaluation" : "HOD Evaluation";

  if (hodSubmitted) {
    const snapshot = await getStoredEvaluationSnapshot(hodEval);
    if (snapshot && snapshot.questions.length > 0) {
      const answerByQid = new Map(snapshot.savedAnswers.map((a) => [Number(a.questionId), a]));
      if (!hodMaxScore || hodMaxScore <= 0) hodMaxScore = snapshot.maxPossibleScore;
      tutorshipLabel = snapshot.tutorshipLabel || tutorshipLabel;
      hodSectionTitle = snapshot.questions[0]?.sectionTitle || hodSectionTitle;
      hodQuestions = snapshot.questions.map((q) => {
        const ans = answerByQid.get(Number(q.id));
        return {
          questionId: q.id,
          questionCode: q.questionCode,
          questionText: q.questionText || q.text,
          selectedRating: ans?.selectedOptionText || "—",
          rawScore: ans ? Number(ans.rawScore) : null,
          weightage: Number(ans?.appliedWeightage ?? q.weightage ?? 0),
          awardedMarks: ans ? Number(ans.weightedScore) : 0,
          maxWeightedMarks: Number(ans?.maxWeightedScore ?? q.maxWeightedScore ?? 0),
        };
      });
    } else {
      let category = hodEval.tutorship_category;
      if (!category) {
        const tutInfo = await resolveFacultyTutorshipForCycle(username, cycle);
        category = tutInfo.category;
        tutorshipLabel = tutInfo.label;
      }
      if (category && ["NON_TUTOR", "YEAR_2", "YEAR_3", "YEAR_4"].includes(category)) {
        const qSet = await getHodQuestionsByCategory(category, cycle);
        let parsedAnswers = [];
        try {
          parsedAnswers = JSON.parse(hodEval.answers_json || "[]");
        } catch {}
        const byQid = new Map(parsedAnswers.map((a) => [Number(a.questionId), a]));
        const byCode = new Map(parsedAnswers.map((a) => [String(a.questionCode || "").toUpperCase(), a]));
        if (!hodMaxScore || hodMaxScore <= 0) hodMaxScore = qSet.maxPossibleScore;
        tutorshipLabel = qSet.tutorshipLabel || tutorshipLabel;
        hodSectionTitle = qSet.sectionTitle || hodSectionTitle;
        hodQuestions = qSet.questions.map((q) => {
          const ans = byQid.get(Number(q.id)) || byCode.get(String(q.questionCode || "").toUpperCase());
          const opt = ans?.selectedOptionId ? q.options.find((o) => Number(o.id) === Number(ans.selectedOptionId)) : null;
          const rawScore = ans?.rawScore !== undefined ? Number(ans.rawScore) : (opt ? Number(opt.rawScore) : null);
          const weightage = Number(ans?.appliedWeightage ?? q.weightage ?? 0);
          const awarded = ans?.weightedScore !== undefined
            ? Number(ans.weightedScore)
            : (rawScore !== null ? Math.round(rawScore * weightage * 100) / 100 : null);
          return {
            questionId: q.id,
            questionCode: q.questionCode,
            questionText: q.questionText || q.text,
            selectedRating: ans?.selectedOptionText || opt?.text || "—",
            rawScore,
            weightage,
            awardedMarks: awarded,
            maxWeightedMarks: Number(q.maxWeightedScore ?? 0),
          };
        });
      }
    }
  }

  const hodSection = {
    isSubmitted: hodSubmitted,
    sectionTitle: hodSectionTitle,
    tutorshipLabel,
    totalScore: hodSubmitted ? Number(hodEval.hpe ?? 0) : null,
    maxScore: hodSubmitted ? Number(hodMaxScore || 0) : null,
    remarks: hodSubmitted ? (hodEval.remarks || "") : "",
    submittedAt: hodSubmitted ? (hodEval.submitted_at || "") : "",
    isLegacySnapshot: Boolean(hodEval && Number(hodEval.is_legacy_snapshot) === 1),
    questions: hodQuestions,
  };

  const priEval = isPrincipalEligibleDesignation(faculty.designation)
    ? await getPrincipalEvaluation(username)
    : null;
  const principalSection = buildPrincipalSectionPayload(faculty.designation, priEval);

  return {
    faculty: {
      username: faculty.username,
      name: faculty.name,
      department: faculty.department,
      designation: faculty.designation,
    },
    appraisalCycle: cycle,
    hodSection,
    principalSection,
  };
}

export async function getReviewerFacultyList(dept, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const [rows] = await db.query(
    `SELECT f.username, f.name, f.department, f.designation,
            COALESCE(s.is_submitted, 0) AS self_submitted, COALESCE(s.total_score, 0) AS self_score,
            COALESCE(acs.status, COALESCE(s.submission_status, IF(s.is_submitted = 1, 'Submitted', 'Not Submitted'))) AS submission_status,
            COALESCE(r.is_submitted, 0) AS reviewer_submitted, COALESCE(r.total_score, 0) AS reviewer_score,
            COALESCE(r.needs_review, 0) AS reviewer_needs_review, r.review_flag_reason AS reviewer_review_reason
     FROM faculty f
     LEFT JOIN appraisal_cycle_status acs ON f.username = acs.username AND acs.appraisal_cycle = ?
     LEFT JOIN submissions s ON s.id = (
       SELECT s2.id FROM submissions s2 WHERE s2.username = f.username ORDER BY s2.is_submitted DESC, s2.id DESC LIMIT 1
     )
     LEFT JOIN reviewer_evaluations r ON f.username = r.username
     WHERE f.department = ? AND f.role = 'faculty'
     ORDER BY f.name ASC`,
    [appraisalCycle, dept]
  );
  return rows;
}

export async function saveReviewerEvaluation(body, evaluatorUsername) {
  const db = await getDbPool();
  const { username, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, totalScore, remarks, isSubmitted } = body || {};
  if (!username) throw new Error("Faculty username is required.");

  const now = new Date().toISOString();
  const [existing] = await db.query("SELECT id FROM reviewer_evaluations WHERE username = ?", [username]);

  const payload = [
    evaluatorUsername,
    r1 || "", r2 || "", r3 || "", r4 || "", r5 || "",
    r6 || "", r7 || "", r8 || "", r9 || "", r10 || "",
    Number(totalScore || 0), remarks || "", isSubmitted ? 1 : 0, now, now, username
  ];

  if (existing.length > 0) {
    await db.query(
      `UPDATE reviewer_evaluations SET
         evaluator_username=?, r1=?, r2=?, r3=?, r4=?, r5=?, r6=?, r7=?, r8=?, r9=?, r10=?,
         total_score=?, remarks=?, is_submitted=?, submitted_at=?, updated_at=?, needs_review=0, review_flag_reason=''
       WHERE username=?`,
      payload
    );
  } else {
    await db.query(
      `INSERT INTO reviewer_evaluations
         (evaluator_username, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, total_score, remarks, is_submitted, submitted_at, updated_at, username)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      payload
    );
  }
  return username;
}

export async function getReviewerEvaluation(username) {
  const db = await getDbPool();
  const [rows] = await db.query("SELECT * FROM reviewer_evaluations WHERE username = ?", [username]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getDeanFacultyList(dept, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  let query = `
    SELECT f.username, f.name, f.department, f.designation, f.role,
           s.id AS submission_id,
           COALESCE(s.is_submitted, 0) AS self_submitted, COALESCE(s.total_score, 0) AS self_score, COALESCE(s.max_score, 0) AS max_score,
           COALESCE(acs.status, COALESCE(s.submission_status, IF(s.is_submitted = 1, 'Submitted', 'Not Submitted'))) AS submission_status,
           COALESCE(acs.submitted_at, s.submitted_at, '') AS submitted_at,
           COALESCE(acs.reopened_at, s.reopened_at, '') AS reopened_at,
           COALESCE(acs.reopened_by, s.reopened_by, '') AS reopened_by,
           COALESCE(acs.reopen_reason, s.reopen_reason, '') AS reopen_reason,
           COALESCE(acs.resubmitted_at, s.resubmitted_at, '') AS resubmitted_at,
           COALESCE(acs.reopen_count, s.reopen_count, 0) AS reopen_count,
           IF(s.is_verified = 1, 'VERIFIED', COALESCE(acs.status, IF(s.is_submitted = 1, 'Submitted', 'NOT SUBMITTED'))) AS verification_status,
           COALESCE(s.is_verified, 0) AS is_verified, s.verified_by, s.verified_at, s.verification_remarks,
           COALESCE(dv.needs_review, s.needs_eval_review, 0) AS needs_review,
           COALESCE(dv.review_flag_reason, '') AS review_flag_reason
    FROM faculty f
    LEFT JOIN appraisal_cycle_status acs ON f.username = acs.username AND acs.appraisal_cycle = ?
    LEFT JOIN submissions s ON s.id = (
      SELECT s2.id FROM submissions s2 WHERE s2.username = f.username ORDER BY s2.is_submitted DESC, s2.id DESC LIMIT 1
    )
    LEFT JOIN dean_verifications dv ON f.username = dv.username
    WHERE f.role != 'admin'
  `;
  const params = [appraisalCycle];

  if (dept && dept.toUpperCase() !== "ALL") {
    query += ` AND (
      f.department = ? 
      OR f.department = (SELECT dept_code FROM departments WHERE dept_name = ? LIMIT 1)
      OR f.department = (SELECT dept_name FROM departments WHERE dept_code = ? LIMIT 1)
    )`;
    params.push(dept, dept, dept);
  }

  query += ` ORDER BY f.name ASC`;
  const [rows] = await db.query(query, params);
  return rows;
}

export async function loadSubmissionQuestions(username, department, designation) {
  const db = await getDbPool();
  const [subRows] = await db.query(
    "SELECT answers_json FROM submissions WHERE username = ? AND is_submitted = 1 ORDER BY id DESC LIMIT 1",
    [username]
  );

  let submissionAns = [];
  if (subRows.length > 0) {
    try {
      submissionAns = JSON.parse(subRows[0].answers_json || "[]");
    } catch {
      submissionAns = [];
    }
  }

  const qIdsFromSub = submissionAns.map((a) => a.questionId).filter(Boolean);

  let qRows = [];
  if (qIdsFromSub.length > 0) {
    const placeholders = qIdsFromSub.map(() => "?").join(",");
    const [rows] = await db.query(
      `SELECT * FROM questions WHERE (department = ? AND designation = ?) OR id IN (${placeholders}) ORDER BY order_index ASC, id ASC`,
      [department, designation, ...qIdsFromSub]
    );
    qRows = rows;
  } else {
    qRows = await loadQuestionsFor(department, designation);
  }

  if (!qRows || qRows.length === 0) {
    const [assigned] = await db.query(
      `SELECT * FROM questions WHERE department = ? OR designation = ? ORDER BY order_index ASC, id ASC`,
      [department, designation]
    );
    qRows = assigned;
  }

  const result = [];
  const processedQids = new Set();

  for (const q of (qRows || [])) {
    processedQids.add(q.id);
    const [options] = await db.query(
      "SELECT id, text, score FROM options WHERE question_id = ? ORDER BY order_index ASC, id ASC",
      [q.id]
    );

    result.push({
      id: q.id,
      sectionCode: q.section_code || "A",
      sectionLabel: q.section_label || "A. Self Appraisal",
      subsectionCode: q.subsection_code || "A.1",
      subsectionLabel: q.subsection_label || "A.1 Self Development",
      groupCode: q.group_code || "",
      groupLabel: q.group_label || "",
      section_code: q.section_code || "A",
      section_label: q.section_label || "A. Self Appraisal",
      subsection_code: q.subsection_code || "A.1",
      subsection_label: q.subsection_label || "A.1 Self Development",
      group_code: q.group_code || "",
      group_label: q.group_label || "",
      text: q.text,
      weightage: q.weightage || 1,
      orderIndex: q.order_index || 0,
      options: (options || []).map((o) => ({
        id: o.id,
        text: o.text,
        score: Math.round(o.score * (q.weightage || 1) * 100) / 100,
      })),
    });
  }

  for (const ans of submissionAns) {
    if (ans.questionId && !processedQids.has(ans.questionId)) {
      processedQids.add(ans.questionId);
      result.push({
        id: ans.questionId,
        sectionCode: ans.sectionCode || ans.section_code || "A",
        sectionLabel: ans.sectionLabel || ans.section_label || "A. Self Appraisal",
        subsectionCode: ans.subsectionCode || ans.subsection_code || "A.1",
        subsectionLabel: ans.subsectionLabel || ans.subsection_label || "A.1 Self Development",
        groupCode: ans.groupCode || ans.group_code || "A1.1",
        groupLabel: ans.groupLabel || ans.group_label || "A1.1 Knowledge / Skill Development",
        section_code: ans.sectionCode || ans.section_code || "A",
        section_label: ans.sectionLabel || ans.section_label || "A. Self Appraisal",
        subsection_code: ans.subsectionCode || ans.subsection_code || "A.1",
        subsection_label: ans.subsectionLabel || ans.subsection_label || "A.1 Self Development",
        group_code: ans.groupCode || ans.group_code || "A1.1",
        group_label: ans.groupLabel || ans.group_label || "A1.1 Knowledge / Skill Development",
        text: ans.questionText || "Question " + ans.questionId,
        weightage: ans.weightage || 1,
        orderIndex: 0,
        options: ans.selectedOption ? [{ id: ans.optionId || 1, text: ans.selectedOption, score: ans.optionScore || 0 }] : [],
      });
    }
  }

  result.sort((a, b) => {
    if (a.sectionCode !== b.sectionCode) return (a.sectionCode || "").localeCompare(b.sectionCode || "");
    if (a.subsectionCode !== b.subsectionCode) return (a.subsectionCode || "").localeCompare(b.subsectionCode || "");
    if (a.groupCode !== b.groupCode) return (a.groupCode || "").localeCompare(b.groupCode || "");
    return (a.orderIndex || 0) - (b.orderIndex || 0);
  });

  return result;
}

export async function getVadminAppraisalDetails(username) {
  const db = await getDbPool();
  const [faculties] = await db.query(
    "SELECT username, name, department, designation, role, email, phone FROM faculty WHERE username = ?",
    [username]
  );
  if (faculties.length === 0) return null;
  const faculty = faculties[0];

  const [acadRows] = await db.query("SELECT * FROM faculty_academic_details WHERE username = ?", [username]);
  const academicDetails = acadRows.length > 0 ? {
    areaOfSpecialization: acadRows[0].area_of_specialization || "",
    teachingExperience: acadRows[0].teaching_experience || 0,
    industryExperience: acadRows[0].industry_experience || 0,
    coursesTaughtOdd: acadRows[0].courses_taught_odd || "",
    coursesTaughtEven: acadRows[0].courses_taught_even || "",
    ugProjectsGuided: acadRows[0].ug_projects_guided || 0,
    pgProjectsGuided: acadRows[0].pg_projects_guided || 0,
    tutorship: acadRows[0].tutorship || "",
    achievements: acadRows[0].achievements || "",
  } : null;

  const [subRows] = await db.query(
    "SELECT * FROM submissions WHERE username = ? ORDER BY is_submitted DESC, id DESC LIMIT 1",
    [username]
  );
  const submission = subRows.length > 0 ? formatSubmission(subRows[0], acadRows[0] || null) : null;
  const questions = await loadSubmissionQuestions(username, faculty.department, faculty.designation);
  const [deanRows] = await db.query("SELECT needs_review, review_flag_reason FROM dean_verifications WHERE username = ?", [username]);

  return {
    faculty,
    academicDetails,
    submission,
    questions,
    isVerified: submission ? Boolean(submission.isVerified) : false,
    needsReview: Boolean(deanRows[0]?.needs_review || submission?.needsEvalReview),
    reviewFlagReason: deanRows[0]?.review_flag_reason || "",
    verificationStatus: submission && submission.isVerified ? "VERIFIED" : (submission?.submissionStatus === "Reopened" ? "REOPENED" : "PENDING"),
    verifiedBy: submission?.verifiedBy || "",
    verifiedAt: submission?.verifiedAt || "",
    verificationRemarks: submission?.verificationRemarks || "",
  };
}

export async function saveVadminAppraisalResponses(username, answers) {
  const db = await getDbPool();
  const [subRows] = await db.query(
    "SELECT * FROM submissions WHERE username = ? AND is_submitted = 1 ORDER BY id DESC LIMIT 1",
    [username]
  );
  if (subRows.length === 0) {
    const err = new Error("No submitted appraisal found for this faculty member.");
    err.status = 404;
    throw err;
  }
  const submission = subRows[0];
  const [deanCheck] = await db.query("SELECT needs_review FROM dean_verifications WHERE username = ?", [username]);

  if (submission.is_verified === 1 && !deanCheck[0]?.needs_review) {
    const err = new Error("Cannot modify an appraisal that has already been verified.");
    err.status = 403;
    throw err;
  }

  const [faculties] = await db.query("SELECT department, designation FROM faculty WHERE username = ?", [username]);
  if (faculties.length === 0) {
    const err = new Error("Faculty not found.");
    err.status = 404;
    throw err;
  }
  const faculty = faculties[0];

  const questions = await loadSubmissionQuestions(username, faculty.department, faculty.designation);
  const answerByQid = new Map((answers || []).map((a) => [a.questionId, a]));

  let totalScore = 0;
  let maxScore = 0;
  const lineItems = [];

  for (const q of questions) {
    const maxOptionScore = q.options.length ? Math.max(...q.options.map((o) => o.score), 0) : 0;
    maxScore += maxOptionScore * q.weightage;

    const ans = answerByQid.get(q.id);
    const evidence = (ans?.evidence || "").trim();
    const option = ans ? q.options.find((o) => Number(o.id) === Number(ans.optionId)) : null;

    if (!option) {
      const origAns = JSON.parse(submission.answers_json || "[]").find((a) => a.questionId === q.id);
      const origOpt = origAns ? q.options.find((o) => o.text === origAns.selectedOption) : null;
      const score = origOpt ? Math.round(origOpt.score * q.weightage * 100) / 100 : 0;
      if (origOpt) totalScore += score;
      lineItems.push({
        questionId: q.id,
        questionText: q.text,
        sectionLabel: q.section_label || q.sectionLabel,
        subsectionLabel: q.subsection_label || q.subsectionLabel,
        groupLabel: q.group_label || q.groupLabel,
        weightage: q.weightage,
        selectedOption: origOpt ? origOpt.text : "",
        optionId: origOpt ? origOpt.id : null,
        optionScore: origOpt ? origOpt.score : 0,
        questionScore: score,
        evidence: evidence || origAns?.evidence || "",
      });
    } else {
      const questionScore = Math.round(option.score * q.weightage * 100) / 100;
      totalScore += questionScore;
      lineItems.push({
        questionId: q.id,
        questionText: q.text,
        sectionLabel: q.section_label || q.sectionLabel,
        subsectionLabel: q.subsection_label || q.subsectionLabel,
        groupLabel: q.group_label || q.groupLabel,
        weightage: q.weightage,
        selectedOption: option.text,
        optionId: option.id,
        optionScore: option.score,
        questionScore,
        evidence,
      });
    }
  }

  const rawTotal = Math.round(totalScore * 100) / 100;
  const rawMax = Math.round(maxScore * 100) / 100;
  const apiScore = calculateApiScore(rawTotal, rawMax);
  const normalizedMax = questions.length > 0 ? MAX_API_SCORE : 0;

  await db.query(
    "UPDATE submissions SET total_score = ?, max_score = ?, api_score = ?, answers_json = ? WHERE id = ?",
    [apiScore, normalizedMax, apiScore, JSON.stringify(lineItems), submission.id]
  );

  return { totalScore: apiScore, maxScore: normalizedMax, apiScore, answers: lineItems };
}

export async function saveDeanVerification({ username, remarks, pendingAnswers, verifier }) {
  const db = await getDbPool();
  const now = new Date().toISOString();

  const [subRows] = await db.query(
    "SELECT * FROM submissions WHERE username = ? AND is_submitted = 1 ORDER BY id DESC LIMIT 1",
    [username]
  );
  if (subRows.length === 0) {
    const err = new Error("No submitted appraisal found to verify.");
    err.status = 404;
    throw err;
  }
  const submission = subRows[0];
  const [existingDeanRows] = await db.query("SELECT id, needs_review FROM dean_verifications WHERE username = ?", [username]);

  if (submission.is_verified === 1 && !existingDeanRows[0]?.needs_review) {
    const err = new Error("This appraisal has already been verified and cannot be verified again.");
    err.status = 400;
    throw err;
  }

  if (Array.isArray(pendingAnswers) && pendingAnswers.length > 0) {
    const [faculties] = await db.query("SELECT department, designation FROM faculty WHERE username = ?", [username]);
    if (faculties.length > 0) {
      const faculty = faculties[0];
      const questions = await loadQuestionsFor(faculty.department, faculty.designation, {
        sectionCode: "A",
      });
      const answerByQid = new Map(pendingAnswers.map((a) => [a.questionId, a]));

      let totalScore = 0;
      let maxScore = 0;
      const lineItems = [];

      for (const q of questions) {
        const maxOptionScore = Math.max(...q.options.map((o) => o.score), 0);
        maxScore += maxOptionScore * q.weightage;

        const ans = answerByQid.get(q.id);
        const evidence = (ans?.evidence || "").trim();
        const option = ans ? q.options.find((o) => Number(o.id) === Number(ans.optionId)) : null;

        if (option) {
          const questionScore = Math.round(option.score * q.weightage * 100) / 100;
          totalScore += questionScore;
          lineItems.push({
            questionId: q.id,
            questionText: q.text,
            sectionLabel: q.section_label,
            subsectionLabel: q.subsection_label,
            groupLabel: q.group_label,
            weightage: q.weightage,
            selectedOption: option.text,
            optionId: option.id,
            optionScore: option.score,
            questionScore,
            evidence,
          });
        }
      }
      if (lineItems.length > 0) {
        const rawTotal = Math.round(totalScore * 100) / 100;
        const rawMax = Math.round(maxScore * 100) / 100;
        const apiScore = calculateApiScore(rawTotal, rawMax);
        const normalizedMax = questions.length > 0 ? MAX_API_SCORE : 0;
        await db.query(
          "UPDATE submissions SET total_score = ?, max_score = ?, api_score = ?, answers_json = ? WHERE id = ?",
          [apiScore, normalizedMax, apiScore, JSON.stringify(lineItems), submission.id]
        );
      }
    }
  }

  const [existingDean] = await db.query("SELECT id FROM dean_verifications WHERE username = ?", [username]);
  if (existingDean.length > 0) {
    await db.query(
      "UPDATE dean_verifications SET verifier_username=?, is_verified=1, remarks=?, verified_at=?, needs_review=0, review_flag_reason='' WHERE username=?",
      [verifier, remarks || "", now, username]
    );
  } else {
    await db.query(
      "INSERT INTO dean_verifications (verifier_username, is_verified, remarks, verified_at, needs_review, review_flag_reason, username) VALUES (?, 1, ?, ?, 0, '', ?)",
      [verifier, remarks || "", now, username]
    );
  }

  await db.query(
    "UPDATE submissions SET is_verified=1, verified_by=?, verification_remarks=?, verified_at=?, needs_eval_review=0 WHERE id=?",
    [verifier, remarks || "", now, submission.id]
  );

  const [updatedSub] = await db.query("SELECT total_score, max_score FROM submissions WHERE id = ?", [submission.id]);

  return {
    username,
    isVerified: true,
    verificationStatus: "VERIFIED",
    verifiedBy: verifier,
    verifiedAt: now,
    totalScore: updatedSub[0]?.total_score || submission.total_score,
    maxScore: updatedSub[0]?.max_score || submission.max_score,
  };
}

export async function getDeanVerification(username) {
  const db = await getDbPool();
  const [rows] = await db.query("SELECT * FROM dean_verifications WHERE username = ?", [username]);
  return rows.length > 0 ? rows[0] : null;
}

async function reopenSingleSubmissionInTx(
  conn,
  {
    username,
    submission,
    actorUsername,
    actorRole,
    reason,
    appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
    now = new Date().toISOString(),
    extraMetadata = {},
  }
) {
  const previousStatus = deriveSubmissionStatus(submission);

  if (!submission || (previousStatus === "Not Submitted" && Number(submission.is_submitted) !== 1)) {
    const err = new Error("Cannot reopen an appraisal that has not been submitted yet.");
    err.status = 400;
    throw err;
  }

  if (previousStatus === "Reopened") {
    const err = new Error("This appraisal is already reopened and awaiting faculty resubmission.");
    err.status = 400;
    throw err;
  }

  const newReopenCount = Number(submission.reopen_count || 0) + 1;
  const flagReason = `Self-appraisal reopened by ${actorUsername} (${actorRole}): ${reason}`;

  // Preserve existing HOD, Principal, Reviewer, and Dean evaluations — flag them for review instead of deleting
  const [hRes] = await conn.query(
    "UPDATE hod_evaluations SET needs_review = 1, review_flag_reason = ? WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ? AND COALESCE(is_legacy_snapshot, 0) = 0",
    [flagReason, username, DEFAULT_APPRAISAL_CYCLE, appraisalCycle]
  );
  const [pRes] = await conn.query(
    "UPDATE principal_evaluations SET needs_review = 1, review_flag_reason = ? WHERE username = ?",
    [flagReason, username]
  );
  const [rRes] = await conn.query(
    "UPDATE reviewer_evaluations SET needs_review = 1, review_flag_reason = ? WHERE username = ?",
    [flagReason, username]
  );
  const [dRes] = await conn.query(
    "UPDATE dean_verifications SET needs_review = 1, review_flag_reason = ? WHERE username = ?",
    [flagReason, username]
  );

  const flaggedEvaluations = {
    hod: hRes.affectedRows > 0,
    principal: pRes.affectedRows > 0,
    reviewer: rRes.affectedRows > 0,
    dean: dRes.affectedRows > 0,
  };
  const anyEvalFlagged =
    flaggedEvaluations.hod || flaggedEvaluations.principal || flaggedEvaluations.reviewer || flaggedEvaluations.dean ? 1 : 0;

  await conn.query(
    `UPDATE submissions SET
       submission_status = 'Reopened',
       is_submitted = 0,
       is_draft = 1,
       reopened_at = ?,
       reopened_by = ?,
       reopen_reason = ?,
       reopen_count = ?,
       needs_eval_review = ?,
       appraisal_cycle = ?
     WHERE id = ?`,
    [now, actorUsername, reason, newReopenCount, anyEvalFlagged, appraisalCycle, submission.id]
  );

  await syncCycleStatus(conn, {
    username,
    appraisalCycle,
    submissionId: submission.id,
    status: "Reopened",
    submittedAt: submission.submitted_at || "",
    reopenedAt: now,
    reopenedBy: actorUsername,
    reopenReason: reason,
    resubmittedAt: submission.resubmitted_at || "",
    reopenCount: newReopenCount,
    updatedAt: now,
  });

  await recordSubmissionAudit(conn, {
    submissionId: submission.id,
    username,
    appraisalCycle,
    action: "REOPENED",
    previousStatus,
    newStatus: "Reopened",
    actorUsername,
    actorRole,
    reason,
    metadata: {
      reopenCount: newReopenCount,
      preservedScore: submission.api_score ?? submission.total_score ?? 0,
      flaggedEvaluations,
      ...extraMetadata,
    },
    createdAt: now,
  });

  return {
    ok: true,
    username,
    appraisalCycle,
    previousStatus,
    submissionStatus: "Reopened",
    reopenedAt: now,
    reopenedBy: actorUsername,
    reopenReason: reason,
    reopenCount: newReopenCount,
    flaggedEvaluations,
  };
}

export async function reopenSubmission({
  username,
  actorUsername,
  actorRole,
  reason,
  appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
}) {
  if (actorRole !== "admin" && actorRole !== "vadmin") {
    const err = new Error("Not authorized to reopen faculty appraisals.");
    err.status = 403;
    throw err;
  }

  const trimmedReason = String(reason || "").trim();
  if (!trimmedReason) {
    const err = new Error("A reason is required to reopen an appraisal.");
    err.status = 400;
    throw err;
  }

  const db = await getDbPool();
  const [faculties] = await db.query("SELECT username, name, department, designation, role FROM faculty WHERE username = ?", [username]);
  if (faculties.length === 0) {
    const err = new Error("Faculty member not found.");
    err.status = 404;
    throw err;
  }
  const faculty = faculties[0];
  if (faculty.username === "admin" || faculty.role === "admin") {
    const err = new Error("Cannot reopen administrator accounts.");
    err.status = 403;
    throw err;
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [subRows] = await conn.query(
      `SELECT * FROM submissions
       WHERE username = ? AND COALESCE(NULLIF(appraisal_cycle, ''), ?) = ?
       ORDER BY ${SUBMISSION_PRIORITY_ORDER} LIMIT 1 FOR UPDATE`,
      [username, DEFAULT_APPRAISAL_CYCLE, appraisalCycle]
    );
    const submission = subRows[0] || null;

    const result = await reopenSingleSubmissionInTx(conn, {
      username,
      submission,
      actorUsername,
      actorRole,
      reason: trimmedReason,
      appraisalCycle,
      now: new Date().toISOString(),
    });

    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function queryBulkReopenEligibleSubmissions(executor, appraisalCycle = DEFAULT_APPRAISAL_CYCLE, { forUpdate = false } = {}) {
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const lockSql = forUpdate ? "FOR UPDATE" : "";
  const [rows] = await executor.query(
    `SELECT s.*, acs.status AS acs_status
     FROM submissions s
     INNER JOIN faculty f ON f.username = s.username
     LEFT JOIN appraisal_cycle_status acs
       ON acs.username = f.username AND acs.appraisal_cycle = ?
     WHERE COALESCE(NULLIF(s.appraisal_cycle, ''), ?) = ?
       AND ${ELIGIBLE_FACULTY_SQL_CONDITIONS.join("\n       AND ")}
       AND (
         s.submission_status IN ('Submitted', 'Resubmitted')
         OR (COALESCE(NULLIF(s.submission_status, ''), '') = '' AND s.is_submitted = 1)
       )
       AND COALESCE(acs.status, '') != 'Reopened'
     ORDER BY s.id DESC
     ${lockSql}`,
    [cycle, DEFAULT_APPRAISAL_CYCLE, cycle]
  );

  // Deduplicate by username so a faculty member with multiple rows is only reopened once
  const byUser = new Map();
  for (const row of rows) {
    const status = deriveSubmissionStatus(row);
    if ((status === "Submitted" || status === "Resubmitted") && !byUser.has(row.username)) {
      byUser.set(row.username, row);
    }
  }
  return Array.from(byUser.values());
}

export async function getBulkReopenCount(appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const eligible = await queryBulkReopenEligibleSubmissions(db, cycle, { forUpdate: false });
  return {
    appraisalCycle: cycle,
    count: eligible.length,
  };
}

export async function bulkReopenSubmissions({
  actorUsername,
  actorRole,
  reason = "Bulk appraisal reopen by administrator",
  appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
}) {
  if (actorRole !== "admin") {
    const err = new Error("Not authorized for this action.");
    err.status = 403;
    throw err;
  }

  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const trimmedReason = String(reason || "").trim() || "Bulk appraisal reopen by administrator";
  const db = await getDbPool();
  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const eligibleRows = await queryBulkReopenEligibleSubmissions(conn, cycle, { forUpdate: true });
    if (eligibleRows.length === 0) {
      await conn.commit();
      return {
        ok: true,
        appraisalCycle: cycle,
        reopenedCount: 0,
        affectedUsernames: [],
        message: "No submitted appraisals are available to reopen.",
      };
    }

    const now = new Date().toISOString();
    const affectedUsernames = [];

    for (const submission of eligibleRows) {
      await reopenSingleSubmissionInTx(conn, {
        username: submission.username,
        submission,
        actorUsername,
        actorRole,
        reason: trimmedReason,
        appraisalCycle: cycle,
        now,
        extraMetadata: {
          bulkReopen: true,
          bulkTotalCount: eligibleRows.length,
        },
      });
      affectedUsernames.push(submission.username);
    }

    const [actorFacRows] = await conn.query(
      "SELECT username FROM faculty WHERE username = ? LIMIT 1",
      [actorUsername]
    );
    if (actorFacRows.length > 0) {
      await recordSubmissionAudit(conn, {
        submissionId: null,
        username: actorFacRows[0].username,
        appraisalCycle: cycle,
        action: "BULK_REOPENED",
        previousStatus: "Submitted/Resubmitted",
        newStatus: "Reopened",
        actorUsername,
        actorRole,
        reason: trimmedReason,
        metadata: {
          reopenedCount: affectedUsernames.length,
          affectedUsernames,
        },
        createdAt: now,
      });
    }

    await conn.commit();

    return {
      ok: true,
      appraisalCycle: cycle,
      reopenedCount: affectedUsernames.length,
      affectedUsernames,
      reopenedAt: now,
      reopenedBy: actorUsername,
      message: `Successfully reopened appraisals for ${affectedUsernames.length} faculty members.`,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function resetSubmissionStatus(username, actorUsername = "admin", actorRole = "admin", reason = "Reopened by administrator") {
  return reopenSubmission({ username, actorUsername, actorRole, reason });
}

export async function resetAllFacultySubmissionsAndScores() {
  const db = await getDbPool();
  await db.query("DELETE FROM submission_audit_logs");
  await db.query("DELETE FROM appraisal_cycle_status");
  await db.query("DELETE FROM submissions");
  await db.query("DELETE FROM hod_evaluations");
  await db.query("DELETE FROM principal_evaluations");
  await db.query("DELETE FROM reviewer_evaluations");
  await db.query("DELETE FROM dean_verifications");
  await db.query("DELETE FROM department_appraisal");
}

export async function getAdminSubmissions(department, designation, options = {}) {
  const db = await getDbPool();
  const { includeEvaluationScores = false } = options || {};
  const baseFilter = "(is_submitted = 1 OR submission_status IN ('Submitted', 'Reopened', 'Resubmitted'))";
  let rows;
  if (department && designation) {
    [rows] = await db.query(
      `SELECT * FROM submissions WHERE ${baseFilter} AND department = ? AND designation = ? ORDER BY id DESC`,
      [department, designation]
    );
  } else if (department) {
    [rows] = await db.query(
      `SELECT * FROM submissions WHERE ${baseFilter} AND department = ? ORDER BY id DESC`,
      [department]
    );
  } else if (designation) {
    [rows] = await db.query(
      `SELECT * FROM submissions WHERE ${baseFilter} AND designation = ? ORDER BY id DESC`,
      [designation]
    );
  } else {
    [rows] = await db.query(`SELECT * FROM submissions WHERE ${baseFilter} ORDER BY id DESC`);
  }
  const formatted = rows.map(formatSubmission);
  if (!includeEvaluationScores || formatted.length === 0) {
    return formatted;
  }

  const usernames = [...new Set(formatted.map((s) => s.username).filter(Boolean))];
  const [hodRows] = await db.query(
    `SELECT * FROM hod_evaluations
     WHERE username IN (?) AND COALESCE(is_legacy_snapshot, 0) = 0
     ORDER BY is_submitted DESC, id DESC`,
    [usernames]
  );
  const [priRows] = await db.query(
    "SELECT * FROM principal_evaluations WHERE username IN (?)",
    [usernames]
  );

  // Key HOD rows by username::cycle preserving highest-priority row (submitted first)
  const hodByKey = new Map();
  for (const h of hodRows) {
    const c = String(h.appraisal_cycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
    const k = `${h.username}::${c}`;
    if (!hodByKey.has(k)) {
      hodByKey.set(k, h);
    }
  }
  const priByUser = new Map(priRows.map((p) => [p.username, normalizePrincipalEvalRow(p)]));

  return formatted.map((sub) => {
    const cycle = String(sub.appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
    const hRow = hodByKey.get(`${sub.username}::${cycle}`) || null;
    const hodSubmitted = isHodRowSubmitted(hRow);
    const pRow = priByUser.get(sub.username) || null;
    const priEligible = isPrincipalEligibleDesignation(sub.designation);
    const priSubmitted = priEligible && isPrincipalRowSubmitted(pRow);

    return {
      ...sub,
      hodSummary: {
        isSubmitted: hodSubmitted,
        score: hodSubmitted ? Number(hRow.hpe ?? 0) : null,
        maxScore: hodSubmitted && hRow.max_score !== null && hRow.max_score !== undefined ? Number(hRow.max_score) : null,
      },
      principalSummary: priEligible
        ? {
            eligible: true,
            isSubmitted: priSubmitted,
            score: priSubmitted ? Number(pRow.total_score ?? calculatePrincipalTotalScore(pRow)) : null,
            maxScore: PRINCIPAL_TOTAL_MAX,
          }
        : { eligible: false },
    };
  });
}

export async function getAdminPendingSubmissions(department, designation, options = {}) {
  const db = await getDbPool();
  const cycle = String(options.appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const params = [cycle, DEFAULT_APPRAISAL_CYCLE, cycle];
  const conditions = [
    ...ELIGIBLE_FACULTY_SQL_CONDITIONS,
    `NOT (
      COALESCE(s.is_submitted, 0) = 1
      OR COALESCE(s.submission_status, '') IN ('Submitted', 'Reopened', 'Resubmitted')
      OR COALESCE(acs.status, '') IN ('Submitted', 'Reopened', 'Resubmitted')
    )`,
  ];

  if (department) {
    conditions.push("f.department = ?");
    params.push(department);
  }
  if (designation) {
    conditions.push("f.designation = ?");
    params.push(designation);
  }

  const [rows] = await db.query(
    `SELECT f.username, f.name, f.department, f.designation
     FROM faculty f
     LEFT JOIN appraisal_cycle_status acs
       ON acs.username = f.username AND acs.appraisal_cycle = ?
     LEFT JOIN submissions s
       ON s.id = (
         SELECT s2.id
         FROM submissions s2
         WHERE s2.username = f.username
           AND COALESCE(NULLIF(s2.appraisal_cycle, ''), ?) = ?
         ORDER BY
           CASE
             WHEN s2.is_submitted = 1 OR s2.submission_status IN ('Submitted', 'Resubmitted') THEN 3
             WHEN s2.submission_status = 'Reopened' THEN 2
             ELSE 1
           END DESC,
           s2.id DESC
         LIMIT 1
       )
     WHERE ${conditions.join(" AND ")}
     ORDER BY f.name ASC, f.username ASC`,
    params
  );

  return rows.map((row) => ({
    username: row.username,
    staffName: row.name,
    department: row.department,
    designation: row.designation,
    status: "PENDING",
  }));
}

export async function exportFacultyReport(department) {
  const db = await getDbPool();
  const [rows] = await db.query(
    `SELECT f.username, f.name, f.department, f.designation,
            COALESCE(s.total_score, 0) AS total_score, COALESCE(s.max_score, 0) AS max_score, s.submitted_at,
            COALESCE(s.is_submitted, 0) AS is_submitted, COALESCE(s.is_verified, 0) AS is_verified
     FROM faculty f
     LEFT JOIN (SELECT * FROM submissions WHERE is_submitted = 1) s ON f.username = s.username
     WHERE (? IS NULL OR f.department = ?)
     ORDER BY f.department ASC, f.name ASC`,
    [department || null, department || null]
  );
  return rows;
}

