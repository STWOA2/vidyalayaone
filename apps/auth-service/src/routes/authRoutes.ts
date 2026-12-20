import { Router } from 'express';
import { register } from '../controllers/register';
import { resendOtp } from '../controllers/resendOtp';
import { verifyOtpForRegistration } from '../controllers/verifyOtpForRegistration';
import { login } from "../controllers/login";
import { refreshToken } from "../controllers/refreshToken";
import { getMe } from "../controllers/getMe";
import { getMySchool } from "../controllers/getMySchool";
import { getMySchoolDetailed } from "../controllers/getMySchoolDetailed";
import { forgotPassword } from '../controllers/forgotPassword';
import { verifyOtpForPasswordReset } from '../controllers/verifyOtpForPasswordReset';
import { resetPassword } from '../controllers/resetPassword';
import { logout } from '../controllers/logout';
import { updateAdminWithSchoolId } from '../controllers/updateAdminWithSchoolId';
import { seedRoles } from '../controllers/seedRoles';
import { requestParentOtp, verifyParentOtp } from '../controllers/parentOtpLogin';
import rateLimit from 'express-rate-limit';

const router: Router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    error: { message: 'Too many requests, please try again later.' },
    timestamp: new Date().toISOString()
  }
});

const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    error: { message: 'Too many attempts, please try again later.' },
    timestamp: new Date().toISOString()
  }
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    error: { message: 'Too many OTP requests, please try again later.' },
    timestamp: new Date().toISOString()
  }
});

// Public routes (no context token required)
router.post('/register', strictLimiter, register);
router.post('/resend-otp', strictLimiter, resendOtp);
router.post('/verify-otp/registration', strictLimiter, verifyOtpForRegistration);
router.post('/login', strictLimiter, login);
router.post('/refresh-token', strictLimiter, refreshToken);
router.post('/forgot-password', strictLimiter, forgotPassword);
router.post('/verify-otp/password-reset', strictLimiter, verifyOtpForPasswordReset);
router.post('/reset-password', strictLimiter, resetPassword);

// Parent OTP login (public)
router.post('/parent/request-otp', otpLimiter, requestParentOtp);
router.post('/parent/verify-otp', otpLimiter, verifyParentOtp);

// Protected routes (context token required — applied by gateway)
router.get('/me', authLimiter, getMe);
router.get('/my-school', authLimiter, getMySchool);
router.get('/my-school-detailed', authLimiter, getMySchoolDetailed);
router.post('/logout', authLimiter, logout);
router.post('/update-admin-with-schoolId', updateAdminWithSchoolId);
router.post('/seed-roles', authLimiter, seedRoles);

export default router;
