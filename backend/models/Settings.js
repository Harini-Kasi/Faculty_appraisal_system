import ExcelJS from "exceljs";
import { getDbPool } from "../config/db.js";
import { DEFAULT_APPRAISAL_CYCLE } from "./SelfAppraisal.js";

export const WEIGHTAGE_COMPONENTS = [
  { key: "selfAppraisal", col: "self_appraisal", label: "Self-Appraisal" },
  { key: "reviewBasedAppraisal", col: "review_based_appraisal", label: "Review Based Appraisal" },
  { key: "studentFeedback", col: "student_feedback", label: "Student Feedback" },
  { key: "hodTutorship", col: "hod_tutorship", label: "HOD – Tutorship" },
  { key: "hodDepartmentalActivity", col: "hod_departmental_activity", label: "HOD – Departmental Activity" },
  { key: "principalEvaluation", col: "principal_evaluation", label: "Principal Evaluation" },
];

const REFERENCE_DEFAULTS_BY_DESIGNATION = {
  AP1: {
    applicable: ["selfAppraisal", "reviewBasedAppraisal", "studentFeedback", "hodTutorship", "hodDepartmentalActivity"],
    weights: {
      selfAppraisal: 40,
      reviewBasedAppraisal: 35,
      studentFeedback: 10,
      hodTutorship: 10,
      hodDepartmentalActivity: 5,
    },
  },
  AP2: {
    applicable: ["selfAppraisal", "reviewBasedAppraisal", "studentFeedback", "hodTutorship", "hodDepartmentalActivity"],
    weights: {
      selfAppraisal: 40,
      reviewBasedAppraisal: 35,
      studentFeedback: 10,
      hodTutorship: 10,
      hodDepartmentalActivity: 5,
    },
  },
  AP3: {
    applicable: ["selfAppraisal", "reviewBasedAppraisal", "studentFeedback", "hodTutorship", "hodDepartmentalActivity"],
    weights: {
      selfAppraisal: 60,
      reviewBasedAppraisal: 15,
      studentFeedback: 10,
      hodTutorship: 10,
      hodDepartmentalActivity: 5,
    },
  },
  APSG: {
    applicable: ["selfAppraisal", "reviewBasedAppraisal", "studentFeedback", "hodTutorship", "hodDepartmentalActivity"],
    weights: {
      selfAppraisal: 60,
      reviewBasedAppraisal: 15,
      studentFeedback: 10,
      hodTutorship: 10,
      hodDepartmentalActivity: 5,
    },
  },
  "Associate Professor": {
    applicable: ["selfAppraisal", "hodDepartmentalActivity", "principalEvaluation"],
    weights: {
      selfAppraisal: 85,
      hodDepartmentalActivity: 10,
      principalEvaluation: 5,
    },
  },
  Professor: {
    applicable: ["selfAppraisal", "hodDepartmentalActivity", "principalEvaluation"],
    weights: {
      selfAppraisal: 85,
      hodDepartmentalActivity: 10,
      principalEvaluation: 5,
    },
  },
};

const SH_APPLICABLE_COMPONENTS = [
  "selfAppraisal",
  "reviewBasedAppraisal",
  "studentFeedback",
  "hodTutorship",
  "hodDepartmentalActivity",
];

let settingsTablesReady = false;
let settingsTablesPromise = null;

