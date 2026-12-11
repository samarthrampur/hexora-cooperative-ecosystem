import { Router } from 'express';
import {
  register,
  login,
  getMe,
  selectWorkspace,
  forgotPassword,
  resetPassword,
  sendOtp,
  verifyOtp,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';

const router = Router();

const otpLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'otp',
  message: 'Too many OTP requests. Please wait 10 minutes before trying again.',
});

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please try again later.',
});

router.post('/send-otp', otpLimiter, sendOtp);
router.post('/verify-otp', otpLimiter, verifyOtp);
router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.get('/me', authenticate, getMe);
router.post('/select-workspace', authenticate, selectWorkspace);
router.post('/forgot-password', otpLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

export default router;