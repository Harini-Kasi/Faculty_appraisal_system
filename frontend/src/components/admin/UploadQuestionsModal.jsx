import { useState, useRef } from "react";
import { UploadCloud, FileText, X, CheckCircle2, AlertCircle, Loader2, Save, FileUp } from "lucide-react";
import { QUESTION_BUILDER_DEPARTMENTS, DESIGNATIONS } from "../../utils/constants";
import { designationLabel } from "../../utils/storage";
import { api } from "../../utils/api";

export default function UploadQuestionsModal({
  isOpen,
  onClose,
  initialDept,
  initialDesig,
  onSuccessSave,
  onLoadIntoBuilder,
}) {
  const [dept, setDept] = useState(initialDept || QUESTION_BUILDER_DEPARTMENTS[0].value);
  const [desig, setDesig] = useState(initialDesig || DESIGNATIONS[0].value);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [previewResult, setPreviewResult] = useState(null);

  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (file) {
      validateAndSetFile(file);
    }
  }

  function validateAndSetFile(file) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (!["docx", "doc", "pdf", "txt"].includes(ext)) {
      setErrorMsg("Invalid file type. Please select a Word (.docx/.doc), PDF (.pdf), or Text file.");
      return;
    }
    setErrorMsg("");
    setPreviewResult(null);
    setSelectedFile(file);
  }

  function handleDragOver(e) {
    e.preventDefault();
    setIsDragOver(true);
  }

  function handleDragLeave(e) {
    e.preventDefault();
    setIsDragOver(false);
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      validateAndSetFile(file);
    }
  }

  async function handleUpload(saveDirectly = true) {
    if (!selectedFile) {
      setErrorMsg("Please select a file to upload.");
      return;
    }

    setUploading(true);
    setErrorMsg("");

    try {
      const res = await api.uploadAdminQuestions(dept, desig, selectedFile, saveDirectly);
      setPreviewResult(res);

      if (saveDirectly) {
        if (onSuccessSave) {
          onSuccessSave(res);
        }
      } else {
        if (onLoadIntoBuilder && res.questions) {
          onLoadIntoBuilder(res.questions, dept, desig);
          onClose();
        }
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to parse and upload document.");
    } finally {
      setUploading(false);
    }
  }

  function resetState() {
    setSelectedFile(null);
    setPreviewResult(null);
    setErrorMsg("");
    onClose();
  }

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "1rem",
      }}
    >
      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: "640px",
          maxHeight: "90vh",
          overflowY: "auto",
          backgroundColor: "#ffffff",
          borderRadius: "16px",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
          padding: "1.75rem",
          position: "relative",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "10px",
                backgroundColor: "rgba(79, 70, 229, 0.1)",
                color: "var(--primary, #4f46e5)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UploadCloud size={24} />
            </div>
            <div>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0, color: "#0f172a" }}>
                Upload Questions Document
              </h2>
              <p style={{ fontSize: "0.85rem", color: "#64748b", margin: 0, marginTop: "2px" }}>
                Upload Word (.docx/.doc) or PDF (.pdf) file to import evaluation questions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetState}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "#94a3b8",
              padding: "4px",
              borderRadius: "6px",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Target Dept & Desig */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "1rem",
            backgroundColor: "#f8fafc",
            padding: "1rem",
            borderRadius: "10px",
            marginBottom: "1.25rem",
            border: "1px solid #e2e8f0",
          }}
        >
          <div>
            <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "#475569", display: "block", marginBottom: "4px" }}>
              Target Department
            </label>
            <select
              className="input-styled"
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              style={{ width: "100%", fontSize: "0.9rem" }}
            >
              {QUESTION_BUILDER_DEPARTMENTS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "#475569", display: "block", marginBottom: "4px" }}>
              Target Designation
            </label>
            <select
              className="input-styled"
              value={desig}
              onChange={(e) => setDesig(e.target.value)}
              style={{ width: "100%", fontSize: "0.9rem" }}
            >
              {DESIGNATIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${isDragOver ? "var(--primary, #4f46e5)" : "#cbd5e1"}`,
            backgroundColor: isDragOver ? "rgba(79, 70, 229, 0.04)" : "#fafafa",
            borderRadius: "12px",
            padding: "2rem 1.5rem",
            textAlign: "center",
            cursor: "pointer",
            transition: "all 0.2s ease",
            marginBottom: "1.25rem",
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.doc,.pdf,.txt"
            onChange={handleFileSelect}
            style={{ display: "none" }}
          />

          {selectedFile ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
              <FileText size={40} style={{ color: "var(--primary, #4f46e5)" }} />
              <div style={{ fontWeight: 600, fontSize: "0.95rem", color: "#1e293b" }}>{selectedFile.name}</div>
              <div style={{ fontSize: "0.8rem", color: "#64748b" }}>
                {(selectedFile.size / 1024).toFixed(1)} KB • Click or drag another file to replace
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
              <FileUp size={40} style={{ color: "#94a3b8" }} />
              <div style={{ fontSize: "0.95rem", fontWeight: 600, color: "#334155" }}>
                Click to browse or drag and drop document here
              </div>
              <div style={{ fontSize: "0.8rem", color: "#64748b" }}>
                Supports <strong>.docx, .doc, .pdf, .txt</strong> (Max 15MB)
              </div>
            </div>
          )}
        </div>

        {/* Format guidelines */}
        <div
          style={{
            fontSize: "0.78rem",
            color: "#64748b",
            backgroundColor: "#f1f5f9",
            padding: "0.75rem 1rem",
            borderRadius: "8px",
            marginBottom: "1.25rem",
          }}
        >
          💡 <strong>Tip for best results:</strong> Format questions with numbers (e.g. <code>1. Question text</code> or <code>Q1: Text</code>) and options with letters or bullets (e.g. <code>a) Option label - 5 pts</code>).
        </div>

        {/* Error message */}
        {errorMsg && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              backgroundColor: "#fef2f2",
              color: "#dc2626",
              padding: "0.75rem 1rem",
              borderRadius: "8px",
              fontSize: "0.85rem",
              marginBottom: "1.25rem",
              border: "1px solid #fecaca",
            }}
          >
            <AlertCircle size={18} style={{ shrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Success preview */}
        {previewResult && previewResult.saved && (
          <div
            style={{
              backgroundColor: "#f0fdf4",
              border: "1px solid #bbf7d0",
              color: "#166534",
              padding: "1rem",
              borderRadius: "10px",
              marginBottom: "1.25rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 700, fontSize: "0.95rem" }}>
              <CheckCircle2 size={20} style={{ color: "#16a34a" }} />
              Successfully Uploaded & Saved {previewResult.count} Question(s)!
            </div>
            <p style={{ margin: "0.35rem 0 0 0", fontSize: "0.85rem" }}>
              The questions have been parsed from <strong>{previewResult.filename}</strong> and stored into the database for <strong>{dept} / {designationLabel(desig)}</strong>.
            </p>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
          <button
            type="button"
            className="btn-outline-pdf"
            onClick={resetState}
            disabled={uploading}
            style={{ padding: "0.5rem 1.25rem" }}
          >
            Cancel
          </button>

          {selectedFile && !previewResult?.saved && (
            <>
              <button
                type="button"
                className="btn-outline-pdf"
                onClick={() => handleUpload(false)}
                disabled={uploading}
                style={{ display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.5rem 1.1rem" }}
              >
                {uploading ? <Loader2 size={16} className="spin" /> : <FileText size={16} />}
                Load into Builder
              </button>

              <button
                type="button"
                className="btn-submit-pdf"
                onClick={() => handleUpload(true)}
                disabled={uploading}
                style={{ display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.5rem 1.25rem" }}
              >
                {uploading ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                Upload & Save to DB
              </button>
            </>
          )}

          {previewResult?.saved && (
            <button
              type="button"
              className="btn-submit-pdf"
              onClick={resetState}
              style={{ padding: "0.5rem 1.5rem" }}
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
