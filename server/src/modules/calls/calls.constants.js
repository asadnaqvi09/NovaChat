const CALL_TYPES = ['voice', 'video'];
const CALL_SCOPES = ['direct', 'group'];
const CALL_STATUS = ['ringing', 'connected', 'ended', 'missed', 'declined'];
const PARTICIPANT_STATUS = ['invited', 'ringing', 'accepted', 'declined', 'left', 'missed'];
const MAX_GROUP_PARTICIPANTS = 8;
const RING_TIMEOUT_MS = 45000;

module.exports = {
  CALL_TYPES,
  CALL_SCOPES,
  CALL_STATUS,
  PARTICIPANT_STATUS,
  MAX_GROUP_PARTICIPANTS,
  RING_TIMEOUT_MS,
};
