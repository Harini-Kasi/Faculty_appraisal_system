import * as SelfAppraisalModel from "../models/SelfAppraisal.js";
import * as DepartmentModel from "../models/Department.js";
import { calculateDepartmentAppraisalTotals } from "../services/appraisalService.js";
import {
  DEFAULT_APPRAISAL_CYCLE,
  resolveFacultyTutorshipForCycle,
  getHodQuestionsByCategory,
  getStoredEvaluationSnapshot,
  validateAndScoreHodEvaluation,
} from "../services/hodTemplateService.js";
import { getDbPool } from "../config/db.js";

/**
 * Get available appraisal cycles for HOD evaluations.
 */
export async function getAvailableCycles(req, res) {
  try {
    const db = await getDbPool();
    const [subCycles] = await db.query("SELECT DISTINCT appraisal_cycle AS c FROM submissions WHERE appraisal_cycle IS NOT NULL AND appraisal_cycle != ''");
    const [acsCycles] = await db.query("SELECT DISTINCT appraisal_cycle AS c FROM appraisal_cycle_status WHERE appraisal_cycle IS NOT NULL AND appraisal_cycle != ''");
    const [hodCycles] = await db.query("SELECT DISTINCT appraisal_cycle AS c FROM hod_evaluations WHERE appraisal_cycle IS NOT NULL AND appraisal_cycle != ''");
    const set = new Set([DEFAULT_APPRAISAL_CYCLE]);
    [...subCycles, ...acsCycles, ...hodCycles].forEach((r) => {
      if (r.c) set.add(String(r.c).trim());
    });
    const rawCycles = Array.from(set).filter(Boolean);
    const nonLegacy = rawCycles
      .filter((c) => c !== "LEGACY" && c !== DEFAULT_APPRAISAL_CYCLE)
      .sort()
      .reverse();
    const cycles = [DEFAULT_APPRAISAL_CYCLE, ...nonLegacy];
    if (rawCycles.includes("LEGACY")) cycles.push("LEGACY");
    res.json({ defaultCycle: DEFAULT_APPRAISAL_CYCLE, cycles });
  } catch (err) {
    res.status(500).json({ error: "Error fetching appraisal cycles." });
  }
}

/**
 * Get HOD faculty list for the authenticated HOD's department and cycle.
 */
