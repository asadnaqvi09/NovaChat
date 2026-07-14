const admin = require('firebase-admin');
const config = require('./index');
const logger = require('../utils/logger');

let initialized = false;
let initAttempted = false;

function isFirebaseConfigured() {
  return Boolean(
    config.firebase?.projectId &&
      config.firebase?.clientEmail &&
      config.firebase?.privateKey,
  );
}

function getFirebaseMessaging() {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (!initAttempted) {
    initAttempted = true;
    try {
      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: config.firebase.projectId,
            clientEmail: config.firebase.clientEmail,
            privateKey: config.firebase.privateKey,
          }),
        });
      }
      initialized = true;
      logger.info('Firebase Admin initialized for FCM');
    } catch (error) {
      initialized = false;
      logger.error('Firebase Admin init failed', { message: error.message });
      return null;
    }
  }

  if (!initialized) return null;
  return admin.messaging();
}

module.exports = {
  isFirebaseConfigured,
  getFirebaseMessaging,
  admin,
};
