import { Router } from "express";
import authUser from "../middlewares/auth.middleware.js";
import { listNotifications, markNotificationRead } from "../controller/notification.controller.js";

const router = Router();
router.use(authUser);
router.get("/", listNotifications);
router.patch("/:notificationId/read", markNotificationRead);
export default router;
