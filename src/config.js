require('dotenv').config();

const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  backendUrl: process.env.BACKEND_URL,
  checkIntervalMinutes: parseInt(process.env.CHECK_INTERVAL_MINUTES, 10) || 5,
  retryCount: 3,
  retryDelayMs: 2000,
};

if (!config.backendUrl) {
  console.error('BACKEND_URL environment variable is required');
  process.exit(1);
}

module.exports = config;
