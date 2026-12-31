import React, { useState, useEffect, useRef } from "react";
import { UserCheck, Save, Send, ShieldCheck } from "lucide-react";
import { useNotification } from "../../context/NotificationContext";
import { api } from "../../utils/api";
import { designationLabel } from "../../utils/storage";

const PRINCIPAL_CRITERIA_KEYS = ["p1", "p2", "p3", "p4"];
const PRINCIPAL_ELIGIBLE_DESIGNATIONS = new Set(["professor", "associate professor"]);
const PRINCIPAL_CRITERION_MIN = 0;
const PRINCIPAL_CRITERION_MAX = 10;
const PRINCIPAL_TOTAL_MAX = 100;

const DEFAULT_PRINCIPAL_FORM = {
  p1: "9",
  p2: "9",
  p3: "9",
  p4: "9",
  remarks: "",
};
const ALL_DEPARTMENTS_FALLBACK = ["CSE", "ECE", "EEE", "Mechanical", "Civil", "S&H", "IT", "AIDS", "MECH", "SH"];

function isEligiblePrincipalDesignation(designation) {
  return PRINCIPAL_ELIGIBLE_DESIGNATIONS.has(String(designation || "").trim().toLowerCase());
}

function isStrictPrincipalInt(raw) {
  if (raw === "" || raw === null || raw === undefined) return false;
  return /^(10|[0-9])$/.test(String(raw).trim());
}

function calculatePrincipalTotalScore(form) {
  const sum = PRINCIPAL_CRITERIA_KEYS.reduce((acc, key) => {
    const raw = form?.[key];
    if (!isStrictPrincipalInt(raw)) return acc;
    return acc + Number(raw);
  }, 0);
  const rawMax = PRINCIPAL_CRITERIA_KEYS.length * PRINCIPAL_CRITERION_MAX; // 40
  return Math.round(((sum / rawMax) * PRINCIPAL_TOTAL_MAX) * 100) / 100;
}

function validatePrincipalMarks(form) {
  for (const key of PRINCIPAL_CRITERIA_KEYS) {
    const raw = form?.[key];
    if (raw === "" || raw === null || raw === undefined) {
      return `Please enter an integer score for ${key.toUpperCase()} (${PRINCIPAL_CRITERION_MIN}-${PRINCIPAL_CRITERION_MAX}).`;
    }
    if (!isStrictPrincipalInt(raw)) {
      return `${key.toUpperCase()} score must be a whole integer between ${PRINCIPAL_CRITERION_MIN} and ${PRINCIPAL_CRITERION_MAX}.`;
    }
  }
  return null;
}

