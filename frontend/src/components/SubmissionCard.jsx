import React, { useState } from "react";
import { Eye, FileDown, User, Calendar, Award, RotateCcw } from "lucide-react";
import { designationLabel } from "../utils/storage";
import { generateSubmissionReport } from "../utils/pdfReport";
import { useNotification } from "../context/NotificationContext";
import ViewResponseModal from "./admin/ViewResponseModal";

export default function SubmissionCard({ submission, hideWeightage = false, showReportButton = true, canReopen = false, onReopen = null }) {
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

  return (
    <>
      <div className="pdf-submission-card card">
        <div className="sub-card-left">
          <div className="sub-avatar">
            <User size={22} />
          </div>
          <div className="sub-info">
            <div className="sub-name-row">
              <h3 className="sub-staff-name">{submission.staffName}</h3>
              <span className="sub-dept-badge">{submission.department}</span>
              <span
                className="sub-dept-badge"
                style={{
                  background: statusText === "Reopened" ? "rgba(245, 158, 11, 0.15)" : "rgba(16, 185, 129, 0.12)",
                  color: statusText === "Reopened" ? "#b45309" : "#059669",
                }}
              >
                {statusText}
              </span>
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
        </div>
      </div>

      {showModal && (
        <ViewResponseModal submission={submission} onClose={() => setShowModal(false)} />
      )}
    </>
  );
}
