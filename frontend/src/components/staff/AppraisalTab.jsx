import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Save, Send } from "lucide-react";
import StaffQuestionCard from "./StaffQuestionCard";
import FacultyDetailsForm, { EMPTY_FACULTY_DETAILS, FACULTY_DETAIL_FIELDS } from "./FacultyDetailsForm";
import { useNotification } from "../../context/NotificationContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";
import { roundClean, readDraft, writeDraft, clearDraft } from "../../utils/storage";
import { groupAppraisalQuestions } from "../../utils/questionGrouping";

export default function AppraisalTab({ onSubmitted }) {
  const { showNotification } = useNotification();
  const { session } = useAuth();

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState({});
  const [errorQids, setErrorQids] = useState(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState(EMPTY_FACULTY_DETAILS);
  const [detailErrorKeys, setDetailErrorKeys] = useState(new Set());
  const [submittedRecord, setSubmittedRecord] = useState(null);

  const [expandedSubsections, setExpandedSubsections] = useState(new Set());
  const [collapsedSections, setCollapsedSections] = useState(new Set());

  function toggleSection(sectionLabel) {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionLabel)) {
        next.delete(sectionLabel);
      } else {
        next.add(sectionLabel);
      }
      return next;
    });
  }

  function handleDetailChange(key, value) {
    setDetails((prev) => ({ ...prev, [key]: value }));
    setDetailErrorKeys((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }

  function toggleSubsection(key) {
    setExpandedSubsections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  async function loadQuestions() {
    setLoading(true);
    try {
      const [data, serverDraft, mySubmissions] = await Promise.all([
        api.getQuestions(),
        api.getAppraisalDraft().catch(() => null),
        api.getMySubmissions().catch(() => []),
      ]);
      // Faculty Self-Appraisal displays ONLY Section A (KPI self-appraisal) across all levels
      const loadedQuestions = (data.questions || []).filter(
        (q) => (q.sectionCode || "A").toUpperCase() === "A"
      );
      setQuestions(loadedQuestions);
      const initial = {};

      loadedQuestions.forEach((q) => {
        initial[q.id] = { optionId: "", evidence: "" };
      });

      // Expand the first Section A subsection on initial load so KPIs appear immediately
      if (loadedQuestions.length > 0) {
        const firstQ = loadedQuestions[0];
        const firstKey = `${firstQ.sectionCode || firstQ.sectionLabel || "A. Self Appraisal"}__${
          firstQ.subsectionCode || firstQ.subsectionLabel || "A.1 Self Development"
        }`;
        setExpandedSubsections(new Set([firstKey]));
      } else {
        setExpandedSubsections(new Set());
      }

      const latestSubmitted = Array.isArray(mySubmissions)
        ? mySubmissions.find((s) => s.isSubmitted && Number(s.maxScore) === MAX_API_SCORE) || null
        : null;

      let restoredDetails = { ...EMPTY_FACULTY_DETAILS };
      if (latestSubmitted) {
        setSubmittedRecord(latestSubmitted);
        if (Array.isArray(latestSubmitted.answers)) {
          latestSubmitted.answers.forEach((saved) => {
            if (!saved || !Object.prototype.hasOwnProperty.call(initial, saved.questionId)) return;
            const q = loadedQuestions.find((item) => item.id === saved.questionId);
            const matchedOpt = q?.options?.find(
              (o) =>
                (saved.optionId != null && String(o.id) === String(saved.optionId)) ||
                (saved.selectedOption && o.text === saved.selectedOption)
            );
            initial[saved.questionId] = {
              optionId: matchedOpt ? String(matchedOpt.id) : saved.optionId ?? "",
              evidence: saved.evidence ?? "",
            };
          });
        }
        if (latestSubmitted.details) {
          restoredDetails = { ...restoredDetails, ...latestSubmitted.details };
        }
      } else {
        setSubmittedRecord(null);
        if (serverDraft) {
          if (Array.isArray(serverDraft.answers)) {
            serverDraft.answers.forEach((saved) => {
              if (saved && Object.prototype.hasOwnProperty.call(initial, saved.questionId)) {
                initial[saved.questionId] = {
                  optionId: saved.optionId ?? "",
                  evidence: saved.evidence ?? "",
                };
              }
            });
          }
          if (serverDraft.details) {
            restoredDetails = { ...restoredDetails, ...serverDraft.details };
          }
        }

        const draft = readDraft(session?.username);
        if (draft) {
          if (draft.answers) {
            Object.keys(initial).forEach((qId) => {
              const saved = draft.answers[qId];
              if (saved) {
                initial[qId] = {
                  optionId: saved.optionId ?? "",
                  evidence: saved.evidence ?? "",
                };
              }
            });
          }
          restoredDetails = { ...restoredDetails, ...(draft.details || {}) };
        }
      }
      setDetails(restoredDetails);

      setAnswers(initial);
      setErrorQids(new Set());
      setDetailErrorKeys(new Set());
    } catch (err) {
      showNotification(err.message || "Could not load your appraisal form.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grouped = useMemo(() => groupAppraisalQuestions(questions), [questions]);

  const allSubsectionKeys = useMemo(
    () => grouped.flatMap((sec) => sec.subsections.map((sub) => sub.key)),
    [grouped]
  );

  function goToSubsection(targetKey) {
    setExpandedSubsections(new Set([targetKey]));
    const el = document.querySelector(`[data-subsection-key="${CSS.escape(targetKey)}"]`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleSelectChange(qId, value) {
    setAnswers((prev) => ({ ...prev, [qId]: { ...prev[qId], optionId: value } }));
    setErrorQids((prev) => {
      const next = new Set(prev);
      next.delete(qId);
      return next;
    });
  }

  function handleEvidenceChange(qId, value) {
    setAnswers((prev) => ({ ...prev, [qId]: { ...prev[qId], evidence: value } }));
    setErrorQids((prev) => {
      const next = new Set(prev);
      next.delete(qId);
      return next;
    });
  }

  const MAX_API_SCORE = 70;

  // Calculate Section A API using designation-specific KPI weightages normalized to a max of 70
  const { apiScore } = useMemo(() => {
    let rawTotal = 0;
    let rawMax = 0;
    questions.forEach((q) => {
      const maxOptionScore = q.options?.length
        ? Math.max(...q.options.map((o) => Number(o.score) || 0), 0)
        : 0;
      rawMax += maxOptionScore;
      const answer = answers[q.id];
      if (answer && answer.optionId !== "") {
        const option = q.options?.find((o) => String(o.id) === String(answer.optionId));
        if (option) rawTotal += Number(option.score) || 0;
      }
    });
    const ratio = rawMax > 0 ? Math.min(1, Math.max(0, rawTotal / rawMax)) : 0;
    const normalized = rawMax > 0 ? roundClean(ratio * MAX_API_SCORE) : 0;
    return { apiScore: normalized };
  }, [questions, answers]);

  const displayedApiScore = useMemo(() => {
    if (!submittedRecord) return apiScore;
    const subMax = Number(submittedRecord.maxScore) || 0;
    if (subMax === MAX_API_SCORE) {
      return Number(submittedRecord.apiScore ?? submittedRecord.totalScore ?? apiScore);
    }
    if (subMax > 0) {
      return roundClean((Number(submittedRecord.totalScore || 0) / subMax) * MAX_API_SCORE);
    }
    return apiScore;
  }, [submittedRecord, apiScore]);

  async function saveDraft() {
    if (questions.length === 0) {
      showNotification("There is no form available to save yet.", "error");
      return;
    }
    setSaving(true);
    try {
      writeDraft(session?.username, { details, answers });
      const payloadAnswers = questions.map((q) => {
        const a = answers[q.id] || {};
        return {
          questionId: q.id,
          optionId: a.optionId !== "" && a.optionId != null ? Number(a.optionId) : null,
          evidence: String(a.evidence || ""),
        };
      });
      await api.saveAppraisalDraft(payloadAnswers, details);
      showNotification("Appraisal progress saved successfully.", "success");
    } catch (err) {
      showNotification(err.message || "Saved locally, but could not sync draft to server.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function submitAppraisal() {
    if (questions.length === 0) {
      showNotification("There is no form available to submit.", "error");
      return;
    }

    let hasError = false;
    const newErrorQids = new Set();
    const payloadAnswers = [];

    questions.forEach((q) => {
      const answer = answers[q.id] || { optionId: "", evidence: "" };
      const selectedOpt = q.options?.find((o) => String(o.id) === String(answer.optionId));
      const isNotApplicable =
        selectedOpt &&
        (Number(selectedOpt.score) === 0 ||
          String(selectedOpt.text || "").trim().toLowerCase() === "not applicable");
      const trimmedEvidence = String(answer.evidence || "").trim();
      const evidence = trimmedEvidence || (isNotApplicable ? "Not Applicable" : "");
      if (answer.optionId === "" || !selectedOpt || !evidence) {
        newErrorQids.add(q.id);
        hasError = true;
        return;
      }
      payloadAnswers.push({ questionId: q.id, optionId: Number(answer.optionId), evidence });
    });

    const newDetailErrorKeys = new Set();
    FACULTY_DETAIL_FIELDS.forEach((field) => {
      const value = details[field.key];
      if (field.type === "number") {
        if (value === "" || value === null || Number.isNaN(Number(value)) || Number(value) < 0) {
          newDetailErrorKeys.add(field.key);
        }
      } else if (!String(value || "").trim()) {
        newDetailErrorKeys.add(field.key);
      }
    });
    if (newDetailErrorKeys.size > 0) hasError = true;

    if (hasError) {
      setErrorQids(newErrorQids);
      setDetailErrorKeys(newDetailErrorKeys);
      
      // Auto-expand any subcategory that contains missing/incomplete questions
      const errorSubKeys = new Set(expandedSubsections);
      questions.forEach((q) => {
        if (newErrorQids.has(q.id)) {
          const sKey = q.sectionLabel || "A. Self Appraisal";
          const subKey = q.subsectionLabel || "A.1 Self Development";
          errorSubKeys.add(`${q.sectionCode || sKey}__${q.subsectionCode || subKey}`);
        }
      });
      setExpandedSubsections(errorSubKeys);

      showNotification("Please complete your faculty details and answer every question with evidence before submitting.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitAppraisal(payloadAnswers, details);
      showNotification("Appraisal submitted successfully!", "success");
      clearDraft(session?.username);
      setSubmittedRecord({
        id: res.id,
        totalScore: res.totalScore,
        maxScore: res.maxScore,
        apiScore: res.apiScore ?? res.totalScore,
        isSubmitted: true,
        details,
      });
      setDetailErrorKeys(new Set());
      await loadQuestions();
      if (onSubmitted) onSubmitted();
    } catch (err) {
      showNotification(err.message || "Could not submit your appraisal.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div id="appraisalTab" className="appraisal-tab-content">
      {loading && <div className="empty-state card">Loading your appraisal form…</div>}

      {!loading && (
        <FacultyDetailsForm
          details={details}
          onChange={handleDetailChange}
          errorKeys={detailErrorKeys}
          disabled={Boolean(submittedRecord)}
        />
      )}

      {!loading &&
        grouped.map((section) => {
          const isSectionCollapsed = collapsedSections.has(section.label);
          return (
          <div key={section.label} className="appraisal-section-block">
            {/* Section Title Banner (Primary color fill, clickable expand/collapse) */}
            <div
              className="section-banner"
              role="button"
              tabIndex={0}
              aria-expanded={!isSectionCollapsed}
              onClick={() => toggleSection(section.label)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggleSection(section.label);
                }
              }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                cursor: "pointer",
              }}
            >
              <h3 className="section-banner-title">{section.label || "A. Self Appraisal"}</h3>
              {isSectionCollapsed ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
            </div>

            {!isSectionCollapsed && section.subsections.map((subsection) => {
              const isExpanded = expandedSubsections.has(subsection.key);
              const subIdx = allSubsectionKeys.indexOf(subsection.key);
              return (
                <div
                  key={subsection.key}
                  data-subsection-key={subsection.key}
                  className="appraisal-subsection-block"
                >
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

                  {isExpanded && (
                    <>
                      {subsection.groups.map((group) => (
                        <div key={group.key} className="appraisal-group-block">
                          {group.label && <h4 className="group-heading-title">{group.label}</h4>}
                          <div className="question-list-grid">
                            {group.questions.map((q) => {
                              const globalIndex = questions.findIndex((item) => item.id === q.id);
                              return (
                                <StaffQuestionCard
                                  key={q.id}
                                  question={q}
                                  index={globalIndex}
                                  answer={answers[q.id] || { optionId: "", evidence: "" }}
                                  onSelectChange={handleSelectChange}
                                  onEvidenceChange={handleEvidenceChange}
                                  hasError={errorQids.has(q.id)}
                                  disabled={Boolean(submittedRecord)}
                                />
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      {allSubsectionKeys.length > 1 && (
                        <div
                          className="subsection-nav-actions"
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginTop: "1rem",
                            paddingTop: "0.75rem",
                            borderTop: "1px solid var(--border-color, #e5e7eb)",
                            gap: "0.75rem",
                          }}
                        >
                          <div>
                            {subIdx > 0 && (
                              <button
                                type="button"
                                className="btn-outline-pdf"
                                onClick={() => goToSubsection(allSubsectionKeys[subIdx - 1])}
                              >
                                <ChevronLeft size={16} />
                                Previous
                              </button>
                            )}
                          </div>
                          <div>
                            {subIdx < allSubsectionKeys.length - 1 && (
                              <button
                                type="button"
                                className="btn-outline-pdf"
                                onClick={() => goToSubsection(allSubsectionKeys[subIdx + 1])}
                              >
                                Next
                                <ChevronRight size={16} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          );
        })}

      {!loading && questions.length === 0 && (
        <div id="staffEmptyState" className="empty-state card">
          <p>No evaluation form has been published yet for your department and designation.</p>
          <p className="empty-sub">Please check back once the admin publishes the criteria.</p>
        </div>
      )}

      {!loading && questions.length > 0 && (
        <div id="totalBar" className="pdf-total-bar card">
          <div className="total-score-display">
            <span className="total-score-label">Academic Performance Index (API):</span>
            <span className="total-score-num">{Number(displayedApiScore || 0).toFixed(2)}</span>
          </div>

          <div className="total-bar-actions">
            {submittedRecord ? (
              <span
                className="submitted-status-pill"
                style={{
                  padding: "0.5rem 1rem",
                  borderRadius: "8px",
                  background: "rgba(16, 185, 129, 0.12)",
                  color: "#059669",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                }}
              >
                Appraisal Submitted
              </span>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-outline-pdf"
                  onClick={saveDraft}
                  disabled={saving || submitting}
                >
                  <Save size={16} />
                  {saving ? "Saving…" : "Save Draft"}
                </button>

                <button
                  id="submitAppraisalBtn"
                  className="btn-submit-pdf"
                  onClick={submitAppraisal}
                  disabled={submitting}
                >
                  <Send size={16} />
                  {submitting ? "Submitting…" : "Submit Appraisal"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
