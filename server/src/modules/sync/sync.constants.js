const SYNC_PAGE_DEFAULT = 100;
const SYNC_PAGE_MAX = 200;

const SYNC_ENTITY = {
  CHAT: 'chat',
  MESSAGE: 'message',
  USER: 'user',
};

const SYNC_ACTION = {
  CHAT_PIN: 'chat.pin',
  CHAT_UNPIN: 'chat.unpin',
  CHAT_ARCHIVE: 'chat.archive',
  CHAT_UNARCHIVE: 'chat.unarchive',
  CHAT_MUTE: 'chat.mute',
  CHAT_UNMUTE: 'chat.unmute',
  MESSAGE_STAR: 'message.star',
  MESSAGE_UNSTAR: 'message.unstar',
  USER_PROFILE_PATCH: 'user.profile.patch',
};

module.exports = {
  SYNC_PAGE_DEFAULT,
  SYNC_PAGE_MAX,
  SYNC_ENTITY,
  SYNC_ACTION,
};