export async function ensureSettingsTables(dbInput = null) {
  if (settingsTablesReady) return;
  if (settingsTablesPromise) return settingsTablesPromise;

  settingsTablesPromise = (async () => {
    const db = dbInput || (await getDbPool());
    await db.query(`
      CREATE TABLE IF NOT EXISTS student_feedback_uploads (
        id INT AUTO_INCREMENT PRIMARY KEY,
        appraisal_cycle VARCHAR(32) NOT NULL DEFAULT '2025-26',
        filename VARCHAR(255) NOT NULL,
        uploaded_by VARCHAR(50) NOT NULL,
        uploaded_by_role VARCHAR(32) NOT NULL DEFAULT 'admin',
        uploaded_at VARCHAR(100) NOT NULL,
        total_rows INT NOT NULL DEFAULT 0,
        inserted_count INT NOT NULL DEFAULT 0,
        updated_count INT NOT NULL DEFAULT 0,
        replace_existing TINYINT(1) NOT NULL DEFAULT 0,
        notes TEXT,
        INDEX idx_fb_upload_cycle (appraisal_cycle, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
    `);
    await db.query(`
      CREATE TABLE IF NOT EXISTS student_feedback_scores (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) COLLATE utf8mb4_general_ci NOT NULL,
        appraisal_cycle VARCHAR(32) NOT NULL DEFAULT '2025-26',
        upload_id INT NULL,
        staff_code_input VARCHAR(50) NOT NULL DEFAULT '',
        staff_name VARCHAR(150) NOT NULL DEFAULT '',
        department VARCHAR(50) NOT NULL DEFAULT '',
        designation VARCHAR(50) NOT NULL DEFAULT '',
        raw_fb_score DECIMAL(6,2) NOT NULL,
        max_raw_fb_score DECIMAL(6,2) NOT NULL DEFAULT 5.00,
        converted_score INT NOT NULL,
        max_converted_score INT NOT NULL DEFAULT 10,
        uploaded_by VARCHAR(50) NOT NULL,
        uploaded_at VARCHAR(100) NOT NULL,
        updated_at VARCHAR(100) NOT NULL,
        UNIQUE KEY uniq_fb_user_cycle (username, appraisal_cycle),
        INDEX idx_fb_dept_desig (department, designation),
        FOREIGN KEY (username) REFERENCES faculty(username) ON DELETE CASCADE,
        FOREIGN KEY (upload_id) REFERENCES student_feedback_uploads(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
    `);
    await db.query(`
      CREATE TABLE IF NOT EXISTS designation_weightage_configs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        designation VARCHAR(50) NOT NULL,
        appraisal_cycle VARCHAR(32) NOT NULL DEFAULT '2025-26',
        self_appraisal DECIMAL(6,2) NULL,
        review_based_appraisal DECIMAL(6,2) NULL,
        student_feedback DECIMAL(6,2) NULL,
        hod_tutorship DECIMAL(6,2) NULL,
        hod_departmental_activity DECIMAL(6,2) NULL,
        principal_evaluation DECIMAL(6,2) NULL,
        total_weightage DECIMAL(6,2) NOT NULL DEFAULT 0.00,
        status VARCHAR(32) NOT NULL DEFAULT 'NOT_CONFIGURED',
        is_active TINYINT(1) NOT NULL DEFAULT 0,
        has_reference_defaults TINYINT(1) NOT NULL DEFAULT 0,
        updated_by VARCHAR(50) DEFAULT '',
        updated_at VARCHAR(100) DEFAULT '',
        created_at VARCHAR(100) NOT NULL,
        UNIQUE KEY uniq_desig_weight_cycle (designation, appraisal_cycle)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
    `);
    await db.query(`
      CREATE TABLE IF NOT EXISTS designation_weightage_history (
        id INT AUTO_INCREMENT PRIMARY KEY,
        config_id INT NULL,
        designation VARCHAR(50) NOT NULL,
        appraisal_cycle VARCHAR(32) NOT NULL DEFAULT '2025-26',
        action VARCHAR(32) NOT NULL DEFAULT 'CONFIRMED',
        previous_weights_json LONGTEXT,
        new_weights_json LONGTEXT NOT NULL,
        total_weightage DECIMAL(6,2) NOT NULL,
        changed_by VARCHAR(50) NOT NULL,
        changed_by_role VARCHAR(32) NOT NULL DEFAULT 'admin',
        changed_at VARCHAR(100) NOT NULL,
        INDEX idx_weight_hist_desig_cycle (designation, appraisal_cycle, id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
    `);
    settingsTablesReady = true;
  })().catch((err) => {
    settingsTablesPromise = null;
    throw err;
  });

  return settingsTablesPromise;
}

function normalizeStaffCode(raw) {
  return String(raw ?? "").trim().toUpperCase();
}

export function calculateConvertedFbScore(rawFb) {
  return Math.round(Number(rawFb) * 2 + 1e-9);
}

function extractCellScalar(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part?.text || "").join("").trim();
    }
    if (value.text !== undefined) return String(value.text).trim();
    if (value.formula !== undefined) {
      // Never depend on Excel formula evaluation for calculated scores
      return value.result !== undefined && value.result !== null ? value.result : "";
    }
    if (value.result !== undefined) return value.result;
    return "";
  }
  return value;
}

function normalizeHeaderName(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[_\-]+/g, " ")
    .replace(/\s+/g, " ");
}

