import * as SettingsModel from "../models/Settings.js";

function ensureAdmin(req, res) {
  if (req.session?.role !== "admin") {
    res.status(403).json({ error: "Not authorized for this action." });
    return false;
  }
  return true;
}

export async function downloadStudentFeedbackTemplate(req, res) {
  if (!ensureAdmin(req, res)) return;
  try {
    const buffer = await SettingsModel.buildStudentFeedbackTemplateBuffer();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Student_Feedback_Template.xlsx"'
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    res.status(500).json({ error: "Failed to generate student feedback template." });
  }
}

export async function previewStudentFeedbackUpload(req, res) {
  if (!ensureAdmin(req, res)) return;
  if (!req.file) {
    return res.status(400).json({ error: "Please select an Excel (.xlsx) file to upload." });
  }
  try {
    const preview = await SettingsModel.parseAndValidateFeedbackExcel(
      req.file.buffer,
      req.body?.appraisalCycle || req.query?.cycle
    );
    res.json({
      ...preview,
      filename: req.file.originalname,
    });
  } catch (err) {
    res.status(err.status || 400).json({
      error: err.message || "Failed to parse student feedback file.",
    });
  }
}

export async function importStudentFeedbackUpload(req, res) {
  if (!ensureAdmin(req, res)) return;
  if (!req.file) {
    return res.status(400).json({ error: "Please select an Excel (.xlsx) file to import." });
  }
  const replaceExisting =
    req.body?.replaceExisting === true ||
    String(req.body?.replaceExisting || "").toLowerCase() === "true";

  try {
    const result = await SettingsModel.importStudentFeedbackUpload({
      fileBuffer: req.file.buffer,
      filename: req.file.originalname,
      actorUsername: req.session.username,
      actorRole: req.session.role,
      appraisalCycle: req.body?.appraisalCycle || req.query?.cycle,
      replaceExisting,
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({
      error: err.message || "Failed to import student feedback.",
      requiresConfirmation: Boolean(err.requiresConfirmation),
      existingConflictCount: err.existingConflictCount || 0,
      validationErrors: err.validationErrors || undefined,
    });
  }
}

export async function getStudentFeedbackRecords(req, res) {
  if (!ensureAdmin(req, res)) return;
  try {
    const { department, designation, search, cycle } = req.query;
    const rows = await SettingsModel.getStudentFeedbackRecords({
      department,
      designation,
      search,
      appraisalCycle: cycle,
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to load uploaded student feedback records." });
  }
}

export async function getStudentFeedbackHistory(req, res) {
  if (!ensureAdmin(req, res)) return;
  try {
    const rows = await SettingsModel.getStudentFeedbackHistory(req.query?.cycle);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to load student feedback upload history." });
  }
}

export async function getWeightageConfigurations(req, res) {
  if (!ensureAdmin(req, res)) return;
  try {
    const data = await SettingsModel.getWeightageConfigurations(req.query?.cycle);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to load designation weightage configurations." });
  }
}

export async function saveWeightageConfiguration(req, res) {
  if (!ensureAdmin(req, res)) return;
  const designation = req.params.designation || req.body?.designation;
  const { weights, appraisalCycle } = req.body || {};
  try {
    const saved = await SettingsModel.saveWeightageConfiguration({
      designation,
      weights,
      actorUsername: req.session.username,
      actorRole: req.session.role,
      appraisalCycle,
    });
    res.json(saved);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Failed to save weightage configuration." });
  }
}

export async function getWeightageHistory(req, res) {
  if (!ensureAdmin(req, res)) return;
  try {
    const rows = await SettingsModel.getWeightageHistory(
      req.params.designation,
      req.query?.cycle
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to load weightage history." });
  }
}
