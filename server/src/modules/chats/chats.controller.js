const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const chatsService = require('./chats.service');

const listChats = asyncHandler(async (req, res) => {
  const data = await chatsService.listChats(req.userId, {
    filter: req.query.filter || 'active',
  });
  return success(res, data);
});

const getChat = asyncHandler(async (req, res) => {
  const data = await chatsService.getChatById(req.userId, req.params.id);
  return success(res, data);
});

const createChat = asyncHandler(async (req, res) => {
  const data = await chatsService.createDirectChat(req.userId, req.body.userId);
  return success(res, data, data.created ? 201 : 200);
});

const pinChat = asyncHandler(async (req, res) => {
  const data = await chatsService.pinChat(req.userId, req.params.id);
  return success(res, data);
});

const unpinChat = asyncHandler(async (req, res) => {
  const data = await chatsService.unpinChat(req.userId, req.params.id);
  return success(res, data);
});

const archiveChat = asyncHandler(async (req, res) => {
  const data = await chatsService.archiveChat(req.userId, req.params.id);
  return success(res, data);
});

const unarchiveChat = asyncHandler(async (req, res) => {
  const data = await chatsService.unarchiveChat(req.userId, req.params.id);
  return success(res, data);
});

const muteChat = asyncHandler(async (req, res) => {
  const data = await chatsService.muteChat(req.userId, req.params.id, req.body);
  return success(res, data);
});

const unmuteChat = asyncHandler(async (req, res) => {
  const data = await chatsService.unmuteChat(req.userId, req.params.id);
  return success(res, data);
});

module.exports = {
  listChats,
  getChat,
  createChat,
  pinChat,
  unpinChat,
  archiveChat,
  unarchiveChat,
  muteChat,
  unmuteChat,
};
