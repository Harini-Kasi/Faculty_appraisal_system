import { useState } from "react";
import { FileSpreadsheet, Sliders } from "lucide-react";
import StudentFeedbackSection from "./StudentFeedbackSection";
import WeightageConfigSection from "./WeightageConfigSection";

export default function SettingsTab({ refreshKey = 0 }) {
  const [activeSection, setActiveSection] = useState("feedback");

  return (
    <div id="settingsTab" className="appraisal-tab-content">
      <p
        style={{
          fontSize: "0.88rem",
          color: "var(--text-secondary)",
          marginBottom: "1.25rem",
          marginTop: "-0.5rem",
        }}
      >
        Manage faculty student feedback scores and configure designation-wise appraisal component weightages.
      </p>

      <div className="settings-section-tabs" role="tablist" aria-label="Admin settings sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "feedback"}
          className={`settings-section-tab${activeSection === "feedback" ? " is-active" : ""}`}
          onClick={() => setActiveSection("feedback")}
        >
          <FileSpreadsheet size={16} />
          <span>Student Feedback Management</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === "weightages"}
          className={`settings-section-tab${activeSection === "weightages" ? " is-active" : ""}`}
          onClick={() => setActiveSection("weightages")}
        >
          <Sliders size={16} />
          <span>Appraisal Weightage Configuration</span>
        </button>
      </div>

      {activeSection === "feedback" ? (
        <StudentFeedbackSection refreshKey={refreshKey} />
      ) : (
        <WeightageConfigSection refreshKey={refreshKey} />
      )}
    </div>
  );
}
