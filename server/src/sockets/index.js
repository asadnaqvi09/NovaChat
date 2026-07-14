const { Server } = require('socket.io');
const config = require('../config');
const logger = require('../utils/logger');
const socketAuth = require('./middleware/socketAuth');
const { setIo } = require('./io');
const { setupRedisAdapter } = require('./adapter/redisAdapter');
const messagesService = require('../modules/messages/messages.service');
const { registerMessageHandlers } = require('./handlers/message.handler');
const { registerPresenceHandlers } = require('./handlers/presence.handler');
const { registerTypingHandlers } = require('./handlers/typing.handler');
const { registerReactionHandlers } = require('./handlers/reaction.handler');
const { registerGroupHandlers } = require('./handlers/group.handler');
const { registerCallHandlers } = require('./handlers/call.handler');
const { registerSyncHandlers } = require('./handlers/sync.handler');

async function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
      credentials: true,
    },
    transports: ['websocket'],
  });

  setIo(io);

  await setupRedisAdapter(io);

  io.use(socketAuth);

  io.on('connection', (socket) => {
    logger.info('Socket connected', {
      socketId: socket.id,
      userId: socket.data?.userId,
    });

    messagesService
      .joinUserChatRooms(socket)
      .catch((error) => {
        logger.warn('Failed to join chat rooms on connect', {
          message: error.message,
          userId: socket.data?.userId,
        });
      })
      .finally(() => {
        registerMessageHandlers(io, socket);
        registerPresenceHandlers(io, socket);
        registerTypingHandlers(io, socket);
        registerReactionHandlers(io, socket);
        registerGroupHandlers(io, socket);
        registerSyncHandlers(io, socket);
      });

    socket.on('disconnect', (reason) => {
      logger.info('Socket disconnected', { socketId: socket.id, reason });
    });
  });

  const callsNsp = io.of('/calls');
  callsNsp.use(socketAuth);
  callsNsp.on('connection', (socket) => {
    logger.info('Calls namespace connected', {
      socketId: socket.id,
      userId: socket.data?.userId,
    });
    registerCallHandlers(callsNsp, socket);
  });

  logger.info('Socket.IO initialized');
  return io;
}

module.exports = { initSockets };
