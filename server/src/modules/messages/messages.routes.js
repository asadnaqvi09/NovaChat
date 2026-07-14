const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./messages.controller');
const {
  deliveredSchema,
  seenSchema,
  messageIdParamSchema,
  reactionBodySchema,
  forwardBodySchema,
  deleteQuerySchema,
} = require('./messages.validation');

const router = express.Router();

router.use(authMiddleware);

router.post('/delivered', validate(deliveredSchema), controller.markDelivered);
router.post('/seen', validate(seenSchema), controller.markSeen);
router.get('/starred', controller.listStarred);

router.post(
  '/:id/reactions',
  validate(messageIdParamSchema, 'params'),
  validate(reactionBodySchema),
  controller.addReaction,
);
router.delete(
  '/:id/reactions',
  validate(messageIdParamSchema, 'params'),
  controller.removeReaction,
);
router.post(
  '/:id/star',
  validate(messageIdParamSchema, 'params'),
  controller.starMessage,
);
router.delete(
  '/:id/star',
  validate(messageIdParamSchema, 'params'),
  controller.unstarMessage,
);
router.post(
  '/:id/forward',
  validate(messageIdParamSchema, 'params'),
  validate(forwardBodySchema),
  controller.forwardMessage,
);
router.delete(
  '/:id',
  validate(messageIdParamSchema, 'params'),
  validate(deleteQuerySchema, 'query'),
  controller.deleteMessage,
);

module.exports = router;
