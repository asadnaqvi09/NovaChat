const express = require('express');
const validate = require('../../middleware/validate');
const authMiddleware = require('../../middleware/auth.middleware');
const controller = require('./groups.controller');
const {
  createGroupSchema,
  chatIdParamSchema,
  memberParamSchema,
  inviteCodeParamSchema,
  patchGroupSchema,
  addMembersSchema,
  confirmIconSchema,
} = require('./groups.validation');

const router = express.Router();

router.use(authMiddleware);

router.post('/', validate(createGroupSchema), controller.createGroup);
router.post(
  '/join/:code',
  validate(inviteCodeParamSchema, 'params'),
  controller.joinByInviteCode,
);

router.get(
  '/:chatId',
  validate(chatIdParamSchema, 'params'),
  controller.getGroup,
);
router.patch(
  '/:chatId',
  validate(chatIdParamSchema, 'params'),
  validate(patchGroupSchema),
  controller.patchGroup,
);

router.post(
  '/:chatId/members',
  validate(chatIdParamSchema, 'params'),
  validate(addMembersSchema),
  controller.addMembers,
);
router.delete(
  '/:chatId/members/:userId',
  validate(memberParamSchema, 'params'),
  controller.removeMember,
);
router.post(
  '/:chatId/leave',
  validate(chatIdParamSchema, 'params'),
  controller.leaveGroup,
);
router.post(
  '/:chatId/members/:userId/promote',
  validate(memberParamSchema, 'params'),
  controller.promoteMember,
);
router.post(
  '/:chatId/members/:userId/demote',
  validate(memberParamSchema, 'params'),
  controller.demoteMember,
);

router.post(
  '/:chatId/icon',
  validate(chatIdParamSchema, 'params'),
  controller.createIconUploadUrl,
);
router.post(
  '/:chatId/icon/confirm',
  validate(chatIdParamSchema, 'params'),
  validate(confirmIconSchema),
  controller.confirmIconUpload,
);

router.post(
  '/:chatId/invite-link',
  validate(chatIdParamSchema, 'params'),
  controller.createInviteLink,
);

module.exports = router;