function detectFeedbackHeaderRow(worksheet) {
  const maxScan = Math.min(worksheet.rowCount || 0, 10);
  for (let r = 1; r <= maxScan; r++) {
    const row = worksheet.getRow(r);
    let staffCodeCol = null;
    let staffNameCol = null;
    let fbCol = null;

    row.eachCell({ includeEmpty: false }, (cell, colNum) => {
      const h = normalizeHeaderName(extractCellScalar(cell.value));
      if (!staffCodeCol && (h === "staff code" || h === "staff id" || h === "emp code" || h === "faculty code" || h === "faculty id" || h === "username")) {
        staffCodeCol = colNum;
      } else if (!staffNameCol && (h === "staff name" || h === "faculty name" || h === "name")) {
        staffNameCol = colNum;
      } else if (
        !fbCol &&
        (h === "fb" || h === "fb score" || h === "feedback" || h === "student feedback" || h === "fb (out of 5)" || h === "fb out of 5")
      ) {
        fbCol = colNum;
      }
    });

    if (staffCodeCol && fbCol) {
      return { headerRowNumber: r, staffCodeCol, staffNameCol, fbCol };
    }
  }
  return null;
}

export async function buildStudentFeedbackTemplateBuffer() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("FB");
  sheet.columns = [
    { header: "Staff Code", key: "staffCode", width: 18 },
    { header: "Staff Name", key: "staffName", width: 30 },
    { header: "FB", key: "fb", width: 16 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };

  // Include one clear guidance comment note in a second sheet so the FB template remains clean
  const guide = workbook.addWorksheet("Instructions");
  guide.columns = [
    { header: "Column", key: "col", width: 22 },
    { header: "Description", key: "desc", width: 65 },
  ];
  guide.getRow(1).font = { bold: true };
  guide.addRow({ col: "Staff Code", desc: "Exact faculty Staff ID / Username (e.g., CSET031). Matching uses Staff Code." });
  guide.addRow({ col: "Staff Name", desc: "Faculty full name (for reference)." });
  guide.addRow({ col: "FB", desc: "Student feedback score between 0 and 5. Converted score out of 10 is calculated on the server as ROUND(FB * 2, 0)." });

  return await workbook.xlsx.writeBuffer();
}

