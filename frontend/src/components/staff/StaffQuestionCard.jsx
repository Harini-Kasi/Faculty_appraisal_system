import React from "react";

export default function StaffQuestionCard({
  question,
  index,
  answer,
  onSelectChange,
  onEvidenceChange,
  hasError,
  disabled = false,
}) {
  const selectedOption = question.options?.find((o) => String(o.id) === String(answer?.optionId));
  const hasSnapshotFallback = !selectedOption && Boolean(answer?.savedOptionLabel);
  const selectValue = selectedOption
    ? String(selectedOption.id)
    : hasSnapshotFallback
    ? "__saved_snapshot__"
    : String(answer?.optionId ?? "");
  const selectedScore = selectedOption
    ? String(selectedOption.score)
    : answer?.savedScore !== undefined && answer?.savedScore !== null
    ? String(answer.savedScore)
    : "0";
  const maxScore = question.options?.length ? Math.max(...question.options.map((o) => o.score), 0) : 0;

  return (
    <div className={`pdf-question-card ${hasError ? "has-error" : ""}`} data-qid={question.id}>
      <h5 className="question-title">
        {index + 1}. {question.text}
      </h5>

      <div className="question-controls-row">
        <div className="question-col rating-col">
          <label className="col-label">Performance Rating</label>
          <select
            className="input-styled pdf-select"
            value={selectValue}
            disabled={disabled}
            onChange={(e) => onSelectChange && onSelectChange(question.id, e.target.value)}
          >
            <option value="" disabled>
              Select Rating
            </option>
            {hasSnapshotFallback && (
              <option value="__saved_snapshot__">{answer.savedOptionLabel}</option>
            )}
            {question.options?.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.text}
              </option>
            ))}
          </select>
        </div>

        <div className="question-col score-col">
          <label className="col-label">Score (Max: {maxScore})</label>
          <div className="score-value-box">
            <span>{selectedScore}</span>
          </div>
        </div>

        <div className="question-col evidence-col">
          <label className="col-label">Evidence Details</label>
          <textarea
            rows={2}
            className="input-styled pdf-evidence-textarea"
            placeholder="Enter evidence details here..."
            value={answer?.evidence ?? ""}
            disabled={disabled}
            readOnly={disabled}
            onChange={(e) => onEvidenceChange && onEvidenceChange(question.id, e.target.value)}
          />
        </div>
      </div>

      {hasError && (
        <div className="field-error-msg">Please select a rating and provide evidence details.</div>
      )}
    </div>
  );
}
