import React, { useState, useEffect } from "react";
import { UserCheck, Save, Send, ShieldCheck } from "lucide-react";
import { useNotification } from "../../context/NotificationContext";
import { api } from "../../utils/api";
import { designationLabel } from "../../utils/storage";

const PRINCIPAL_CRITERIA_KEYS = ["p1", "p2", "p3", "p4"];
const PRINCIPAL_CRITERION_MIN = 1;
const PRINCIPAL_CRITERION_MAX = 10;
const PRINCIPAL_TOTAL_MAX = 100;

const DEFAULT_PRINCIPAL_FORM = {
  p1: "9",
  p2: "9",
  p3: "9",
  p4: "9",
  remarks: "",
};

function calculatePrincipalTotalScore(form) {
  const sum = PRINCIPAL_CRITERIA_KEYS.reduce((acc, key) => {
    const raw = form?.[key];
    if (raw === "" || raw === null || raw === undefined) return acc;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return acc;
    return acc + Math.min(PRINCIPAL_CRITERION_MAX, num);
  }, 0);
  const rawMax = PRINCIPAL_CRITERIA_KEYS.length * PRINCIPAL_CRITERION_MAX; // 40
  return Math.round(((sum / rawMax) * PRINCIPAL_TOTAL_MAX) * 100) / 100;
}

function validatePrincipalMarks(form) {
  for (const key of PRINCIPAL_CRITERIA_KEYS) {
    const raw = form?.[key];
    if (raw === "" || raw === null || raw === undefined) {
      return `Please enter a score for ${key.toUpperCase()} (${PRINCIPAL_CRITERION_MIN}-${PRINCIPAL_CRITERION_MAX}).`;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < PRINCIPAL_CRITERION_MIN || num > PRINCIPAL_CRITERION_MAX) {
      return `${key.toUpperCase()} score must be between ${PRINCIPAL_CRITERION_MIN} and ${PRINCIPAL_CRITERION_MAX}.`;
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

  const [principalForm, setPrincipalForm] = useState(DEFAULT_PRINCIPAL_FORM);
  const calculatedTotalScore = calculatePrincipalTotalScore(principalForm);

  useEffect(() => {
    loadFacultyList(selectedDept);
  }, [selectedDept]);

  async function loadFacultyList(dept) {
    setLoading(true);
    try {
      const data = await api.getPrincipalFacultyList(dept);
      setFacultyList(data);
      setSelectedStaff(null);
      setCombinedData(null);
    } catch (err) {
      showNotification(err.message || "Failed to load Principal faculty list.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectFaculty(staffId) {
    setSelectedStaff(staffId);
    try {
      const data = await api.getCombinedAppraisal(staffId);
      setCombinedData(data);
      if (data.principalEvaluation) {
        setPrincipalForm({
          p1: String(data.principalEvaluation.p1 ?? "9"),
          p2: String(data.principalEvaluation.p2 ?? "9"),
          p3: String(data.principalEvaluation.p3 ?? "9"),
          p4: String(data.principalEvaluation.p4 ?? "9"),
          remarks: data.principalEvaluation.remarks || "",
        });
      } else {
        setPrincipalForm({ ...DEFAULT_PRINCIPAL_FORM });
      }
    } catch (err) {
      showNotification(err.message || "Could not load faculty details.", "error");
    }
  }

  function handleCriterionChange(field, value) {
    setPrincipalForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }

  async function handleSavePrincipalEval(isSubmitted = false) {
    if (!selectedStaff) return;
    const validationError = validatePrincipalMarks(principalForm);
    if (validationError) {
      showNotification(validationError, "error");
      return;
    }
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
      showNotification(isSubmitted ? "Principal Evaluation submitted!" : "Principal Evaluation saved as draft.", "success");
      loadFacultyList(selectedDept);
    } catch (err) {
      showNotification(err.message || "Failed to save Principal evaluation.", "error");
    }
  }

  return (
    <div className="appraisal-tab-content">
      {/* Department Selector */}
      <div className="card details-card" style={{ padding: "1.25rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <label style={{ fontWeight: "600" }}>Select Department:</label>
          <select className="input-styled" value={selectedDept} onChange={(e) => setSelectedDept(e.target.value)} style={{ width: "200px" }}>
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
          <h4 style={{ marginBottom: "1rem" }}>Faculty List ({selectedDept})</h4>
          {loading && <p>Loading faculty…</p>}
          {!loading && facultyList.length === 0 && <p>No faculty found in department.</p>}
          {!loading && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {facultyList.map((f) => (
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
                  <div style={{ fontSize: "0.75rem", opacity: 0.85 }}>
                    {designationLabel(f.designation)} • {f.principal_submitted ? "Evaluated" : "Pending"}
                    {f.principal_needs_review ? " • Needs Review" : ""}
                  </div>
                </button>
              ))}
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", borderBottom: "1px solid var(--border-color)", paddingBottom: "0.85rem" }}>
                <div>
                  <h3 style={{ margin: 0 }}>Principal Evaluation for {combinedData.faculty.name}</h3>
                  <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                    {combinedData.faculty.department} | {designationLabel(combinedData.faculty.designation)} | Staff ID: {combinedData.faculty.username}
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  {combinedData.selfAppraisal && (
                    <span className="badge-status" style={{ background: "rgba(16, 185, 129, 0.15)", color: "#10b981", padding: "0.35rem 0.75rem", borderRadius: "12px", fontWeight: "600" }}>
                      Self Score: {combinedData.selfAppraisal.totalScore} / {combinedData.selfAppraisal.maxScore}
                    </span>
                  )}
                  {combinedData.hodEvaluation && (
                    <span className="badge-status" style={{ background: "rgba(59, 130, 246, 0.15)", color: "#2563eb", padding: "0.35rem 0.75rem", borderRadius: "12px", fontWeight: "600" }}>
                      HOD Score: {Number(combinedData.hodEvaluation.hpe || 0).toFixed(2)} / {Number(combinedData.hodEvaluation.max_score || 100).toFixed(2)}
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
                  <label>P1: Strategic Leadership & Vision (1-10)</label>
                  <input type="number" className="input-styled" min="1" max="10" step="any" value={principalForm.p1} onChange={(e) => handleCriterionChange("p1", e.target.value)} />
                </div>
                <div className="field-group">
                  <label>P2: Research & Innovation Impact (1-10)</label>
                  <input type="number" className="input-styled" min="1" max="10" step="any" value={principalForm.p2} onChange={(e) => handleCriterionChange("p2", e.target.value)} />
                </div>
                <div className="field-group">
                  <label>P3: Academic Excellence & Quality (1-10)</label>
                  <input type="number" className="input-styled" min="1" max="10" step="any" value={principalForm.p3} onChange={(e) => handleCriterionChange("p3", e.target.value)} />
                </div>
                <div className="field-group">
                  <label>P4: Institutional Growth Contribution (1-10)</label>
                  <input type="number" className="input-styled" min="1" max="10" step="any" value={principalForm.p4} onChange={(e) => handleCriterionChange("p4", e.target.value)} />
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
                  <textarea className="input-styled" rows={3} value={principalForm.remarks} onChange={(e) => setPrincipalForm({ ...principalForm, remarks: e.target.value })} placeholder="Enter Principal remarks..." />
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
                <button type="button" className="btn-outline-pdf" onClick={() => handleSavePrincipalEval(false)}>
                  <Save size={16} /> Save Draft
                </button>
                <button type="button" className="btn-primary" onClick={() => handleSavePrincipalEval(true)}>
                  <Send size={16} /> Submit Principal Evaluation
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