export async function parseAndValidateFeedbackExcel(fileBuffer, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  if (!fileBuffer || fileBuffer.length === 0) {
    const err = new Error("Uploaded Excel file is empty.");
    err.status = 400;
    throw err;
  }

  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(fileBuffer);
  } catch {
    const err = new Error("Invalid Excel (.xlsx) file. Please upload a valid .xlsx workbook.");
    err.status = 400;
    throw err;
  }

  if (!workbook.worksheets || workbook.worksheets.length === 0) {
    const err = new Error("The uploaded workbook does not contain any worksheets.");
    err.status = 400;
    throw err;
  }

  const worksheet =
    workbook.worksheets.find((ws) => String(ws.name || "").trim().toUpperCase() === "FB") ||
    workbook.worksheets[0];

  const headerInfo = detectFeedbackHeaderRow(worksheet);
  if (!headerInfo) {
    const err = new Error(
      "Could not find required columns ('Staff Code' and 'FB') in the worksheet. Download and use the official template."
    );
    err.status = 400;
    throw err;
  }

  const db = await getDbPool();
  await ensureSettingsTables(db);

  const [facultyRows] = await db.query(
    "SELECT username, name, department, designation, role FROM faculty"
  );
  const facultyByCode = new Map();
  for (const fac of facultyRows) {
    const norm = normalizeStaffCode(fac.username);
    if (norm) {
      facultyByCode.set(norm, fac);
    }
  }

  const [existingRows] = await db.query(
    "SELECT username, raw_fb_score, converted_score, uploaded_at, uploaded_by FROM student_feedback_scores WHERE appraisal_cycle = ?",
    [cycle]
  );
  const existingByCode = new Map();
  for (const row of existingRows) {
    existingByCode.set(normalizeStaffCode(row.username), row);
  }

  const { headerRowNumber, staffCodeCol, staffNameCol, fbCol } = headerInfo;
  const totalRows = worksheet.rowCount || 0;
  const previewRows = [];
  const seenCodesInFile = new Map();

  for (let r = headerRowNumber + 1; r <= totalRows; r++) {
    const row = worksheet.getRow(r);
    const rawCodeVal = extractCellScalar(row.getCell(staffCodeCol).value);
    const rawNameVal = staffNameCol ? extractCellScalar(row.getCell(staffNameCol).value) : "";
    const fbCell = row.getCell(fbCol);
    const fbCellRaw =
      fbCell.value && typeof fbCell.value === "object" && fbCell.value.formula !== undefined
        ? null
        : extractCellScalar(fbCell.value);

    const rawCodeStr = String(rawCodeVal ?? "").trim();
    const rawNameStr = String(rawNameVal ?? "").trim();
    const rawFbStr = fbCellRaw === null || fbCellRaw === undefined ? "" : String(fbCellRaw).trim();

    // Skip completely blank trailing rows
    if (!rawCodeStr && !rawNameStr && rawFbStr === "" && !(fbCell.value && typeof fbCell.value === "object" && fbCell.value.formula !== undefined)) {
      continue;
    }

    const normalizedCode = normalizeStaffCode(rawCodeStr);
    const errors = [];

    if (!normalizedCode || !/^[A-Z0-9._-]+$/i.test(normalizedCode)) {
      errors.push("Missing or invalid Staff Code.");
    } else if (seenCodesInFile.has(normalizedCode)) {
      errors.push(`Duplicate Staff Code in file (already listed at row ${seenCodesInFile.get(normalizedCode)}).`);
    } else {
      seenCodesInFile.set(normalizedCode, r);
    }

    let matchedFaculty = null;
    if (normalizedCode) {
      matchedFaculty = facultyByCode.get(normalizedCode) || null;
      if (!matchedFaculty) {
        errors.push(`Unknown faculty member for Staff Code '${normalizedCode}'.`);
      } else {
        const facRole = String(matchedFaculty.role || "").trim().toLowerCase();
        const facDesig = String(matchedFaculty.designation || "").trim().toLowerCase();
        if (
          matchedFaculty.username === "admin" ||
          !["faculty", "hod"].includes(facRole) ||
          ["admin", "principal", "dean", ""].includes(facDesig)
        ) {
          errors.push(`Account '${normalizedCode}' (${matchedFaculty.role}) is not eligible for faculty student feedback.`);
        }
      }
    }

    let parsedFb = null;
    if (fbCell.value && typeof fbCell.value === "object" && fbCell.value.formula !== undefined) {
      errors.push("Formula cells are not accepted in FB column; provide direct numeric feedback scores (0–5).");
    } else if (rawFbStr === "") {
      errors.push("Missing feedback score (must be a number from 0 to 5).");
    } else {
      const n = Number(rawFbStr);
      if (!Number.isFinite(n)) {
        errors.push(`Non-numeric feedback score '${rawFbStr}'.`);
      } else if (n < 0 || n > 5) {
        errors.push(`Feedback score ${n} is outside valid range (0–5).`);
      } else {
        parsedFb = Math.round(n * 100) / 100;
      }
    }

    const convertedScore = parsedFb !== null ? calculateConvertedFbScore(parsedFb) : null;
    const existingRecord = normalizedCode ? existingByCode.get(normalizedCode) || null : null;

    previewRows.push({
      rowNumber: r,
      staffCodeInput: rawCodeStr,
      normalizedCode,
      uploadedStaffName: rawNameStr,
      username: matchedFaculty ? matchedFaculty.username : normalizedCode,
      staffName: matchedFaculty ? matchedFaculty.name : rawNameStr || "Unknown",
      department: matchedFaculty ? matchedFaculty.department : "",
      designation: matchedFaculty ? matchedFaculty.designation : "",
      rawFbScore: parsedFb,
      convertedScore,
      maxConvertedScore: 10,
      alreadyExistsInCycle: Boolean(existingRecord),
      existingRawFbScore: existingRecord ? Number(existingRecord.raw_fb_score) : null,
      existingConvertedScore: existingRecord ? Number(existingRecord.converted_score) : null,
      isValid: errors.length === 0,
      errors,
    });
  }

  if (previewRows.length === 0) {
    const err = new Error("No faculty feedback data rows were found in the uploaded file.");
    err.status = 400;
    throw err;
  }

  const validRows = previewRows.filter((row) => row.isValid);
  const invalidRows = previewRows.filter((row) => !row.isValid);
  const duplicateInFileCount = previewRows.filter((row) =>
    row.errors.some((e) => e.startsWith("Duplicate Staff Code"))
  ).length;
  const existingConflicts = validRows.filter((row) => row.alreadyExistsInCycle);

  return {
    appraisalCycle: cycle,
    worksheetName: worksheet.name,
    totalRows: previewRows.length,
    validCount: validRows.length,
    errorCount: invalidRows.length,
    duplicateInFileCount,
    existingConflictCount: existingConflicts.length,
    rows: previewRows,
  };
}

