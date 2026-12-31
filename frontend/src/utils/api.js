/* ============================================================
   Thin fetch wrapper for talking to the FPA API server.
   ============================================================ */

const API_BASE = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:4001" : "")).replace(/\/+$/, "");

let authToken = null;

export function setAuthToken(token) {
  authToken = token;
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth && authToken) headers.Authorization = `Bearer ${authToken}`;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error("Could not reach the server. Please make sure the API server is running.");
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    throw new Error(data?.error || "Something went wrong. Please try again.");
  }
  if (!isJson && !import.meta.env.DEV && !API_BASE) {
    throw new Error("API configuration error: VITE_API_URL is not configured for production.");
  }
  return data;
}

export const api = {
  // Auth
  login: (username, password) =>
    request("/api/auth/login", { method: "POST", body: { username, password }, auth: false }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  me: () => request("/api/me"),
  changePassword: (currentPassword, newPassword) =>
    request("/api/auth/change-password", { method: "POST", body: { currentPassword, newPassword } }),

  // Faculty CRUD & Bulk
  getFacultyList: () => request("/api/faculty"),
  getFaculty: (staffId) => request(`/api/faculty/${encodeURIComponent(staffId)}`),
  getFacultyByDepartment: (departmentId) =>
    request(`/api/faculty/department/${encodeURIComponent(departmentId)}`),
  createFaculty: (data) => request("/api/faculty", { method: "POST", body: data }),
  bulkCreateFaculty: (facultyList) => request("/api/faculty/bulk", { method: "POST", body: { facultyList } }),
  updateFaculty: (username, data) => request(`/api/faculty/${encodeURIComponent(username)}`, { method: "PUT", body: data }),
  deleteFaculty: (username) => request(`/api/faculty/${encodeURIComponent(username)}`, { method: "DELETE" }),
  clearFacultyData: (confirmKeyword) => request("/api/admin/clear-faculty-data", { method: "POST", body: { confirm: confirmKeyword } }),

  // Academic Details
  getAcademicDetails: (staffId) => request(`/api/faculty/${encodeURIComponent(staffId)}/academic-details`),
  saveAcademicDetails: (staffId, details) =>
    request(`/api/faculty/${encodeURIComponent(staffId)}/academic-details`, { method: "POST", body: details }),

  // Departments & Designations
  getDepartments: () => request("/api/departments"),
  getDesignations: () => request("/api/designations"),

  // Questions
  getQuestions: () => request("/api/questions"),
  getQuestionsAssigned: (staffId) => request(`/api/questions/assigned/${encodeURIComponent(staffId)}`),

  // Appraisal Submissions & Drafts
  getAppraisalCycles: () => request("/api/appraisal/cycles"),
  saveAppraisalDraft: (answers, details, appraisalCycle, additionalAchievements) =>
    request("/api/appraisal/draft", {
      method: "POST",
      body: { answers, details, appraisalCycle, additionalAchievements },
    }),
  getAppraisalDraft: (cycle) =>
    request(cycle ? `/api/appraisal/draft?cycle=${encodeURIComponent(cycle)}` : "/api/appraisal/draft"),
  getAppraisalStatus: (username, cycle) => {
    const base = username ? `/api/appraisal/status/${encodeURIComponent(username)}` : "/api/appraisal/status";
    return request(cycle ? `${base}?cycle=${encodeURIComponent(cycle)}` : base);
  },
  reopenAppraisal: (username, reason, appraisalCycle) =>
    request("/api/appraisal/reopen", { method: "POST", body: { username, reason, appraisalCycle } }),
  getSubmissionAudit: (username) =>
    request(`/api/appraisal/audit/${encodeURIComponent(username)}`),
  submitAppraisal: (answers, details, appraisalCycle, additionalAchievements) =>
    request("/api/appraisal/submit", {
      method: "POST",
      body: { answers, details, appraisalCycle, additionalAchievements },
    }),
  getAppraisal: (staffId) => request(`/api/appraisal/${encodeURIComponent(staffId)}`),
  getMySubmissions: () => request("/api/submissions"),
  getAppraisalSubmissions: (staffId) =>
    request(`/api/appraisal/submissions/${encodeURIComponent(staffId)}`),
  getCombinedAppraisal: (staffId) => request(`/api/faculty/combined-appraisal/${encodeURIComponent(staffId)}`),

  // HOD Evaluation
  getHodCycles: () => request("/api/hod/cycles"),
  getHodFacultyList: (department, cycle) => {
    const params = new URLSearchParams();
    if (department) params.set("department", department);
    if (cycle) params.set("cycle", cycle);
    const qs = params.toString();
    return request(`/api/hod/faculty-list${qs ? `?${qs}` : ""}`);
  },
  getHodFacultyAppraisal: (username) => request(`/api/hod/faculty-appraisal/${encodeURIComponent(username)}`),
  getHodQuestionsForFaculty: (username, cycle) => {
    const qs = cycle ? `?cycle=${encodeURIComponent(cycle)}` : "";
    return request(`/api/hod/questions/${encodeURIComponent(username)}${qs}`);
  },
  saveHodEvaluation: (data) => request("/api/hod/evaluation", { method: "POST", body: data }),
  getHodEvaluation: (username, cycle) => {
    const qs = cycle ? `?cycle=${encodeURIComponent(cycle)}` : "";
    return request(`/api/hod/evaluation/${encodeURIComponent(username)}${qs}`);
  },

  // Principal Evaluation
  getPrincipalFacultyList: (dept) => request(`/api/principal/faculty-list/${encodeURIComponent(dept)}`),
  savePrincipalEvaluation: (data) => request("/api/principal/evaluation", { method: "POST", body: data }),
  getPrincipalEvaluation: (username) => request(`/api/principal/evaluation/${encodeURIComponent(username)}`),

  // Reviewer (RAdmin) Evaluation
  getReviewerFacultyList: (dept) => request(`/api/reviewer/faculty-list/${encodeURIComponent(dept)}`),
  saveReviewerEvaluation: (data) => request("/api/reviewer/evaluation", { method: "POST", body: data }),
  getReviewerEvaluation: (username) => request(`/api/reviewer/evaluation/${encodeURIComponent(username)}`),

  // Dean (VAdmin) Verification
  getDeanFacultyList: (dept) => request(`/api/dean/faculty-list/${encodeURIComponent(dept)}`),
  getVadminAppraisalDetails: (username) => request(`/api/vadmin/appraisals/${encodeURIComponent(username)}`),
  saveVadminAppraisalResponses: (username, answers) =>
    request(`/api/vadmin/appraisals/${encodeURIComponent(username)}/responses`, { method: "PUT", body: { answers } }),
  saveDeanVerification: (data) => request("/api/dean/verify", { method: "POST", body: data }),
  verifyAppraisal: (username, remarks, pendingAnswers) =>
    request("/api/dean/verify", { method: "POST", body: { username, remarks, pendingAnswers } }),
  getDeanVerification: (username) => request(`/api/dean/verification/${encodeURIComponent(username)}`),

  // Department Appraisal (HOD)
  saveDepartmentAppraisalDraft: (data) => request("/api/department-appraisal/draft", { method: "POST", body: data }),
  submitDepartmentAppraisal: (data) => request("/api/department-appraisal/submit", { method: "POST", body: data }),
  getDepartmentAppraisal: (dept) => request(`/api/department-appraisal/${encodeURIComponent(dept)}`),
  getDepartmentAppraisalReport: () => request("/api/department-appraisal/reports/summary"),

  // Admin Tools
  resetSubmission: (username, reason) => request("/api/admin/reset-submission", { method: "POST", body: { username, reason } }),
  resetAllSubmissions: () => request("/api/admin/reset-all-submissions", { method: "POST" }),
  resetPassword: (username, newPassword, resetAll = false) =>
    request("/api/admin/reset-password", { method: "POST", body: { username, newPassword, resetAll } }),
  sendReportEmail: (recipientEmail, staffId) =>
    request("/api/admin/send-report", { method: "POST", body: { recipientEmail, staffId } }),

  // Admin Question Builder & Submissions
  getAdminQuestions: (department, designation) =>
    request(`/api/admin/questions?department=${encodeURIComponent(department)}&designation=${encodeURIComponent(designation)}`),
  saveAdminQuestions: (department, designation, questions) =>
    request("/api/admin/questions", { method: "PUT", body: { department, designation, questions } }),
  uploadAdminQuestions: async (department, designation, file, saveDirectly = true) => {
    const token = authToken || sessionStorage.getItem("fpa_auth_token") || "";
    const formData = new FormData();
    formData.append("file", file);
    formData.append("department", department);
    formData.append("designation", designation);
    formData.append("saveDirectly", saveDirectly);

    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/api/admin/questions/upload`, {
      method: "POST",
      headers,
      body: formData,
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to upload question document.");
    return data;
  },
  getAdminSubmissions: (department, designation) => {
    const params = new URLSearchParams();
    if (department) params.set("department", department);
    if (designation) params.set("designation", designation);
    const qs = params.toString();
    return request(`/api/admin/submissions${qs ? `?${qs}` : ""}`);
  },
  getAdminPendingSubmissions: (department, designation) => {
    const params = new URLSearchParams();
    if (department) params.set("department", department);
    if (designation) params.set("designation", designation);
    const qs = params.toString();
    return request(`/api/admin/pending-submissions${qs ? `?${qs}` : ""}`);
  },
  getBulkReopenCount: () => request("/api/admin/reopen-all/count"),
  bulkReopenAppraisals: (reason, appraisalCycle) =>
    request("/api/admin/reopen-all", { method: "POST", body: { reason, appraisalCycle } }),
  getAdminStaffList: () => request("/api/admin/staff-list"),

  // Admin Settings — Student Feedback Management
  downloadStudentFeedbackTemplate: async () => {
    const token = authToken || sessionStorage.getItem("fpa_auth_token") || "";
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/api/admin/settings/student-feedback/template`, { headers });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to download template.");
    }
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = "Student_Feedback_Template.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
  },
  previewStudentFeedbackUpload: async (file, appraisalCycle) => {
    const token = authToken || sessionStorage.getItem("fpa_auth_token") || "";
    const formData = new FormData();
    formData.append("file", file);
    if (appraisalCycle) formData.append("appraisalCycle", appraisalCycle);
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/api/admin/settings/student-feedback/preview`, {
      method: "POST",
      headers,
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to preview student feedback file.");
    return data;
  },
  importStudentFeedbackUpload: async (file, replaceExisting = false, appraisalCycle) => {
    const token = authToken || sessionStorage.getItem("fpa_auth_token") || "";
    const formData = new FormData();
    formData.append("file", file);
    formData.append("replaceExisting", String(Boolean(replaceExisting)));
    if (appraisalCycle) formData.append("appraisalCycle", appraisalCycle);
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/api/admin/settings/student-feedback/import`, {
      method: "POST",
      headers,
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Failed to import student feedback.");
      err.requiresConfirmation = Boolean(data.requiresConfirmation);
      err.existingConflictCount = data.existingConflictCount || 0;
      throw err;
    }
    return data;
  },
  getStudentFeedbackRecords: ({ department = "", designation = "", search = "", cycle = "" } = {}) => {
    const params = new URLSearchParams();
    if (department) params.set("department", department);
    if (designation) params.set("designation", designation);
    if (search) params.set("search", search);
    if (cycle) params.set("cycle", cycle);
    const qs = params.toString();
    return request(`/api/admin/settings/student-feedback${qs ? `?${qs}` : ""}`);
  },
  getStudentFeedbackHistory: (cycle = "") =>
    request(`/api/admin/settings/student-feedback/history${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`),

  // Admin Settings — Designation Weightage Configuration
  getWeightageConfigurations: (cycle = "") =>
    request(`/api/admin/settings/weightages${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`),
  saveWeightageConfiguration: (designation, weights, appraisalCycle) =>
    request(`/api/admin/settings/weightages/${encodeURIComponent(designation)}`, {
      method: "PUT",
      body: { weights, appraisalCycle },
    }),
  getWeightageHistory: (designation, cycle = "") =>
    request(
      `/api/admin/settings/weightages/${encodeURIComponent(designation)}/history${
        cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""
      }`
    ),
  getPrincipalLedgerResponse: (username, cycle) =>
    request(`/api/principal/ledger-response/${encodeURIComponent(username)}${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`),

  // Admin Performance Analytics
  getAnalyticsByDepartment: (departmentId) =>
    request(`/api/analytics/department/${encodeURIComponent(departmentId)}`),
  getAnalyticsByFaculty: (staffId) =>
    request(`/api/analytics/faculty/${encodeURIComponent(staffId)}`),
  getAnalyticsDepartmentFaculty: (departmentId) =>
    request(`/api/analytics/department/${encodeURIComponent(departmentId)}/faculty`),
  getAnalyticsDepartmentDesignation: (departmentId) =>
    request(`/api/analytics/department/${encodeURIComponent(departmentId)}/designation`),

  // Excel Report Download with Auth
  getAuthToken: () => authToken || sessionStorage.getItem("fpa_auth_token"),
  downloadFacultyExcelReport: async () => {
    const token = authToken || sessionStorage.getItem("fpa_auth_token") || "";
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const url = `${API_BASE}/api/reports/faculty/export?format=excel${token ? `&token=${encodeURIComponent(token)}` : ""}`;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to download Excel report.");
    }
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = "Faculty_Appraisal_Report.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
  },
};
