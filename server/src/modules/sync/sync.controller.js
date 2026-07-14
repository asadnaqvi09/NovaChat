const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const syncService = require('./sync.service');

const getSyncEvents = asyncHandler(async (req, res) => {
  const data = await syncService.getEventsSince(req.userId, req.query);
  return success(res, data);
});

const getSyncSeq = asyncHandler(async (req, res) => {
  const data = await syncService.getLatestSeq(req.userId);
  return success(res, data);
});

module.exports = {
  getSyncEvents,
  getSyncSeq,
};
