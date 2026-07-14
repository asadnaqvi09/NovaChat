const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const authService = require('./auth.service');

const requestOtp = asyncHandler(async (req, res) => {
  const data = await authService.requestOtp({
    phone: req.body.phone,
    defaultCountry: req.body.defaultCountry,
    ip: req.ip,
  });
  return success(res, data);
});

const verifyOtp = asyncHandler(async (req, res) => {
  const data = await authService.verifyOtpAndCreateSession({
    phone: req.body.phone,
    otp: req.body.otp,
    device: req.body.device,
    defaultCountry: req.body.defaultCountry,
  });
  return success(res, data);
});

const refreshToken = asyncHandler(async (req, res) => {
  const data = await authService.refreshAccessToken({
    refreshToken: req.body.refreshToken,
  });
  return success(res, data);
});

const listSessions = asyncHandler(async (req, res) => {
  const sessions = await authService.listSessions(req.user.id, req.deviceId);
  return success(res, { sessions });
});

const revokeSession = asyncHandler(async (req, res) => {
  const result = await authService.revokeSession(
    req.user.id,
    req.params.deviceId,
    req.deviceId,
  );
  return success(res, result);
});

const completeOnboardingProfile = asyncHandler(async (req, res) => {
  const user = await authService.completeOnboardingProfile(req.user.id, req.body);
  return success(res, { user });
});

module.exports = {
  requestOtp,
  verifyOtp,
  refreshToken,
  listSessions,
  revokeSession,
  completeOnboardingProfile,
};