export default function PrincipalEvaluationTab() {
  const { showNotification } = useNotification();
  const [selectedDept, setSelectedDept] = useState("CSE");
  const [facultyList, setFacultyList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [combinedData, setCombinedData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [principalForm, setPrincipalForm] = useState(DEFAULT_PRINCIPAL_FORM);
  const activeSelectionRef = useRef(null);
  const calculatedTotalScore = calculatePrincipalTotalScore(principalForm);
  const isSubmittedLocked = Number(combinedData?.principalEvaluation?.is_submitted) === 1;
  const selfAppraisal = combinedData?.selfAppraisal;
  const hasSubmittedSelf = Boolean(
    selfAppraisal &&
    (selfAppraisal.isSubmitted ||
      selfAppraisal.isLocked ||
      selfAppraisal.submissionStatus === "Submitted" ||
      selfAppraisal.submissionStatus === "Resubmitted") &&
    selfAppraisal.maxScore > 0
  );
  const hodEvaluation = combinedData?.hodEvaluation;
  const hasSubmittedHod = Boolean(
    hodEvaluation &&
    (Number(hodEvaluation.is_submitted) === 1 ||
      Boolean(String(hodEvaluation.submitted_at || "").trim()))
  );

  useEffect(() => {
    loadFacultyList(selectedDept);
  }, [selectedDept]);

  async function loadFacultyList(dept, preserveSelection = false) {
    setLoading(true);
    try {
      let data = await api.getPrincipalFacultyList(dept);
      if (dept === "ALL" && (!Array.isArray(data) || data.length === 0)) {
        const deptResponses = await Promise.all(
          ALL_DEPARTMENTS_FALLBACK.map((d) => api.getPrincipalFacultyList(d).catch(() => []))
        );
        const byUsername = new Map();
        for (const rows of deptResponses) {
          if (!Array.isArray(rows)) continue;
          for (const row of rows) {
            if (row?.username && !byUsername.has(row.username)) {
              byUsername.set(row.username, row);
            }
          }
        }
        data = Array.from(byUsername.values()).sort(
          (a, b) =>
            String(a.department || "").localeCompare(String(b.department || "")) ||
            String(a.name || "").localeCompare(String(b.name || ""))
        );
      }
      const eligible = (Array.isArray(data) ? data : []).filter((f) => isEligiblePrincipalDesignation(f.designation));
      setFacultyList(eligible);
      if (!preserveSelection) {
        setSelectedStaff(null);
        setCombinedData(null);
      }
    } catch (err) {
      showNotification(err.message || "Failed to load Principal faculty list.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectFaculty(staffId) {
    if (staffId !== selectedStaff) {
      setCombinedData(null);
    }
    activeSelectionRef.current = staffId;
    setSelectedStaff(staffId);
    try {
      const data = await api.getCombinedAppraisal(staffId);
      if (activeSelectionRef.current !== staffId) return;
      setCombinedData(data);
      if (data.principalEvaluation) {
        const pe = data.principalEvaluation;
        setPrincipalForm({
          p1: pe.p1 !== null && pe.p1 !== undefined && pe.p1 !== "" ? String(pe.p1) : "9",
          p2: pe.p2 !== null && pe.p2 !== undefined && pe.p2 !== "" ? String(pe.p2) : "9",
          p3: pe.p3 !== null && pe.p3 !== undefined && pe.p3 !== "" ? String(pe.p3) : "9",
          p4: pe.p4 !== null && pe.p4 !== undefined && pe.p4 !== "" ? String(pe.p4) : "9",
          remarks: pe.remarks || "",
        });
      } else {
        setPrincipalForm({ ...DEFAULT_PRINCIPAL_FORM });
      }
    } catch (err) {
      if (activeSelectionRef.current === staffId) {
        setCombinedData(null);
      }
      showNotification(err.message || "Could not load faculty details.", "error");
    }
  }

  function handleCriterionKeyDown(e) {
    if (isSubmittedLocked) {
      e.preventDefault();
      return;
    }
    if (["-", "+", ".", ",", "e", "E"].includes(e.key)) {
      e.preventDefault();
    }
  }

  function handleCriterionChange(field, value) {
    if (isSubmittedLocked) return;
    if (value !== "" && !/^(10|[0-9])$/.test(value)) {
      showNotification("Enter an integer mark between 0 and 10 only.", "error");
      return;
    }
    setPrincipalForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }

  async function handleSavePrincipalEval(isSubmitted = false) {
    if (!selectedStaff || isSubmittedLocked || saving) return;
    const validationError = validatePrincipalMarks(principalForm);
    if (validationError) {
      showNotification(validationError, "error");
      return;
    }
    setSaving(true);
    try {
      await api.savePrincipalEvaluation({
        username: selectedStaff,
        p1: principalForm.p1,
        p2: principalForm.p2,
        p3: principalForm.p3,
        p4: principalForm.p4,
        remarks: principalForm.remarks,
        isSubmitted,
      });
      showNotification(
        isSubmitted ? "Principal Evaluation submitted and locked!" : "Principal Evaluation saved as draft.",
        "success"
      );
      await loadFacultyList(selectedDept, true);
      await handleSelectFaculty(selectedStaff);
    } catch (err) {
      showNotification(err.message || "Failed to save Principal evaluation.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="appraisal-tab-content">
      {/* Department Selector */}
      <div className="card details-card" style={{ padding: "1.25rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <label style={{ fontWeight: "600" }}>Select Department:</label>
          <select className="input-styled" value={selectedDept} onChange={(e) => setSelectedDept(e.target.value)} style={{ width: "200px" }}>
            <option value="ALL">All Departments</option>
            <option value="CSE">CSE</option>
            <option value="ECE">ECE</option>
            <option value="EEE">EEE</option>
            <option value="Mechanical">Mechanical</option>
            <option value="Civil">Civil</option>
            <option value="S&H">S&H</option>
          </select>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: "1.5rem" }}>
        {/* Faculty List */}
        <div className="card details-card" style={{ padding: "1.25rem" }}>
          <h4 style={{ marginBottom: "1rem" }}>Faculty List ({selectedDept === "ALL" ? "All Departments" : selectedDept})</h4>
          {loading && <p>Loading faculty…</p>}
          {!loading && facultyList.length === 0 && <p>No Professor or Associate Professor found in department.</p>}
          {!loading && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {facultyList.map((f) => {
                const isEvaluated = Boolean(f.principal_submitted);
                const statusBadgeStyle = {
                  background: isEvaluated ? "#DDF5F1" : "#FFF0E5",
                  color: isEvaluated ? "#087E70" : "#B45309",
                  padding: "0.15rem 0.5rem",
                  borderRadius: "9999px",
                  fontSize: "0.7rem",
                  fontWeight: "600",
                  lineHeight: "1.2",
                  display: "inline-flex",
                  alignItems: "center",
                  whiteSpace: "nowrap",
                };
                return (
                  <button
                    key={f.username}
                    type="button"
                    style={{
                      textAlign: "left",
                      padding: "0.75rem 1rem",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: selectedStaff === f.username ? "var(--primary-color)" : "var(--bg-secondary)",
                      color: selectedStaff === f.username ? "#ffffff" : "var(--text-primary)",
                      cursor: "pointer",
                      fontWeight: "500",
                    }}
                    onClick={() => handleSelectFaculty(f.username)}
                  >
                    <div style={{ fontWeight: "600" }}>{f.name}</div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        marginTop: "0.25rem",
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "0.35rem",
                      }}
                    >
                      <span style={{ opacity: 0.85 }}>
                        {selectedDept === "ALL" ? `${f.department} • ` : ""}{designationLabel(f.designation)}
                      </span>
                      <span style={statusBadgeStyle}>
                        {isEvaluated ? "Evaluated" : "Pending"}
                      </span>
                      {f.principal_needs_review ? (
                        <span style={{ opacity: 0.85 }}>• Needs Review</span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Principal Evaluation Form */}
        <div>
          {!selectedStaff && (
            <div className="card details-card" style={{ padding: "2rem", textAlign: "center" }}>
              <p>Select a faculty member from the list to enter Principal Evaluation.</p>
            </div>
          )}

          {selectedStaff && combinedData && (
            <div className="card details-card" style={{ padding: "1.5rem" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "1.25rem", borderBottom: "1px solid var(--border-color)", paddingBottom: "0.85rem" }}>
                <div>
                  <h3 style={{ margin: 0 }}>Principal Evaluation for {combinedData.faculty.name}</h3>
                  <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                    {combinedData.faculty.department} | {designationLabel(combinedData.faculty.designation)} | Staff ID: {combinedData.faculty.username}
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span
                    className="badge-status"
                    style={{
                      background: hasSubmittedSelf ? "rgba(16, 185, 129, 0.15)" : "rgba(100, 116, 139, 0.14)",
                      color: hasSubmittedSelf ? "#10b981" : "var(--text-secondary)",
                      padding: "0.35rem 0.75rem",
                      borderRadius: "12px",
                      fontWeight: "600",
                    }}
                  >
                    Self Score: {hasSubmittedSelf ? `${selfAppraisal.totalScore} / ${selfAppraisal.maxScore}` : "Not Submitted"}
                  </span>
                  <span
                    className="badge-status"
                    style={{
                      background: hasSubmittedHod ? "rgba(59, 130, 246, 0.15)" : "rgba(100, 116, 139, 0.14)",
                      color: hasSubmittedHod ? "#2563eb" : "var(--text-secondary)",
                      padding: "0.35rem 0.75rem",
                      borderRadius: "12px",
                      fontWeight: "600",
                    }}
                  >
                    HOD Score: {hasSubmittedHod ? `${Number(hodEvaluation.hpe || 0).toFixed(2)} / ${Number(hodEvaluation.max_score || 100).toFixed(2)}` : "Not Submitted"}
                  </span>
                  {isSubmittedLocked && (
                    <span
                      className="badge-status"
                      style={{
                        background: "rgba(16, 185, 129, 0.15)",
                        color: "#059669",
                        padding: "0.35rem 0.75rem",
                        borderRadius: "12px",
                        fontWeight: "600",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      <ShieldCheck size={15} /> Submitted
                    </span>
                  )}
                </div>
              </div>

              {/* Evaluation Fields */}
              {Boolean(combinedData.principalEvaluation?.needs_review) && (
                <div
                  style={{
                    padding: "0.75rem 1rem",
                    marginBottom: "1rem",
                    borderRadius: "8px",
                    background: "rgba(245, 158, 11, 0.12)",
                    borderLeft: "4px solid #f59e0b",
                    fontSize: "0.86rem",
                  }}
                >
                  <strong>Review Requested:</strong> {combinedData.principalEvaluation.review_flag_reason || "Self-appraisal was reopened/resubmitted. Existing Principal evaluation was preserved; please review."}
                </div>
              )}

              <div className="faculty-details-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
                <div className="field-group">
                  <label>P1: Strategic Leadership & Vision (0-10)</label>
                  <input
                    type="number"
                    className="input-styled"
                    min="0"
                    max="10"
                    step="1"
                    inputMode="numeric"
                    disabled={isSubmittedLocked}
                    readOnly={isSubmittedLocked}
                    value={principalForm.p1}
                    onKeyDown={handleCriterionKeyDown}
                    onChange={(e) => handleCriterionChange("p1", e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label>P2: Research & Innovation Impact (0-10)</label>
                  <input
                    type="number"
                    className="input-styled"
                    min="0"
                    max="10"
                    step="1"
                    inputMode="numeric"
                    disabled={isSubmittedLocked}
                    readOnly={isSubmittedLocked}
                    value={principalForm.p2}
                    onKeyDown={handleCriterionKeyDown}
                    onChange={(e) => handleCriterionChange("p2", e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label>P3: Academic Excellence & Quality (0-10)</label>
                  <input
                    type="number"
                    className="input-styled"
                    min="0"
                    max="10"
                    step="1"
                    inputMode="numeric"
                    disabled={isSubmittedLocked}
                    readOnly={isSubmittedLocked}
                    value={principalForm.p3}
                    onKeyDown={handleCriterionKeyDown}
                    onChange={(e) => handleCriterionChange("p3", e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label>P4: Institutional Growth Contribution (0-10)</label>
                  <input
                    type="number"
                    className="input-styled"
                    min="0"
                    max="10"
                    step="1"
                    inputMode="numeric"
                    disabled={isSubmittedLocked}
                    readOnly={isSubmittedLocked}
                    value={principalForm.p4}
                    onKeyDown={handleCriterionKeyDown}
                    onChange={(e) => handleCriterionChange("p4", e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label>Total Principal Score (out of 100)</label>
                  <input
                    type="number"
                    className="input-styled"
                    value={calculatedTotalScore}
                    readOnly
                    aria-readonly="true"
                    style={{ background: "var(--bg-secondary)", cursor: "not-allowed", fontWeight: "700" }}
                    title="Automatically calculated from P1–P4: ((P1 + P2 + P3 + P4) / 40) × 100"
                  />
                </div>
                <div className="field-group" style={{ gridColumn: "span 2" }}>
                  <label>Principal Remarks / Recommendations</label>
                  <textarea
                    className="input-styled"
                    rows={3}
                    disabled={isSubmittedLocked}
                    readOnly={isSubmittedLocked}
                    value={principalForm.remarks}
                    onChange={(e) => setPrincipalForm({ ...principalForm, remarks: e.target.value })}
                    placeholder="Enter Principal remarks..."
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn-outline-pdf"
                  disabled={isSubmittedLocked || saving}
                  style={isSubmittedLocked ? { opacity: 0.55, cursor: "not-allowed" } : undefined}
                  onClick={() => handleSavePrincipalEval(false)}
                >
                  <Save size={16} /> Save Draft
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={isSubmittedLocked || saving}
                  style={isSubmittedLocked ? { opacity: 0.55, cursor: "not-allowed" } : undefined}
                  onClick={() => handleSavePrincipalEval(true)}
                >
                  <Send size={16} /> {isSubmittedLocked ? "Submitted" : "Submit Principal Evaluation"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
