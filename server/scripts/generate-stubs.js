const fs = require('fs');
const path = require('path');

function write(rel, content) {
  const full = path.join(__dirname, '..', rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content.trimStart(), 'utf8');
}

const modules = [
  'auth',
  'users',
  'contacts',
  'chats',
  'messages',
  'groups',
  'status',
  'media',
  'calls',
  'notifications',
  'sync',
  'search',
  'settings',
];

for (const m of modules) {
  write(
    `src/modules/${m}/${m}.routes.js`,
    `
const express = require('express');
const router = express.Router();
const controller = require('./${m}.controller');

// TODO: wire validators + auth middleware
router.get('/health', controller.health);

module.exports = router;
`,
  );

  write(
    `src/modules/${m}/${m}.controller.js`,
    `
const { success } = require('../../utils/ApiResponse');

async function health(_req, res) {
  return success(res, { module: '${m}', status: 'scaffold' });
}

module.exports = { health };
`,
  );

  write(
    `src/modules/${m}/${m}.service.js`,
    `
// TODO: implement ${m} service
module.exports = {};
`,
  );

  const validationPath = path.join(__dirname, '..', `src/modules/${m}/${m}.validation.js`);
  if (fs.existsSync(validationPath)) {
    write(
      `src/modules/${m}/${m}.validation.js`,
      `
// TODO: Joi schemas for ${m}
module.exports = {};
`,
    );
  }
}

write(
  'src/modules/auth/otp.service.js',
  `
// TODO: OTP generate/verify via Redis
module.exports = {};
`,
);

write(
  'src/modules/auth/jwt.service.js',
  `
// TODO: issue/verify/rotate JWT + refresh tokens
module.exports = {};
`,
);

const handlers = {
  message: 'registerMessageHandlers',
  presence: 'registerPresenceHandlers',
  typing: 'registerTypingHandlers',
  reaction: 'registerReactionHandlers',
  group: 'registerGroupHandlers',
  call: 'registerCallHandlers',
  sync: 'registerSyncHandlers',
};

for (const [name, exportName] of Object.entries(handlers)) {
  write(
    `src/sockets/handlers/${name}.handler.js`,
    `
function ${exportName}(_io, _socket) {
  // TODO: register ${name} socket events
}

module.exports = { ${exportName} };
`,
  );
}

for (const w of ['statusExpiry', 'pushDispatch', 'mediaCleanup']) {
  write(
    `src/jobs/workers/${w}.worker.js`,
    `
// TODO: implement ${w} BullMQ worker
module.exports = {};
`,
  );
}

write(
  'src/utils/tokens.js',
  `
// TODO: JWT helpers
module.exports = {};
`,
);
write(
  'src/utils/otp.js',
  `
// TODO: OTP hash/compare helpers
module.exports = {};
`,
);
write(
  'src/utils/phone.js',
  `
// TODO: E.164 phone normalization
module.exports = {};
`,
);

write(
  'src/constants/messageTypes.js',
  `
const MESSAGE_TYPES = ['text', 'image', 'voice', 'video', 'doc', 'system'];
module.exports = { MESSAGE_TYPES };
`,
);
write(
  'src/constants/roles.js',
  `
const ROLES = { ADMIN: 'admin', MEMBER: 'member' };
module.exports = { ROLES };
`,
);
write(
  'src/constants/callStatus.js',
  `
const CALL_STATUS = ['ringing', 'connected', 'ended', 'missed', 'declined'];
module.exports = { CALL_STATUS };
`,
);

const models = [
  'User',
  'Device',
  'RefreshToken',
  'Contact',
  'Chat',
  'ChatMember',
  'Message',
  'MessageStatus',
  'MessageReaction',
  'StarredMessage',
  'MediaAttachment',
  'StatusUpdate',
  'StatusView',
  'Call',
  'CallParticipant',
  'GroupInviteLink',
  'DeviceKey',
  'SyncEvent',
];

for (const model of models) {
  write(
    `src/models/${model}.js`,
    `
const mongoose = require('mongoose');

// TODO: define ${model} schema per README
const ${model}Schema = new mongoose.Schema({}, { timestamps: true, strict: false });

module.exports = mongoose.models.${model} || mongoose.model('${model}', ${model}Schema);
`,
  );
}

write(
  'src/models/index.js',
  `
module.exports = {
  User: require('./User'),
  Device: require('./Device'),
  RefreshToken: require('./RefreshToken'),
  Contact: require('./Contact'),
  Chat: require('./Chat'),
  ChatMember: require('./ChatMember'),
  Message: require('./Message'),
  MessageStatus: require('./MessageStatus'),
  MessageReaction: require('./MessageReaction'),
  StarredMessage: require('./StarredMessage'),
  MediaAttachment: require('./MediaAttachment'),
  StatusUpdate: require('./StatusUpdate'),
  StatusView: require('./StatusView'),
  Call: require('./Call'),
  CallParticipant: require('./CallParticipant'),
  GroupInviteLink: require('./GroupInviteLink'),
  DeviceKey: require('./DeviceKey'),
  SyncEvent: require('./SyncEvent'),
};
`,
);

write(
  'tests/setup.js',
  `
module.exports = async () => {
  // Jest global setup placeholder
};
`,
);

console.log('Stubs generated successfully');
