const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const groupsService = require('./groups.service');

const createGroup = asyncHandler(async (req, res) => {
  const data = await groupsService.createGroup(req.userId, req.body);
  return success(res, data, 201);
});

const getGroup = asyncHandler(async (req, res) => {
  const data = await groupsService.getGroup(req.userId, req.params.chatId);
  return success(res, data);
});

const patchGroup = asyncHandler(async (req, res) => {
  const data = await groupsService.patchGroup(req.userId, req.params.chatId, req.body);
  return success(res, data);
});

const addMembers = asyncHandler(async (req, res) => {
  const data = await groupsService.addMembers(
    req.userId,
    req.params.chatId,
    req.body.userIds,
  );
  return success(res, data);
});

const removeMember = asyncHandler(async (req, res) => {
  const data = await groupsService.removeMember(
    req.userId,
    req.params.chatId,
    req.params.userId,
  );
  return success(res, data);
});

const leaveGroup = asyncHandler(async (req, res) => {
  const data = await groupsService.leaveGroup(req.userId, req.params.chatId);
  return success(res, data);
});

const promoteMember = asyncHandler(async (req, res) => {
  const data = await groupsService.promoteMember(
    req.userId,
    req.params.chatId,
    req.params.userId,
  );
  return success(res, data);
});

const demoteMember = asyncHandler(async (req, res) => {
  const data = await groupsService.demoteMember(
    req.userId,
    req.params.chatId,
    req.params.userId,
  );
  return success(res, data);
});

const createIconUploadUrl = asyncHandler(async (req, res) => {
  const upload = await groupsService.createIconUploadUrl(
    req.userId,
    req.params.chatId,
  );
  return success(res, { upload });
});

const confirmIconUpload = asyncHandler(async (req, res) => {
  const data = await groupsService.confirmIconUpload(
    req.userId,
    req.params.chatId,
    req.body,
  );
  return success(res, data);
});

const createInviteLink = asyncHandler(async (req, res) => {
  const data = await groupsService.createInviteLink(req.userId, req.params.chatId);
  return success(res, data);
});

const joinByInviteCode = asyncHandler(async (req, res) => {
  const data = await groupsService.joinByInviteCode(req.userId, req.params.code);
  return success(res, data);
});

module.exports = {
  createGroup,
  getGroup,
  patchGroup,
  addMembers,
  removeMember,
  leaveGroup,
  promoteMember,
  demoteMember,
  createIconUploadUrl,
  confirmIconUpload,
  createInviteLink,
  joinByInviteCode,
};
