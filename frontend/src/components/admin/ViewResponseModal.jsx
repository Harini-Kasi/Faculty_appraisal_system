import React, { useEffect, useState } from "react";
import { X, FileDown, User, Building2, GraduationCap, Calendar, Award, CheckCircle2 } from "lucide-react";
import { designationLabel } from "../../utils/storage";
import { generateSubmissionReport } from "../../utils/pdfReport";
import { api } from "../../utils/api";

const PRINCIPAL_ELIGIBLE_DESIGNATIONS = new Set(["professor", "associate professor"]);

function isPrincipalEligibleDesignation(designation) {
  return PRINCIPAL_ELIGIBLE_DESIGNATIONS.has(String(designation || "").trim().toLowerCase());
}

export default function ViewResponseModal({ submission, isPrincipalLedger = false, onClose }) {
  const [ledgerDetails, setLedgerDetails] = useState(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [ledgerError, setLedgerError] = useState("");

  useEffect(() => {
    if (!isPrincipalLedger || !submission?.username) {
      setLedgerDetails(null);
      setLedgerError("");
      setLoadingLedger(false);
      return;
    }
    let cancelled = false;
    setLoadingLedger(true);
    setLedgerError("");
    api
      .getPrincipalLedgerResponse(submission.username, submission.appraisalCycle)
      .then((res) => {
        if (!cancelled) setLedgerDetails(res);
      })
      .catch((err) => {
        if (!cancelled) setLedgerError(err.message || "Could not load evaluation details.");
      })
      .finally(() => {
        if (!cancelled) setLoadingLedger(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isPrincipalLedger, submission?.username, submission?.appraisalCycle]);

  if (!submission) return null;

  const isPrincipalEligible = isPrincipalEligibleDesignation(submission.designation);
  const hodSection = ledgerDetails?.hodSection || null;
  const principalSection = ledgerDetails?.principalSection || null;

  const dateStr = submission.submittedAt
    ? new Date(submission.submittedAt).toLocaleString()
    : "Recently submitted";

  const handleDownloadPDF = () => {
    generateSubmissionReport(submission);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="response-modal-content" onClick={(e) => e.stopPropagation()}>
        <header className="response-modal-header">
          <div className="header-left">
            <div className="modal-avatar">
              <User size={24} />
            </div>
            <div>
              <h2 className="modal-staff-name">{submission.staffName}</h2>
              <div className="modal-staff-meta">
                <span>{submission.username}</span> • <span>{submission.department}</span> • <span>{designationLabel(submission.designation)}</span>
              </div>
            </div>
          </div>

          <div className="header-right">
            <div className="modal-score-badge">
              <Award size={18} />
              <span>Score: {submission.totalScore} / {submission.maxScore}</span>
            </div>
            <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close modal">
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="response-modal-body">
          {/* Submission Timestamp & Overview */}
          <div className="modal-meta-bar card">
            <div className="meta-bar-item">
              <Calendar size={16} />
              <span>Submitted on: {dateStr}</span>
            </div>
            <div className="meta-bar-item">
              <CheckCircle2 size={16} style={{ color: "var(--success)" }} />
              <span>Status: Verified & Submitted</span>
            </div>
          </div>

          {/* Faculty Details Section */}
          {submission.details && (
            <div className="modal-section card">
              <h3 className="modal-section-title">Faculty Details</h3>
              <div className="modal-details-grid">
                <div className="modal-detail-item">
                  <span className="modal-detail-label">Area of Specialization</span>
                  <span className="modal-detail-val">{submission.details.areaOfSpecialization || "—"}</span>
                </div>
                <div className="modal-detail-item">
                  <span className="modal-detail-label">Tutorship</span>
                  <span className="modal-detail-val">{submission.details.tutorship || "—"}</span>
                </div>
                <div className="modal-detail-item">
                  <span className="modal-detail-label">Teaching Experience</span>
                  <span className="modal-detail-val">{submission.details.teachingExperience ? `${submission.details.teachingExperience} Years` : "—"}</span>
                </div>
                <div className="modal-detail-item">
                  <span className="modal-detail-label">Industry Experience</span>
                  <span className="modal-detail-val">{submission.details.industryExperience ? `${submission.details.industryExperience} Years` : "—"}</span>
                </div>
                <div className="modal-detail-item">
                  <span className="modal-detail-label">Courses Taught (Odd Sem)</span>
                  <span className="modal-detail-val">{submission.details.coursesTaughtOdd || "—"}</span>
                </div>
                <div className="modal-detail-item">
                  <span className="modal-detail-label">Courses Taught (Even Sem)</span>
                  <span className="modal-detail-val">{submission.details.coursesTaughtEven || "—"}</span>
                </div>
                <div className="modal-detail-item">
                  <span className="modal-detail-label">UG Projects Guided</span>
                  <span className="modal-detail-val">{submission.details.ugProjectsGuided ?? "—"}</span>
                </div>
                <div className="modal-detail-item">
                  <span className="modal-detail-label">PG Projects Guided</span>
                  <span className="modal-detail-val">{submission.details.pgProjectsGuided ?? "—"}</span>
                </div>
              </div>
            </div>
          )}

          {/* Appraisal Questions & Responses */}
          <div className="modal-section card">
            <h3 className="modal-section-title">Submitted Evaluation Responses</h3>
            <div className="modal-questions-list">
              {submission.answers && submission.answers.length > 0 ? (
                submission.answers.map((ans, i) => (
                  <div key={i} className="response-question-card">
                    <div className="rq-header">
                      <span className="rq-index">Q{String(i + 1).padStart(2, "0")}</span>
                      <p className="rq-text">{ans.questionText}</p>
                    </div>

                    <div className="rq-body-grid">
                      <div className="rq-field">
                        <span className="rq-field-label">Selected Rating:</span>
                        <span className="rq-rating-badge">{ans.selectedOption || "—"}</span>
                      </div>

                      <div className="rq-field">
                        <span className="rq-field-label">Score Awarded:</span>
                        <span className="rq-score-badge">{ans.questionScore ?? ans.optionScore ?? 0}</span>
                      </div>
                    </div>

                    <div className="rq-evidence-box">
                      <span className="rq-evidence-label">Supporting Evidence:</span>
                      <p className="rq-evidence-text">{ans.evidence ? `"${ans.evidence}"` : "No evidence provided."}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="no-data-msg">No response answers available for this submission.</p>
              )}
            </div>
          </div>

          {(submission.additionalAchievements || submission.details?.additionalAchievements) && (
            <div className="modal-section card">
              <h3 className="modal-section-title">Additional Achievements</h3>
              <div
                style={{
                  whiteSpace: "pre-wrap",
                  lineHeight: 1.55,
                  fontSize: "0.9rem",
                  background: "var(--bg-secondary)",
                  padding: "0.85rem 1rem",
                  borderRadius: "8px",
                  border: "1px solid var(--border-color)",
                }}
              >
                {submission.additionalAchievements || submission.details?.additionalAchievements}
              </div>
            </div>
          )}

          {isPrincipalLedger && (
            <>
              {/* Section 2 – HOD Evaluation Response */}
              <div className="modal-section card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
                  <h3 className="modal-section-title" style={{ margin: 0 }}>
                    Section 2 – HOD Evaluation Response
                  </h3>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                    {hodSection?.tutorshipLabel && (
                      <span className="sub-dept-badge">{hodSection.tutorshipLabel}</span>
                    )}
                    {!loadingLedger && (
                      hodSection?.isSubmitted ? (
                        <span className="sub-score-badge" style={{ fontSize: "0.84rem" }}>
                          Total HOD Score: {Number(hodSection.totalScore ?? 0).toFixed(2)}
                          {hodSection.maxScore !== null && hodSection.maxScore !== undefined
                            ? ` / ${Number(hodSection.maxScore).toFixed(2)}`
                            : ""}
                        </span>
                      ) : (
                        <span style={{ background: "#FFF0E5", color: "#B45309", padding: "0.25rem 0.65rem", borderRadius: "9999px", fontSize: "0.78rem", fontWeight: "600" }}>
                          HOD Evaluation Pending
                        </span>
                      )
                    )}
                  </div>
                </div>

                {loadingLedger && <p className="no-data-msg">Loading HOD evaluation details…</p>}
                {!loadingLedger && ledgerError && <p className="no-data-msg">{ledgerError}</p>}
                {!loadingLedger && !ledgerError && !hodSection?.isSubmitted && (
                  <p className="no-data-msg" style={{ color: "#B45309", background: "#FFF0E5", borderRadius: "8px", padding: "0.85rem 1rem", fontWeight: "600" }}>
                    HOD Evaluation Pending
                  </p>
                )}
                {!loadingLedger && !ledgerError && hodSection?.isSubmitted && (
                  <>
                    <div className="modal-questions-list">
                      {Array.isArray(hodSection.questions) && hodSection.questions.length > 0 ? (
                        hodSection.questions.map((q, idx) => (
                          <div key={q.questionId || idx} className="response-question-card">
                            <div className="rq-header">
                              <span className="rq-index">{q.questionCode || `Q${String(idx + 1).padStart(2, "0")}`}</span>
                              <p className="rq-text">{q.questionText}</p>
                            </div>
                            <div className="rq-body-grid" style={{ flexWrap: "wrap", rowGap: "0.65rem" }}>
                              <div className="rq-field">
                                <span className="rq-field-label">Selected Rating:</span>
                                <span className="rq-rating-badge">{q.selectedRating || "—"}</span>
                              </div>
                              <div className="rq-field">
                                <span className="rq-field-label">Weightage:</span>
                                <span className="rq-rating-badge">{q.weightage ?? "—"}</span>
                              </div>
                              <div className="rq-field">
                                <span className="rq-field-label">Awarded Marks:</span>
                                <span className="rq-score-badge">
                                  {q.awardedMarks !== null && q.awardedMarks !== undefined ? q.awardedMarks : 0}
                                  {q.maxWeightedMarks !== null && q.maxWeightedMarks !== undefined ? ` / ${q.maxWeightedMarks}` : ""}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="no-data-msg">
                          Submitted HOD Score: {Number(hodSection.totalScore ?? 0).toFixed(2)}
                          {hodSection.maxScore !== null && hodSection.maxScore !== undefined ? ` / ${Number(hodSection.maxScore).toFixed(2)}` : ""}
                        </p>
                      )}
                    </div>
                    {hodSection.remarks && (
                      <div className="rq-evidence-box" style={{ marginTop: "0.75rem" }}>
                        <span className="rq-evidence-label">HOD Comments / Remarks:</span>
                        <p className="rq-evidence-text">{hodSection.remarks}</p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Section 3 – Principal Evaluation Response (Professors & Associate Professors only) */}
              {isPrincipalEligible && (
                <div className="modal-section card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
                    <h3 className="modal-section-title" style={{ margin: 0 }}>
                      Section 3 – Principal Evaluation Response
                    </h3>
                    {!loadingLedger && (
                      principalSection?.isSubmitted ? (
                        <span className="sub-score-badge" style={{ fontSize: "0.84rem" }}>
                          Total Principal Score: {Number(principalSection.totalScore ?? 0)} / {principalSection.maxScore}
                        </span>
                      ) : (
                        <span style={{ background: "#FFF0E5", color: "#B45309", padding: "0.25rem 0.65rem", borderRadius: "9999px", fontSize: "0.78rem", fontWeight: "600" }}>
                          Principal Evaluation Pending
                        </span>
                      )
                    )}
                  </div>

                  {loadingLedger && <p className="no-data-msg">Loading Principal evaluation details…</p>}
                  {!loadingLedger && !ledgerError && !principalSection?.isSubmitted && (
                    <p className="no-data-msg" style={{ color: "#B45309", background: "#FFF0E5", borderRadius: "8px", padding: "0.85rem 1rem", fontWeight: "600" }}>
                      Principal Evaluation Pending
                    </p>
                  )}
                  {!loadingLedger && !ledgerError && principalSection?.isSubmitted && (
                    <>
                      <div className="modal-questions-list">
                        {(principalSection.questions || []).map((q, idx) => (
                          <div key={q.code || idx} className="response-question-card">
                            <div className="rq-header">
                              <span className="rq-index">{q.code}</span>
                              <p className="rq-text">{q.questionText} ({q.minMark}–{q.maxMark})</p>
                            </div>
                            <div className="rq-body-grid" style={{ flexWrap: "wrap", rowGap: "0.65rem" }}>
                              <div className="rq-field">
                                <span className="rq-field-label">Selected Rating:</span>
                                <span className="rq-rating-badge">
                                  {q.selectedRating !== null && q.selectedRating !== undefined ? `${q.selectedRating} / ${q.maxMark}` : "—"}
                                </span>
                              </div>
                              <div className="rq-field">
                                <span className="rq-field-label">Weightage:</span>
                                <span className="rq-rating-badge">{q.weightage}</span>
                              </div>
                              <div className="rq-field">
                                <span className="rq-field-label">Awarded Marks:</span>
                                <span className="rq-score-badge">
                                  {q.awardedMarks !== null && q.awardedMarks !== undefined ? q.awardedMarks : 0} / {q.maxWeightedMarks}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      {principalSection.remarks && (
                        <div className="rq-evidence-box" style={{ marginTop: "0.75rem" }}>
                          <span className="rq-evidence-label">Principal Comments / Remarks:</span>
                          <p className="rq-evidence-text">{principalSection.remarks}</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <footer className="response-modal-footer">
          <button type="button" className="btn-outline-pdf" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn-submit-pdf" onClick={handleDownloadPDF}>
            <FileDown size={16} />
            Download PDF Report
          </button>
        </footer>
      </div>
    </div>
  );
}
