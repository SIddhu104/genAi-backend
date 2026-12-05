import { Router } from "express";
import {
  getMeController,
  deleteMyAccountController,
  getProfileController,
  loginController,
  logoutController,
  registerController,
  resendVerificationEmailController,
  requestPasswordResetController,
  resetPasswordController,
  updateProfileResumeController,
  verifyEmailController,
} from "../controller/auth.controller.js";
import authUser from "../middlewares/auth.middleware.js";
import { upload } from "../middlewares/file.middlerware.js";
const authRouter = Router();
authRouter.post('/register', registerController);
authRouter.post('/resend-verification', resendVerificationEmailController);
authRouter.post('/password/forgot', requestPasswordResetController);
authRouter.post('/password/reset', resetPasswordController);
authRouter.post('/verify-email', verifyEmailController);
authRouter.get('/verify-email', verifyEmailController);
authRouter.post('/login', loginController);
authRouter.post('/logout', logoutController);
authRouter.get('/logout', logoutController);
authRouter.get('/get-me', authUser, getMeController);
authRouter.get('/profile', authUser, getProfileController);
authRouter.delete('/account', authUser, deleteMyAccountController);
authRouter.put('/profile/resume', authUser, upload.single("resume"), updateProfileResumeController);
export default authRouter;
