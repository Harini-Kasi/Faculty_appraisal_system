import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, History, RotateCcw, Save, Sliders, X } from "lucide-react";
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

function StatusPill({ status }) {
  if (status === "CONFIRMED") {
    return (
      <span className="settings-stat-pill settings-stat-pill--valid">
        Confirmed &amp; Active
      </span>
    );
  }
  if (status === "PENDING_CONFIRMATION") {
    return (
      <span className="settings-stat-pill settings-stat-pill--warn">
        Pending Confirmation
      </span>
    );
  }
  return (
    <span className="settings-stat-pill settings-stat-pill--neutral">
      Not Configured
    </span>
  );
}

export default function WeightageConfigSection({ refreshKey = 0 }) {
  const { showNotification } = useNotification();
  const [loading, setLoading] = useState(true);
  const [cycle, setCycle] = useState("2025-26");
  const [components, setComponents] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [history, setHistory] = useState([]);

  const [editingItem, setEditingItem] = useState(null);
  const [formWeights, setFormWeights] = useState({});
  const [saving, setSaving] = useState(false);

  async function loadConfigs() {
    setLoading(true);
    try {
      const data = await api.getWeightageConfigurations();
      setCycle(data?.appraisalCycle || "2025-26");
      setComponents(Array.isArray(data?.components) ? data.components : []);
      setConfigs(Array.isArray(data?.configurations) ? data.configurations : []);
      setHistory(Array.isArray(data?.history) ? data.history : []);
    } catch (err) {
      showNotification(err.message || "Failed to load weightage configurations.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadConfigs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  function openSetWeightageModal(item) {
    const initial = {};
    for (const key of item.applicableComponents) {
      const val = item.weights?.[key];
      initial[key] = val !== null && val !== undefined ? String(val) : "";
    }
    setFormWeights(initial);
    setEditingItem(item);
  }

  function handleResetToDefaults() {
    if (!editingItem) return;
    const next = {};
    for (const key of editingItem.applicableComponents) {
      if (editingItem.hasReferenceDefaults) {
        const defVal = editingItem.defaultWeights?.[key];
        next[key] = defVal !== undefined && defVal !== null ? String(defVal) : "";
      } else {
        next[key] = "";
      }
    }
    setFormWeights(next);
  }

  function calculateModalTotal() {
    if (!editingItem) return { sum: 0, allFilled: false, hasNegative: false };
    let sum = 0;
    let allFilled = true;
    let hasNegative = false;

    for (const key of editingItem.applicableComponents) {
      const raw = String(formWeights[key] ?? "").trim();
      if (raw === "") {
        allFilled = false;
        continue;
      }
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0) {
        hasNegative = true;
        continue;
      }
      sum += num;
    }

    return {
      sum: Math.round(sum * 100) / 100,
      allFilled,
      hasNegative,
    };
  }

  async function handleSaveWeightage(e) {
    e.preventDefault();
    if (!editingItem || saving) return;

    const { sum, allFilled, hasNegative } = calculateModalTotal();
    if (hasNegative) {
      showNotification("Weightages must be non-negative numbers.", "error");
      return;
    }
    if (!allFilled) {
      showNotification("Please enter a weightage for every applicable component.", "error");
      return;
    }
    if (Math.abs(sum - 100) > 0.001) {
      showNotification(`Total weightage must equal 100. Current total: ${sum}.`, "error");
      return;
    }

    const payload = {};
    for (const key of editingItem.applicableComponents) {
      payload[key] = Number(formWeights[key]);
    }

    setSaving(true);
    try {
      await api.saveWeightageConfiguration(editingItem.designation, payload, cycle);
      showNotification(
        `Saved weightage configuration for ${editingItem.designation} (${cycle}).`,
        "success"
      );
      setEditingItem(null);
      await loadConfigs();
    } catch (err) {
      showNotification(err.message || "Failed to save weightage configuration.", "error");
    } finally {
      setSaving(false);
    }
  }

  const componentLabelMap = new Map(components.map((c) => [c.key, c.label]));
  const modalTotals = calculateModalTotal();
  const isTotalExact100 =
    modalTotals.allFilled && !modalTotals.hasNegative && Math.abs(modalTotals.sum - 100) <= 0.001;

  return (
    <div className="settings-module-stack">
      <div className="settings-alert-box settings-alert-box--info">
        <AlertCircle size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
        <div>
          <strong>Reference Configuration Notice ({cycle}):</strong> Historical Acronym weightages are pre-loaded as reference defaults only and require administrator confirmation. Designations without confirmed reference values (such as S&amp;H levels) must be configured manually before activation. Updating weightages tracks changes in history without altering already finalized appraisal results.
        </div>
      </div>

      {loading ? (
        <div className="no-data-msg card">Loading designation weightage configurations…</div>
      ) : (
        <div className="settings-weightage-grid">
          {configs.map((item) => (
            <div key={item.designation} className="card details-card settings-weightage-card">
              <div className="settings-weightage-card-head">
                <div>
                  <h3 className="settings-card-heading">{item.designation}</h3>
                  <div className="settings-card-subtext">{item.designationLabel}</div>
                </div>
                <StatusPill status={item.status} />
              </div>

              <div className="settings-weightage-rows">
                {item.applicableComponents.map((key) => {
                  const val = item.weights?.[key];
                  return (
                    <div key={key} className="settings-weightage-row">
                      <span>{componentLabelMap.get(key) || key}</span>
                      <strong>{val !== null && val !== undefined ? `${val}%` : "Not set"}</strong>
                    </div>
                  );
                })}
              </div>

              <div className="settings-weightage-card-foot">
                <div>
                  <div className="settings-total-line">
                    Total Weightage:{" "}
                    <strong>
                      {item.status === "NOT_CONFIGURED" && !item.isActive
                        ? "0 / 100"
                        : `${item.totalWeightage} / 100`}
                    </strong>
                  </div>
                  {item.updatedAt && (
                    <div className="settings-card-subtext" style={{ fontSize: "0.75rem" }}>
                      Updated by {item.updatedBy} • {formatTs(item.updatedAt)}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: "0.5rem 0.95rem", fontSize: "0.84rem" }}
                  onClick={() => openSetWeightageModal(item)}
                >
                  <Sliders size={15} /> Set Weightage
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Configuration Change History */}
      <div className="card details-card" style={{ padding: 0 }}>
        <div style={{ padding: "1rem 1.25rem", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <History size={18} style={{ color: "#4F46E5" }} />
          <h3 className="settings-card-heading" style={{ fontSize: "1rem" }}>
            Weightage Configuration History ({cycle})
          </h3>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="history-table" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--input-bg)", borderBottom: "1px solid var(--border)" }}>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left" }}>Changed At</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left" }}>Designation</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left" }}>Action</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left" }}>Allocated Weightages</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right" }}>Total</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left" }}>Changed By</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "1.5rem", color: "var(--text-secondary)" }}>
                    No weightage changes recorded yet for cycle {cycle}.
                  </td>
                </tr>
              )}
              {history.map((h) => (
                <tr key={h.id} style={{ borderBottom: "1px solid var(--border)" }}>
                  <td style={{ padding: "0.75rem 1rem", fontSize: "0.82rem" }}>{formatTs(h.changedAt)}</td>
                  <td style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>{h.designation}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>
                    <span className="settings-stat-pill settings-stat-pill--valid">{h.action}</span>
                  </td>
                  <td style={{ padding: "0.75rem 1rem", fontSize: "0.82rem" }}>
                    {Object.entries(h.newWeights || {})
                      .filter(([, v]) => v !== null && v !== undefined)
                      .map(([k, v]) => `${componentLabelMap.get(k) || k}: ${v}`)
                      .join(" • ")}
                  </td>
                  <td style={{ padding: "0.75rem 1rem", textAlign: "right", fontWeight: 700 }}>
                    {h.totalWeightage}
                  </td>
                  <td style={{ padding: "0.75rem 1rem" }}>{h.changedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Set Weightage Modal */}
      {editingItem && (
        <div className="modal-backdrop" onClick={() => !saving && setEditingItem(null)}>
          <div
            className="action-modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "560px" }}
          >
            <div className="action-modal-header">
              <div className="action-modal-title-group">
                <div className="action-modal-icon-badge">
                  <Sliders size={22} />
                </div>
                <div>
                  <h3 className="action-modal-title">
                    Set Weightage — {editingItem.designation}
                  </h3>
                  <div className="action-modal-subtitle">
                    {editingItem.designationLabel} • Cycle {cycle}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="action-modal-close"
                disabled={saving}
                onClick={() => setEditingItem(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveWeightage}>
              <div className="action-modal-body">
                <p style={{ margin: "0 0 1rem 0", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  {editingItem.hasReferenceDefaults
                    ? "Allocate maximum weighted contributions for applicable components. Total must equal 100 before saving."
                    : "This designation does not have confirmed reference defaults. Configure each applicable component weightage so the total equals 100."}
                </p>

                <div className="settings-modal-fields">
                  {editingItem.applicableComponents.map((key) => (
                    <div key={key} className="settings-modal-field-row">
                      <label htmlFor={`weight-${key}`} className="action-modal-label">
                        {componentLabelMap.get(key) || key}
                      </label>
                      <input
                        id={`weight-${key}`}
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        className="input-styled"
                        style={{ maxWidth: "150px", textAlign: "right" }}
                        placeholder="0"
                        value={formWeights[key] ?? ""}
                        onChange={(e) =>
                          setFormWeights((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                      />
                    </div>
                  ))}
                </div>

                <div
                  className={`settings-modal-total-bar ${
                    isTotalExact100 ? "is-valid" : "is-invalid"
                  }`}
                >
                  <span>Total Allocated Weightage</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontWeight: 700 }}>
                    {isTotalExact100 ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                    {modalTotals.sum} / 100
                  </span>
                </div>
              </div>

              <div className="action-modal-footer" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "0.65rem" }}>
                <button
                  type="button"
                  className="btn-outline-pdf"
                  disabled={saving}
                  onClick={handleResetToDefaults}
                >
                  <RotateCcw size={15} /> Reset to Defaults
                </button>

                <div style={{ display: "flex", gap: "0.65rem" }}>
                  <button
                    type="button"
                    className="btn-modal-cancel"
                    disabled={saving}
                    onClick={() => setEditingItem(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={saving || !isTotalExact100}
                  >
                    <Save size={15} />
                    {saving ? "Saving…" : "Save Weightage"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
