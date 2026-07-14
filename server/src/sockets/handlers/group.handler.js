const groupsService = require('../../modules/groups/groups.service');

function registerGroupHandlers(_io, _socket) {
}

module.exports = {
  registerGroupHandlers,
  joinSocketsToChat: groupsService.joinSocketsToChat,
  leaveSocketsFromChat: groupsService.leaveSocketsFromChat,
  emitGroupMemberAdded: groupsService.emitGroupMemberAdded,
  emitGroupMemberRemoved: groupsService.emitGroupMemberRemoved,
  emitGroupUpdated: groupsService.emitGroupUpdated,
};
