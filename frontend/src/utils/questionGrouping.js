/**
 * Normalize a section/subsection/group heading for comparison so visually
 * duplicate headings (differing only in numbering prefix, casing, hyphens,
 * or punctuation) are never rendered twice.
 */
function normalizeHeadingForComparison(label) {
  return String(label || "")
    .trim()
    // Strip leading section/subsection code prefixes like "A.", "A.1", "A-1", "A1.1", "3.", "E1."
    .replace(/^(?:[A-Z]\s*[-.]?\s*\d+(?:\.\d+)?|[A-Z]\s*\d*|\d+)(?:[.):-]\s*|\s+)/i, "")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function isHeadingRedundant(candidateLabel, parentLabels) {
  const raw = String(candidateLabel || "").trim();
  if (!raw) return true;
  const normCandidate = normalizeHeadingForComparison(raw);
  if (!normCandidate) return false;
  return parentLabels.some((parent) => {
    const pRaw = String(parent || "").trim();
    if (!pRaw) return false;
    if (pRaw.toLowerCase() === raw.toLowerCase()) return true;
    const normParent = normalizeHeadingForComparison(pRaw);
    return Boolean(normParent) && normCandidate === normParent;
  });
}

/**
 * Shared hierarchical question grouping + deduplication for Faculty Self-Appraisal
 * and Dean Verification views.
 */
export function groupAppraisalQuestions(questions) {
  const sections = [];
  const sectionMap = new Map();
  const seenQuestionIds = new Set();

  (questions || []).forEach((q) => {
    if (!q || seenQuestionIds.has(q.id)) return;
    seenQuestionIds.add(q.id);

    const sKey =
      q.sectionLabel ||
      q.section_label ||
      (q.sectionCode || q.section_code ? `Section ${q.sectionCode || q.section_code}` : "A. Self Appraisal");
    const subKey =
      q.subsectionLabel ||
      q.subsection_label ||
      (q.subsectionCode || q.subsection_code
        ? `Subsection ${q.subsectionCode || q.subsection_code}`
        : "A.1 Self Development");
    const rawGrpLabel = q.groupLabel || q.group_label || "";

    if (!sectionMap.has(sKey)) {
      const section = { label: sKey, subsections: [], _subMap: new Map() };
      sectionMap.set(sKey, section);
      sections.push(section);
    }
    const section = sectionMap.get(sKey);

    const stableKey = `${q.sectionCode || q.section_code || sKey}__${q.subsectionCode || q.subsection_code || subKey}`;
    if (!section._subMap.has(stableKey)) {
      const subsection = { label: subKey, key: stableKey, groups: [], _grpMap: new Map() };
      section._subMap.set(stableKey, subsection);
      section.subsections.push(subsection);
    }
    const subsection = section._subMap.get(stableKey);

    const displayGroupLabel = isHeadingRedundant(rawGrpLabel, [sKey, subKey]) ? "" : rawGrpLabel;
    const grpMapKey = displayGroupLabel || "__DEFAULT__";

    if (!subsection._grpMap.has(grpMapKey)) {
      const group = {
        key: `${stableKey}__${grpMapKey}`,
        label: displayGroupLabel,
        questions: [],
      };
      subsection._grpMap.set(grpMapKey, group);
      subsection.groups.push(group);
    }
    subsection._grpMap.get(grpMapKey).questions.push(q);
  });

  return sections;
}
