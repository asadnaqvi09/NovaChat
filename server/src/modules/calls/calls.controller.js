const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const callsService = require('./calls.service');

const createCall = asyncHandler(async (req, res) => {
  const data = await callsService.createCall(req.userId, req.body);
  return success(res, data, 201);
});

const listHistory = asyncHandler(async (req, res) => {
  const data = await callsService.listCallHistory(req.userId, req.query);
  return success(res, data);
});

const getCall = asyncHandler(async (req, res) => {
  const data = await callsService.getCallById(req.userId, req.params.id);
  return success(res, data);
});

const patchCall = asyncHandler(async (req, res) => {
  const { action, reason } = req.body;
  let data;
  if (action === 'accept') {
    data = await callsService.acceptCall(req.userId, req.params.id, req.deviceId);
  } else if (action === 'decline') {
    data = await callsService.declineCall(req.userId, req.params.id);
  } else {
    data = await callsService.endCall(req.userId, req.params.id, reason || 'ended');
  }
  return success(res, data);
});

const getIceServers = asyncHandler(async (req, res) => {
  const data = callsService.getIceServersForUser(req.userId);
  return success(res, data);
});

module.exports = {
  createCall,
  listHistory,
  getCall,
  patchCall,
  getIceServers,
};
