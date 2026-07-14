require('dotenv').config();

const http = require('http');
const app = require('./app');
const config = require('./config');
const logger = require('./utils/logger');
const { connectDatabase } = require('./config/db');
const { connectRedis } = require('./config/redis');
const { initSockets } = require('./sockets');
const { startWorkers } = require('./jobs/workers');

async function bootstrap() {
  try {
    await connectDatabase();

    try {
      await connectRedis();
    } catch (redisError) {
      logger.warn('Redis unavailable at startup — continuing without Redis', {
        message: redisError.message,
      });
    }

    const server = http.createServer(app);
    await initSockets(server);

    try {
      startWorkers();
    } catch (workerError) {
      logger.warn('BullMQ workers not started', { message: workerError.message });
    }

    server.listen(config.port, () => {
      logger.info(`NovaChat server listening on port ${config.port}`, {
        env: config.env,
      });
    });
  } catch (error) {
    logger.error('Failed to start server', { message: error.message, stack: error.stack });
    process.exit(1);
  }
}

bootstrap();
