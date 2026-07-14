const Device = require('../../models/Device');
const User = require('../../models/User');
const ChatMember = require('../../models/ChatMember');
const logger = require('../../utils/logger');
const ApiError = require('../../utils/ApiError');
const { isFirebaseConfigured, getFirebaseMessaging } = require('../../config/firebase');
const { ensureQueues } = require('../../jobs/queues');
const presenceService = require('../presence/presence.service');
const { PUSH_TYPES, DEEP_LINK } = require('./notifications.constants');

function isExpoPushToken(token) {
  const value = String(token || '');
  return (
    value.startsWith('ExponentPushToken[') ||
    value.startsWith('ExpoPushToken[')
  );
}

function preferencesFromUser(user) {
  return {
    messagePushEnabled: user.messagePushEnabled !== false,
    callPushEnabled: user.callPushEnabled !== false,
    showMessagePreview: user.showMessagePreview !== false,
  };
}

async function registerPushToken(userId, deviceId, { pushToken, platform }) {
  try {
    const device = await Device.findById(deviceId);
    if (!device || device.revokedAt || String(device.userId) !== String(userId)) {
      throw new ApiError(403, 'Device session is not valid', 'DEVICE_REVOKED');
    }

    device.pushToken = String(pushToken).trim();
    if (platform) device.platform = platform;
    device.lastActiveAt = new Date();
    await device.save();

    logger.info('Push token registered', {
      userId: String(userId),
      deviceId: String(deviceId),
      platform: device.platform,
      tokenKind: isExpoPushToken(device.pushToken) ? 'expo' : 'fcm',
    });

    return {
      deviceId: device._id.toString(),
      pushTokenRegistered: true,
      platform: device.platform,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('registerPushToken failed', {
      message: error.message,
      userId: String(userId),
    });
    throw new ApiError(500, 'Failed to register push token', 'PUSH_TOKEN_REGISTER_FAILED');
  }
}

async function clearPushToken(userId, deviceId) {
  try {
    const device = await Device.findById(deviceId);
    if (!device || String(device.userId) !== String(userId)) {
      throw new ApiError(404, 'Device not found', 'DEVICE_NOT_FOUND');
    }
    device.pushToken = null;
    await device.save();
    return { deviceId: device._id.toString(), pushTokenRegistered: false };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('clearPushToken failed', { message: error.message, userId: String(userId) });
    throw new ApiError(500, 'Failed to clear push token', 'PUSH_TOKEN_CLEAR_FAILED');
  }
}

async function getPreferences(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  return { preferences: preferencesFromUser(user) };
}

async function updatePreferences(userId, payload) {
  try {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');

    if (payload.messagePushEnabled !== undefined) {
      user.messagePushEnabled = Boolean(payload.messagePushEnabled);
    }
    if (payload.callPushEnabled !== undefined) {
      user.callPushEnabled = Boolean(payload.callPushEnabled);
    }
    if (payload.showMessagePreview !== undefined) {
      user.showMessagePreview = Boolean(payload.showMessagePreview);
    }

    await user.save();
    return { preferences: preferencesFromUser(user), user: user.toMeJSON() };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('updatePreferences failed', { message: error.message, userId: String(userId) });
    throw new ApiError(500, 'Failed to update notification preferences', 'PUSH_PREFS_FAILED');
  }
}

async function getDevicesWithTokens(userIds) {
  if (!userIds?.length) return [];
  return Device.find({
    userId: { $in: userIds },
    revokedAt: null,
    pushToken: { $nin: [null, ''] },
  }).select('userId pushToken platform deviceName');
}

async function sendViaExpo(messages) {
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(messages),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.errors?.[0]?.message || 'Expo push API failed');
  }
  return body;
}

async function sendViaFcm(messages) {
  const messaging = getFirebaseMessaging();
  if (!messaging) {
    return { skipped: true, reason: 'FIREBASE_NOT_CONFIGURED' };
  }

  const results = [];
  for (const msg of messages) {
    try {
      const id = await messaging.send({
        token: msg.token,
        notification: msg.notification,
        data: msg.data,
        android: {
          priority: 'high',
          notification: {
            channelId: msg.data?.type === PUSH_TYPES.CALL ? 'calls' : 'messages',
            sound: 'default',
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
              badge: msg.badge || 1,
            },
          },
        },
      });
      results.push({ success: true, messageId: id });
    } catch (error) {
      results.push({ success: false, error: error.message, code: error.code });
      if (
        error.code === 'messaging/registration-token-not-registered' ||
        error.code === 'messaging/invalid-registration-token'
      ) {
        await Device.updateMany(
          { pushToken: msg.token },
          { $set: { pushToken: null } },
        );
      }
    }
  }
  return { results };
}

