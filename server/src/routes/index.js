const express = require('express');
const authRoutes = require('../modules/auth/auth.routes');
const usersRoutes = require('../modules/users/users.routes');
const contactsRoutes = require('../modules/contacts/contacts.routes');
const chatsRoutes = require('../modules/chats/chats.routes');
const messagesRoutes = require('../modules/messages/messages.routes');
const groupsRoutes = require('../modules/groups/groups.routes');
const statusRoutes = require('../modules/status/status.routes');
const mediaRoutes = require('../modules/media/media.routes');
const callsRoutes = require('../modules/calls/calls.routes');
const notificationsRoutes = require('../modules/notifications/notifications.routes');
const syncRoutes = require('../modules/sync/sync.routes');
const searchRoutes = require('../modules/search/search.routes');
const settingsRoutes = require('../modules/settings/settings.routes');
const keysRoutes = require('../modules/keys/keys.routes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/contacts', contactsRoutes);
router.use('/chats', chatsRoutes);
router.use('/messages', messagesRoutes);
router.use('/groups', groupsRoutes);
router.use('/status', statusRoutes);
router.use('/media', mediaRoutes);
router.use('/calls', callsRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/sync', syncRoutes);
router.use('/search', searchRoutes);
router.use('/settings', settingsRoutes);
router.use('/keys', keysRoutes);

module.exports = router;