export async function getHodFacultyList(req, res) {
  try {
    const sessionDept = await getAuthenticatedHodDept(req);
    if (req.session.role === "hod" && !sessionDept) {
      return res.status(403).json({ error: "Not authorized for this action." });
    }
    const cycle = String(req.query.cycle || req.query.appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
    const rows = await SelfAppraisalModel.getHodFacultyList(
      req.session.role === "hod" ? sessionDept : (req.query.department || sessionDept),
      req.session.username,
      req.session.role,
      cycle
    );
    res.json(rows);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Error fetching HOD faculty list." });
  }
}

/**
 * Get dynamic tutorship-based HOD Questions & Options for a target faculty & cycle.
 * Enforces HOD department authorization and preserves historical snapshots cleanly.
 */
export async function getHodQuestionsForFaculty(req, res) {
  const { username } = req.params;
  const appraisalCycle =
    String(req.query.cycle || req.query.appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() ||
    DEFAULT_APPRAISAL_CYCLE;

  try {
    const db = await getDbPool();

    // 1. Fetch target faculty info
    const [faculties] = await db.query(
      "SELECT username, name, department, designation, role FROM faculty WHERE username = ?",
      [username]
    );
    if (faculties.length === 0) {
      return res.status(404).json({ error: "Faculty member not found." });
    }
    const faculty = faculties[0];

    // 2. Enforce HOD Department Security
    if (req.session.role === "hod") {
      const hodDept = await getAuthenticatedHodDept(req);
      if (!hodDept || hodDept !== faculty.department) {
        return res.status(403).json({
          error: `Forbidden: HOD of ${hodDept || "unknown"} cannot evaluate faculty from ${faculty.department}.`,
        });
      }
    }

    // 3. Check existing evaluation strictly for this (username, appraisalCycle)
    const existingEval = await SelfAppraisalModel.getHodEvaluation(username, appraisalCycle);

    // 4. Only treat historical aggregate snapshots as read-only legacy views when viewing the LEGACY cycle
    if (appraisalCycle === "LEGACY" || (existingEval && Number(existingEval.is_legacy_snapshot) === 1)) {
      if (!existingEval) {
        return res.json({
          appraisalCycle,
          templateCode: "LEGACY_EVAL1",
          questionSetVersion: "LEGACY_EVAL1",
          isLegacySnapshot: true,
          scoringEnabled: false,
          weightagePending: false,
          tutorshipMissing: false,
          sectionTitle: "Legacy HOD Evaluation Record",
          referenceInstruction: "",
          faculty: {
            username: faculty.username,
            name: faculty.name,
            department: faculty.department,
            designation: faculty.designation,
          },
          questions: [],
          maxPossibleScore: 100,
          savedEvaluation: null,
        });
      }
      return res.json({
        appraisalCycle,
        templateCode: existingEval.template_code || "LEGACY_EVAL1",
        questionSetVersion: existingEval.question_set_version || "LEGACY_EVAL1",
        isLegacySnapshot: true,
        scoringEnabled: false,
        weightagePending: false,
        tutorshipMissing: false,
        sectionTitle: "Legacy HOD Evaluation Record",
        referenceInstruction: "",
        faculty: {
          username: faculty.username,
          name: faculty.name,
          department: faculty.department,
          designation: faculty.designation,
        },
        questions: [],
        maxPossibleScore: Number(existingEval.max_score || 100),
        savedEvaluation: {
          id: existingEval.id,
          evaluatorUsername: existingEval.evaluator_username,
          appraisalCycle,
          templateCode: existingEval.template_code,
          questionSetVersion: existingEval.question_set_version || "LEGACY_EVAL1",
          isLegacySnapshot: true,
          hpe: Number(existingEval.hpe || 0),
          maxScore: Number(existingEval.max_score || 100),
          percentage: Number(existingEval.percentage || 0),
          remarks: existingEval.remarks || "",
          isSubmitted: true,
          submittedAt: existingEval.submitted_at,
          needsReview: Boolean(existingEval.needs_review),
          reviewFlagReason: existingEval.review_flag_reason || "",
          answers: [],
        },
      });
    }

    // 5. If a structured snapshot exists & is finalized (and does not need review), return its preserved historical questions & responses
    const storedSnapshot = existingEval ? await getStoredEvaluationSnapshot(existingEval) : null;
    if (existingEval && storedSnapshot && Number(existingEval.is_submitted) === 1 && Number(existingEval.needs_review) === 0) {
      return res.json({
        appraisalCycle,
        templateCode: existingEval.template_code || storedSnapshot.tutorshipCategory,
        questionSetVersion: storedSnapshot.questionSetVersion,
        isLegacySnapshot: false,
        scoringEnabled: true,
        weightagePending: false,
        tutorshipMissing: false,
        tutorshipStatus: "VALID",
        tutorshipCategory: storedSnapshot.tutorshipCategory,
        tutorshipLabel: storedSnapshot.tutorshipLabel,
        sectionTitle:
          storedSnapshot.tutorshipCategory === "NON_TUTOR"
            ? "HOD Evaluation"
            : "Transforming students’ potential as a Tutor",
        referenceInstruction:
          storedSnapshot.tutorshipCategory === "NON_TUTOR"
            ? ""
            : "During the starting of every academic year tutors will be allotted with targets for every criterion according to the students strength, and at the end of every year it is evaluated by the HOD. Allotting targets and awarding marks for the attained targets should get approved from the Principal.",
        faculty: {
          username: faculty.username,
          name: faculty.name,
          department: faculty.department,
          designation: faculty.designation,
          tutorship: existingEval.tutorship_raw || storedSnapshot.tutorshipLabel,
        },
        questions: storedSnapshot.questions,
        maxPossibleScore: Number(existingEval.max_score || storedSnapshot.maxPossibleScore),
        savedEvaluation: {
          id: existingEval.id,
          evaluatorUsername: existingEval.evaluator_username,
          appraisalCycle,
          templateCode: existingEval.template_code,
          tutorshipCategory: storedSnapshot.tutorshipCategory,
          questionSetVersion: storedSnapshot.questionSetVersion,
          hpe: Number(existingEval.hpe || 0),
          maxScore: Number(existingEval.max_score || storedSnapshot.maxPossibleScore),
          percentage: Number(existingEval.percentage || 0),
          remarks: existingEval.remarks || "",
          isSubmitted: Boolean(existingEval.is_submitted),
          submittedAt: existingEval.submitted_at,
          needsReview: Boolean(existingEval.needs_review),
          reviewFlagReason: existingEval.review_flag_reason || "",
          answers: storedSnapshot.savedAnswers,
        },
      });
    }

    // 6. Otherwise resolve authoritative tutorship strictly for this cycle & load DB question bank
    const tutInfo = await resolveFacultyTutorshipForCycle(username, appraisalCycle);
    if (!tutInfo.isValid || !tutInfo.category) {
      return res.json({
        appraisalCycle,
        templateCode: "UNKNOWN",
        questionSetVersion: "HOD_TUTOR_V2",
        isLegacySnapshot: false,
        scoringEnabled: false,
        weightagePending: false,
        tutorshipMissing: true,
        tutorshipStatus: tutInfo.status,
        tutorshipError: tutInfo.error,
        tutorshipCategory: null,
        tutorshipLabel: tutInfo.label,
        sectionTitle: "HOD Evaluation",
        referenceInstruction: "",
        faculty: {
          username: faculty.username,
          name: faculty.name,
          department: faculty.department,
          designation: faculty.designation,
          tutorship: tutInfo.rawValue,
        },
        questions: [],
        maxPossibleScore: 0,
        savedEvaluation: null,
      });
    }

    const qSet = await getHodQuestionsByCategory(tutInfo.category, appraisalCycle);

    // Populate any draft / reviewable answers matching current question IDs (or stored snapshot)
    let savedAnswers = [];
    if (storedSnapshot && storedSnapshot.tutorshipCategory === tutInfo.category) {
      savedAnswers = storedSnapshot.savedAnswers;
    } else if (existingEval?.answers_json) {
      try {
        savedAnswers = JSON.parse(existingEval.answers_json);
      } catch {}
    }

    res.json({
      appraisalCycle,
      templateCode: tutInfo.category,
      questionSetVersion: qSet.questionSetVersion,
      isLegacySnapshot: false,
      scoringEnabled: qSet.scoringEnabled,
      weightagePending: qSet.weightagePending,
      pendingWeightageQuestions: qSet.pendingWeightageQuestions,
      pendingMessage: qSet.pendingMessage,
      verifiedBaseMaxScore: qSet.verifiedBaseMaxScore,
      tutorshipMissing: false,
      tutorshipStatus: tutInfo.status,
      tutorshipSource: tutInfo.source,
      tutorshipCategory: tutInfo.category,
      tutorshipLabel: qSet.tutorshipLabel,
      sectionTitle: qSet.sectionTitle,
      referenceInstruction: qSet.referenceInstruction,
      faculty: {
        username: faculty.username,
        name: faculty.name,
        department: faculty.department,
        designation: faculty.designation,
        tutorship: tutInfo.rawValue,
      },
      questions: qSet.questions,
      maxPossibleScore: qSet.maxPossibleScore,
      savedEvaluation: existingEval
        ? {
            id: existingEval.id,
            evaluatorUsername: existingEval.evaluator_username,
            appraisalCycle,
            templateCode: existingEval.template_code,
            tutorshipCategory: existingEval.tutorship_category || tutInfo.category,
            questionSetVersion: existingEval.question_set_version || qSet.questionSetVersion,
            hpe: Number(existingEval.hpe || 0),
            maxScore: Number(existingEval.max_score || qSet.maxPossibleScore || 0),
            percentage: Number(existingEval.percentage || 0),
            remarks: existingEval.remarks || "",
            isSubmitted: Boolean(existingEval.is_submitted),
            submittedAt: existingEval.submitted_at,
            needsReview: Boolean(existingEval.needs_review),
            reviewFlagReason: existingEval.review_flag_reason || "",
            answers: savedAnswers,
          }
        : null,
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Error fetching HOD evaluation questions." });
  }
}

/**
 * Save / Submit HOD Evaluation for individual faculty & cycle.
 * Strictly validates questions, options, weightages, and tutorship on backend.
 */
export async function saveHodEvaluation(req, res) {
  try {
    const {
      username,
      answers,
      remarks,
      isSubmitted,
      appraisalCycle: bodyCycle,
      cycle: queryOrBodyCycle,
      tutorshipCategory: submittedCategory,
      hpe: clientHpe,
      totalScore: clientTotalScore,
    } = req.body || {};
    if (!username) return res.status(400).json({ error: "Faculty username is required." });

    const appraisalCycle =
      String(bodyCycle || queryOrBodyCycle || req.query.cycle || DEFAULT_APPRAISAL_CYCLE).trim() ||
      DEFAULT_APPRAISAL_CYCLE;

    const db = await getDbPool();

    // 1. Fetch target faculty info
    const [faculties] = await db.query(
      "SELECT username, department, designation FROM faculty WHERE username = ?",
      [username]
    );
    if (faculties.length === 0) {
      return res.status(404).json({ error: "Faculty member not found." });
    }
    const faculty = faculties[0];

    // 2. Enforce HOD Department Security
    if (req.session.role === "hod") {
      const hodDept = await getAuthenticatedHodDept(req);
      if (!hodDept || hodDept !== faculty.department) {
        return res.status(403).json({
          error: `Forbidden: HOD of ${hodDept || "unknown"} cannot evaluate faculty from ${faculty.department}.`,
        });
      }
    }

    // 2b. Reject writes to LEGACY historical cycle or already-finalized evaluations
    if (appraisalCycle === "LEGACY") {
      return res.status(403).json({
        error: "Historical legacy HOD evaluations are preserved in read-only mode and cannot be modified.",
      });
    }
    const existingCycleEval = await SelfAppraisalModel.getHodEvaluation(username, appraisalCycle);
    if (existingCycleEval && Number(existingCycleEval.is_submitted) === 1 && Number(existingCycleEval.needs_review) === 0) {
      return res.status(403).json({
        error: "HOD evaluation for this appraisal cycle is already finalized and locked.",
      });
    }

    // 3. Resolve authoritative tutorship strictly for (username, appraisalCycle)
    const tutInfo = await resolveFacultyTutorshipForCycle(username, appraisalCycle);
    if (!tutInfo.isValid || !tutInfo.category) {
      return res.status(400).json({
        error:
          tutInfo.error ||
          `Cannot save evaluation: faculty tutorship is missing or unrecognized for cycle ${appraisalCycle}.`,
      });
    }

    // 4. Load DB question set for the resolved category and validate strictly
    const qSet = await getHodQuestionsByCategory(tutInfo.category, appraisalCycle);
    const {
      validatedResponses,
      rawScore,
      maxScore,
      percentage,
      tutorshipCategory,
      questionSetVersion,
    } = validateAndScoreHodEvaluation({
      questionSet: qSet,
      answers,
      submittedCategory,
      isSubmitted: Boolean(isSubmitted),
    });

    // Reject client-side total score manipulation if supplied
    const suppliedTotal =
      clientHpe !== undefined && clientHpe !== null
        ? Number(clientHpe)
        : clientTotalScore !== undefined && clientTotalScore !== null
        ? Number(clientTotalScore)
        : null;
    if (suppliedTotal !== null && Math.abs(suppliedTotal - rawScore) > 0.01) {
      return res.status(400).json({
        error: `Manipulated total score rejected: expected ${rawScore}, received ${suppliedTotal}.`,
      });
    }

    // 5. Persist transactionally with snapshot responses
    await SelfAppraisalModel.saveHodEvaluation(
      {
        username,
        appraisalCycle,
        tutorshipCategory,
        tutorshipRaw: tutInfo.rawValue,
        questionSetVersion,
        templateCode: tutorshipCategory,
        answersJson: JSON.stringify(validatedResponses),
        validatedResponses,
        hpe: rawScore,
        maxScore,
        percentage,
        remarks: remarks || "",
        isSubmitted: Boolean(isSubmitted),
      },
      req.session.username
    );

    res.json({
      ok: true,
      username,
      appraisalCycle,
      templateCode: tutorshipCategory,
      tutorshipCategory,
      questionSetVersion,
      hpeRawScore: rawScore,
      hpeMaxScore: maxScore,
      hpePercentage: percentage,
      isSubmitted: Boolean(isSubmitted),
      responses: validatedResponses,
    });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Error saving HOD evaluation." });
  }
}

/**
 * Get existing HOD evaluation for faculty username & cycle.
 */
export async function getHodEvaluation(req, res) {
  const { username } = req.params;
  const appraisalCycle =
    String(req.query.cycle || req.query.appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() ||
    DEFAULT_APPRAISAL_CYCLE;
  try {
    const result = await SelfAppraisalModel.getHodEvaluation(username, appraisalCycle);
    if (!result) return res.json(null);
    const snapshot = await getStoredEvaluationSnapshot(result);
    let answers = snapshot ? snapshot.savedAnswers : [];
    if (!answers.length && result.answers_json) {
      try {
        answers = JSON.parse(result.answers_json);
      } catch {}
    }
    res.json({
      ...result,
      appraisalCycle,
      is_submitted: Boolean(result.is_submitted),
      is_legacy_snapshot: Boolean(result.is_legacy_snapshot),
      answers,
    });
  } catch (err) {
    res.status(500).json({ error: "Error fetching HOD evaluation." });
  }
}

/**
 * Save Department Appraisal Draft. Enforces HOD department security.
 */
export async function saveDepartmentAppraisalDraft(req, res) {
  try {
    const result = await handleDepartmentAppraisal(req, true);
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Failed to save department appraisal draft." });
  }
}

/**
 * Submit Department Appraisal. Enforces HOD department security.
 */
export async function submitDepartmentAppraisal(req, res) {
  try {
    const result = await handleDepartmentAppraisal(req, false);
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Failed to submit department appraisal." });
  }
}

async function handleDepartmentAppraisal(req, isDraft) {
  const body = req.body || {};
  const { department, formData, specialSkills, facultyInfo } = body;
  if (!department) throw new Error("Department code is required.");

  // Enforce HOD Department Security
  if (req.session.role === "hod") {
    const hodDept = await getAuthenticatedHodDept(req);
    if (!hodDept || hodDept !== department) {
      const err = new Error(`Forbidden: HOD of ${hodDept || "unknown"} cannot modify Department Appraisal for ${department}.`);
      err.status = 403;
      throw err;
    }
  }

  const deptMaxScore = await DepartmentModel.getDepartmentMaxScore(department);
  const totals = calculateDepartmentAppraisalTotals(formData, deptMaxScore);

  return await DepartmentModel.upsertDepartmentAppraisal({
    username: req.session.username,
    department,
    facultyInfo: facultyInfo || { name: req.session.name, dept: department },
    formData,
    specialSkills,
    ...totals,
    deptMaxScore,
    isDraft,
  });
}

/**
 * Get Department Appraisal for a given department.
 * Enforces HOD department security.
 */
export async function getDepartmentAppraisal(req, res) {
  const { department } = req.params;
  try {
    if (req.session?.role === "hod") {
      const hodDept = await getAuthenticatedHodDept(req);
      if (!hodDept || hodDept !== department) {
        return res.status(403).json({
          error: `Forbidden: HOD of ${hodDept || "unknown"} cannot view Department Appraisal for ${department}.`,
        });
      }
    }

    const r = await DepartmentModel.findLatestDepartmentAppraisal(department);
    if (!r) return res.json(null);
    res.json({
      id: r.id,
      username: r.username,
      department: r.department,
      facultyInfo: JSON.parse(r.faculty_info || "{}"),
      formData: JSON.parse(r.form_data || "{}"),
      specialSkills: r.special_skills || "",
      sg1Total: r.sg1_total,
      sg2Total: r.sg2_total,
      sg3Total: r.sg3_total,
      sg4Total: r.sg4_total,
      sg5Total: r.sg5_total,
      sg6Total: r.sg6_total,
      totalScore: r.total_score,
      normalizedScore: r.normalized_score,
      departmentMaxScore: r.department_max_score,
      isDraft: Boolean(r.is_draft),
      isSubmitted: Boolean(r.is_submitted),
      submittedDate: r.submitted_date,
    });
  } catch (err) {
    res.status(500).json({ error: "Error fetching department appraisal." });
  }
}

/**
 * Summary Report for Department Appraisals.
 */
export async function getDepartmentAppraisalReport(req, res) {
  try {
    const rows = await DepartmentModel.getAllDepartmentAppraisals();
    const data = rows.map((r) => {
      const info = JSON.parse(r.faculty_info || "{}");
      return {
        id: r.id,
        username: r.username,
        department: r.department,
        facultyName: info.name || "N/A",
        designation: info.designation || "N/A",
        sg1Total: r.sg1_total,
        sg2Total: r.sg2_total,
        sg3Total: r.sg3_total,
        sg4Total: r.sg4_total,
        sg5Total: r.sg5_total,
        sg6Total: r.sg6_total,
        totalScore: r.total_score,
        normalizedScore: r.normalized_score,
        departmentMaxScore: r.department_max_score,
        status: r.is_submitted ? "Submitted" : "Draft",
        submittedDate: r.submitted_date,
      };
    });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ error: "Error fetching department appraisal summary report." });
  }
}

/**
 * Helper to retrieve HOD's authorized department from session/DB.
 */
async function getAuthenticatedHodDept(req) {
  if (req.session.department) return req.session.department;
  const db = await getDbPool();
  const [rows] = await db.query("SELECT department FROM faculty WHERE username = ?", [req.session.username]);
  return rows[0]?.department || null;
}

/**
 * Get Appraisal details for a department faculty member viewed by HOD.
 * Enforces HOD department security so HOD can view department faculty alone.
 */
export async function getHodFacultyAppraisal(req, res) {
  const { username } = req.params;
  try {
    const db = await getDbPool();

    // 1. Fetch target faculty info
    const [faculties] = await db.query(
      "SELECT username, name, department, designation, role, email, phone FROM faculty WHERE username = ?",
      [username]
    );
    if (faculties.length === 0) {
      return res.status(404).json({ error: "Faculty member not found." });
    }
    const faculty = faculties[0];

    // 2. Enforce HOD Department Security
    if (req.session.role === "hod") {
      const hodDept = await getAuthenticatedHodDept(req);
      if (!hodDept || hodDept !== faculty.department) {
        return res.status(403).json({
          error: `Forbidden: HOD of ${hodDept || "unknown"} cannot view appraisal for faculty from ${faculty.department}.`,
        });
      }
    }

    // 3. Fetch academic details, submission, and status
    const [academic] = await db.query("SELECT * FROM faculty_academic_details WHERE username = ?", [username]);
    const submission = await SelfAppraisalModel.getLatestSubmission(username);
    const statusInfo = await SelfAppraisalModel.getAppraisalStatus(username);

    res.json({
      faculty,
      academicDetails: academic[0] || null,
      submission: submission || null,
      appraisalStatus: statusInfo || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "Error fetching faculty appraisal." });
  }
}