async function dispatchPushPayload(payload) {
  const {
    userIds = [],
    title,
    body,
    data = {},
    type = PUSH_TYPES.MESSAGE,
  } = payload;

  const uniqueIds = [...new Set(userIds.map(String))];
  if (!uniqueIds.length) {
    return { sent: 0, skipped: 0, reason: 'NO_RECIPIENTS' };
  }

  const devices = await getDevicesWithTokens(uniqueIds);
  if (!devices.length) {
    return { sent: 0, skipped: uniqueIds.length, reason: 'NO_TOKENS' };
  }

  const expoMessages = [];
  const fcmMessages = [];

  for (const device of devices) {
    const token = device.pushToken;
    const notification = { title: title || 'NovaChat', body: body || '' };
    const dataMap = Object.fromEntries(
      Object.entries({ ...data, type }).map(([k, v]) => [k, String(v ?? '')]),
    );

    if (isExpoPushToken(token)) {
      expoMessages.push({
        to: token,
        sound: 'default',
        title: notification.title,
        body: notification.body,
        data: dataMap,
        priority: type === PUSH_TYPES.CALL ? 'high' : 'default',
        channelId: type === PUSH_TYPES.CALL ? 'calls' : 'messages',
      });
    } else {
      fcmMessages.push({
        token,
        notification,
        data: dataMap,
      });
    }
  }

  let sent = 0;
  let skipped = 0;

  if (expoMessages.length) {
    try {
      await sendViaExpo(expoMessages);
      sent += expoMessages.length;
    } catch (error) {
      logger.warn('Expo push send failed', { message: error.message, count: expoMessages.length });
      skipped += expoMessages.length;
    }
  }

  if (fcmMessages.length) {
    if (!isFirebaseConfigured()) {
      logger.info('FCM skipped — Firebase not configured', {
        count: fcmMessages.length,
        code: 'FIREBASE_NOT_CONFIGURED',
      });
      skipped += fcmMessages.length;
    } else {
      const result = await sendViaFcm(fcmMessages);
      if (result.skipped) {
        skipped += fcmMessages.length;
      } else {
        for (const row of result.results || []) {
          if (row.success) sent += 1;
          else skipped += 1;
        }
      }
    }
  }

  logger.info('Push dispatch complete', {
    type,
    recipients: uniqueIds.length,
    devices: devices.length,
    sent,
    skipped,
  });

  return { sent, skipped, devices: devices.length };
}

async function enqueuePush(jobPayload) {
  try {
    const queues = await ensureQueues();
    if (queues.pushDispatch) {
      await queues.pushDispatch.add('dispatch-push', jobPayload, {
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
      });
      return { queued: true };
    }

    const result = await dispatchPushPayload(jobPayload);
    return { queued: false, inline: true, ...result };
  } catch (error) {
    logger.warn('enqueuePush failed — attempting inline', { message: error.message });
    try {
      const result = await dispatchPushPayload(jobPayload);
      return { queued: false, inline: true, ...result };
    } catch (inlineError) {
      logger.error('inline push dispatch failed', { message: inlineError.message });
      return { queued: false, error: inlineError.message };
    }
  }
}

function isMembershipMuted(membership) {
  return Boolean(membership?.mutedUntil && membership.mutedUntil > new Date());
}

async function notifyNewMessage({ chatId, senderId, message }) {
  try {
    const members = await ChatMember.find({
      chatId,
      leftAt: null,
      userId: { $ne: senderId },
    });

    const candidateIds = [];
    for (const member of members) {
      if (isMembershipMuted(member)) continue;
      const online = await presenceService.isUserOnline(member.userId);
      if (online) continue;
      candidateIds.push(member.userId);
    }

    if (!candidateIds.length) return { skipped: true, reason: 'ALL_ONLINE_OR_MUTED' };

    const users = await User.find({ _id: { $in: candidateIds } }).select(
      'displayName messagePushEnabled showMessagePreview',
    );
    const allowed = users.filter((u) => u.messagePushEnabled !== false);
    if (!allowed.length) return { skipped: true, reason: 'PREFS_DISABLED' };

    const sender = await User.findById(senderId).select('displayName');
    const title = sender?.displayName || 'NovaChat';

    for (const user of allowed) {
      const showPreview = user.showMessagePreview !== false;
      let body = 'New message';
      if (showPreview) {
        if (message.type === 'image') body = '📷 Photo';
        else if (message.type === 'voice') body = '🎤 Voice message';
        else if (message.type === 'text') {
          body = String(message.text || message.plaintextPreview || 'New message').slice(0, 120);
          if (!body || body === '🔒 Encrypted message') body = '🔒 Encrypted message';
        } else {
          body = 'New message';
        }
      }

      await enqueuePush({
        userIds: [user._id.toString()],
        title,
        body,
        type: PUSH_TYPES.MESSAGE,
        data: {
          chatId: String(chatId),
          messageId: String(message.id || message._id || ''),
          deepLink: DEEP_LINK.chat(chatId),
        },
      });
    }

    return { enqueued: allowed.length };
  } catch (error) {
    logger.warn('notifyNewMessage failed', {
      message: error.message,
      chatId: String(chatId),
    });
    return { error: error.message };
  }
}

async function notifyIncomingCall({ call, calleeUserIds, callerName }) {
  try {
    const users = await User.find({ _id: { $in: calleeUserIds } }).select(
      'callPushEnabled',
    );
    const targets = [];
    for (const user of users) {
      if (user.callPushEnabled === false) continue;
      const online = await presenceService.isUserOnline(user._id);
      if (online) continue;
      targets.push(user._id.toString());
    }

    if (!targets.length) return { skipped: true, reason: 'ALL_ONLINE_OR_DISABLED' };

    const kind = call.type === 'video' ? 'Video' : 'Voice';
    await enqueuePush({
      userIds: targets,
      title: 'Incoming call',
      body: `${callerName || 'Someone'} is calling (${kind})`,
      type: PUSH_TYPES.CALL,
      data: {
        callId: String(call.id || call._id),
        chatId: String(call.chatId),
        deepLink: DEEP_LINK.call(call.id || call._id),
      },
    });

    return { enqueued: targets.length };
  } catch (error) {
    logger.warn('notifyIncomingCall failed', { message: error.message });
    return { error: error.message };
  }
}

function getPushStatus() {
  return {
    firebaseConfigured: isFirebaseConfigured(),
    expoPushSupported: true,
  };
}

module.exports = {
  registerPushToken,
  clearPushToken,
  getPreferences,
  updatePreferences,
  enqueuePush,
  dispatchPushPayload,
  notifyNewMessage,
  notifyIncomingCall,
  getPushStatus,
  isExpoPushToken,
  PUSH_TYPES,
};
