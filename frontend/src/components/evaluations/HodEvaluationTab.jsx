import React, { useState, useEffect, useRef } from "react";
import { UserCheck, Save, Send, Building, CheckCircle, AlertTriangle, Lock } from "lucide-react";
import { useNotification } from "../../context/NotificationContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";
import { designationLabel } from "../../utils/storage";
import DepartmentAppraisalTab from "./DepartmentAppraisalTab";

export default function HodEvaluationTab({ activeTab }) {
  const { showNotification } = useNotification();
  const { session } = useAuth();
  const [subTab, setSubTab] = useState(activeTab === "dept_appraisal" ? "dept_appraisal" : "faculty_eval");

  useEffect(() => {
    if (activeTab === "dept_appraisal") {
      setSubTab("dept_appraisal");
    } else if (activeTab === "hod_eval") {
      setSubTab("faculty_eval");
    }
  }, [activeTab]);

  const [cycles, setCycles] = useState(["2025-26"]);
  const [selectedCycle, setSelectedCycle] = useState("2025-26");
  const [facultyList, setFacultyList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [loading, setLoading] = useState(true);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Dynamic HOD Question Bank evaluation state
  const [templateData, setTemplateData] = useState(null);
  const [answersMap, setAnswersMap] = useState({});
  const [remarks, setRemarks] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [reviewFlagReason, setReviewFlagReason] = useState("");
  const selectReqCounterRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    api
      .getHodCycles()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.cycles) && res.cycles.length > 0 ? res.cycles : ["2025-26"];
        setCycles(list);
        if (res?.defaultCycle) setSelectedCycle(res.defaultCycle);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    loadFacultyList(selectedCycle);
    // Clear stale evaluation state when appraisal cycle switches
    selectReqCounterRef.current += 1;
    setSelectedStaff(null);
    setTemplateData(null);
    setAnswersMap({});
    setRemarks("");
    setIsSubmitted(false);
    setHasSavedDraft(false);
    setNeedsReview(false);
    setReviewFlagReason("");
    setEvalError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCycle]);

  async function loadFacultyList(cycle = selectedCycle) {
    setLoading(true);
    try {
      const data = await api.getHodFacultyList(session?.department, cycle);
      setFacultyList(Array.isArray(data) ? data : []);
    } catch (err) {
      showNotification(err.message || "Failed to load faculty list for HOD evaluation.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectFaculty(staffId) {
    // Clear stale local state immediately on faculty switch and guard against race conditions
    const reqId = ++selectReqCounterRef.current;
    setSelectedStaff(staffId);
    setTemplateData(null);
    setAnswersMap({});
    setRemarks("");
    setIsSubmitted(false);
    setHasSavedDraft(false);
    setNeedsReview(false);
    setReviewFlagReason("");
    setEvalError("");
    setEvalLoading(true);

    try {
      const res = await api.getHodQuestionsForFaculty(staffId, selectedCycle);
      if (reqId !== selectReqCounterRef.current) return;
      setTemplateData(res);

      const initialMap = {};
      if (res.savedEvaluation && Array.isArray(res.savedEvaluation.answers)) {
        res.savedEvaluation.answers.forEach((ans) => {
          if (ans.questionId) {
            initialMap[ans.questionId] = {
              selectedOptionId: ans.selectedOptionId || "",
              rawScore: ans.rawScore !== undefined ? Number(ans.rawScore) : Number(ans.score || 0),
            };
          }
        });
        setRemarks(res.savedEvaluation.remarks || "");
        setIsSubmitted(Boolean(res.savedEvaluation.isSubmitted));
        setHasSavedDraft(Boolean(res.savedEvaluation && !res.savedEvaluation.isSubmitted));
        setNeedsReview(Boolean(res.savedEvaluation.needsReview));
        setReviewFlagReason(res.savedEvaluation.reviewFlagReason || "");
      } else if (res.savedEvaluation) {
        setRemarks(res.savedEvaluation.remarks || "");
        setIsSubmitted(Boolean(res.savedEvaluation.isSubmitted));
        setHasSavedDraft(Boolean(!res.savedEvaluation.isSubmitted));
        setNeedsReview(Boolean(res.savedEvaluation.needsReview));
        setReviewFlagReason(res.savedEvaluation.reviewFlagReason || "");
      }

      setAnswersMap(initialMap);
    } catch (err) {
      if (reqId !== selectReqCounterRef.current) return;
      const msg = err.message || "Could not load HOD questions for faculty.";
      setEvalError(msg);
      showNotification(msg, "error");
    } finally {
      if (reqId === selectReqCounterRef.current) {
        setEvalLoading(false);
      }
    }
  }

  function handleOptionChange(questionId, selectedOptId, options) {
    if (isSubmitted && !needsReview) return;
    if (templateData?.isLegacySnapshot) return;

    const chosenOpt = (options || []).find((opt) => String(opt.id) === String(selectedOptId));
    setAnswersMap((prev) => ({
      ...prev,
      [questionId]: {
        selectedOptionId: Number(selectedOptId),
        rawScore: chosenOpt ? Number(chosenOpt.rawScore ?? chosenOpt.score ?? 0) : 0,
      },
    }));
  }

  function calculateCurrentHpe() {
    if (!templateData || !Array.isArray(templateData.questions) || templateData.questions.length === 0) {
      if (templateData?.savedEvaluation?.isLegacySnapshot) {
        const raw = Number(templateData.savedEvaluation.hpe || 0);
        const max = Number(templateData.savedEvaluation.maxScore || 100);
        return {
          rawScore: Number(raw.toFixed(2)),
          maxScore: Number(max.toFixed(2)),
          percentage: max > 0 ? Number(((raw / max) * 100).toFixed(2)) : 0,
        };
      }
      return { rawScore: 0, maxScore: 0, percentage: 0 };
    }

    let rawScore = 0;
    let maxScore = 0;

    templateData.questions.forEach((q) => {
      const wVerified = q.weightageVerified !== false && q.weightage !== null && q.weightage !== undefined;
      if (!wVerified) return;
      const w = Number(q.weightage);
      const maxOptScore = (q.options || []).reduce(
        (max, opt) => Math.max(max, Number(opt.rawScore ?? opt.score ?? 0)),
        0
      );
      maxScore += maxOptScore * w;

      const ans = answersMap[q.id];
      if (ans && ans.selectedOptionId) {
        const opt = (q.options || []).find((o) => String(o.id) === String(ans.selectedOptionId));
        if (opt) {
          rawScore += Number(opt.rawScore ?? opt.score ?? 0) * w;
        }
      }
    });

    const percentage = maxScore > 0 ? (rawScore / maxScore) * 100 : 0;
    return {
      rawScore: Number(rawScore.toFixed(2)),
      maxScore: Number(maxScore.toFixed(2)),
      percentage: Number(percentage.toFixed(2)),
    };
  }

  async function handleSaveHodEval(submitMode = false) {
    if (!selectedStaff || !templateData) return;

    if (templateData.tutorshipMissing) {
      showNotification("Cannot evaluate until faculty tutorship is assigned for this cycle.", "error");
      return;
    }

    if (templateData.weightagePending) {
      showNotification(
        templateData.pendingMessage ||
          "Final scoring and submission for Fourth-Year Tutor evaluations are disabled until the Entrepreneurship weightage is verified.",
        "error"
      );
      return;
    }

    const answersArray = [];
    for (const q of templateData.questions || []) {
      const val = answersMap[q.id];
      if (val && val.selectedOptionId) {
        const chosenOpt = (q.options || []).find((o) => String(o.id) === String(val.selectedOptionId));
        if (chosenOpt) {
          const w = Number(q.weightage);
          const rawScoreVal = Number(chosenOpt.rawScore ?? chosenOpt.score ?? 0);
          answersArray.push({
            questionId: Number(q.id),
            selectedOptionId: Number(chosenOpt.id),
            rawScore: rawScoreVal,
            appliedWeightage: w,
            weightedScore: Number((rawScoreVal * w).toFixed(2)),
          });
        }
      }
    }

    if (submitMode && answersArray.length < (templateData.questions || []).length) {
      showNotification("Please select a rating for all questions before submitting HOD evaluation.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        username: selectedStaff,
        appraisalCycle: selectedCycle,
        tutorshipCategory: templateData.tutorshipCategory,
        answers: answersArray,
        remarks,
        isSubmitted: submitMode,
      };

      const res = await api.saveHodEvaluation(payload);
      setIsSubmitted(Boolean(submitMode));
      setNeedsReview(false);
      setReviewFlagReason("");
      showNotification(
        submitMode
          ? `HOD Evaluation submitted! Score: ${res.hpeRawScore} / ${res.hpeMaxScore} (${res.hpePercentage}%)`
          : `HOD Evaluation draft saved! Current Score: ${res.hpeRawScore} / ${res.hpeMaxScore}`,
        "success"
      );
      await loadFacultyList(selectedCycle);
      await handleSelectFaculty(selectedStaff);
    } catch (err) {
      showNotification(err.message || "Failed to save HOD evaluation.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  const hpeCalc = calculateCurrentHpe();
  const isFormReadOnly = Boolean((isSubmitted && !needsReview) || templateData?.isLegacySnapshot);

  return (
    <div className="appraisal-tab-content">
      {/* Sub-tab Switcher & Cycle Filter */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn-outline-pdf ${subTab === "faculty_eval" ? "btn-primary" : ""}`}
            onClick={() => setSubTab("faculty_eval")}
          >
            <UserCheck size={16} /> Individual Faculty HOD Evaluation
          </button>
          <button
            type="button"
            className={`btn-outline-pdf ${subTab === "dept_appraisal" ? "btn-primary" : ""}`}
            onClick={() => setSubTab("dept_appraisal")}
          >
            <Building size={16} /> Department Appraisal
          </button>
        </div>

        {subTab === "faculty_eval" && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <label htmlFor="hod-cycle-select" style={{ fontSize: "0.85rem", fontWeight: "600", color: "var(--text-secondary)" }}>
              Appraisal Cycle:
            </label>
            <select
              id="hod-cycle-select"
              className="input-styled"
              value={selectedCycle}
              onChange={(e) => setSelectedCycle(e.target.value)}
              style={{ width: "145px", padding: "0.4rem 0.65rem" }}
            >
              {cycles.map((c) => (
                <option key={c} value={c}>
                  {c === "LEGACY" ? "Historical (Legacy)" : c}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {subTab === "faculty_eval" && (
        <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: "1.5rem", alignItems: "start" }}>
          {/* Faculty List Sidebar */}
          <div className="card details-card" style={{ padding: "1.25rem" }}>
            <h4 style={{ marginBottom: "1rem" }}>Department Faculty List ({selectedCycle})</h4>
            {loading && <p>Loading faculty…</p>}
            {!loading && facultyList.length === 0 && <p>No faculty found in department.</p>}
            {!loading && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {facultyList.map((f) => {
                  const selected = selectedStaff === f.username;
                  return (
                    <button
                      key={f.username}
                      type="button"
                      style={{
                        textAlign: "left",
                        padding: "0.75rem 1rem",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color)",
                        background: selected ? "var(--primary-color)" : "var(--bg-secondary)",
                        color: selected ? "#ffffff" : "var(--text-primary)",
                        cursor: "pointer",
                        fontWeight: "500",
                      }}
                      onClick={() => handleSelectFaculty(f.username)}
                    >
                      <div style={{ fontWeight: "600" }}>{f.name}</div>
                      <div style={{ fontSize: "0.75rem", opacity: 0.9, marginTop: "0.18rem" }}>
                        {f.department} • {designationLabel(f.designation)}
                      </div>
                      <div style={{ fontSize: "0.72rem", opacity: 0.85, marginTop: "0.12rem" }}>
                        Staff ID: {f.username}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dynamic HOD Evaluation Form */}
          <div>
            {!selectedStaff && (
              <div className="card details-card" style={{ padding: "2rem", textAlign: "center" }}>
                <p>Select a faculty member from the list to perform HOD Evaluation.</p>
              </div>
            )}

            {selectedStaff && evalLoading && (
              <div className="card details-card" style={{ padding: "2rem", textAlign: "center" }}>
                <p>Loading HOD evaluation form for {selectedStaff} ({selectedCycle === "LEGACY" ? "Historical (Legacy)" : selectedCycle})…</p>
              </div>
            )}

            {selectedStaff && !evalLoading && evalError && !templateData && (
              <div className="card details-card" style={{ padding: "1.5rem", borderLeft: "4px solid #ef4444" }}>
                <p style={{ margin: 0, color: "#dc2626", fontWeight: "600" }}>{evalError}</p>
              </div>
            )}

            {selectedStaff && !evalLoading && templateData && (
              <div className="card details-card" style={{ padding: "1.5rem" }}>
                {/* Header Info Banner */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: "0.75rem",
                    marginBottom: "1.25rem",
                    borderBottom: "1px solid var(--border-color)",
                    paddingBottom: "0.85rem",
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0 }}>{templateData.faculty.name}</h3>
                    <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                      {templateData.faculty.department} | {designationLabel(templateData.faculty.designation)} | Staff ID: {templateData.faculty.username}
                    </p>
                  </div>

                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                    {hasSavedDraft && !isSubmitted && (
                      <span
                        style={{
                          background: "rgba(59, 130, 246, 0.14)",
                          color: "#1d4ed8",
                          padding: "0.35rem 0.75rem",
                          borderRadius: "12px",
                          fontWeight: "700",
                          fontSize: "0.82rem",
                        }}
                      >
                        Draft Saved
                      </span>
                    )}

                    {isSubmitted && (
                      <span
                        style={{
                          background: "rgba(16, 185, 129, 0.15)",
                          color: "#10b981",
                          padding: "0.35rem 0.75rem",
                          borderRadius: "12px",
                          fontWeight: "700",
                          fontSize: "0.82rem",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.3rem",
                        }}
                      >
                        {isFormReadOnly ? <Lock size={14} /> : <CheckCircle size={14} />}
                        {isFormReadOnly ? "Finalized (Read-Only)" : "HOD Evaluation Submitted"}
                      </span>
                    )}
                  </div>
                </div>

                {/* Missing / Invalid Tutorship Alert */}
                {templateData.tutorshipMissing && (
                  <div
                    style={{
                      padding: "1rem 1.25rem",
                      marginBottom: "1rem",
                      borderRadius: "8px",
                      background: "rgba(239, 68, 68, 0.1)",
                      borderLeft: "4px solid #ef4444",
                      fontSize: "0.9rem",
                    }}
                  >
                    <div style={{ fontWeight: "700", color: "#b91c1c", marginBottom: "0.25rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                      <AlertTriangle size={18} />
                      {templateData.tutorshipStatus === "INVALID" ? "Unrecognized Tutorship Assignment" : "Missing Tutorship Assignment"}
                    </div>
                    <p style={{ margin: 0 }}>
                      {templateData.tutorshipError ||
                        "Cannot load HOD evaluation questions because the faculty member's tutorship is missing for this appraisal cycle. Update the faculty's tutorship in their self-appraisal or academic details first."}
                    </p>
                  </div>
                )}

                {/* Legacy Historical Evaluation Notice */}
                {templateData.isLegacySnapshot && (
                  <div
                    style={{
                      padding: "1rem 1.25rem",
                      marginBottom: "1rem",
                      borderRadius: "8px",
                      background: "rgba(245, 158, 11, 0.12)",
                      borderLeft: "4px solid #f59e0b",
                      fontSize: "0.88rem",
                    }}
                  >
                    <strong>Historical Evaluation Preserved (Read-Only):</strong>{" "}
                    {reviewFlagReason ||
                      "This evaluation was finalized using an earlier question bank and is preserved without overwriting."}
                    <div style={{ marginTop: "0.65rem", fontWeight: "700" }}>
                      Recorded HPE Score: {Number(templateData.savedEvaluation?.hpe || 0).toFixed(2)} /{" "}
                      {Number(templateData.savedEvaluation?.maxScore || 100).toFixed(2)}
                    </div>
                  </div>
                )}

                {/* Review Requested Banner */}
                {!templateData.isLegacySnapshot && needsReview && (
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
                    <strong>Review Requested:</strong>{" "}
                    {reviewFlagReason ||
                      "Faculty self-appraisal was reopened/resubmitted. Existing HOD scores were preserved; please review and update if needed."}
                  </div>
                )}

                {/* Fourth-Year Pending Weightage Notice */}
                {templateData.weightagePending && (
                  <div
                    data-testid="hod-weightage-pending-alert"
                    style={{
                      padding: "0.95rem 1.15rem",
                      marginBottom: "1rem",
                      borderRadius: "8px",
                      background: "rgba(245, 158, 11, 0.14)",
                      borderLeft: "4px solid #d97706",
                      fontSize: "0.88rem",
                    }}
                  >
                    <strong style={{ display: "flex", alignItems: "center", gap: "0.35rem", color: "#92400e" }}>
                      <AlertTriangle size={16} /> Fourth-Year Entrepreneurship Weightage Verification Required
                    </strong>
                    <p style={{ margin: "0.35rem 0 0 0" }}>{templateData.pendingMessage}</p>
                  </div>
                )}

                {/* Section Heading & Institutional Reference Note */}
                {!templateData.tutorshipMissing && !templateData.isLegacySnapshot && (
                  <div style={{ marginBottom: "1.1rem" }}>
                    <h4 style={{ margin: "0 0 0.3rem 0", fontSize: "1.02rem", fontWeight: "700", color: "var(--primary-color)" }}>
                      {templateData.sectionTitle}
                    </h4>
                    {templateData.referenceInstruction && (
                      <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                        {templateData.referenceInstruction}
                      </p>
                    )}
                  </div>
                )}

                {/* Dynamic Question Cards */}
                {!templateData.tutorshipMissing && !templateData.isLegacySnapshot && (
                  <>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.95rem", marginBottom: "1.25rem" }}>
                      {(templateData.questions || []).map((q) => {
                        const ans = answersMap[q.id] || {};
                        const selectedOpt = (q.options || []).find(
                          (o) => String(o.id) === String(ans.selectedOptionId)
                        );
                        const wVerified = q.weightageVerified !== false && q.weightage !== null && q.weightage !== undefined;
                        const w = wVerified ? Number(q.weightage) : null;
                        const rawOptScore = selectedOpt ? Number(selectedOpt.rawScore ?? selectedOpt.score ?? 0) : 0;
                        const weightedScore = w !== null ? Number((rawOptScore * w).toFixed(2)) : null;

                        return (
                          <div
                            key={q.id}
                            data-testid={`hod-question-${q.questionCode}`}
                            style={{
                              background: "var(--bg-secondary)",
                              border: "1px solid var(--border-color)",
                              borderRadius: "10px",
                              padding: "1rem 1.15rem",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "flex-start",
                                flexWrap: "wrap",
                                gap: "0.5rem",
                                marginBottom: "0.65rem",
                              }}
                            >
                              <div style={{ fontWeight: "700", fontSize: "0.95rem", color: "var(--text-primary)", flex: 1, minWidth: "240px" }}>
                                <span style={{ color: "var(--primary-color)", marginRight: "0.4rem" }}>
                                  {q.questionCode}.
                                </span>
                                {q.text}
                              </div>

                              <div
                                style={{
                                  display: "flex",
                                  gap: "0.5rem",
                                  alignItems: "center",
                                  flexWrap: "wrap",
                                  fontSize: "0.78rem",
                                  fontWeight: "600",
                                }}
                              >
                                <span
                                  style={{
                                    background: "var(--bg-card)",
                                    border: "1px solid var(--border-color)",
                                    padding: "0.2rem 0.55rem",
                                    borderRadius: "8px",
                                  }}
                                >
                                  Weightage: {w !== null ? `${w}x` : "Pending Verification"}
                                </span>
                                <span
                                  style={{
                                    background: "var(--bg-card)",
                                    border: "1px solid var(--border-color)",
                                    padding: "0.2rem 0.55rem",
                                    borderRadius: "8px",
                                  }}
                                >
                                  Raw: {selectedOpt ? rawOptScore : 0}
                                </span>
                                <span
                                  style={{
                                    background: "rgba(59, 130, 246, 0.12)",
                                    color: "#1d4ed8",
                                    padding: "0.2rem 0.6rem",
                                    borderRadius: "8px",
                                  }}
                                >
                                  Weighted: {weightedScore !== null ? weightedScore.toFixed(2) : "Pending"} /{" "}
                                  {q.maxWeightedScore !== null && q.maxWeightedScore !== undefined
                                    ? Number(q.maxWeightedScore).toFixed(2)
                                    : "Pending"}
                                </span>
                              </div>
                            </div>

                            {/* Full Descriptive Option List */}
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                              {(q.options || []).map((opt) => {
                                const isChecked = String(ans.selectedOptionId) === String(opt.id);
                                return (
                                  <label
                                    key={opt.id}
                                    style={{
                                      display: "flex",
                                      alignItems: "flex-start",
                                      gap: "0.6rem",
                                      padding: "0.55rem 0.75rem",
                                      borderRadius: "8px",
                                      border: `1px solid ${isChecked ? "var(--primary-color)" : "var(--border-color)"}`,
                                      background: isChecked ? "rgba(59, 130, 246, 0.08)" : "var(--bg-card)",
                                      cursor: isFormReadOnly ? "default" : "pointer",
                                      fontSize: "0.86rem",
                                      lineHeight: 1.4,
                                    }}
                                  >
                                    <input
                                      type="radio"
                                      name={`hod-q-${q.id}`}
                                      value={opt.id}
                                      checked={isChecked}
                                      disabled={isFormReadOnly}
                                      onChange={() => handleOptionChange(q.id, opt.id, q.options)}
                                      style={{ marginTop: "0.2rem", flexShrink: 0 }}
                                    />
                                    <span style={{ flex: 1, whiteSpace: "normal", wordBreak: "break-word" }}>
                                      {opt.text}
                                    </span>
                                    <span
                                      style={{
                                        fontWeight: "700",
                                        fontSize: "0.8rem",
                                        color: "var(--text-secondary)",
                                        whiteSpace: "nowrap",
                                        flexShrink: 0,
                                      }}
                                    >
                                      Score: {Number(opt.rawScore ?? opt.score ?? 0)}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Score Summary Box & Remarks */}
                    <div
                      style={{
                        background: "var(--bg-secondary)",
                        border: "1px solid var(--border-color)",
                        borderRadius: "10px",
                        padding: "1.25rem",
                        marginBottom: "1.5rem",
                        display: "grid",
                        gridTemplateColumns: "2fr 1fr",
                        gap: "1.5rem",
                      }}
                    >
                      <div>
                        <label style={{ fontWeight: "700", marginBottom: "0.5rem", display: "block" }}>
                          Overall HOD Assessment Remarks
                        </label>
                        <textarea
                          className="input-styled"
                          rows={3}
                          placeholder="Enter overall performance comments..."
                          value={remarks}
                          disabled={isFormReadOnly}
                          readOnly={isFormReadOnly}
                          onChange={(e) => setRemarks(e.target.value)}
                          style={{ width: "100%" }}
                        />
                      </div>
                      <div
                        style={{
                          background: "var(--bg-card)",
                          border: "1px solid var(--border-color)",
                          borderRadius: "10px",
                          padding: "1rem",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "center",
                          alignItems: "center",
                          textAlign: "center",
                        }}
                      >
                        <span style={{ fontSize: "0.8rem", fontWeight: "700", textTransform: "uppercase", opacity: 0.8 }}>
                          Total HPE Score
                        </span>
                        {templateData.weightagePending ? (
                          <span style={{ fontSize: "1rem", fontWeight: "700", color: "#b45309", margin: "0.45rem 0" }}>
                            Pending Entrepreneurship Weightage (Base Verified Max: {Number(templateData.verifiedBaseMaxScore || 70).toFixed(2)})
                          </span>
                        ) : (
                          <>
                            <span style={{ fontSize: "2rem", fontWeight: "800", color: "var(--primary-color)", margin: "0.25rem 0" }}>
                              {hpeCalc.rawScore} / {hpeCalc.maxScore}
                            </span>
                            <span style={{ fontSize: "0.9rem", fontWeight: "600" }}>
                              HPE Rating: {hpeCalc.percentage.toFixed(1)}%
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    {!isFormReadOnly && (
                      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="btn-outline-pdf"
                          onClick={() => handleSaveHodEval(false)}
                          disabled={submitting || Boolean(templateData.weightagePending)}
                        >
                          <Save size={16} /> Save Draft
                        </button>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => handleSaveHodEval(true)}
                          disabled={submitting || Boolean(templateData.weightagePending)}
                        >
                          <Send size={16} /> {needsReview ? "Confirm & Update HOD Evaluation" : "Submit HOD Evaluation"}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "dept_appraisal" && <DepartmentAppraisalTab />}
    </div>
  );
}
