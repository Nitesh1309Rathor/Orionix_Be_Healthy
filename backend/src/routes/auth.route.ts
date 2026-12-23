import { limitAuthRequests } from '../middlewares/rate-limit.middleware.js';
import { Router } from 'express';
import * as authController from '../controller/auth.controller.js';
import { requireAuth, requireCustomer } from '../middlewares/auth.middleware.js';

const authRouter = Router();
authRouter.post('/signup', limitAuthRequests, authController.signup);
authRouter.post('/login', limitAuthRequests, authController.login);
authRouter.post('/forgot-password', limitAuthRequests, authController.forgotPassword);
authRouter.post('/reset-password', limitAuthRequests, authController.changeForgottenPassword);
authRouter.post('/verify-email', limitAuthRequests, authController.confirmVerification);
authRouter.post('/verify-email-otp', requireAuth, limitAuthRequests, authController.confirmVerificationOtp);
authRouter.post('/verification-email', requireAuth, limitAuthRequests, authController.resendVerification);
authRouter.patch('/unverified-email', requireAuth, limitAuthRequests, authController.changeUnverifiedEmail);
authRouter.patch('/profile', requireAuth, requireCustomer, limitAuthRequests, authController.changeName);
authRouter.post('/logout', authController.logout);
authRouter.get('/me', requireAuth, authController.me);
export default authRouter;
