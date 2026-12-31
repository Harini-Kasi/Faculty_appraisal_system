import React, { useState } from "react";
import { Eye, FileDown, User, Calendar, Award, RotateCcw } from "lucide-react";
import { designationLabel } from "../utils/storage";
import { generateSubmissionReport } from "../utils/pdfReport";
import { useNotification } from "../context/NotificationContext";
import ViewResponseModal from "./admin/ViewResponseModal";

const PRINCIPAL_ELIGIBLE_DESIGNATIONS = new Set(["professor", "associate professor"]);

function isPrincipalEligibleDesignation(designation) {
  return PRINCIPAL_ELIGIBLE_DESIGNATIONS.has(String(designation || "").trim().toLowerCase());
}

export function PendingSubmissionCard({ faculty }) {
  return (
    <div className="pdf-submission-card card">
      <div className="sub-card-left">
        <div className="sub-avatar">
          <User size={22} />
        </div>
        <div className="sub-info">
          <div className="sub-name-row">
            <h3 className="sub-staff-name">{faculty.staffName || faculty.name}</h3>
            <span className="sub-dept-badge">{faculty.department}</span>
          </div>
          <div className="sub-meta-row">
            <span className="sub-meta-item">{faculty.username}</span>
            <span className="sub-bullet">•</span>
            <span className="sub-meta-item">{designationLabel(faculty.designation)}</span>
          </div>
        </div>
      </div>

      <div className="sub-card-right">
        <span className="pending-faculty-badge">PENDING</span>
      </div>
    </div>
  );
}

