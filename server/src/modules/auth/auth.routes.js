const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const { otpLimiter, authRefreshLimiter } = require('../../middleware/rateLimiter');
const controller = require('./auth.controller');
const {
  requestOtpSchema,
  verifyOtpSchema,
  refreshTokenSchema,
  completeProfileSchema,
} = require('./auth.validation');

const router = express.Router();

router.post(
  '/otp/request',
  otpLimiter,
  validate(requestOtpSchema),
  controller.requestOtp,
);

router.post(
  '/otp/verify',
  otpLimiter,
  validate(verifyOtpSchema),
  controller.verifyOtp,
);

router.post(
  '/token/refresh',
  authRefreshLimiter,
  validate(refreshTokenSchema),
  controller.refreshToken,
);

router.get('/sessions', authMiddleware, controller.listSessions);

router.delete('/sessions/:deviceId', authMiddleware, controller.revokeSession);

router.post(
  '/onboarding/profile',
  authMiddleware,
  validate(completeProfileSchema),
  controller.completeOnboardingProfile,
);

module.exports = router;
