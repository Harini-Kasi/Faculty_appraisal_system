import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Lock, RotateCcw, Save, Send, ShieldCheck, X } from "lucide-react";
import StaffQuestionCard from "./StaffQuestionCard";
import FacultyDetailsForm, { EMPTY_FACULTY_DETAILS, FACULTY_DETAIL_FIELDS } from "./FacultyDetailsForm";
import { useNotification } from "../../context/NotificationContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";
import { roundClean, readDraft, writeDraft, clearDraft } from "../../utils/storage";
import { groupAppraisalQuestions } from "../../utils/questionGrouping";

function formatTimestamp(ts) {
  if (!ts) return "";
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

const STATUS_BADGE_STYLES = {
  "Not Submitted": { bg: "rgba(100, 116, 139, 0.12)", color: "#475569", border: "rgba(100, 116, 139, 0.3)" },
  Submitted: { bg: "rgba(16, 185, 129, 0.12)", color: "#059669", border: "rgba(16, 185, 129, 0.35)" },
  Reopened: { bg: "rgba(245, 158, 11, 0.14)", color: "#b45309", border: "rgba(245, 158, 11, 0.4)" },
  Resubmitted: { bg: "rgba(13, 148, 136, 0.12)", color: "#0f766e", border: "rgba(13, 148, 136, 0.35)" },
};

export default function AppraisalTab({ onSubmitted }) {
  const { showNotification } = useNotification();
  const { session } = useAuth();

  const [questions, setQuestions] = useState([]);
  const [cycles, setCycles] = useState(["2025-26"]);
  const [selectedCycle, setSelectedCycle] = useState("2025-26");
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState({});
  const [unmatchedSavedAnswers, setUnmatchedSavedAnswers] = useState([]);
  const [errorQids, setErrorQids] = useState(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState(EMPTY_FACULTY_DETAILS);
  const [additionalAchievements, setAdditionalAchievements] = useState("");
  const [detailErrorKeys, setDetailErrorKeys] = useState(new Set());
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [statusMeta, setStatusMeta] = useState({
    status: "Not Submitted",
    isLocked: false,
    appraisalCycle: "2025-26",
    submittedAt: "",
    reopenedAt: "",
    reopenedBy: "",
    reopenReason: "",
    resubmittedAt: "",
    reopenCount: 0,
  });
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [pendingSubmitPayload, setPendingSubmitPayload] = useState(null);
  const loadReqCounterRef = useRef(0);

  const [expandedSubsections, setExpandedSubsections] = useState(new Set());
  const [collapsedSections, setCollapsedSections] = useState(new Set());

  const currentStatus = statusMeta.status || "Not Submitted";
  const isLocked = Boolean(statusMeta.isLocked) || currentStatus === "Submitted" || currentStatus === "Resubmitted";
  const isReopened = currentStatus === "Reopened";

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

  async function loadQuestions(cycle = selectedCycle) {
    const reqId = ++loadReqCounterRef.current;
    setLoading(true);
    try {
      const [data, appraisalStatusRes, serverDraft, mySubmissions] = await Promise.all([
        api.getQuestions(),
        api.getAppraisalStatus(null, cycle).catch(() => null),
        api.getAppraisalDraft(cycle).catch(() => null),
        api.getMySubmissions().catch(() => []),
      ]);
      if (reqId !== loadReqCounterRef.current) return;

      // Faculty Self-Appraisal displays ONLY Section A (KPI self-appraisal) across all levels
      const loadedQuestions = (data.questions || []).filter(
        (q) => (q.sectionCode || "A").toUpperCase() === "A"
      );
      setQuestions(loadedQuestions);
      const initial = {};

      loadedQuestions.forEach((q) => {
        initial[q.id] = { optionId: "", evidence: "" };
      });

      const cycleSubmissions = Array.isArray(mySubmissions)
        ? mySubmissions.filter((s) => (s.appraisalCycle || "2025-26") === cycle)
        : [];
      const fallbackSubmitted =
        cycleSubmissions.find(
          (s) => s.isSubmitted || s.submissionStatus === "Submitted" || s.submissionStatus === "Resubmitted"
        ) || null;

      const resolvedStatus =
        appraisalStatusRes?.status ||
        (fallbackSubmitted ? fallbackSubmitted.submissionStatus || "Submitted" : "Not Submitted");
      const resolvedLocked =
        Boolean(appraisalStatusRes?.isLocked) ||
        resolvedStatus === "Submitted" ||
        resolvedStatus === "Resubmitted";

      setStatusMeta({
        status: resolvedStatus,
        isLocked: resolvedLocked,
        appraisalCycle: appraisalStatusRes?.appraisalCycle || cycle,
        submittedAt: appraisalStatusRes?.submittedAt || fallbackSubmitted?.submittedAt || "",
        reopenedAt: appraisalStatusRes?.reopenedAt || fallbackSubmitted?.reopenedAt || "",
        reopenedBy: appraisalStatusRes?.reopenedBy || fallbackSubmitted?.reopenedBy || "",
        reopenReason: appraisalStatusRes?.reopenReason || fallbackSubmitted?.reopenReason || "",
        resubmittedAt: appraisalStatusRes?.resubmittedAt || fallbackSubmitted?.resubmittedAt || "",
        reopenCount: appraisalStatusRes?.reopenCount || 0,
      });

      // Expand all Section A subsections when submitted/read-only so complete submitted responses are visible;
      // otherwise expand the first subsection on initial load.
      const groupedSections = groupAppraisalQuestions(loadedQuestions);
      const allSubKeys = groupedSections.flatMap((sec) => sec.subsections.map((sub) => sub.key));
      if (resolvedLocked && allSubKeys.length > 0) {
        setExpandedSubsections(new Set(allSubKeys));
      } else if (allSubKeys.length > 0) {
        setExpandedSubsections(new Set([allSubKeys[0]]));
      } else {
        setExpandedSubsections(new Set());
      }

      const serverRecord =
        appraisalStatusRes?.submission || (resolvedLocked ? fallbackSubmitted : null) || serverDraft;

      const unmatched = [];
      const normText = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
      const usedQuestionIds = new Set();

      const mapAnswerIntoInitial = (saved) => {
        if (!saved) return;
        let q = loadedQuestions.find((item) => item.id === saved.questionId);
        if (q && saved.questionText && normText(q.text) !== normText(saved.questionText)) {
          const optFits = q.options?.some(
            (o) =>
              (saved.optionId != null && String(o.id) === String(saved.optionId)) ||
              (saved.selectedOption && normText(o.text) === normText(saved.selectedOption))
          );
          if (!optFits) q = null;
        }
        if (!q && saved.questionText) {
          q = loadedQuestions.find(
            (item) => !usedQuestionIds.has(item.id) && normText(item.text) === normText(saved.questionText)
          );
        }
        if (!q) {
          if (saved.selectedOption || saved.evidence || saved.questionText) {
            unmatched.push(saved);
          }
          return;
        }
        usedQuestionIds.add(q.id);
        const matchedOpt = q.options?.find(
          (o) =>
            (saved.optionId != null && String(o.id) === String(saved.optionId)) ||
            (saved.selectedOption && normText(o.text) === normText(saved.selectedOption))
        );
        initial[q.id] = {
          optionId: matchedOpt ? String(matchedOpt.id) : "",
          evidence: saved.evidence ?? "",
          savedOptionLabel: !matchedOpt ? saved.selectedOption || "" : "",
          savedScore: !matchedOpt ? saved.questionScore ?? saved.optionScore ?? 0 : undefined,
        };
      };

      let restoredDetails = { ...EMPTY_FACULTY_DETAILS };
      let restoredAchievements = "";
      if (resolvedLocked && serverRecord) {
        setSubmittedRecord(serverRecord);
        clearDraft(session?.username);
        if (Array.isArray(serverRecord.answers)) {
          serverRecord.answers.forEach(mapAnswerIntoInitial);
        }
        if (serverRecord.details) {
          restoredDetails = { ...restoredDetails, ...serverRecord.details };
        }
        restoredAchievements =
          serverRecord.additionalAchievements ??
          serverRecord.details?.additionalAchievements ??
          appraisalStatusRes?.additionalAchievements ??
          "";
      } else {
        setSubmittedRecord(null);
        if (serverRecord) {
          if (Array.isArray(serverRecord.answers)) {
            serverRecord.answers.forEach(mapAnswerIntoInitial);
          }
          if (serverRecord.details) {
            restoredDetails = { ...restoredDetails, ...serverRecord.details };
          }
          restoredAchievements =
            serverRecord.additionalAchievements ??
            serverRecord.details?.additionalAchievements ??
            appraisalStatusRes?.additionalAchievements ??
            "";
        }

        // Only overlay localStorage draft if not locked/reopened and matching the active cycle
        const draft = readDraft(session?.username);
        const canOverlayLocalDraft =
          draft &&
          !serverRecord &&
          resolvedStatus !== "Reopened" &&
          (!draft.cycle || draft.cycle === cycle);
        if (canOverlayLocalDraft) {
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
          if (draft.additionalAchievements !== undefined) {
            restoredAchievements = draft.additionalAchievements;
          }
        }
      }
      setUnmatchedSavedAnswers(unmatched);
      setDetails(restoredDetails);
      setAdditionalAchievements(String(restoredAchievements || ""));
      setAnswers(initial);
      setErrorQids(new Set());
      setDetailErrorKeys(new Set());
    } catch (err) {
      if (reqId === loadReqCounterRef.current) {
        showNotification(err.message || "Could not load your appraisal form.", "error");
      }
    } finally {
      if (reqId === loadReqCounterRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .getAppraisalCycles()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.cycles) && res.cycles.length > 0 ? res.cycles : ["2025-26"];
        setCycles(list);
        if (res?.defaultCycle) setSelectedCycle(res.defaultCycle);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session?.username]);

  useEffect(() => {
    loadQuestions(selectedCycle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.username, selectedCycle]);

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
    if (isLocked) return;
    setAnswers((prev) => ({ ...prev, [qId]: { ...prev[qId], optionId: value } }));
    setErrorQids((prev) => {
      const next = new Set(prev);
      next.delete(qId);
      return next;
    });
  }

  function handleEvidenceChange(qId, value) {
    if (isLocked) return;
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
    if (isLocked) {
      showNotification("Your appraisal has been submitted successfully. Contact Admin or VAdmin if modifications are required.", "error");
      return;
    }
    if (questions.length === 0) {
      showNotification("There is no form available to save yet.", "error");
      return;
    }
    setSaving(true);
    try {
      const payloadAnswers = questions.map((q) => {
        const a = answers[q.id] || {};
        return {
          questionId: q.id,
          optionId: a.optionId !== "" && a.optionId != null ? Number(a.optionId) : null,
          evidence: String(a.evidence || ""),
        };
      });
      await api.saveAppraisalDraft(payloadAnswers, details, selectedCycle, additionalAchievements);
      writeDraft(session?.username, {
        cycle: selectedCycle,
        details,
        answers,
        additionalAchievements,
      });
      showNotification("Appraisal progress saved successfully.", "success");
    } catch (err) {
      showNotification(err.message || "Could not save draft to server.", "error");
    } finally {
      setSaving(false);
    }
  }

  function handleOpenSubmitConfirmation() {
    if (isLocked) {
      showNotification("Your appraisal is already submitted and locked.", "error");
      return;
    }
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

    setPendingSubmitPayload({ payloadAnswers, details, additionalAchievements });
    setShowSubmitConfirm(true);
  }

  async function confirmAndSubmitAppraisal() {
    if (!pendingSubmitPayload || isLocked) return;
    setSubmitting(true);
    try {
      const res = await api.submitAppraisal(
        pendingSubmitPayload.payloadAnswers,
        pendingSubmitPayload.details,
        selectedCycle,
        pendingSubmitPayload.additionalAchievements
      );
      const nextStatus = res.submissionStatus || (isReopened ? "Resubmitted" : "Submitted");
      showNotification(
        nextStatus === "Resubmitted"
          ? "Appraisal resubmitted and locked successfully!"
          : "Appraisal submitted successfully!",
        "success"
      );
      clearDraft(session?.username);
      setShowSubmitConfirm(false);
      setPendingSubmitPayload(null);
      setSubmittedRecord({
        id: res.id,
        totalScore: res.totalScore,
        maxScore: res.maxScore,
        apiScore: res.apiScore ?? res.totalScore,
        submissionStatus: nextStatus,
        isSubmitted: true,
        submittedAt: res.submittedAt,
        resubmittedAt: res.resubmittedAt,
        details: pendingSubmitPayload.details,
      });
      setStatusMeta((prev) => ({
        ...prev,
        status: nextStatus,
        isLocked: true,
        submittedAt: res.submittedAt || prev.submittedAt,
        resubmittedAt: res.resubmittedAt || prev.resubmittedAt,
      }));
      setDetailErrorKeys(new Set());
      await loadQuestions(selectedCycle);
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
        <div
          className="card details-card"
          style={{
            padding: "1rem 1.25rem",
            marginBottom: "1.25rem",
            borderLeft: `4px solid ${(STATUS_BADGE_STYLES[currentStatus] || STATUS_BADGE_STYLES["Not Submitted"]).color}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: "0.75rem",
          }}
        >
          <div style={{ flex: 1, minWidth: "240px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.35rem" }}>
              <span
                data-testid="appraisal-status-badge"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.28rem 0.75rem",
                  borderRadius: "999px",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  background: (STATUS_BADGE_STYLES[currentStatus] || STATUS_BADGE_STYLES["Not Submitted"]).bg,
                  color: (STATUS_BADGE_STYLES[currentStatus] || STATUS_BADGE_STYLES["Not Submitted"]).color,
                  border: `1px solid ${(STATUS_BADGE_STYLES[currentStatus] || STATUS_BADGE_STYLES["Not Submitted"]).border}`,
                }}
              >
                {isLocked ? <Lock size={13} /> : isReopened ? <RotateCcw size={13} /> : null}
                Status: {currentStatus}
              </span>
              <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                Cycle: {statusMeta.appraisalCycle}
              </span>
            </div>

            {isLocked && (
              <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.9rem", color: "var(--text-primary)", fontWeight: 500 }}>
                Your appraisal has been submitted. You can view your responses, but modifications require reopening by Admin or VAdmin.
              </p>
            )}

            {isReopened && (
              <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.9rem", color: "#92400e", fontWeight: 600 }}>
                Your appraisal has been reopened. You may update and resubmit your responses.
              </p>
            )}

            {!isLocked && !isReopened && (
              <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                Complete all required fields and submit your appraisal before the deadline.
              </p>
            )}

            {(statusMeta.submittedAt || statusMeta.reopenedAt || statusMeta.resubmittedAt) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", marginTop: "0.5rem", fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                {statusMeta.submittedAt && (
                  <span>
                    <strong>Submitted:</strong> {formatTimestamp(statusMeta.submittedAt)}
                  </span>
                )}
                {statusMeta.reopenedAt && (
                  <span>
                    <strong>Reopened:</strong> {formatTimestamp(statusMeta.reopenedAt)}
                    {statusMeta.reopenedBy ? ` by ${statusMeta.reopenedBy}` : ""}
                    {statusMeta.reopenReason ? ` (${statusMeta.reopenReason})` : ""}
                  </span>
                )}
                {statusMeta.resubmittedAt && (
                  <span>
                    <strong>Resubmitted:</strong> {formatTimestamp(statusMeta.resubmittedAt)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <label htmlFor="faculty-cycle-select" style={{ fontSize: "0.84rem", fontWeight: 600, color: "var(--text-secondary)" }}>
              Appraisal Cycle:
            </label>
            <select
              id="faculty-cycle-select"
              className="input-styled"
              value={selectedCycle}
              onChange={(e) => setSelectedCycle(e.target.value)}
              style={{ width: "145px", padding: "0.4rem 0.65rem" }}
            >
              {cycles.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {!loading && (
        <FacultyDetailsForm
          details={details}
          onChange={handleDetailChange}
          errorKeys={detailErrorKeys}
          disabled={isLocked}
          readOnly={isLocked}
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
                                  disabled={isLocked}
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

      {!loading && isLocked && unmatchedSavedAnswers.length > 0 && (
        <div className="card details-card" style={{ padding: "1.35rem", marginBottom: "1.5rem" }}>
          <h3 className="details-card-title" style={{ marginBottom: "1rem" }}>
            Preserved Submitted Responses (Read-Only)
          </h3>
          <div className="question-list-grid">
            {unmatchedSavedAnswers.map((ans, idx) => (
              <div key={`preserved-${idx}`} className="pdf-question-card">
                <h5 className="question-title">
                  {idx + 1}. {ans.questionText || `Appraisal Criterion ${idx + 1}`}
                </h5>
                <div className="question-controls-row">
                  <div className="question-col rating-col">
                    <label className="col-label">Performance Rating</label>
                    <input
                      type="text"
                      className="input-styled"
                      value={ans.selectedOption || "Recorded"}
                      disabled
                      readOnly
                    />
                  </div>
                  <div className="question-col score-col">
                    <label className="col-label">Score</label>
                    <div className="score-value-box">
                      <span>{ans.questionScore ?? ans.optionScore ?? 0}</span>
                    </div>
                  </div>
                  <div className="question-col evidence-col">
                    <label className="col-label">Evidence Details</label>
                    <textarea
                      rows={2}
                      className="input-styled pdf-evidence-textarea"
                      value={ans.evidence || ""}
                      disabled
                      readOnly
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && questions.length > 0 && (
        <div className="card details-card" style={{ marginBottom: "1.5rem" }}>
          <h3 className="details-card-title" style={{ marginBottom: "0.75rem" }}>
            Additional Achievements
          </h3>
          <textarea
            id="additionalAchievementsInput"
            rows={5}
            className="input-styled"
            placeholder="Enter your achievements here..."
            value={additionalAchievements}
            disabled={isLocked}
            readOnly={isLocked}
            onChange={(e) => !isLocked && setAdditionalAchievements(e.target.value)}
            style={{
              width: "100%",
              minHeight: "120px",
              resize: "vertical",
              overflowY: "auto",
              lineHeight: 1.5,
            }}
          />
        </div>
      )}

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
            {isLocked ? (
              <span
                className="submitted-status-pill"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.45rem",
                  padding: "0.5rem 1rem",
                  borderRadius: "8px",
                  background: "rgba(16, 185, 129, 0.12)",
                  color: "#059669",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                }}
              >
                <Lock size={15} />
                {currentStatus}
                {(statusMeta.resubmittedAt || statusMeta.submittedAt)
                  ? ` • ${formatTimestamp(statusMeta.resubmittedAt || statusMeta.submittedAt)}`
                  : ""}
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
                  type="button"
                  className="btn-submit-pdf"
                  onClick={handleOpenSubmitConfirmation}
                  disabled={submitting}
                >
                  <Send size={16} />
                  {submitting ? "Submitting…" : isReopened ? "Resubmit Appraisal" : "Submit Appraisal"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showSubmitConfirm && !isLocked && (
        <div className="modal-backdrop" onClick={() => !submitting && setShowSubmitConfirm(false)}>
          <div className="action-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "520px" }}>
            <div className="action-modal-header">
              <div className="action-modal-title-group">
                <div className="action-modal-icon-badge">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="action-modal-title">
                    {isReopened ? "Confirm Appraisal Resubmission" : "Confirm Appraisal Submission"}
                  </h3>
                  <div className="action-modal-subtitle">Submission Lock Confirmation</div>
                </div>
              </div>
              <button
                type="button"
                className="action-modal-close"
                disabled={submitting}
                onClick={() => setShowSubmitConfirm(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="action-modal-body">
              <p style={{ margin: "0 0 0.75rem 0", fontSize: "0.95rem", lineHeight: 1.55 }}>
                Once submitted, you cannot modify your responses unless an authorized administrator reopens your appraisal. Are you sure you want to submit?
              </p>
              <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", background: "var(--bg-secondary)", padding: "0.75rem 1rem", borderRadius: "8px", border: "1px solid var(--border-color)" }}>
                <strong>Calculated Academic Performance Index (API):</strong> {Number(displayedApiScore || 0).toFixed(2)}
              </div>
            </div>

            <div className="action-modal-footer">
              <button
                type="button"
                className="btn-modal-cancel"
                disabled={submitting}
                onClick={() => setShowSubmitConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-submit-pdf"
                disabled={submitting}
                onClick={confirmAndSubmitAppraisal}
              >
                <Send size={16} />
                {submitting ? "Submitting…" : "Yes, Submit Appraisal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
