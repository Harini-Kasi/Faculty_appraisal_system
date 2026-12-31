import { useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { useNotification } from "../../context/NotificationContext";
import { api } from "../../utils/api";

export default function ReopenAllAppraisalsButton({ onReopened = null }) {
  const { showNotification } = useNotification();
  const [checking, setChecking] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [eligibleCount, setEligibleCount] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  async function handleOpenConfirm() {
    if (checking || reopening) return;
    setChecking(true);
    try {
      const data = await api.getBulkReopenCount();
      const count = Number(data?.count || 0);
      if (count <= 0) {
        showNotification("No submitted appraisals are available to reopen.", "info");
        return;
      }
      setEligibleCount(count);
      setShowConfirmModal(true);
    } catch (err) {
      showNotification(err.message || "Could not check submitted appraisals.", "error");
    } finally {
      setChecking(false);
    }
  }

  async function handleConfirmBulkReopen() {
    if (reopening) return;
    setReopening(true);
    try {
      const res = await api.bulkReopenAppraisals("Bulk appraisal reopen by administrator");
      const count = Number(res?.reopenedCount || 0);
      if (count <= 0) {
        showNotification(res?.message || "No submitted appraisals are available to reopen.", "info");
      } else {
        showNotification(
          res?.message || `Successfully reopened appraisals for ${count} faculty members.`,
          "success"
        );
      }
      setShowConfirmModal(false);
      setEligibleCount(null);
      if (typeof onReopened === "function") {
        onReopened(res);
      }
    } catch (err) {
      showNotification(err.message || "Failed to reopen appraisals.", "error");
    } finally {
      setReopening(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn-outline-pdf"
        disabled={checking || reopening}
        onClick={handleOpenConfirm}
        style={{
          borderColor: "#f59e0b",
          color: "#b45309",
          display: "inline-flex",
          alignItems: "center",
          gap: "0.35rem",
        }}
        title="Reopen all submitted and resubmitted faculty appraisals in the current cycle"
      >
        <RotateCcw size={15} />
        {checking ? "Checking…" : "Reopen All Appraisals"}
      </button>

      {showConfirmModal && (
        <div
          className="modal-backdrop"
          onClick={() => !reopening && setShowConfirmModal(false)}
        >
          <div
            className="action-modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "520px" }}
          >
            <div className="action-modal-header info">
              <div className="action-modal-title-group">
                <div className="action-modal-icon-badge">
                  <RotateCcw size={22} />
                </div>
                <div>
                  <h3 className="action-modal-title">Reopen All Appraisals?</h3>
                  <div className="action-modal-subtitle">
                    Eligible appraisals to reopen: {eligibleCount}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="action-modal-close"
                disabled={reopening}
                onClick={() => setShowConfirmModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="action-modal-body">
              <p style={{ margin: "0 0 0.85rem 0", fontSize: "0.92rem", lineHeight: 1.5 }}>
                This action will reopen all submitted and resubmitted faculty appraisals in the current appraisal cycle. Faculty members will be allowed to edit their existing responses and submit them again. Previously entered responses will be preserved.
              </p>

              <div
                style={{
                  background: "#FFF0E5",
                  color: "#B45309",
                  border: "1px solid rgba(180, 83, 9, 0.25)",
                  borderRadius: "8px",
                  padding: "0.7rem 0.9rem",
                  fontSize: "0.88rem",
                  fontWeight: 600,
                }}
              >
                {eligibleCount} faculty {eligibleCount === 1 ? "appraisal" : "appraisals"} will be reopened.
              </div>
            </div>

            <div className="action-modal-footer">
              <button
                type="button"
                className="btn-modal-cancel"
                disabled={reopening}
                onClick={() => setShowConfirmModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-warning-solid"
                disabled={reopening}
                onClick={handleConfirmBulkReopen}
              >
                <RotateCcw size={16} />
                {reopening ? "Reopening…" : "Reopen All Appraisals"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
