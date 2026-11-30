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

const router = Router();

router.post('/send-otp', sendOtp);
router.post('/verify-otp', verifyOtp);
router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticate, getMe);
router.post('/select-workspace', authenticate, selectWorkspace);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

export default router;