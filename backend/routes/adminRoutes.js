import express from "express";
import multer from "multer";
import * as adminController from "../controllers/adminController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = express.Router();

router.post("/admin/clear-faculty-data", requireAuth("admin"), adminController.clearFacultyData);
router.post("/admin/reset-submission", requireAuth("admin", "vadmin"), adminController.resetSubmission);
router.post("/admin/reset-all-submissions", requireAuth("admin"), adminController.resetAllSubmissions);
router.post("/admin/reset-password", requireAuth("admin"), adminController.resetPassword);
router.post("/admin/send-report", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.sendReport);

router.get("/admin/questions", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.getAdminQuestions);
router.put("/admin/questions", requireAuth("admin"), adminController.saveAdminQuestions);
router.post("/admin/questions/upload", requireAuth("admin"), upload.single("file"), adminController.uploadQuestions);
router.get("/admin/submissions", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.getAdminSubmissions);
router.get("/admin/pending-submissions", requireAuth("admin"), adminController.getAdminPendingSubmissions);
router.get("/admin/reopen-all/count", requireAuth("admin"), adminController.getBulkReopenCount);
router.post("/admin/reopen-all", requireAuth("admin"), adminController.bulkReopenAppraisals);
router.get("/admin/staff-list", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.getAdminStaffList);

router.get("/analytics/department/:departmentId", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.getDepartmentAnalytics);
router.get("/analytics/department/:departmentId/faculty", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.getDepartmentFacultyAnalytics);
router.get("/analytics/department/:departmentId/designation", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.getDepartmentDesignationAnalytics);
router.get("/analytics/faculty/:staffId", requireAuth("admin", "principal", "radmin", "vadmin", "hod"), adminController.getFacultyAnalytics);

export default router;