export default function SubmissionCard({
  submission,
  hideWeightage = false,
  showReportButton = true,
  canReopen = false,
  isPrincipalLedger = false,
  onReopen = null,
}) {
  const [showModal, setShowModal] = useState(false);
  const [generating, setGenerating] = useState(false);
  const { showNotification } = useNotification();
  const statusText = submission.submissionStatus || (submission.isSubmitted ? "Submitted" : "Not Submitted");
  const isReopenEligible = canReopen && typeof onReopen === "function" && (statusText === "Submitted" || statusText === "Resubmitted");
  
  const dateStr = submission.submittedAt
    ? new Date(submission.submittedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

  function handleGenerateReport(event) {
    event.stopPropagation();
    setGenerating(true);
    try {
      generateSubmissionReport(submission);
    } catch (err) {
      showNotification(err.message || "Could not generate the PDF report.", "error");
    } finally {
      setGenerating(false);
    }
  }

  const selfIsSubmitted = Boolean(
    submission.isSubmitted ||
      statusText === "Submitted" ||
      statusText === "Resubmitted"
  ) && Number(submission.maxScore) > 0;
  const selfObtainedDisplay = Number(submission.maxScore) === 70
    ? Number(submission.apiScore ?? submission.totalScore ?? 0).toFixed(2)
    : submission.totalScore;
  const hodSummary = submission.hodSummary || null;
  const principalSummary = submission.principalSummary || null;
  const showPrincipalScore = isPrincipalLedger && isPrincipalEligibleDesignation(submission.designation);

  const pendingBadgeStyle = {
    background: "#FFF0E5",
    color: "#B45309",
    padding: "0.15rem 0.5rem",
    borderRadius: "9999px",
    fontSize: "0.72rem",
    fontWeight: "600",
    lineHeight: "1.2",
  };

  const statusBadge = (
    <span
      className="sub-dept-badge"
      style={{
        background: statusText === "Reopened" ? "rgba(245, 158, 11, 0.15)" : "rgba(16, 185, 129, 0.12)",
        color: statusText === "Reopened" ? "#b45309" : "#059669",
      }}
    >
      {statusText}
    </span>
  );

  const actionButtons = (
    <div className="sub-actions-row">
      <button
        type="button"
        className="btn-view-response"
        onClick={() => setShowModal(true)}
        title="View complete submitted appraisal response"
      >
        <Eye size={16} />
        View Response
      </button>

      {showReportButton && (
        <button
          type="button"
          className="btn-download-report"
          onClick={handleGenerateReport}
          disabled={generating}
          title={`Generate PDF report for ${submission.staffName}`}
        >
          <FileDown size={16} />
          {generating ? "Generating…" : "PDF Report"}
        </button>
      )}

      {isReopenEligible && (
        <button
          type="button"
          className="btn-outline-pdf"
          onClick={() => onReopen(submission)}
          style={{ borderColor: "#f59e0b", color: "#b45309", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
          title={`Reopen appraisal for ${submission.staffName}`}
        >
          <RotateCcw size={15} />
          Reopen Appraisal
        </button>
      )}
    </div>
  );

  return (
    <>
      {!isPrincipalLedger ? (
        <div className="pdf-submission-card card">
          <div className="sub-card-left">
            <div className="sub-avatar">
              <User size={22} />
            </div>
            <div className="sub-info">
              <div className="sub-name-row">
                <h3 className="sub-staff-name">{submission.staffName}</h3>
                <span className="sub-dept-badge">{submission.department}</span>
                {statusBadge}
              </div>
              <div className="sub-meta-row">
                <span className="sub-meta-item">{submission.username}</span>
                <span className="sub-bullet">•</span>
                <span className="sub-meta-item">{designationLabel(submission.designation)}</span>
                <span className="sub-bullet">•</span>
                <span className="sub-meta-item">
                  <Calendar size={13} style={{ marginRight: 4, display: "inline" }} />
                  {dateStr}
                </span>
              </div>
            </div>
          </div>

          <div className="sub-card-right">
            <div className="sub-score-badge">
              <Award size={16} />
              <span className="sub-score-num">
                {Number(submission.maxScore) === 70
                  ? `${hideWeightage ? "Academic Performance Index (API): " : ""}${Number(submission.apiScore ?? submission.totalScore ?? 0).toFixed(2)}`
                  : submission.totalScore}
              </span>
              {!(hideWeightage && Number(submission.maxScore) === 70) && (
                <span className="sub-score-max">/ {submission.maxScore}</span>
              )}
            </div>
            {actionButtons}
          </div>
        </div>
      ) : (
        <div className="pdf-submission-card pdf-submission-card--principal card">
          {/* Row 1: Left (Avatar, Name, Dept, Status) | Right (Self-Appraisal Score, HOD Evaluation Score) */}
          <div className="principal-card-row principal-card-row-top">
            <div className="principal-card-row-left">
              <div className="sub-avatar">
                <User size={20} />
              </div>
              <div className="sub-name-row" style={{ flexWrap: "wrap" }}>
                <h3 className="sub-staff-name">{submission.staffName}</h3>
                <span className="sub-dept-badge">{submission.department}</span>
                {statusBadge}
              </div>
            </div>

            <div className="principal-card-row-right">
              <div className="sub-score-badge principal-score-pill" title="Self-Appraisal Score">
                <Award size={14} />
                <span className="principal-score-label">Self-Appraisal Score:</span>
                {selfIsSubmitted ? (
                  <>
                    <span className="sub-score-num">{selfObtainedDisplay}</span>
                    <span className="sub-score-max">/ {submission.maxScore}</span>
                  </>
                ) : (
                  <span style={pendingBadgeStyle}>Pending</span>
                )}
              </div>

              <div className="sub-score-badge principal-score-pill" title="HOD Evaluation Score">
                <Award size={14} />
                <span className="principal-score-label">HOD Evaluation Score:</span>
                {hodSummary?.isSubmitted ? (
                  <>
                    <span className="sub-score-num">{Number(hodSummary.score ?? 0).toFixed(2)}</span>
                    {hodSummary.maxScore !== null && hodSummary.maxScore !== undefined && (
                      <span className="sub-score-max">/ {Number(hodSummary.maxScore).toFixed(2)}</span>
                    )}
                  </>
                ) : (
                  <span style={pendingBadgeStyle}>Pending</span>
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Left (Staff ID, Designation, Date) | Right (Principal Score if eligible, View Response, PDF Report) */}
          <div className="principal-card-row principal-card-row-bottom">
            <div className="principal-card-row-left principal-card-meta">
              <div className="sub-meta-row" style={{ flexWrap: "wrap" }}>
                <span className="sub-meta-item">{submission.username}</span>
                <span className="sub-bullet">•</span>
                <span className="sub-meta-item">{designationLabel(submission.designation)}</span>
                <span className="sub-bullet">•</span>
                <span className="sub-meta-item">
                  <Calendar size={13} style={{ marginRight: 4, display: "inline" }} />
                  {dateStr}
                </span>
              </div>
            </div>

            <div className="principal-card-row-right">
              {showPrincipalScore && (
                <div className="sub-score-badge principal-score-pill" title="Principal Evaluation Score">
                  <Award size={14} />
                  <span className="principal-score-label">Principal Evaluation Score:</span>
                  {principalSummary?.isSubmitted ? (
                    <>
                      <span className="sub-score-num">{Number(principalSummary.score ?? 0)}</span>
                      <span className="sub-score-max">/ {principalSummary.maxScore}</span>
                    </>
                  ) : (
                    <span style={pendingBadgeStyle}>Pending</span>
                  )}
                </div>
              )}
              {actionButtons}
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <ViewResponseModal
          submission={submission}
          isPrincipalLedger={isPrincipalLedger}
          onClose={() => setShowModal(false)}
        />
      )}
    </>
  );
}
