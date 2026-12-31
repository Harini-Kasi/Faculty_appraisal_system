import { useEffect, useMemo, useState, useRef } from "react";
import { Search, X, UserCheck, UserX, FileText, Award, Building2, RotateCcw, Clock } from "lucide-react";
import SubmissionCard, { PendingSubmissionCard } from "../SubmissionCard";
import ReopenAllAppraisalsButton from "./BulkReopenModal";
import { ANALYTICS_DEPARTMENTS, DESIGNATIONS } from "../../utils/constants";
import { useNotification } from "../../context/NotificationContext";
import { api } from "../../utils/api";

export default function SubmissionsTab({
  refreshKey,
  canReopen = false,
  isPrincipalLedger = false,
  showPendingFeature = false,
  canBulkReopen = false,
  onBulkReopened = null,
}) {
  const { showNotification } = useNotification();
  const [deptFilter, setDeptFilter] = useState("");
  const [desigFilter, setDesigFilter] = useState("");
  const [staffSearch, setStaffSearch] = useState("");
  const [activeSubTab, setActiveSubTab] = useState("submitted");
  const [submissions, setSubmissions] = useState([]);
  const [pendingSubmissions, setPendingSubmissions] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reopenReason, setReopenReason] = useState("");
  const [reopening, setReopening] = useState(false);
  const [localRefresh, setLocalRefresh] = useState(0);
  const searchContainerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    Promise.all([
      api.getAdminSubmissions(deptFilter, desigFilter),
      showPendingFeature
        ? api.getAdminPendingSubmissions(deptFilter, desigFilter)
        : Promise.resolve([]),
      api.getAdminStaffList().catch(() => []),
    ])
      .then(([subRows, pendingRows, staffRows]) => {
        if (!cancelled) {
          setSubmissions(subRows || []);
          setPendingSubmissions(Array.isArray(pendingRows) ? pendingRows : []);
          setStaffList(staffRows || []);
        }
      })
      .catch((err) => showNotification(err.message || "Could not load data.", "error"))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deptFilter, desigFilter, refreshKey, localRefresh, showPendingFeature]);

  async function handleConfirmReopen() {
    if (!reopenTarget) return;
    const reason = reopenReason.trim();
    if (!reason) {
      showNotification("Please provide a reason for reopening the appraisal.", "error");
      return;
    }
    setReopening(true);
    try {
      await api.reopenAppraisal(reopenTarget.username, reason);
      showNotification(`Appraisal reopened for ${reopenTarget.staffName || reopenTarget.username}.`, "success");
      setReopenTarget(null);
      setReopenReason("");
      setLocalRefresh((k) => k + 1);
    } catch (err) {
      showNotification(err.message || "Failed to reopen appraisal.", "error");
    } finally {
      setReopening(false);
    }
  }

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const submissionCountsMap = useMemo(() => {
    const map = new Map();
    submissions.forEach((sub) => {
      if (sub.username) {
        map.set(sub.username, (map.get(sub.username) || 0) + 1);
      }
    });
    return map;
  }, [submissions]);

  const suggestions = useMemo(() => {
    const query = staffSearch.trim().toLowerCase();
    const map = new Map();

    staffList.forEach((s) => {
      if (s.username) {
        map.set(s.username, {
          username: s.username,
          name: s.name || s.username,
          department: s.department || "",
          designation: s.designation || "",
        });
      }
    });

    submissions.forEach((sub) => {
      if (sub.username && !map.has(sub.username)) {
        map.set(sub.username, {
          username: sub.username,
          name: sub.staffName || sub.username,
          department: sub.department || "",
          designation: sub.designation || "",
        });
      }
    });

    let list = Array.from(map.values());

    if (deptFilter) {
      list = list.filter((s) => s.department === deptFilter);
    }
    if (desigFilter) {
      list = list.filter((s) => s.designation === desigFilter);
    }

    if (!query) return list;

    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(query) ||
        s.username.toLowerCase().includes(query) ||
        s.department.toLowerCase().includes(query) ||
        s.designation.toLowerCase().includes(query)
    );
  }, [staffList, submissions, staffSearch, deptFilter, desigFilter]);

  const filteredSubmissions = useMemo(() => {
    const query = staffSearch.trim().toLowerCase();
    if (!query) return submissions;
    return submissions.filter((sub) => {
      const name = (sub.staffName || "").toLowerCase();
      const username = (sub.username || "").toLowerCase();
      const dept = (sub.department || "").toLowerCase();
      return name.includes(query) || username.includes(query) || dept.includes(query);
    });
  }, [submissions, staffSearch]);

  const filteredPending = useMemo(() => {
    const query = staffSearch.trim().toLowerCase();
    if (!query) return pendingSubmissions;
    return pendingSubmissions.filter((fac) => {
      const name = (fac.staffName || fac.name || "").toLowerCase();
      const username = (fac.username || "").toLowerCase();
      const dept = (fac.department || "").toLowerCase();
      const desig = (fac.designation || "").toLowerCase();
      return name.includes(query) || username.includes(query) || dept.includes(query) || desig.includes(query);
    });
  }, [pendingSubmissions, staffSearch]);

  const avgScore = useMemo(() => {
    if (submissions.length === 0) return 0;
    const sum = submissions.reduce((acc, s) => acc + (Number(s.totalScore) || 0), 0);
    return (sum / submissions.length).toFixed(1);
  }, [submissions]);

  const handleSelectSuggestion = (staff) => {
    setStaffSearch(staff.name);
    setShowSuggestions(false);
  };

  return (
    <div id="submissionsTab" className="appraisal-tab-content">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.75rem",
          marginBottom: "1.25rem",
          marginTop: "-0.5rem",
        }}
      >
        <p style={{ fontSize: "0.88rem", color: "var(--text-secondary)", margin: 0 }}>
          Review, analyze, and download submitted faculty appraisal responses.
        </p>

        {canBulkReopen && (
          <ReopenAllAppraisalsButton
            onReopened={() => {
              setLocalRefresh((k) => k + 1);
              if (typeof onBulkReopened === "function") onBulkReopened();
            }}
          />
        )}
      </div>

      {/* Summary Metrics Row */}
      <div
        className={`perf-summary-cards${showPendingFeature ? " perf-summary-cards--four" : ""}`}
        style={{ marginBottom: "1.5rem" }}
      >
        <div className="perf-card">
          <div className="perf-card-icon">
            <FileText size={24} />
          </div>
          <div className="perf-card-info">
            <span className="perf-card-label">Total Submissions</span>
            <span className="perf-card-val">{submissions.length}</span>
          </div>
        </div>

        {showPendingFeature && (
          <div
            className={`perf-card perf-card--clickable${activeSubTab === "pending" ? " perf-card--pending-active" : ""}`}
            role="button"
            tabIndex={0}
            onClick={() => setActiveSubTab("pending")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setActiveSubTab("pending");
              }
            }}
            title="View pending faculty submissions"
          >
            <div className="perf-card-icon perf-card-icon--pending">
              <Clock size={24} />
            </div>
            <div className="perf-card-info">
              <span className="perf-card-label">Pending Submissions</span>
              <span className="perf-card-val">{pendingSubmissions.length}</span>
            </div>
          </div>
        )}

        <div className="perf-card">
          <div className="perf-card-icon">
            <Award size={24} />
          </div>
          <div className="perf-card-info">
            <span className="perf-card-label">Average Score</span>
            <span className="perf-card-val">{avgScore}</span>
          </div>
        </div>

        <div className="perf-card">
          <div className="perf-card-icon">
            <Building2 size={24} />
          </div>
          <div className="perf-card-info">
            <span className="perf-card-label">Departments Covered</span>
            <span className="perf-card-val">
              {new Set(submissions.map((s) => s.department)).size || 0}
            </span>
          </div>
        </div>
      </div>

      {/* Submission Status Tabs (Admin) */}
      {showPendingFeature && (
        <div className="submission-tabs-bar" role="tablist" aria-label="Submission status tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "submitted"}
            className={`submission-view-tab submission-view-tab--submitted${activeSubTab === "submitted" ? " is-active" : ""}`}
            onClick={() => setActiveSubTab("submitted")}
          >
            <UserCheck size={16} />
            <span>Submitted ({filteredSubmissions.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "pending"}
            className={`submission-view-tab submission-view-tab--pending${activeSubTab === "pending" ? " is-active" : ""}`}
            onClick={() => setActiveSubTab("pending")}
          >
            <UserX size={16} />
            <span>Pending ({filteredPending.length})</span>
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="card details-card" style={{ padding: "1.25rem 1.5rem", marginBottom: "1.75rem" }}>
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

          <div className="field-group search-filter-item" ref={searchContainerRef} style={{ position: "relative" }}>
            <label>Search Staff</label>
            <div style={{ position: "relative" }}>
              <input
                type="text"
                className="input-styled"
                style={{ paddingLeft: "2.4rem" }}
                value={staffSearch}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setStaffSearch(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Search staff name or ID..."
              />
              <Search
                size={16}
                style={{
                  position: "absolute",
                  left: "0.85rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-secondary)",
                  pointerEvents: "none",
                }}
              />
              {staffSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setStaffSearch("");
                    setShowSuggestions(false);
                  }}
                  style={{
                    position: "absolute",
                    right: "0.75rem",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Dropdown Suggestions */}
            {showSuggestions && (
              <div className="search-suggestions-dropdown card">
                <div className="suggestions-header">
                  {suggestions.length > 0 ? (
                    <span>Staff Suggestions ({suggestions.length})</span>
                  ) : (
                    <span>No matching staff found</span>
                  )}
                </div>
                <ul className="suggestions-list">
                  {suggestions.map((staff) => {
                    const count = submissionCountsMap.get(staff.username) || 0;
                    return (
                      <li
                        key={staff.username}
                        className="suggestion-item"
                        onClick={() => handleSelectSuggestion(staff)}
                      >
                        <div className="suggestion-info">
                          <div className="suggestion-name-row">
                            <span className="suggestion-name">{staff.name}</span>
                            <span className="suggestion-badge">{staff.username}</span>
                          </div>
                          <div className="suggestion-meta">
                            <span>{staff.department || "Dept N/A"}</span> • <span>{staff.designation || "Desig N/A"}</span>
                          </div>
                        </div>
                        <div className="suggestion-status">
                          {count > 0 ? (
                            <span className="status-submitted" title={`${count} submission(s)`}>
                              <UserCheck size={14} /> {count} Submitted
                            </span>
                          ) : (
                            <span className="status-pending" title="No submissions yet">
                              <UserX size={14} /> Pending
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Submissions List */}
      <div id="submissionsList" className="submissions-list-grid">
        {loading && <div className="no-data-msg card">Loading submissions…</div>}
        {!loading && (!showPendingFeature || activeSubTab === "submitted") && submissions.length === 0 && (
          <div className="no-data-msg card">No submissions match the selected filters yet.</div>
        )}
        {!loading && (!showPendingFeature || activeSubTab === "submitted") && submissions.length > 0 && filteredSubmissions.length === 0 && (
          <div className="no-data-msg card">No submissions match your search "{staffSearch}".</div>
        )}
        {!loading &&
          (!showPendingFeature || activeSubTab === "submitted") &&
          filteredSubmissions.map((sub) => (
            <SubmissionCard
              key={sub.id}
              submission={sub}
              showReportButton
              canReopen={canReopen}
              isPrincipalLedger={isPrincipalLedger}
              onReopen={(s) => { setReopenTarget(s); setReopenReason(""); }}
            />
          ))}

        {!loading && showPendingFeature && activeSubTab === "pending" && filteredPending.length === 0 && (
          <div className="no-data-msg card">No pending faculty submissions found</div>
        )}
        {!loading &&
          showPendingFeature &&
          activeSubTab === "pending" &&
          filteredPending.map((fac) => (
            <PendingSubmissionCard key={fac.username} faculty={fac} />
          ))}
      </div>

      {reopenTarget && canReopen && (
        <div className="modal-backdrop" onClick={() => !reopening && setReopenTarget(null)}>
          <div className="action-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "520px" }}>
            <div className="action-modal-header info">
              <div className="action-modal-title-group">
                <div className="action-modal-icon-badge">
                  <RotateCcw size={22} />
                </div>
                <div>
                  <h3 className="action-modal-title">Reopen Appraisal</h3>
                  <div className="action-modal-subtitle">
                    {reopenTarget.staffName} ({reopenTarget.username})
                  </div>
                </div>
              </div>
              <button type="button" className="action-modal-close" disabled={reopening} onClick={() => setReopenTarget(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="action-modal-body">
              <p style={{ margin: "0 0 0.75rem 0", fontSize: "0.9rem" }}>
                Are you sure you want to reopen the submitted appraisal for <strong>{reopenTarget.staffName}</strong>? Existing submitted responses will remain intact so the faculty member can edit and resubmit.
              </p>
              <div className="action-modal-field">
                <label className="action-modal-label">Reason for Reopening *</label>
                <textarea
                  className="input-styled"
                  rows={3}
                  required
                  placeholder="Enter reason for reopening..."
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                />
              </div>
            </div>

            <div className="action-modal-footer">
              <button type="button" className="btn-modal-cancel" disabled={reopening} onClick={() => setReopenTarget(null)}>
                Cancel
              </button>
              <button type="button" className="btn-warning-solid" disabled={reopening || !reopenReason.trim()} onClick={handleConfirmReopen}>
                <RotateCcw size={16} /> {reopening ? "Reopening…" : "Confirm Reopen Appraisal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
