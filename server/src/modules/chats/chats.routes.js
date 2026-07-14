const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./chats.controller');
const messagesController = require('../messages/messages.controller');
const {
  listChatsQuerySchema,
  createChatSchema,
  chatIdParamSchema,
  muteChatSchema,
} = require('./chats.validation');
const {
  listMessagesQuerySchema,
  sendMessageSchema,
} = require('../messages/messages.validation');
const { messageBurstLimiter } = require('../../middleware/rateLimiter');

const router = express.Router();

router.use(authMiddleware);

router.get('/', validate(listChatsQuerySchema, 'query'), controller.listChats);
router.post('/', validate(createChatSchema), controller.createChat);

router.get(
  '/:id/messages',
  validate(chatIdParamSchema, 'params'),
  validate(listMessagesQuerySchema, 'query'),
  messagesController.listMessages,
);
router.post(
  '/:id/messages',
  messageBurstLimiter,
  validate(chatIdParamSchema, 'params'),
  validate(sendMessageSchema),
  messagesController.sendMessage,
);

router.get('/:id', validate(chatIdParamSchema, 'params'), controller.getChat);
router.patch('/:id/pin', validate(chatIdParamSchema, 'params'), controller.pinChat);
router.patch('/:id/unpin', validate(chatIdParamSchema, 'params'), controller.unpinChat);
router.patch(
  '/:id/archive',
  validate(chatIdParamSchema, 'params'),
  controller.archiveChat,
);
router.patch(
  '/:id/unarchive',
  validate(chatIdParamSchema, 'params'),
  controller.unarchiveChat,
);
router.patch(
  '/:id/mute',
  validate(chatIdParamSchema, 'params'),
  validate(muteChatSchema),
  controller.muteChat,
);
router.patch(
  '/:id/unmute',
  validate(chatIdParamSchema, 'params'),
  controller.unmuteChat,
);

module.exports = router;
