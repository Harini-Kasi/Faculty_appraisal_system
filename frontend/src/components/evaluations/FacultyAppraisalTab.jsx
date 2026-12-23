import React, { useState, useEffect } from "react";
import {
  Users,
  Award,
  FileText,
  CheckCircle2,
  Clock,
  FileDown,
  Building2,
  GraduationCap,
  User,
  Search,
  AlertCircle
} from "lucide-react";
import { useNotification } from "../../context/NotificationContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";
import { designationLabel } from "../../utils/storage";
import { generateSubmissionReport } from "../../utils/pdfReport";

export default function FacultyAppraisalTab() {
  const { showNotification } = useNotification();
  const { session } = useAuth();

  const [facultyList, setFacultyList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [appraisalData, setAppraisalData] = useState(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const dept = session?.department || "";

  useEffect(() => {
    loadFacultyList();
  }, [dept]);

  async function loadFacultyList() {
    setLoadingList(true);
    try {
      const data = await api.getHodFacultyList(dept);
      setFacultyList(Array.isArray(data) ? data : []);
      if (Array.isArray(data) && data.length > 0) {
        // Auto-select first faculty member
        handleSelectFaculty(data[0].username);
      }
    } catch (err) {
      showNotification(err.message || "Failed to load department faculty list.", "error");
    } finally {
      setLoadingList(false);
    }
  }

  async function handleSelectFaculty(username) {
    setSelectedStaff(username);
    setLoadingDetails(true);
    try {
      const res = await api.getHodFacultyAppraisal(username);
      setAppraisalData(res);
    } catch (err) {
      showNotification(err.message || "Could not load faculty appraisal response.", "error");
      setAppraisalData(null);
    } finally {
      setLoadingDetails(false);
    }
  }

  function handleDownloadPDF() {
    if (!appraisalData?.submission) return;
    setGeneratingPdf(true);
    try {
      generateSubmissionReport(appraisalData.submission);
    } catch (err) {
      showNotification(err.message || "Could not generate PDF report.", "error");
    } finally {
      setGeneratingPdf(false);
    }
  }

  const filteredFaculty = facultyList.filter((f) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (f.name || "").toLowerCase().includes(q) ||
      (f.username || "").toLowerCase().includes(q) ||
      (f.designation || "").toLowerCase().includes(q)
    );
  });

  const facultyInfo = appraisalData?.faculty;
  const academicDetails = appraisalData?.academicDetails;
  const submission = appraisalData?.submission;

  const totalScore = Number(submission?.totalScore || submission?.apiScore || 0);
  const maxScore = Number(submission?.maxScore || 0);
  const apiPercentage = maxScore > 0 ? ((totalScore / maxScore) * 100).toFixed(2) : "0.00";

  return (
    <div className="appraisal-tab-content" id="facultyAppraisalTab">
      <div style={{ marginBottom: "1.25rem" }}>
        <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-secondary)" }}>
          View self-appraisal form responses submitted by faculty members in <strong>{dept ? `${dept} Department` : "your department"}</strong> along with their Academic Performance Index (API).
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: "1.5rem", alignItems: "start" }}>
        {/* Left Sidebar: Department Faculty List */}
        <div className="card details-card" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "700", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Users size={18} style={{ color: "var(--primary-color)" }} />
              {dept} Faculty
            </h3>
            <span
              style={{
                fontSize: "0.78rem",
                fontWeight: "700",
                background: "var(--bg-secondary)",
                padding: "0.2rem 0.6rem",
                borderRadius: "12px",
                border: "1px solid var(--border-color)",
              }}
            >
              {facultyList.length} Total
            </span>
          </div>

          {/* Search Box */}
          <div style={{ position: "relative", marginBottom: "1rem" }}>
            <input
              type="text"
              className="input-styled"
              placeholder="Search faculty..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: "100%", paddingLeft: "2.2rem", fontSize: "0.85rem" }}
            />
            <Search
              size={15}
              style={{
                position: "absolute",
                left: "0.75rem",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-secondary)",
              }}
            />
          </div>

          {/* Faculty List */}
          {loadingList && <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Loading faculty list…</p>}

          {!loadingList && filteredFaculty.length === 0 && (
            <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", padding: "0.5rem 0" }}>
              No faculty found.
            </p>
          )}

          {!loadingList && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxHeight: "650px", overflowY: "auto" }}>
              {filteredFaculty.map((f) => {
                const isSelected = selectedStaff === f.username;
                const isSubmitted = Boolean(f.self_submitted);

                return (
                  <button
                    key={f.username}
                    type="button"
                    style={{
                      textAlign: "left",
                      padding: "0.85rem 1rem",
                      borderRadius: "10px",
                      border: isSelected ? "1.5px solid var(--primary-color)" : "1px solid var(--border-color)",
                      background: isSelected ? "var(--primary-color)" : "var(--bg-secondary)",
                      color: isSelected ? "#ffffff" : "var(--text-primary)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      boxShadow: isSelected ? "0 4px 12px rgba(0,0,0,0.08)" : "none",
                    }}
                    onClick={() => handleSelectFaculty(f.username)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                      <span style={{ fontWeight: "700", fontSize: "0.92rem", lineHeight: "1.2" }}>{f.name}</span>
                      <span
                        style={{
                          fontSize: "0.7rem",
                          fontWeight: "700",
                          padding: "0.15rem 0.45rem",
                          borderRadius: "8px",
                          whiteSpace: "nowrap",
                          background: isSelected
                            ? isSubmitted ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.15)"
                            : isSubmitted ? "rgba(16, 185, 129, 0.12)" : "rgba(239, 68, 68, 0.12)",
                          color: isSelected
                            ? "#ffffff"
                            : isSubmitted ? "#10b981" : "#ef4444",
                        }}
                      >
                        {isSubmitted ? "Submitted" : "Pending"}
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: "0.78rem",
                        marginTop: "0.35rem",
                        opacity: isSelected ? 0.9 : 0.75,
                        display: "flex",
                        gap: "0.5rem",
                        alignItems: "center",
                      }}
                    >
                      <span>{f.username}</span>
                      <span>•</span>
                      <span>{designationLabel(f.designation)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Main Content: Faculty Response Display */}
        <div>
          {!selectedStaff && (
            <div className="card details-card" style={{ padding: "3rem", textAlign: "center" }}>
              <Users size={40} style={{ color: "var(--text-secondary)", marginBottom: "1rem", opacity: 0.5 }} />
              <h3 style={{ margin: "0 0 0.5rem 0" }}>Select a Faculty Member</h3>
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                Choose a faculty member from the list to view their submitted appraisal response and API score.
              </p>
            </div>
          )}

          {selectedStaff && loadingDetails && (
            <div className="card details-card" style={{ padding: "3rem", textAlign: "center" }}>
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                Loading appraisal response for {selectedStaff}…
              </p>
            </div>
          )}

          {selectedStaff && !loadingDetails && appraisalData && (
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              {/* Profile Header Banner */}
              <div
                className="card details-card"
                style={{
                  padding: "1.5rem",
                  background: "linear-gradient(135deg, var(--bg-card) 0%, var(--bg-secondary) 100%)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
                  <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                    <div
                      style={{
                        width: "52px",
                        height: "52px",
                        borderRadius: "50%",
                        background: "var(--primary-color)",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: "700",
                        fontSize: "1.2rem",
                      }}
                    >
                      <User size={26} />
                    </div>
                    <div>
                      <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: "700" }}>
                        {facultyInfo?.name || selectedStaff}
                      </h2>
                      <div
                        style={{
                          display: "flex",
                          gap: "0.75rem",
                          alignItems: "center",
                          marginTop: "0.3rem",
                          fontSize: "0.85rem",
                          color: "var(--text-secondary)",
                          flexWrap: "wrap",
                        }}
                      >
                        <span style={{ fontWeight: "600", color: "var(--primary-color)" }}>ID: {facultyInfo?.username}</span>
                        <span>•</span>
                        <span>{facultyInfo?.department} Department</span>
                        <span>•</span>
                        <span>{designationLabel(facultyInfo?.designation)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Submission Status Badge & PDF Action */}
                  <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                    {submission && submission.isSubmitted ? (
                      <span
                        style={{
                          background: "rgba(16, 185, 129, 0.12)",
                          color: "#10b981",
                          border: "1px solid rgba(16, 185, 129, 0.25)",
                          padding: "0.4rem 0.85rem",
                          borderRadius: "20px",
                          fontWeight: "700",
                          fontSize: "0.85rem",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.35rem",
                        }}
                      >
                        <CheckCircle2 size={16} /> Submitted
                      </span>
                    ) : (
                      <span
                        style={{
                          background: "rgba(239, 68, 68, 0.12)",
                          color: "#ef4444",
                          border: "1px solid rgba(239, 68, 68, 0.25)",
                          padding: "0.4rem 0.85rem",
                          borderRadius: "20px",
                          fontWeight: "700",
                          fontSize: "0.85rem",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.35rem",
                        }}
                      >
                        <Clock size={16} /> Not Submitted
                      </span>
                    )}

                    {submission && submission.isSubmitted && (
                      <button
                        type="button"
                        className="btn-outline-pdf"
                        onClick={handleDownloadPDF}
                        disabled={generatingPdf}
                        style={{ fontSize: "0.85rem", padding: "0.4rem 0.85rem" }}
                      >
                        <FileDown size={15} />
                        {generatingPdf ? "Generating PDF..." : "PDF Report"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Check if submission exists */}
              {(!submission || !submission.isSubmitted) ? (
                <div className="card details-card" style={{ padding: "3rem", textAlign: "center" }}>
                  <AlertCircle size={44} style={{ color: "#ef4444", marginBottom: "1rem", opacity: 0.8 }} />
                  <h3 style={{ margin: "0 0 0.5rem 0" }}>Appraisal Form Not Submitted</h3>
                  <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                    Faculty member <strong>{facultyInfo?.name || selectedStaff}</strong> has not submitted their self-appraisal form yet.
                  </p>
                </div>
              ) : (
                <>
                  {/* Faculty Academic & Professional Details Card */}
                  {submission.details && (
                    <div className="card details-card" style={{ padding: "1.5rem" }}>
                      <h3
                        style={{
                          margin: "0 0 1.25rem 0",
                          fontSize: "1.1rem",
                          fontWeight: "700",
                          color: "var(--primary-color)",
                          borderBottom: "1px solid var(--border-color)",
                          paddingBottom: "0.6rem",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                        }}
                      >
                        <GraduationCap size={20} />
                        Faculty Academic & Professional Details
                      </h3>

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
                          <span className="modal-detail-val">
                            {submission.details.teachingExperience ? `${submission.details.teachingExperience} Years` : "—"}
                          </span>
                        </div>
                        <div className="modal-detail-item">
                          <span className="modal-detail-label">Industry Experience</span>
                          <span className="modal-detail-val">
                            {submission.details.industryExperience ? `${submission.details.industryExperience} Years` : "—"}
                          </span>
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

                  {/* Submitted Appraisal Form Responses Card */}
                  <div className="card details-card" style={{ padding: "1.5rem" }}>
                    <h3
                      style={{
                        margin: "0 0 1.25rem 0",
                        fontSize: "1.1rem",
                        fontWeight: "700",
                        color: "var(--primary-color)",
                        borderBottom: "1px solid var(--border-color)",
                        paddingBottom: "0.6rem",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                      }}
                    >
                      <FileText size={20} />
                      Submitted Appraisal Form Responses (Read-Only)
                    </h3>

                    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                      {Array.isArray(submission.answers) && submission.answers.length > 0 ? (
                        submission.answers.map((ans, idx) => (
                          <div
                            key={idx}
                            style={{
                              background: "var(--bg-secondary)",
                              border: "1px solid var(--border-color)",
                              borderRadius: "10px",
                              padding: "1.1rem 1.25rem",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", marginBottom: "0.75rem" }}>
                              <div style={{ fontWeight: "700", fontSize: "0.92rem", color: "var(--text-primary)", display: "flex", gap: "0.5rem" }}>
                                <span
                                  style={{
                                    background: "var(--primary-color)",
                                    color: "#ffffff",
                                    padding: "0.15rem 0.5rem",
                                    borderRadius: "6px",
                                    fontSize: "0.78rem",
                                    height: "fit-content",
                                  }}
                                >
                                  Q{idx + 1}
                                </span>
                                <span>{ans.questionText}</span>
                              </div>
                              <span
                                style={{
                                  fontSize: "0.82rem",
                                  fontWeight: "700",
                                  color: "var(--primary-color)",
                                  background: "var(--bg-card)",
                                  border: "1px solid var(--border-color)",
                                  padding: "0.25rem 0.65rem",
                                  borderRadius: "12px",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                Score: {ans.questionScore ?? ans.optionScore ?? 0}
                              </span>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "0.65rem", fontSize: "0.85rem" }}>
                              <div>
                                <span style={{ fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "0.2rem" }}>
                                  Selected Option / Rating:
                                </span>
                                <span
                                  style={{
                                    fontWeight: "600",
                                    background: "var(--bg-card)",
                                    padding: "0.3rem 0.65rem",
                                    borderRadius: "6px",
                                    border: "1px solid var(--border-color)",
                                    display: "inline-block",
                                  }}
                                >
                                  {ans.selectedOption || "—"}
                                </span>
                              </div>
                              <div>
                                <span style={{ fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "0.2rem" }}>
                                  Weightage:
                                </span>
                                <span>{ans.weightage ? `${ans.weightage}x` : "1x"}</span>
                              </div>
                            </div>

                            <div style={{ fontSize: "0.85rem" }}>
                              <span style={{ fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "0.2rem" }}>
                                Supporting Evidence:
                              </span>
                              <div
                                style={{
                                  background: "var(--bg-card)",
                                  border: "1px dashed var(--border-color)",
                                  padding: "0.5rem 0.75rem",
                                  borderRadius: "6px",
                                  fontStyle: ans.evidence ? "normal" : "italic",
                                  color: ans.evidence ? "var(--text-primary)" : "var(--text-secondary)",
                                }}
                              >
                                {ans.evidence ? ans.evidence : "No evidence provided."}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                          No question responses found for this submission.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Additional Achievements Card (Read-Only for Evaluators) */}
                  {(submission.additionalAchievements || academicDetails?.achievements) && (
                    <div className="card details-card" style={{ padding: "1.5rem" }}>
                      <h3
                        style={{
                          margin: "0 0 0.85rem 0",
                          fontSize: "1.05rem",
                          fontWeight: "700",
                          color: "var(--primary-color)",
                          borderBottom: "1px solid var(--border-color)",
                          paddingBottom: "0.5rem",
                        }}
                      >
                        Additional Achievements
                      </h3>
                      <div
                        style={{
                          whiteSpace: "pre-wrap",
                          lineHeight: 1.55,
                          fontSize: "0.9rem",
                          background: "var(--bg-secondary)",
                          padding: "0.9rem 1rem",
                          borderRadius: "8px",
                          border: "1px solid var(--border-color)",
                          maxHeight: "220px",
                          overflowY: "auto",
                        }}
                      >
                        {submission.additionalAchievements || academicDetails?.achievements}
                      </div>
                    </div>
                  )}

                  {/* Academic Performance Index (API) Summary Card at the Bottom */}
                  <div
                    className="card details-card"
                    style={{
                      padding: "1.5rem",
                      background: "linear-gradient(135deg, var(--bg-card) 0%, var(--bg-secondary) 100%)",
                      border: "2px solid var(--primary-color)",
                      borderRadius: "14px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
                        <div
                          style={{
                            width: "48px",
                            height: "48px",
                            borderRadius: "12px",
                            background: "var(--primary-color)",
                            color: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Award size={26} />
                        </div>
                        <div>
                          <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: "var(--primary-color)" }}>
                            Academic Performance Index (API)
                          </h3>
                          <p style={{ margin: "0.2rem 0 0 0", fontSize: "0.83rem", color: "var(--text-secondary)" }}>
                            Final Self-Appraisal API Score & Overall Performance Rating
                          </p>
                        </div>
                      </div>

                      {/* API Score Metric Badge */}
                      <div style={{ display: "flex", gap: "1.5rem", alignItems: "center", flexWrap: "wrap" }}>
                        <div
                          style={{
                            textAlign: "right",
                            background: "var(--bg-card)",
                            padding: "0.6rem 1.25rem",
                            borderRadius: "10px",
                            border: "1px solid var(--border-color)",
                          }}
                        >
                          <span style={{ fontSize: "0.75rem", fontWeight: "700", textTransform: "uppercase", color: "var(--text-secondary)", display: "block" }}>
                            API Score
                          </span>
                          <span style={{ fontSize: "1.5rem", fontWeight: "800", color: "var(--primary-color)" }}>
                            {totalScore} <span style={{ fontSize: "0.9rem", fontWeight: "600", color: "var(--text-secondary)" }}>/ {maxScore}</span>
                          </span>
                        </div>

                        <div
                          style={{
                            textAlign: "right",
                            background: "var(--bg-card)",
                            padding: "0.6rem 1.25rem",
                            borderRadius: "10px",
                            border: "1px solid var(--border-color)",
                          }}
                        >
                          <span style={{ fontSize: "0.75rem", fontWeight: "700", textTransform: "uppercase", color: "var(--text-secondary)", display: "block" }}>
                            Performance Index
                          </span>
                          <span style={{ fontSize: "1.5rem", fontWeight: "800", color: "#10b981" }}>
                            {apiPercentage}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
