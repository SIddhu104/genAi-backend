import { Router } from "express";
import authUser from "../middlewares/auth.middleware.js";
import requireAdmin from "../middlewares/admin.middleware.js";
import {
  getPublicContent,
  listAnnouncements,
  listAdminAnnouncements,
  listAdminPayments,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getAdminContent,
  updateAdminContent,
  getResumeTemplates,
  getAdminResumeTemplates,
  createAdminResumeTemplate,
  deleteAdminResumeTemplate,
  getAdminUsers,
  createAdminUser,
  updateAdminUser,
  deleteAdminUser,
  exportAdminUsers,
  sendAdminEmail,
  sendAdminVerificationEmail,
  listPlans,
  listAdminPlans,
  createPlan,
  updatePlan,
  deletePlan,
  listFeaturePricing,
  updateFeaturePricing,
  submitContactMessage,
  listSupportTickets,
  getSupportTicket,
  updateSupportTicket,
  replyToSupportTicket,
  getCreditHistory,
  grantUserCredits,
} from "../controller/platform.controller.js";
import { createCheckoutSession, getPaymentHistory } from "../controller/billing.controller.js";
import { upload } from "../middlewares/file.middlerware.js";

const publicRouter = Router();
publicRouter.use(authUser);
publicRouter.get("/content/:key", getPublicContent);
publicRouter.get("/announcements", listAnnouncements);
publicRouter.post("/contact", submitContactMessage);
publicRouter.get("/plans", listPlans);
publicRouter.get("/features", listFeaturePricing);
publicRouter.get("/resume-templates", getResumeTemplates);
publicRouter.get("/credits", getCreditHistory);
publicRouter.post("/checkout", createCheckoutSession);
publicRouter.get("/payments", getPaymentHistory);

const adminRouter = Router();
adminRouter.use(authUser, requireAdmin);
adminRouter.get("/users", getAdminUsers);
adminRouter.post("/users", createAdminUser);
adminRouter.get("/users/export", exportAdminUsers);
adminRouter.post("/email", sendAdminEmail);
adminRouter.post("/users/:userId/verification-email", sendAdminVerificationEmail);
adminRouter.patch("/users/:userId", updateAdminUser);
adminRouter.delete("/users/:userId", deleteAdminUser);
adminRouter.get("/users/:userId/credits", getCreditHistory);
adminRouter.post("/users/:userId/credits", grantUserCredits);
adminRouter.get("/plans", listAdminPlans);
adminRouter.post("/plans", createPlan);
adminRouter.patch("/plans/:planId", updatePlan);
adminRouter.delete("/plans/:planId", deletePlan);
adminRouter.get("/features", listFeaturePricing);
adminRouter.put("/features/:featureKey", updateFeaturePricing);
adminRouter.get("/payments", listAdminPayments);
adminRouter.get("/announcements", listAdminAnnouncements);
adminRouter.post("/announcements", createAnnouncement);
adminRouter.patch("/announcements/:announcementId", updateAnnouncement);
adminRouter.delete("/announcements/:announcementId", deleteAnnouncement);
adminRouter.get("/content", getAdminContent);
adminRouter.put("/content/:key", updateAdminContent);
adminRouter.get("/resume-templates", getAdminResumeTemplates);
adminRouter.post("/resume-templates", upload.single("image"), createAdminResumeTemplate);
adminRouter.delete("/resume-templates/:templateId", deleteAdminResumeTemplate);
adminRouter.get("/support", listSupportTickets);
adminRouter.get("/support/:ticketId", getSupportTicket);
adminRouter.patch("/support/:ticketId", updateSupportTicket);
adminRouter.post("/support/:ticketId/reply", replyToSupportTicket);

export { publicRouter as platformRouter, adminRouter };
