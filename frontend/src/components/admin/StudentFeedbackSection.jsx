import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Search,
  Upload,
  X,
} from "lucide-react";
import { ANALYTICS_DEPARTMENTS, DESIGNATIONS } from "../../utils/constants";
import { designationLabel } from "../../utils/storage";
import { useNotification } from "../../context/NotificationContext";
import { api } from "../../utils/api";

function formatTs(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StudentFeedbackSection({ refreshKey = 0 }) {
  const { showNotification } = useNotification();
  const fileInputRef = useRef(null);

  const [subView, setSubView] = useState("records"); // 'records' | 'history'
  const [records, setRecords] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const [deptFilter, setDeptFilter] = useState("");
  const [desigFilter, setDesigFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [recRows, histRows] = await Promise.all([
        api.getStudentFeedbackRecords({
          department: deptFilter,
          designation: desigFilter,
        }),
        api.getStudentFeedbackHistory(),
      ]);
      setRecords(Array.isArray(recRows) ? recRows : []);
      setHistory(Array.isArray(histRows) ? histRows : []);
    } catch (err) {
      showNotification(err.message || "Failed to load student feedback data.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptFilter, desigFilter, refreshKey]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      const name = String(r.staffName || "").toLowerCase();
      const code = String(r.username || "").toLowerCase();
      const dept = String(r.department || "").toLowerCase();
      const desig = String(r.designation || "").toLowerCase();
      return name.includes(q) || code.includes(q) || dept.includes(q) || desig.includes(q);
    });
  }, [records, searchQuery]);

  async function handleDownloadTemplate() {
    setDownloadingTemplate(true);
    try {
      await api.downloadStudentFeedbackTemplate();
      showNotification("Student Feedback template downloaded.", "success");
    } catch (err) {
      showNotification(err.message || "Could not download template.", "error");
    } finally {
      setDownloadingTemplate(false);
    }
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      showNotification("Please upload a valid .xlsx Excel file.", "error");
      return;
    }

    setSelectedFile(file);
    setPreviewData(null);
    setReplaceConfirmed(false);
    setPreviewing(true);
    try {
      const data = await api.previewStudentFeedbackUpload(file);
      setPreviewData(data);
    } catch (err) {
      setSelectedFile(null);
      showNotification(err.message || "Could not validate the uploaded file.", "error");
    } finally {
      setPreviewing(false);
    }
  }

  function handleClosePreview() {
    if (importing) return;
    setPreviewData(null);
    setSelectedFile(null);
    setReplaceConfirmed(false);
  }

  async function handleConfirmImport() {
    if (!selectedFile || !previewData || importing) return;
    if (previewData.errorCount > 0) {
      showNotification("Resolve all validation errors before importing.", "error");
      return;
    }
    if (previewData.existingConflictCount > 0 && !replaceConfirmed) {
      showNotification(
        "Please confirm replacing existing student feedback scores before importing.",
        "error"
      );
      return;
    }

    setImporting(true);
    try {
      const res = await api.importStudentFeedbackUpload(
        selectedFile,
        replaceConfirmed,
        previewData.appraisalCycle
      );
      showNotification(
        `Imported student feedback: ${res.insertedCount} inserted, ${res.updatedCount} updated.`,
        "success"
      );
      setPreviewData(null);
      setSelectedFile(null);
      setReplaceConfirmed(false);
      await loadData();
    } catch (err) {
      showNotification(err.message || "Failed to import student feedback.", "error");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="settings-module-stack">
      {/* Toolbar */}
      <div className="card details-card settings-toolbar-card">
        <div className="settings-toolbar-row">
          <div>
            <h3 className="settings-card-heading">Student Feedback Import &amp; Records</h3>
            <p className="settings-card-subtext">
              Upload Excel (.xlsx) files with Staff Code, Staff Name, and FB (0–5). Server calculates score out of 10 via ROUND(FB × 2, 0).
            </p>
          </div>

          <div className="settings-toolbar-actions">
            <button
              type="button"
              className="btn-outline-pdf"
              disabled={downloadingTemplate}
              onClick={handleDownloadTemplate}
            >
              <Download size={16} />
              {downloadingTemplate ? "Downloading…" : "Download Template"}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              style={{ display: "none" }}
              onChange={handleFileSelected}
            />
            <button
              type="button"
              className="btn-primary"
              disabled={previewing || importing}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} />
              {previewing ? "Validating…" : "Upload Student Feedback File"}
            </button>
          </div>
        </div>

        <div className="settings-subview-toggle">
          <button
            type="button"
            className={`btn-table-action${subView === "records" ? " btn-active-action" : ""}`}
            onClick={() => setSubView("records")}
          >
            <FileSpreadsheet size={15} />
            <span>View Uploaded Feedback ({records.length})</span>
          </button>
          <button
            type="button"
            className={`btn-table-action${subView === "history" ? " btn-active-action" : ""}`}
            onClick={() => setSubView("history")}
          >
            <History size={15} />
            <span>Upload History ({history.length})</span>
          </button>
        </div>
      </div>

      {/* Upload Preview & Row Validation */}
      {previewData && (
        <div className="card details-card settings-preview-card">
          <div className="settings-toolbar-row" style={{ marginBottom: "1rem" }}>
            <div>
              <h4 className="settings-card-heading">
                Upload Preview — {previewData.filename}
              </h4>
              <p className="settings-card-subtext">
                Worksheet: <strong>{previewData.worksheetName}</strong> • Appraisal Cycle:{" "}
                <strong>{previewData.appraisalCycle}</strong>
              </p>
            </div>
            <button
              type="button"
              className="btn-modal-cancel"
              disabled={importing}
              onClick={handleClosePreview}
            >
              <X size={15} /> Close Preview
            </button>
          </div>

          <div className="settings-preview-stats">
            <span className="settings-stat-pill settings-stat-pill--neutral">
              Total Rows: {previewData.totalRows}
            </span>
            <span className="settings-stat-pill settings-stat-pill--valid">
              Valid: {previewData.validCount}
            </span>
            <span
              className={`settings-stat-pill ${
                previewData.errorCount > 0 ? "settings-stat-pill--error" : "settings-stat-pill--neutral"
              }`}
            >
              Validation Errors: {previewData.errorCount}
            </span>
            <span
              className={`settings-stat-pill ${
                previewData.existingConflictCount > 0 ? "settings-stat-pill--warn" : "settings-stat-pill--neutral"
              }`}
            >
              Existing in Cycle: {previewData.existingConflictCount}
            </span>
          </div>

          {previewData.errorCount > 0 && (
            <div className="settings-alert-box settings-alert-box--error">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <strong>Validation failed for {previewData.errorCount} row(s).</strong> Please review the row-level errors below, fix the Excel file, and re-upload. Duplicate, missing, or invalid records cannot be imported.
              </div>
            </div>
          )}

          {previewData.errorCount === 0 && previewData.existingConflictCount > 0 && (
            <div className="settings-alert-box settings-alert-box--warn">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div style={{ flex: 1 }}>
                <strong>
                  {previewData.existingConflictCount} faculty member(s) already have feedback in cycle {previewData.appraisalCycle}.
                </strong>
                <label className="settings-confirm-checkbox">
                  <input
                    type="checkbox"
                    checked={replaceConfirmed}
                    onChange={(e) => setReplaceConfirmed(e.target.checked)}
                  />
                  <span>
                    Confirm replacing existing feedback scores for matching faculty in this appraisal cycle.
                  </span>
                </label>
              </div>
            </div>
          )}

          <div style={{ overflowX: "auto", marginTop: "1rem" }}>
            <table className="history-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--input-bg)", borderBottom: "1px solid var(--border)" }}>
                  <th style={{ padding: "0.7rem 0.85rem", textAlign: "left" }}>Row</th>
                  <th style={{ padding: "0.7rem 0.85rem", textAlign: "left" }}>Staff Code</th>
                  <th style={{ padding: "0.7rem 0.85rem", textAlign: "left" }}>Faculty Name</th>
                  <th style={{ padding: "0.7rem 0.85rem", textAlign: "left" }}>Department</th>
                  <th style={{ padding: "0.7rem 0.85rem", textAlign: "right" }}>FB (Out of 5)</th>
                  <th style={{ padding: "0.7rem 0.85rem", textAlign: "right" }}>Converted (Out of 10)</th>
                  <th style={{ padding: "0.7rem 0.85rem", textAlign: "left" }}>Validation Status</th>
                </tr>
              </thead>
              <tbody>
                {previewData.rows.map((row) => (
                  <tr
                    key={`${row.rowNumber}-${row.normalizedCode}`}
                    style={{
                      borderBottom: "1px solid var(--border)",
                      background: row.isValid ? "transparent" : "#FEF2F2",
                    }}
                  >
                    <td style={{ padding: "0.65rem 0.85rem" }}>{row.rowNumber}</td>
                    <td style={{ padding: "0.65rem 0.85rem", fontWeight: 600 }}>
                      {row.normalizedCode || row.staffCodeInput || "—"}
                    </td>
                    <td style={{ padding: "0.65rem 0.85rem" }}>{row.staffName}</td>
                    <td style={{ padding: "0.65rem 0.85rem" }}>{row.department || "—"}</td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>
                      {row.rawFbScore !== null ? row.rawFbScore : "—"}
                    </td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right", fontWeight: 700 }}>
                      {row.convertedScore !== null ? `${row.convertedScore} / 10` : "—"}
                    </td>
                    <td style={{ padding: "0.65rem 0.85rem" }}>
                      {!row.isValid ? (
                        <span style={{ color: "#B91C1C", fontSize: "0.82rem", fontWeight: 600 }}>
                          {row.errors.join(" ")}
                        </span>
                      ) : row.alreadyExistsInCycle ? (
                        <span style={{ color: "#B45309", fontSize: "0.82rem", fontWeight: 600 }}>
                          Will replace existing ({row.existingRawFbScore} / 5 → {row.existingConvertedScore} / 10)
                        </span>
                      ) : (
                        <span style={{ color: "#059669", fontSize: "0.82rem", fontWeight: 600 }}>
                          Ready to import
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="settings-preview-footer">
            <button
              type="button"
              className="btn-modal-cancel"
              disabled={importing}
              onClick={handleClosePreview}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={
                importing ||
                previewData.errorCount > 0 ||
                previewData.validCount === 0 ||
                (previewData.existingConflictCount > 0 && !replaceConfirmed)
              }
              onClick={handleConfirmImport}
            >
              <CheckCircle2 size={16} />
              {importing ? "Importing…" : `Confirm Import (${previewData.validCount})`}
            </button>
          </div>
        </div>
      )}

      {/* View Uploaded Feedback */}
      {subView === "records" && (
        <>
          <div className="card details-card" style={{ padding: "1.15rem 1.4rem" }}>
            <div className="faculty-details-grid" style={{ gridTemplateColumns: "1fr 1fr 2fr", gap: "1rem" }}>
              <div className="field-group">
                <label>Department</label>
                <select
                  className="input-styled"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                >
                  <option value="">All Departments</option>
                  {ANALYTICS_DEPARTMENTS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label>Designation</label>
                <select
                  className="input-styled"
                  value={desigFilter}
                  onChange={(e) => setDesigFilter(e.target.value)}
                >
                  <option value="">All Designations</option>
                  {DESIGNATIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label>Search Faculty</label>
                <div style={{ position: "relative" }}>
                  <input
                    type="text"
                    className="input-styled"
                    style={{ paddingLeft: "2.35rem" }}
                    placeholder="Search faculty name or staff code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <Search
                    size={16}
                    style={{
                      position: "absolute",
                      left: "0.8rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-secondary)",
                      pointerEvents: "none",
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      style={{
                        position: "absolute",
                        right: "0.7rem",
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="card details-card" style={{ padding: 0 }}>
            <div style={{ overflowX: "auto" }}>
              <table className="history-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "var(--input-bg)", borderBottom: "1px solid var(--border)" }}>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Staff Code</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Faculty Name</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Department</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Designation</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>FB (Out of 5)</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Score (Out of 10)</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Cycle</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Uploaded By</th>
                    <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Uploaded At</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={9} style={{ textAlign: "center", padding: "2rem" }}>
                        Loading student feedback records…
                      </td>
                    </tr>
                  )}
                  {!loading && filteredRecords.length === 0 && (
                    <tr>
                      <td colSpan={9} style={{ textAlign: "center", padding: "2rem", color: "var(--text-secondary)" }}>
                        No uploaded student feedback records found.
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    filteredRecords.map((rec) => (
                      <tr key={rec.id} style={{ borderBottom: "1px solid var(--border)" }}>
                        <td style={{ padding: "0.8rem 1rem", fontWeight: 600 }}>{rec.username}</td>
                        <td style={{ padding: "0.8rem 1rem" }}>{rec.staffName}</td>
                        <td style={{ padding: "0.8rem 1rem" }}>
                          <span className="sub-dept-badge">{rec.department}</span>
                        </td>
                        <td style={{ padding: "0.8rem 1rem" }}>{designationLabel(rec.designation)}</td>
                        <td style={{ padding: "0.8rem 1rem", textAlign: "right" }}>
                          {Number(rec.rawFbScore).toFixed(2)} / {rec.maxRawFbScore}
                        </td>
                        <td style={{ padding: "0.8rem 1rem", textAlign: "right", fontWeight: 700, color: "#4F46E5" }}>
                          {rec.convertedScore} / {rec.maxConvertedScore}
                        </td>
                        <td style={{ padding: "0.8rem 1rem" }}>{rec.appraisalCycle}</td>
                        <td style={{ padding: "0.8rem 1rem" }}>{rec.uploadedBy}</td>
                        <td style={{ padding: "0.8rem 1rem", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                          {formatTs(rec.updatedAt || rec.uploadedAt)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Upload History */}
      {subView === "history" && (
        <div className="card details-card" style={{ padding: 0 }}>
          <div style={{ overflowX: "auto" }}>
            <table className="history-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--input-bg)", borderBottom: "1px solid var(--border)" }}>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Uploaded At</th>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>File Name</th>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Cycle</th>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Uploaded By</th>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Rows</th>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Inserted</th>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Updated</th>
                  <th style={{ padding: "0.85rem 1rem", textAlign: "left" }}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: "center", padding: "2rem" }}>
                      Loading upload history…
                    </td>
                  </tr>
                )}
                {!loading && history.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: "center", padding: "2rem", color: "var(--text-secondary)" }}>
                      No student feedback uploads recorded yet.
                    </td>
                  </tr>
                )}
                {!loading &&
                  history.map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ padding: "0.8rem 1rem", fontSize: "0.84rem" }}>{formatTs(item.uploadedAt)}</td>
                      <td style={{ padding: "0.8rem 1rem", fontWeight: 600 }}>{item.filename}</td>
                      <td style={{ padding: "0.8rem 1rem" }}>{item.appraisalCycle}</td>
                      <td style={{ padding: "0.8rem 1rem" }}>{item.uploadedBy}</td>
                      <td style={{ padding: "0.8rem 1rem", textAlign: "right" }}>{item.totalRows}</td>
                      <td style={{ padding: "0.8rem 1rem", textAlign: "right", color: "#059669", fontWeight: 600 }}>
                        {item.insertedCount}
                      </td>
                      <td style={{ padding: "0.8rem 1rem", textAlign: "right", color: "#B45309", fontWeight: 600 }}>
                        {item.updatedCount}
                      </td>
                      <td style={{ padding: "0.8rem 1rem", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        {item.notes || "—"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
