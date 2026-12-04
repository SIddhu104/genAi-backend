import { Router } from "express";
import authUser from "../middlewares/auth.middleware.js";
import requireAdmin from "../middlewares/admin.middleware.js";
import {
  getPublicContent,
  getAdminContent,
  updateAdminContent,
  getAdminUsers,
  createAdminUser,
  updateAdminUser,
  deleteAdminUser,
  exportAdminUsers,
  sendAdminEmail,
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

const publicRouter = Router();
publicRouter.use(authUser);
publicRouter.get("/content/:key", getPublicContent);
publicRouter.post("/contact", submitContactMessage);
publicRouter.get("/plans", listPlans);
publicRouter.get("/credits", getCreditHistory);
publicRouter.post("/checkout", createCheckoutSession);
publicRouter.get("/payments", getPaymentHistory);

const adminRouter = Router();
adminRouter.use(authUser, requireAdmin);
adminRouter.get("/users", getAdminUsers);
adminRouter.post("/users", createAdminUser);
adminRouter.get("/users/export", exportAdminUsers);
adminRouter.post("/email", sendAdminEmail);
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
adminRouter.get("/content", getAdminContent);
adminRouter.put("/content/:key", updateAdminContent);
adminRouter.get("/support", listSupportTickets);
adminRouter.get("/support/:ticketId", getSupportTicket);
adminRouter.patch("/support/:ticketId", updateSupportTicket);
adminRouter.post("/support/:ticketId/reply", replyToSupportTicket);

export { publicRouter as platformRouter, adminRouter };
