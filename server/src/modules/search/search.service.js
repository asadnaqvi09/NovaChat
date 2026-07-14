const Contact = require('../../models/Contact');
const ChatMember = require('../../models/ChatMember');
const User = require('../../models/User');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const chatsService = require('../chats/chats.service');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesQuery(haystack, regex) {
  if (!haystack) return false;
  return regex.test(String(haystack));
}

async function mapContactHit(contact, viewerId) {
  let userPayload = null;
  if (contact.contactUserId) {
    const user =
      contact.contactUserId.displayName !== undefined
        ? contact.contactUserId
        : await User.findById(contact.contactUserId);

    if (user) {
      const isSelf = String(viewerId) === String(user._id);
      userPayload = user.toPublicJSON({ includePrivateFields: isSelf });
    }
  }

  const payload = contact.toListJSON(userPayload);
  payload.displayName =
    contact.localName ||
    userPayload?.displayName ||
    'NovaChat user';
  return payload;
}

async function searchContacts(userId, regex, limit) {
  const contacts = await Contact.find({
    ownerId: userId,
    contactUserId: { $ne: null },
  })
    .populate('contactUserId')
    .sort({ isFavorite: -1, localName: 1, updatedAt: -1 })
    .lean(false);

  const hits = [];
  for (const contact of contacts) {
    const user = contact.contactUserId;
    const displayName =
      contact.localName || user?.displayName || '';
    if (
      matchesQuery(contact.localName, regex) ||
      matchesQuery(user?.displayName, regex) ||
      matchesQuery(user?.username, regex) ||
      matchesQuery(displayName, regex)
    ) {
      hits.push(await mapContactHit(contact, userId));
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

async function searchChats(userId, regex, limit) {
  const memberships = await ChatMember.find({
    userId,
    leftAt: null,
  })
    .populate('chatId')
    .lean(false);

  const hits = [];
  for (const membership of memberships) {
    const item = await chatsService.buildChatListItem(membership, userId);
    if (!item) continue;

    const title = item.title || '';
    const groupName = item.group?.name || '';
    const peerName = item.peer?.displayName || item.peer?.localName || '';
    const peerUsername = item.peer?.username || '';

    if (
      matchesQuery(title, regex) ||
      matchesQuery(groupName, regex) ||
      matchesQuery(peerName, regex) ||
      matchesQuery(peerUsername, regex)
    ) {
      hits.push(item);
      if (hits.length >= limit) break;
    }
  }

  return chatsService.sortChatList(hits);
}

async function search(userId, { q, limit = 20 }) {
  try {
    const query = String(q || '').trim();
    if (!query) {
      throw new ApiError(400, 'Search query is required', 'SEARCH_QUERY_REQUIRED');
    }

    const regex = new RegExp(escapeRegex(query), 'i');
    const [contacts, chats] = await Promise.all([
      searchContacts(userId, regex, limit),
      searchChats(userId, regex, limit),
    ]);

    return {
      query,
      contacts,
      chats,
      counts: {
        contacts: contacts.length,
        chats: chats.length,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('search failed', { message: error.message, userId });
    throw new ApiError(500, 'Failed to search', 'SEARCH_FAILED');
  }
}

module.exports = {
  search,
  escapeRegex,
};
