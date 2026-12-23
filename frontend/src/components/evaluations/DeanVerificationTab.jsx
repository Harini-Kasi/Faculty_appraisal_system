import React, { useState, useEffect, useMemo } from "react";
import { ShieldCheck, CheckCircle2, Save, FileText, ArrowLeft, X, ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { useNotification } from "../../context/NotificationContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";
import StaffQuestionCard from "../staff/StaffQuestionCard";
import FacultyDetailsForm, { EMPTY_FACULTY_DETAILS } from "../staff/FacultyDetailsForm";
import { groupAppraisalQuestions } from "../../utils/questionGrouping";
import { designationLabel } from "../../utils/storage";

export default function DeanVerificationTab() {
  const { showNotification } = useNotification();
  const { session } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState("CSE");
  const [facultyList, setFacultyList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(null);
  
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [savingResponses, setSavingResponses] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reopenReason, setReopenReason] = useState("");
  const [reopening, setReopening] = useState(false);

  const [appraisalData, setAppraisalData] = useState(null);
  const [details, setDetails] = useState(EMPTY_FACULTY_DETAILS);
  const [answers, setAnswers] = useState({});
  const [verificationRemarks, setVerificationRemarks] = useState("");
  const [expandedSubsections, setExpandedSubsections] = useState(new Set());

  useEffect(() => {
    loadDepartments();
  }, []);

  useEffect(() => {
    if (selectedDept) {
      loadFacultyList(selectedDept);
    }
  }, [selectedDept]);

  async function loadDepartments() {
    try {
      const depts = await api.getDepartments();
      if (Array.isArray(depts) && depts.length > 0) {
        setDepartments(depts);
        const firstCode = depts[0].code || depts[0].short_code || depts[0].name;
        if (!depts.some((d) => (d.code || d.short_code) === selectedDept)) {
          setSelectedDept(firstCode);
        }
      } else {
        setDepartments([
          { code: "CSE", name: "Computer Science & Engineering" },
          { code: "ECE", name: "Electronics & Communication Engineering" },
          { code: "EEE", name: "Electrical & Electronics Engineering" },
          { code: "Mechanical", name: "Mechanical Engineering" },
          { code: "Civil", name: "Civil Engineering" },
          { code: "S&H", name: "Science & Humanities" },
        ]);
      }
    } catch (err) {
      setDepartments([
        { code: "CSE", name: "Computer Science & Engineering" },
        { code: "ECE", name: "Electronics & Communication Engineering" },
        { code: "EEE", name: "Electrical & Electronics Engineering" },
        { code: "Mechanical", name: "Mechanical Engineering" },
        { code: "Civil", name: "Civil Engineering" },
        { code: "S&H", name: "Science & Humanities" },
      ]);
    }
  }

  async function loadFacultyList(dept) {
    setLoadingList(true);
    try {
      const data = await api.getDeanFacultyList(dept);
      setFacultyList(Array.isArray(data) ? data : []);
      setSelectedStaff(null);
      setAppraisalData(null);
      setAnswers({});
      setDetails(EMPTY_FACULTY_DETAILS);
    } catch (err) {
      showNotification(err.message || "Failed to load faculty list.", "error");
    } finally {
      setLoadingList(false);
    }
  }

  async function handleSelectFaculty(username) {
    setSelectedStaff(username);
    setLoadingDetails(true);
    try {
      const data = await api.getVadminAppraisalDetails(username);
      setAppraisalData(data);
      setVerificationRemarks(data.verificationRemarks || "");

      // Populate protected faculty academic details
      if (data.academicDetails) {
        setDetails({
          areaOfSpecialization: data.academicDetails.areaOfSpecialization || "",
          teachingExperience: data.academicDetails.teachingExperience || 0,
          industryExperience: data.academicDetails.industryExperience || 0,
          coursesTaughtOdd: data.academicDetails.coursesTaughtOdd || "",
          coursesTaughtEven: data.academicDetails.coursesTaughtEven || "",
          ugProjectsGuided: data.academicDetails.ugProjectsGuided || 0,
          pgProjectsGuided: data.academicDetails.pgProjectsGuided || 0,
          tutorship: data.academicDetails.tutorship || "",
          achievements: data.academicDetails.achievements || "",
        });
      } else {
        setDetails(EMPTY_FACULTY_DETAILS);
      }

      // Initialize answers map from submission
      const initialAnswers = {};
      const subKeysToExpand = new Set();

      if (data.submission && Array.isArray(data.submission.answers)) {
        data.submission.answers.forEach((ans) => {
          let optId = ans.optionId;
          // If optionId is missing, match by option text
          if (!optId && ans.questionId && Array.isArray(data.questions)) {
            const q = data.questions.find((qItem) => qItem.id === ans.questionId);
            if (q && Array.isArray(q.options)) {
              const matchedOpt = q.options.find((o) => o.text === ans.selectedOption);
              if (matchedOpt) optId = matchedOpt.id;
            }
          }

          initialAnswers[ans.questionId] = {
            questionId: ans.questionId,
            optionId: optId ? String(optId) : "",
            evidence: ans.evidence || "",
          };
        });
      }

      // Expand all subsections by default so questions are visible
      if (Array.isArray(data.questions)) {
        data.questions.forEach((q) => {
          const sKey = q.sectionLabel || q.section_label || (q.sectionCode ? `Section ${q.sectionCode}` : "Section A");
          const subKey = q.subsectionLabel || q.subsection_label || (q.subsectionCode ? `Subsection ${q.subsectionCode}` : "General");
          subKeysToExpand.add(`${q.sectionCode || q.section_code || sKey}__${q.subsectionCode || q.subsection_code || subKey}`);
        });
      }

      setAnswers(initialAnswers);
      setExpandedSubsections(subKeysToExpand);
    } catch (err) {
      showNotification(err.message || "Could not load faculty appraisal details.", "error");
    } finally {
      setLoadingDetails(false);
    }
  }

  function toggleSubsection(key) {
    setExpandedSubsections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function handleOptionChange(questionId, optionId) {
    if (appraisalData?.isVerified && !appraisalData?.needsReview) return;
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        questionId,
        optionId,
      },
    }));
  }

  function handleEvidenceChange(questionId, evidence) {
    if (appraisalData?.isVerified && !appraisalData?.needsReview) return;
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        questionId,
        evidence,
      },
    }));
  }

  // Compute live real-time dynamic total score and max score for UI feedback
  const { liveTotalScore, liveMaxScore } = useMemo(() => {
    if (!appraisalData || !Array.isArray(appraisalData.questions)) {
      return { liveTotalScore: 0, liveMaxScore: 0 };
    }
    let totalScore = 0;
    let maxScore = 0;

    appraisalData.questions.forEach((q) => {
      const maxOptScore = q.options?.length ? Math.max(...q.options.map((o) => o.score), 0) : 0;
      maxScore += maxOptScore * (q.weightage || 1);

      const userAns = answers[q.id];
      if (userAns && userAns.optionId) {
        const selectedOpt = q.options?.find((o) => String(o.id) === String(userAns.optionId));
        if (selectedOpt) {
          totalScore += selectedOpt.score * (q.weightage || 1);
        }
      }
    });

    return {
      liveTotalScore: Math.round(totalScore * 100) / 100,
      liveMaxScore: Math.round(maxScore * 100) / 100,
    };
  }, [appraisalData, answers]);

  const grouped = useMemo(() => groupAppraisalQuestions(appraisalData?.questions || []), [appraisalData?.questions]);

  async function handleSaveChanges() {
    if (!selectedStaff || (appraisalData?.isVerified && !appraisalData?.needsReview)) return;
    setSavingResponses(true);
    try {
      const formattedAnswers = Object.values(answers);
      await api.saveVadminAppraisalResponses(selectedStaff, formattedAnswers);
      showNotification("Appraisal responses saved and score recalculated.", "success");
      // Reload details to sync server state
      await handleSelectFaculty(selectedStaff);
    } catch (err) {
      showNotification(err.message || "Failed to save response modifications.", "error");
    } finally {
      setSavingResponses(false);
    }
  }

  async function handleConfirmVerify() {
    if (!selectedStaff || (appraisalData?.isVerified && !appraisalData?.needsReview)) return;
    setVerifying(true);
    try {
      const formattedAnswers = Object.values(answers);
      await api.verifyAppraisal(selectedStaff, verificationRemarks, formattedAnswers);
      showNotification(`Faculty appraisal for ${appraisalData?.faculty?.name} successfully verified!`, "success");
      setShowVerifyModal(false);
      // Refresh list & current faculty details
      await loadFacultyList(selectedDept);
      await handleSelectFaculty(selectedStaff);
    } catch (err) {
      showNotification(err.message || "Failed to verify appraisal.", "error");
    } finally {
      setVerifying(false);
    }
  }

  async function handleConfirmReopen() {
    if (!reopenTarget) return;
    const reason = reopenReason.trim();
    if (!reason) {
      showNotification("Please enter a reason for reopening this appraisal.", "error");
      return;
    }
    setReopening(true);
    try {
      await api.reopenAppraisal(reopenTarget.username, reason);
      showNotification(`Appraisal for ${reopenTarget.name || reopenTarget.username} reopened successfully.`, "success");
      const reopenedUsername = reopenTarget.username;
      setReopenTarget(null);
      setReopenReason("");
      await loadFacultyList(selectedDept);
      if (selectedStaff === reopenedUsername) {
        setSelectedStaff(null);
        setAppraisalData(null);
      }
    } catch (err) {
      showNotification(err.message || "Failed to reopen appraisal.", "error");
    } finally {
      setReopening(false);
    }
  }

  const acad = appraisalData?.academicDetails || details || {};
  const isVerified = Boolean(appraisalData?.isVerified);
  const isVerifiedLocked = isVerified && !appraisalData?.needsReview;
  const viewSubmissionStatus = appraisalData?.submission?.submissionStatus || (appraisalData?.submission?.isSubmitted ? "Submitted" : "Not Submitted");
  const canReopenSelected = viewSubmissionStatus === "Submitted" || viewSubmissionStatus === "Resubmitted";

  // Helper to find current selected department object or code
  const currentDeptObj = departments.find((d) => (d.code || d.short_code) === selectedDept || d.name === selectedDept);
  const currentDeptCode = currentDeptObj?.code || currentDeptObj?.short_code || selectedDept;
  const currentDeptName = currentDeptObj?.name || selectedDept;

  // Verifier display string matching user reference (e.g. Dr.Prasanna Venkateshan, Asso. Prof/ECE)
  const verifierDisplayName = session
    ? `${session.name || session.username}${session.designation ? `, ${designationLabel(session.designation)}` : ""}${session.department ? `/${session.department}` : ""}`
    : "Dean / VAdmin";

  return (
    <div className="appraisal-tab-content" style={{ paddingBottom: "2rem" }}>
      {/* Department Selector Card */}
      <div className="card details-card" style={{ padding: "1.25rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
          <label style={{ fontWeight: "600", fontSize: "0.95rem" }}>Select Department:</label>
          <select
            className="input-styled"
            value={selectedDept}
            onChange={(e) => {
              setSelectedDept(e.target.value);
              setSelectedStaff(null);
            }}
            style={{ width: "280px" }}
          >
            {departments.map((d) => {
              const code = d.code || d.short_code || d.name;
              return (
                <option key={d.id || code} value={code}>
                  {d.name} {d.code ? `(${d.code})` : ""}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* VIEW 1: FACULTY LIST TABLE */}
      {!selectedStaff && (
        <div className="card details-card" style={{ padding: "1.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: "700" }}>
              Faculty List - {currentDeptCode}
            </h2>
          </div>

          {loadingList && (
            <div style={{ padding: "2rem", textAlign: "center", color: "var(--text-secondary)" }}>
              Loading faculty members...
            </div>
          )}

          {!loadingList && facultyList.length === 0 && (
            <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-secondary)" }}>
              <FileText size={40} style={{ opacity: 0.4, marginBottom: "0.5rem" }} />
              <p style={{ margin: 0 }}>No faculty members found in {currentDeptName} ({currentDeptCode}).</p>
            </div>
          )}

          {!loadingList && facultyList.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table className="pdf-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "var(--bg-secondary)", textTransform: "uppercase", fontSize: "0.75rem", letterSpacing: "0.05em", color: "var(--text-secondary)" }}>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>USERNAME</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>NAME</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>DESIGNATION</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "center" }}>STATUS</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {facultyList.map((f) => {
                    const verified = f.is_verified === 1 || f.verification_status === "VERIFIED";
                    const isSubmitted = Boolean(f.self_submitted);
                    const subStatus = f.submission_status || (isSubmitted ? "Submitted" : "Not Submitted");
                    const canReopenRow = f.role !== "admin" && (subStatus === "Submitted" || subStatus === "Resubmitted" || isSubmitted);

                    return (
                      <tr key={f.username} style={{ borderBottom: "1px solid var(--border-color)" }}>
                        <td style={{ padding: "1rem", fontWeight: "600" }}>{f.username}</td>
                        <td style={{ padding: "1rem", fontWeight: "600" }}>{f.name}</td>
                        <td style={{ padding: "1rem", color: "var(--text-secondary)" }}>{designationLabel(f.designation)}</td>
                        <td style={{ padding: "1rem", textAlign: "center" }}>
                          <div style={{ display: "inline-flex", flexWrap: "wrap", gap: "0.35rem", justifyContent: "center" }}>
                            {verified ? (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "0.3rem",
                                  background: "rgba(16, 185, 129, 0.15)",
                                  color: "#10b981",
                                  padding: "0.25rem 0.65rem",
                                  borderRadius: "12px",
                                  fontSize: "0.78rem",
                                  fontWeight: "700",
                                }}
                              >
                                <CheckCircle2 size={14} /> VERIFIED
                              </span>
                            ) : subStatus === "Reopened" ? (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "0.3rem",
                                  background: "rgba(245, 158, 11, 0.16)",
                                  color: "#b45309",
                                  padding: "0.25rem 0.65rem",
                                  borderRadius: "12px",
                                  fontSize: "0.78rem",
                                  fontWeight: "700",
                                }}
                              >
                                Reopened
                              </span>
                            ) : isSubmitted ? (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "0.3rem",
                                  background: "rgba(245, 158, 11, 0.15)",
                                  color: "#d97706",
                                  padding: "0.25rem 0.65rem",
                                  borderRadius: "12px",
                                  fontSize: "0.78rem",
                                  fontWeight: "600",
                                }}
                              >
                                {subStatus}
                              </span>
                            ) : (
                              <span
                                style={{
                                  background: "rgba(107, 114, 128, 0.12)",
                                  color: "var(--text-secondary)",
                                  padding: "0.25rem 0.65rem",
                                  borderRadius: "12px",
                                  fontSize: "0.78rem",
                                }}
                              >
                                Not Submitted
                              </span>
                            )}
                            {Boolean(f.needs_review) && (
                              <span
                                style={{
                                  background: "rgba(239, 68, 68, 0.12)",
                                  color: "#dc2626",
                                  padding: "0.25rem 0.55rem",
                                  borderRadius: "12px",
                                  fontSize: "0.74rem",
                                  fontWeight: "700",
                                }}
                              >
                                Needs Review
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "1rem", textAlign: "right" }}>
                          <div style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center" }}>
                            {canReopenRow && (
                              <button
                                type="button"
                                className="btn-outline-pdf"
                                onClick={() => { setReopenTarget(f); setReopenReason(""); }}
                                style={{
                                  padding: "0.4rem 0.85rem",
                                  fontSize: "0.82rem",
                                  borderColor: "#f59e0b",
                                  color: "#b45309",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "0.3rem",
                                }}
                              >
                                <RotateCcw size={14} /> Reopen Appraisal
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!isSubmitted && !verified}
                              title={!isSubmitted && !verified ? "Faculty has not submitted self-appraisal yet" : ""}
                              style={{
                                background: verified ? "#10b981" : isSubmitted ? "#3b82f6" : "var(--bg-secondary)",
                                color: verified || isSubmitted ? "#ffffff" : "var(--text-secondary)",
                                border: "none",
                                padding: "0.45rem 1.1rem",
                                borderRadius: "6px",
                                fontWeight: "600",
                                fontSize: "0.85rem",
                                cursor: isSubmitted || verified ? "pointer" : "not-allowed",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.35rem",
                                opacity: !isSubmitted && !verified ? 0.6 : 1,
                                transition: "all 0.15s ease",
                                boxShadow: verified ? "0 2px 6px rgba(16, 185, 129, 0.25)" : isSubmitted ? "0 2px 6px rgba(59, 130, 246, 0.3)" : "none",
                              }}
                              onClick={() => (isSubmitted || verified) && handleSelectFaculty(f.username)}
                            >
                              {verified ? (
                                <>
                                  <CheckCircle2 size={15} /> Verified
                                </>
                              ) : isSubmitted ? (
                                "Verify"
                              ) : (
                                subStatus
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: SELECTED FACULTY INSPECTION & EDITABLE APPRAISAL */}
      {selectedStaff && (
        <div>
          {/* Back Navigation & Status Bar */}
          <div style={{ marginBottom: "1rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
            <button
              type="button"
              className="btn-outline-pdf"
              onClick={() => {
                setSelectedStaff(null);
                setAppraisalData(null);
              }}
              style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontWeight: "600" }}
            >
              <ArrowLeft size={16} /> Back to Faculty List
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              {canReopenSelected && appraisalData?.faculty && (
                <button
                  type="button"
                  className="btn-outline-pdf"
                  onClick={() => { setReopenTarget(appraisalData.faculty); setReopenReason(""); }}
                  style={{
                    borderColor: "#f59e0b",
                    color: "#b45309",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.35rem",
                    fontWeight: "600",
                  }}
                >
                  <RotateCcw size={15} /> Reopen Appraisal
                </button>
              )}

              {isVerified && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    background: "#10b981",
                    color: "#ffffff",
                    padding: "0.4rem 1.1rem",
                    borderRadius: "20px",
                    fontWeight: "700",
                    fontSize: "0.88rem",
                  }}
                >
                  <CheckCircle2 size={16} /> VERIFIED BY {appraisalData?.verifiedBy || verifierDisplayName}
                </span>
              )}
            </div>
          </div>

          {appraisalData?.needsReview && (
            <div
              style={{
                padding: "0.85rem 1.1rem",
                marginBottom: "1rem",
                borderRadius: "8px",
                background: "rgba(245, 158, 11, 0.12)",
                borderLeft: "4px solid #f59e0b",
                fontSize: "0.88rem",
              }}
            >
              <strong>Review Requested:</strong> {appraisalData.reviewFlagReason || "This appraisal was reopened or resubmitted. Previous verification details were preserved; please review and re-verify."}
            </div>
          )}

          {loadingDetails && (
            <div className="card details-card" style={{ padding: "3rem", textAlign: "center" }}>
              <p style={{ color: "var(--text-secondary)" }}>Loading faculty appraisal details...</p>
            </div>
          )}

          {!loadingDetails && appraisalData && (
            <div id="appraisalTab" className="appraisal-tab-content">
              {/* 1. PROTECTED FIRST SECTION (FACULTY INFORMATION - READ ONLY) */}
              <FacultyDetailsForm
                details={details}
                onChange={() => {}} // Read-Only: No changes permitted
                disabled={true}
                readOnly={true}
                facultyInfo={appraisalData.faculty}
                department={appraisalData.faculty?.department}
              />

              {/* 2. APPRAISAL SECTIONS & QUESTION HIERARCHY */}
              {grouped.map((section) => (
                <div key={section.label} className="appraisal-section-block">
                  {/* Section Title Banner */}
                  <div className="section-banner">
                    <h3 className="section-banner-title">{section.label || "A. Self Appraisal"}</h3>
                  </div>

                  {section.subsections.map((subsection) => {
                    const isExpanded = expandedSubsections.has(subsection.key);
                    return (
                      <div key={subsection.key} className="appraisal-subsection-block">
                        {/* Accordion header */}
                        <button
                          type="button"
                          className="subsection-accordion-btn"
                          onClick={() => toggleSubsection(subsection.key)}
                          aria-expanded={isExpanded}
                        >
                          <span className="subsection-accordion-title">{subsection.label || "A.1 Self Development"}</span>
                          {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                        </button>

                        {isExpanded &&
                          subsection.groups.map((group) => (
                            <div key={group.key} className="appraisal-group-block">
                              {group.label && <h4 className="group-heading-title">{group.label}</h4>}
                              <div className="question-list-grid">
                                {group.questions.map((q) => {
                                  const globalIndex = appraisalData.questions.findIndex((item) => item.id === q.id);
                                  return (
                                    <StaffQuestionCard
                                      key={q.id}
                                      question={q}
                                      index={globalIndex}
                                      answer={answers[q.id] || { optionId: "", evidence: "" }}
                                      onSelectChange={handleOptionChange}
                                      onEvidenceChange={handleEvidenceChange}
                                      disabled={isVerifiedLocked}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                      </div>
                    );
                  })}
                </div>
              ))}

              {/* 3. ADDITIONAL ACHIEVEMENTS CARD */}
              <div className="card details-card" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
                <h4 style={{ margin: "0 0 0.85rem 0", fontSize: "1.05rem", fontWeight: "700" }}>Additional Achievements</h4>
                <textarea
                  className="input-styled"
                  rows={4}
                  value={
                    appraisalData?.submission?.additionalAchievements ||
                    appraisalData?.submission?.details?.additionalAchievements ||
                    acad.achievements ||
                    "No additional achievements reported."
                  }
                  disabled
                  readOnly
                  style={{ width: "100%", background: "var(--bg-secondary)", resize: "vertical", overflowY: "auto" }}
                />
              </div>

              {/* 4. REMARKS CARD */}
              <div className="card details-card" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
                <h4 style={{ margin: "0 0 0.85rem 0", fontSize: "1.05rem", fontWeight: "700" }}>Remarks</h4>
                <textarea
                  className="input-styled"
                  rows={3}
                  value={verificationRemarks}
                  onChange={(e) => setVerificationRemarks(e.target.value)}
                  disabled={isVerifiedLocked}
                  readOnly={isVerifiedLocked}
                  placeholder="Enter your remarks here..."
                  style={{ width: "100%" }}
                />
              </div>

              {/* 5. VERIFIED BY CARD */}
              <div className="card details-card" style={{ padding: "1.5rem", marginBottom: "1.5rem" }}>
                <h4 style={{ margin: "0 0 0.85rem 0", fontSize: "1.05rem", fontWeight: "700" }}>Verified By</h4>
                <input
                  type="text"
                  className="input-styled"
                  value={isVerified ? (appraisalData?.verifiedBy || verifierDisplayName) : verifierDisplayName}
                  disabled
                  readOnly
                  style={{ width: "100%" }}
                />
              </div>

              {/* 6. ACADEMIC PERFORMANCE INDEX (API) & VERIFY NOW BAR */}
              <div
                className="card details-card"
                style={{
                  padding: "1.25rem 1.5rem",
                  display: "flex",
                  justify: "space-between",
                  alignItems: "center",
                  gap: "1rem",
                  background: "rgba(99, 102, 241, 0.06)",
                  border: "1px solid var(--border-color)",
                  marginBottom: "1.5rem",
                  borderRadius: "12px",
                }}
              >
                <div style={{ fontSize: "1.1rem", fontWeight: "700", color: "var(--primary-color)" }}>
                  Academic Performance Index (API): {liveTotalScore.toFixed(2)}
                </div>

                <div>
                  {!isVerifiedLocked ? (
                    <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                      <button
                        type="button"
                        className="btn-outline-pdf"
                        onClick={handleSaveChanges}
                        disabled={savingResponses || verifying}
                        style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                      >
                        <Save size={16} /> {savingResponses ? "Saving…" : "Save Changes"}
                      </button>

                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => setShowVerifyModal(true)}
                        disabled={verifying}
                        style={{
                          background: "#10b981",
                          borderColor: "#10b981",
                          padding: "0.6rem 1.5rem",
                          fontSize: "0.95rem",
                          fontWeight: "700",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.4rem",
                          boxShadow: "0 2px 8px rgba(16, 185, 129, 0.3)",
                        }}
                      >
                        <ShieldCheck size={18} /> {appraisalData?.needsReview ? "Re-Verify Now" : "Verify Now"}
                      </button>
                    </div>
                  ) : (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.4rem",
                        background: "#10b981",
                        color: "#ffffff",
                        padding: "0.55rem 1.25rem",
                        borderRadius: "20px",
                        fontWeight: "700",
                        fontSize: "0.95rem",
                      }}
                    >
                      <CheckCircle2 size={18} /> VERIFIED
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VERIFICATION CONFIRMATION MODAL */}
      {showVerifyModal && (
        <div className="modal-backdrop" onClick={() => setShowVerifyModal(false)}>
          <div className="card" style={{ width: "100%", maxWidth: "520px", padding: "1.75rem", borderRadius: "12px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", borderBottom: "1px solid var(--border-color)", paddingBottom: "0.75rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <ShieldCheck size={22} style={{ color: "var(--primary-color)" }} />
                <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "700" }}>Verify Appraisal Confirmation</h3>
              </div>
              <button
                type="button"
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-secondary)" }}
                onClick={() => setShowVerifyModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ marginBottom: "1.25rem", fontSize: "0.95rem", lineHeight: "1.5" }}>
              <p style={{ margin: "0 0 0.75rem 0" }}>
                Are you sure you want to verify the appraisal for <strong>{appraisalData?.faculty?.name}</strong>?
              </p>
              <div style={{ padding: "0.75rem", background: "rgba(245, 158, 11, 0.1)", borderLeft: "4px solid #f59e0b", borderRadius: "4px", fontSize: "0.85rem", color: "var(--text-primary)" }}>
                <strong>Important:</strong> Once verified, further modifications to the faculty's appraisal responses will be permanently locked.
              </div>
            </div>

            <div className="field-group" style={{ marginBottom: "1.5rem" }}>
              <label style={{ fontWeight: "600", fontSize: "0.9rem" }}>VAdmin Audit Remarks & Notes (Optional)</label>
              <textarea
                className="input-styled"
                rows={3}
                value={verificationRemarks}
                onChange={(e) => setVerificationRemarks(e.target.value)}
                placeholder="Enter any audit verification notes or comments..."
                style={{ width: "100%", marginTop: "0.35rem" }}
              />
            </div>

            <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn-outline-pdf"
                onClick={() => setShowVerifyModal(false)}
                disabled={verifying}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleConfirmVerify}
                disabled={verifying}
                style={{ background: "#10b981", borderColor: "#10b981", display: "inline-flex", alignItems: "center", gap: "0.5rem" }}
              >
                <ShieldCheck size={18} /> {verifying ? "Verifying..." : "Confirm & Verify Appraisal"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* REOPEN APPRAISAL CONFIRMATION MODAL */}
      {reopenTarget && (
        <div className="modal-backdrop" onClick={() => !reopening && setReopenTarget(null)}>
          <div className="card" style={{ width: "100%", maxWidth: "520px", padding: "1.75rem", borderRadius: "12px" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.1rem", borderBottom: "1px solid var(--border-color)", paddingBottom: "0.75rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <RotateCcw size={22} style={{ color: "#d97706" }} />
                <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "700" }}>Reopen Faculty Appraisal</h3>
              </div>
              <button
                type="button"
                disabled={reopening}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-secondary)" }}
                onClick={() => setReopenTarget(null)}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ margin: "0 0 0.85rem 0", fontSize: "0.92rem", lineHeight: 1.5 }}>
              Are you sure you want to reopen the appraisal for <strong>{reopenTarget.name || reopenTarget.username}</strong> ({reopenTarget.username})? Existing faculty responses and evaluations will be preserved, and evaluations will be flagged for review.
            </p>

            <div className="field-group" style={{ marginBottom: "1.25rem" }}>
              <label style={{ fontWeight: "600", fontSize: "0.9rem" }}>Reason for Reopening *</label>
              <textarea
                className="input-styled"
                rows={3}
                required
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Enter official reason for reopening this appraisal..."
                style={{ width: "100%", marginTop: "0.35rem" }}
              />
            </div>

            <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
              <button type="button" className="btn-outline-pdf" disabled={reopening} onClick={() => setReopenTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-warning-solid"
                disabled={reopening || !reopenReason.trim()}
                onClick={handleConfirmReopen}
                style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}
              >
                <RotateCcw size={16} /> {reopening ? "Reopening…" : "Confirm Reopen Appraisal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
