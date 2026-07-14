const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const statusService = require('./status.service');

const createStatus = asyncHandler(async (req, res) => {
  const data = await statusService.createStatus(req.userId, req.body);
  return success(res, data, 201);
});

const getFeed = asyncHandler(async (req, res) => {
  const data = await statusService.getFeed(req.userId);
  return success(res, data);
});

const getUserStatuses = asyncHandler(async (req, res) => {
  const data = await statusService.getUserStatuses(req.userId, req.params.userId);
  return success(res, data);
});

const deleteStatus = asyncHandler(async (req, res) => {
  const data = await statusService.deleteStatus(req.userId, req.params.id);
  return success(res, data);
});

const markViewed = asyncHandler(async (req, res) => {
  const data = await statusService.markViewed(req.userId, req.params.id);
  return success(res, data);
});

const listViews = asyncHandler(async (req, res) => {
  const data = await statusService.listViews(req.userId, req.params.id);
  return success(res, data);
});

module.exports = {
  createStatus,
  getFeed,
  getUserStatuses,
  deleteStatus,
  markViewed,
  listViews,
};
