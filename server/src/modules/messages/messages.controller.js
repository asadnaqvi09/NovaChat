const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/ApiResponse');
const messagesService = require('./messages.service');
const extrasService = require('./messages.extras.service');

const listMessages = asyncHandler(async (req, res) => {
  const data = await messagesService.listMessages(req.userId, req.params.id, {
    before: req.query.before,
    limit: req.query.limit,
  });
  return success(res, data);
});

const sendMessage = asyncHandler(async (req, res) => {
  const data = await messagesService.sendMessage(req.userId, req.params.id, req.body);
  return success(res, data, data.created ? 201 : 200);
});

const markDelivered = asyncHandler(async (req, res) => {
  const data = await messagesService.markMessagesDelivered(req.userId, req.body);
  return success(res, data);
});

const markSeen = asyncHandler(async (req, res) => {
  const data = await messagesService.markChatSeen(req.userId, req.body);
  return success(res, data);
});

const addReaction = asyncHandler(async (req, res) => {
  const data = await extrasService.addReaction(req.userId, req.params.id, req.body.emoji);
  return success(res, data, data.created ? 201 : 200);
});

const removeReaction = asyncHandler(async (req, res) => {
  const data = await extrasService.removeReaction(req.userId, req.params.id);
  return success(res, data);
});

const starMessage = asyncHandler(async (req, res) => {
  const data = await extrasService.starMessage(req.userId, req.params.id);
  return success(res, data);
});

const unstarMessage = asyncHandler(async (req, res) => {
  const data = await extrasService.unstarMessage(req.userId, req.params.id);
  return success(res, data);
});

const listStarred = asyncHandler(async (req, res) => {
  const data = await extrasService.listStarredMessages(req.userId, {
    limit: req.query.limit,
  });
  return success(res, data);
});

const forwardMessage = asyncHandler(async (req, res) => {
  const data = await extrasService.forwardMessage(
    req.userId,
    req.params.id,
    req.body.toChatIds,
  );
  return success(res, data, 201);
});

const deleteMessage = asyncHandler(async (req, res) => {
  const data = await extrasService.deleteMessage(
    req.userId,
    req.params.id,
    req.query.scope || 'me',
  );
  return success(res, data);
});

module.exports = {
  listMessages,
  sendMessage,
  markDelivered,
  markSeen,
  addReaction,
  removeReaction,
  starMessage,
  unstarMessage,
  listStarred,
  forwardMessage,
  deleteMessage,
};