export async function importStudentFeedbackUpload({
  fileBuffer,
  filename,
  actorUsername,
  actorRole = "admin",
  appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
  replaceExisting = false,
}) {
  if (actorRole !== "admin") {
    const err = new Error("Not authorized for this action.");
    err.status = 403;
    throw err;
  }

  const preview = await parseAndValidateFeedbackExcel(fileBuffer, appraisalCycle);
  if (preview.errorCount > 0) {
    const err = new Error(
      `Import aborted: ${preview.errorCount} row(s) contain validation errors. Fix the errors before importing.`
    );
    err.status = 400;
    err.validationErrors = preview.rows.filter((r) => !r.isValid);
    throw err;
  }

  if (preview.existingConflictCount > 0 && !replaceExisting) {
    const err = new Error(
      `${preview.existingConflictCount} faculty member(s) already have student feedback scores in cycle ${preview.appraisalCycle}. Confirm replacement before importing.`
    );
    err.status = 409;
    err.requiresConfirmation = true;
    err.existingConflictCount = preview.existingConflictCount;
    throw err;
  }

  const db = await getDbPool();
  await ensureSettingsTables(db);
  const conn = await db.getConnection();
  const now = new Date().toISOString();

  try {
    await conn.beginTransaction();

    const [uploadRes] = await conn.query(
      `INSERT INTO student_feedback_uploads
         (appraisal_cycle, filename, uploaded_by, uploaded_by_role, uploaded_at, total_rows, replace_existing, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        preview.appraisalCycle,
        String(filename || "student_feedback.xlsx").slice(0, 255),
        actorUsername,
        actorRole,
        now,
        preview.validCount,
        replaceExisting ? 1 : 0,
        preview.existingConflictCount > 0 ? `Replaced ${preview.existingConflictCount} existing record(s)` : "Fresh import",
      ]
    );
    const uploadId = uploadRes.insertId;

    let insertedCount = 0;
    let updatedCount = 0;

    for (const row of preview.rows) {
      const [existingRows] = await conn.query(
        "SELECT id FROM student_feedback_scores WHERE username = ? AND appraisal_cycle = ? FOR UPDATE",
        [row.username, preview.appraisalCycle]
      );

      if (existingRows.length > 0) {
        if (!replaceExisting) {
          const err = new Error(
            `Duplicate feedback record exists for ${row.username} in cycle ${preview.appraisalCycle}. Confirmation is required to replace.`
          );
          err.status = 409;
          throw err;
        }
        await conn.query(
          `UPDATE student_feedback_scores SET
             upload_id = ?, staff_code_input = ?, staff_name = ?, department = ?, designation = ?,
             raw_fb_score = ?, max_raw_fb_score = 5.00, converted_score = ?, max_converted_score = 10,
             uploaded_by = ?, uploaded_at = ?, updated_at = ?
           WHERE id = ?`,
          [
            uploadId,
            row.normalizedCode,
            row.staffName,
            row.department,
            row.designation,
            row.rawFbScore,
            row.convertedScore,
            actorUsername,
            now,
            now,
            existingRows[0].id,
          ]
        );
        updatedCount += 1;
      } else {
        await conn.query(
          `INSERT INTO student_feedback_scores
             (username, appraisal_cycle, upload_id, staff_code_input, staff_name, department, designation,
              raw_fb_score, max_raw_fb_score, converted_score, max_converted_score,
              uploaded_by, uploaded_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 5.00, ?, 10, ?, ?, ?)`,
          [
            row.username,
            preview.appraisalCycle,
            uploadId,
            row.normalizedCode,
            row.staffName,
            row.department,
            row.designation,
            row.rawFbScore,
            row.convertedScore,
            actorUsername,
            now,
            now,
          ]
        );
        insertedCount += 1;
      }
    }

    await conn.query(
      "UPDATE student_feedback_uploads SET inserted_count = ?, updated_count = ? WHERE id = ?",
      [insertedCount, updatedCount, uploadId]
    );

    await conn.commit();

    return {
      ok: true,
      uploadId,
      appraisalCycle: preview.appraisalCycle,
      filename: String(filename || "student_feedback.xlsx"),
      totalImported: preview.validCount,
      insertedCount,
      updatedCount,
      uploadedAt: now,
      uploadedBy: actorUsername,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getStudentFeedbackRecords({
  department = "",
  designation = "",
  search = "",
  appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
} = {}) {
  const db = await getDbPool();
  await ensureSettingsTables(db);
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;

  const params = [cycle];
  const conditions = ["sf.appraisal_cycle = ?"];

  if (department) {
    conditions.push("COALESCE(NULLIF(f.department, ''), sf.department) = ?");
    params.push(department);
  }
  if (designation) {
    conditions.push("COALESCE(NULLIF(f.designation, ''), sf.designation) = ?");
    params.push(designation);
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    conditions.push(
      "(sf.username LIKE ? OR COALESCE(NULLIF(f.name, ''), sf.staff_name) LIKE ? OR COALESCE(NULLIF(f.department, ''), sf.department) LIKE ?)"
    );
    params.push(q, q, q);
  }

  const [rows] = await db.query(
    `SELECT
       sf.id,
       sf.username,
       COALESCE(NULLIF(f.name, ''), sf.staff_name) AS staffName,
       COALESCE(NULLIF(f.department, ''), sf.department) AS department,
       COALESCE(NULLIF(f.designation, ''), sf.designation) AS designation,
       sf.appraisal_cycle AS appraisalCycle,
       sf.raw_fb_score AS rawFbScore,
       sf.max_raw_fb_score AS maxRawFbScore,
       sf.converted_score AS convertedScore,
       sf.max_converted_score AS maxConvertedScore,
       sf.uploaded_by AS uploadedBy,
       sf.uploaded_at AS uploadedAt,
       sf.updated_at AS updatedAt,
       sf.upload_id AS uploadId
     FROM student_feedback_scores sf
     LEFT JOIN faculty f ON f.username = sf.username
     WHERE ${conditions.join(" AND ")}
     ORDER BY sf.updated_at DESC, sf.username ASC`,
    params
  );

  return rows.map((r) => ({
    ...r,
    rawFbScore: Number(r.rawFbScore),
    maxRawFbScore: Number(r.maxRawFbScore || 5),
    convertedScore: Number(r.convertedScore),
    maxConvertedScore: Number(r.maxConvertedScore || 10),
  }));
}

export async function getStudentFeedbackHistory(appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  await ensureSettingsTables(db);
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;

  const [rows] = await db.query(
    `SELECT id, appraisal_cycle AS appraisalCycle, filename, uploaded_by AS uploadedBy,
            uploaded_by_role AS uploadedByRole, uploaded_at AS uploadedAt,
            total_rows AS totalRows, inserted_count AS insertedCount,
            updated_count AS updatedCount, replace_existing AS replaceExisting, notes
     FROM student_feedback_uploads
     WHERE appraisal_cycle = ?
     ORDER BY id DESC`,
    [cycle]
  );

  return rows.map((r) => ({
    ...r,
    replaceExisting: Boolean(r.replaceExisting),
  }));
}

function getDesignationComponentSpec(designation) {
  const trimmed = String(designation || "").trim();
  const ref = REFERENCE_DEFAULTS_BY_DESIGNATION[trimmed] || null;
  if (ref) {
    return {
      designation: trimmed,
      hasReferenceDefaults: true,
      applicableComponents: [...ref.applicable],
      defaultWeights: { ...ref.weights },
    };
  }

  const isSh = /^SH\d+$/i.test(trimmed);
  return {
    designation: trimmed,
    hasReferenceDefaults: false,
    applicableComponents: isSh
      ? [...SH_APPLICABLE_COMPONENTS]
      : WEIGHTAGE_COMPONENTS.map((c) => c.key),
    defaultWeights: {},
  };
}

function formatConfigWeights(row, spec) {
  const weights = {};
  for (const comp of WEIGHTAGE_COMPONENTS) {
    if (!spec.applicableComponents.includes(comp.key)) {
      weights[comp.key] = null;
    } else if (row) {
      weights[comp.key] =
        row[comp.col] !== null && row[comp.col] !== undefined ? Number(row[comp.col]) : null;
    } else if (spec.hasReferenceDefaults) {
      weights[comp.key] = spec.defaultWeights[comp.key] ?? null;
    } else {
      weights[comp.key] = null;
    }
  }
  return weights;
}

export async function getWeightageConfigurations(appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  await ensureSettingsTables(db);
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;

  const [desigTableRows] = await db.query("SELECT desig_code, desig_name FROM designations ORDER BY id ASC");
  const [facDesigRows] = await db.query(
    `SELECT DISTINCT TRIM(designation) AS designation
     FROM faculty
     WHERE LOWER(TRIM(role)) = 'faculty'
       AND COALESCE(TRIM(designation), '') != ''
       AND LOWER(TRIM(designation)) NOT IN ('admin', 'principal', 'dean')
     ORDER BY designation ASC`
  );
  const [configRows] = await db.query(
    "SELECT * FROM designation_weightage_configs WHERE appraisal_cycle = ?",
    [cycle]
  );
  const [historyRows] = await db.query(
    `SELECT id, designation, appraisal_cycle AS appraisalCycle, action,
            previous_weights_json AS previousWeightsJson, new_weights_json AS newWeightsJson,
            total_weightage AS totalWeightage, changed_by AS changedBy, changed_at AS changedAt
     FROM designation_weightage_history
     WHERE appraisal_cycle = ?
     ORDER BY id DESC
     LIMIT 100`,
    [cycle]
  );

  const desigMap = new Map();
  for (const d of desigTableRows) {
    const code = String(d.desig_code || "").trim();
    if (!code || ["admin", "principal", "dean"].includes(code.toLowerCase())) continue;
    desigMap.set(code, d.desig_name || code);
  }
  for (const f of facDesigRows) {
    const code = String(f.designation || "").trim();
    if (code && !desigMap.has(code)) {
      desigMap.set(code, code);
    }
  }

  const configByDesig = new Map(configRows.map((c) => [String(c.designation).trim(), c]));

  const items = Array.from(desigMap.entries()).map(([code, label]) => {
    const spec = getDesignationComponentSpec(code);
    const saved = configByDesig.get(code) || null;
    const weights = formatConfigWeights(saved, spec);

    let totalWeightage = 0;
    if (saved) {
      totalWeightage = Number(saved.total_weightage || 0);
    } else if (spec.hasReferenceDefaults) {
      totalWeightage = spec.applicableComponents.reduce(
        (sum, key) => sum + Number(spec.defaultWeights[key] || 0),
        0
      );
    }

    const status = saved
      ? saved.status
      : spec.hasReferenceDefaults
      ? "PENDING_CONFIRMATION"
      : "NOT_CONFIGURED";

    return {
      designation: code,
      designationLabel: label,
      appraisalCycle: cycle,
      hasReferenceDefaults: spec.hasReferenceDefaults,
      applicableComponents: spec.applicableComponents,
      defaultWeights: spec.defaultWeights,
      weights,
      totalWeightage: Math.round(totalWeightage * 100) / 100,
      status,
      isActive: saved ? Boolean(saved.is_active) : false,
      updatedBy: saved?.updated_by || "",
      updatedAt: saved?.updated_at || "",
    };
  });

  return {
    appraisalCycle: cycle,
    components: WEIGHTAGE_COMPONENTS.map(({ key, label }) => ({ key, label })),
    configurations: items,
    history: historyRows.map((h) => ({
      ...h,
      totalWeightage: Number(h.totalWeightage),
      previousWeights: h.previousWeightsJson ? JSON.parse(h.previousWeightsJson) : null,
      newWeights: JSON.parse(h.newWeightsJson || "{}"),
    })),
  };
}

export async function saveWeightageConfiguration({
  designation,
  weights = {},
  actorUsername,
  actorRole = "admin",
  appraisalCycle = DEFAULT_APPRAISAL_CYCLE,
}) {
  if (actorRole !== "admin") {
    const err = new Error("Not authorized for this action.");
    err.status = 403;
    throw err;
  }

  const trimmedDesig = String(designation || "").trim();
  if (!trimmedDesig) {
    const err = new Error("Designation is required.");
    err.status = 400;
    throw err;
  }

  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const spec = getDesignationComponentSpec(trimmedDesig);
  const validatedWeights = {};
  let sum = 0;

  for (const comp of WEIGHTAGE_COMPONENTS) {
    if (!spec.applicableComponents.includes(comp.key)) {
      validatedWeights[comp.key] = null;
      continue;
    }
    const rawVal = weights[comp.key];
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === "") {
      const err = new Error(`Please provide a non-negative weightage for ${comp.label}.`);
      err.status = 400;
      throw err;
    }
    const numVal = Number(rawVal);
    if (!Number.isFinite(numVal) || numVal < 0) {
      const err = new Error(`${comp.label} weightage must be a non-negative number.`);
      err.status = 400;
      throw err;
    }
    const rounded = Math.round(numVal * 100) / 100;
    validatedWeights[comp.key] = rounded;
    sum += rounded;
  }

  const roundedTotal = Math.round(sum * 100) / 100;
  if (Math.abs(roundedTotal - 100) > 0.001) {
    const err = new Error(`Total weightage must equal 100. Current total is ${roundedTotal}.`);
    err.status = 400;
    throw err;
  }

  const db = await getDbPool();
  await ensureSettingsTables(db);
  const conn = await db.getConnection();
  const now = new Date().toISOString();

  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      "SELECT * FROM designation_weightage_configs WHERE designation = ? AND appraisal_cycle = ? FOR UPDATE",
      [trimmedDesig, cycle]
    );
    const existing = existingRows[0] || null;
    const previousWeights = existing
      ? formatConfigWeights(existing, spec)
      : null;

    let configId;
    if (existing) {
      configId = existing.id;
      await conn.query(
        `UPDATE designation_weightage_configs SET
           self_appraisal = ?, review_based_appraisal = ?, student_feedback = ?,
           hod_tutorship = ?, hod_departmental_activity = ?, principal_evaluation = ?,
           total_weightage = ?, status = 'CONFIRMED', is_active = 1,
           has_reference_defaults = ?, updated_by = ?, updated_at = ?
         WHERE id = ?`,
        [
          validatedWeights.selfAppraisal,
          validatedWeights.reviewBasedAppraisal,
          validatedWeights.studentFeedback,
          validatedWeights.hodTutorship,
          validatedWeights.hodDepartmentalActivity,
          validatedWeights.principalEvaluation,
          roundedTotal,
          spec.hasReferenceDefaults ? 1 : 0,
          actorUsername,
          now,
          configId,
        ]
      );
    } else {
      const [insRes] = await conn.query(
        `INSERT INTO designation_weightage_configs
           (designation, appraisal_cycle, self_appraisal, review_based_appraisal, student_feedback,
            hod_tutorship, hod_departmental_activity, principal_evaluation, total_weightage,
            status, is_active, has_reference_defaults, updated_by, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', 1, ?, ?, ?, ?)`,
        [
          trimmedDesig,
          cycle,
          validatedWeights.selfAppraisal,
          validatedWeights.reviewBasedAppraisal,
          validatedWeights.studentFeedback,
          validatedWeights.hodTutorship,
          validatedWeights.hodDepartmentalActivity,
          validatedWeights.principalEvaluation,
          roundedTotal,
          spec.hasReferenceDefaults ? 1 : 0,
          actorUsername,
          now,
          now,
        ]
      );
      configId = insRes.insertId;
    }

    await conn.query(
      `INSERT INTO designation_weightage_history
         (config_id, designation, appraisal_cycle, action, previous_weights_json,
          new_weights_json, total_weightage, changed_by, changed_by_role, changed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        configId,
        trimmedDesig,
        cycle,
        existing ? "UPDATED" : "CONFIRMED",
        previousWeights ? JSON.stringify(previousWeights) : null,
        JSON.stringify(validatedWeights),
        roundedTotal,
        actorUsername,
        actorRole,
        now,
      ]
    );

    await conn.commit();

    return {
      ok: true,
      id: configId,
      designation: trimmedDesig,
      appraisalCycle: cycle,
      weights: validatedWeights,
      totalWeightage: roundedTotal,
      status: "CONFIRMED",
      isActive: true,
      updatedBy: actorUsername,
      updatedAt: now,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getWeightageHistory(designation, appraisalCycle = DEFAULT_APPRAISAL_CYCLE) {
  const db = await getDbPool();
  await ensureSettingsTables(db);
  const cycle = String(appraisalCycle || DEFAULT_APPRAISAL_CYCLE).trim() || DEFAULT_APPRAISAL_CYCLE;
  const params = [cycle];
  let desigClause = "";
  if (designation) {
    desigClause = "AND designation = ?";
    params.push(String(designation).trim());
  }

  const [rows] = await db.query(
    `SELECT id, designation, appraisal_cycle AS appraisalCycle, action,
            previous_weights_json AS previousWeightsJson, new_weights_json AS newWeightsJson,
            total_weightage AS totalWeightage, changed_by AS changedBy, changed_at AS changedAt
     FROM designation_weightage_history
     WHERE appraisal_cycle = ? ${desigClause}
     ORDER BY id DESC`,
    params
  );

  return rows.map((r) => ({
    ...r,
    totalWeightage: Number(r.totalWeightage),
    previousWeights: r.previousWeightsJson ? JSON.parse(r.previousWeightsJson) : null,
    newWeights: JSON.parse(r.newWeightsJson || "{}"),
  }));
}
