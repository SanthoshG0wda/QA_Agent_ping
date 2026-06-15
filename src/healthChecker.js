const axios = require('axios');
const { logger } = require('./logger');
const config = require('./config');

let lastCheck = null;
let lastResponseTime = null;
let lastStatus = 'unknown';
const checkHistory = [];
const MAX_HISTORY = 100;

const stats = {
  startTime: Date.now(),
  totalChecks: 0,
  successCount: 0,
  failureCount: 0,
  totalResponseTime: 0,
  minResponseTime: Infinity,
  maxResponseTime: 0,
};

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function checkHealth() {
  const start = Date.now();

  for (let attempt = 1; attempt <= config.retryCount; attempt++) {
    try {
      const response = await axios.get(config.backendUrl, { timeout: 15000 });
      const responseTime = Date.now() - start;

      const timestamp = new Date().toISOString();
      lastCheck = timestamp;
      lastResponseTime = responseTime;
      lastStatus = 'healthy';

      stats.totalChecks++;
      stats.successCount++;
      stats.totalResponseTime += responseTime;
      if (responseTime < stats.minResponseTime) stats.minResponseTime = responseTime;
      if (responseTime > stats.maxResponseTime) stats.maxResponseTime = responseTime;

      checkHistory.push({
        status: response.status,
        responseTimeMs: responseTime,
        timestamp,
        healthy: true,
      });
      if (checkHistory.length > MAX_HISTORY) checkHistory.shift();

      logger.info({
        event: 'health_check_success',
        status: response.status,
        responseTimeMs: responseTime,
        attempt,
        timestamp,
      });

      return { status: response.status, responseTime };
    } catch (err) {
      const responseTime = Date.now() - start;
      const errorDetails = {
        event: 'health_check_failure',
        attempt,
        maxRetries: config.retryCount,
        responseTimeMs: responseTime,
        error: err.message,
        code: err.code,
        timestamp: new Date().toISOString(),
      };

      if (err.response) {
        errorDetails.status = err.response.status;
        errorDetails.responseData = err.response.data;
      }

      logger.warn(errorDetails);

      if (attempt < config.retryCount) {
        logger.info({ event: 'health_check_retry', attempt, nextAttempt: attempt + 1 });
        await sleep(config.retryDelayMs);
      } else {
        const timestamp = new Date().toISOString();
        lastCheck = timestamp;
        lastResponseTime = responseTime;
        lastStatus = 'unhealthy';

        stats.totalChecks++;
        stats.failureCount++;
        stats.totalResponseTime += responseTime;
        if (responseTime < stats.minResponseTime) stats.minResponseTime = responseTime;
        if (responseTime > stats.maxResponseTime) stats.maxResponseTime = responseTime;

        checkHistory.push({
          status: err.response ? err.response.status : null,
          responseTimeMs: responseTime,
          timestamp,
          healthy: false,
          error: err.message,
        });
        if (checkHistory.length > MAX_HISTORY) checkHistory.shift();

        logger.error({
          event: 'health_check_exhausted',
          attempts: config.retryCount,
          error: err.message,
          timestamp,
        });
      }
    }
  }
}

function getStatus() {
  return {
    service: 'EchoPeak Monitor',
    backend_status: lastStatus,
    last_check: lastCheck,
    response_time_ms: lastResponseTime,
  };
}

function getCheckHistory() {
  return [...checkHistory];
}

function getStats() {
  const uptime = Math.floor((Date.now() - stats.startTime) / 1000);
  const avg =
    stats.totalChecks > 0
      ? Math.round(stats.totalResponseTime / stats.totalChecks)
      : null;
  const successRate =
    stats.totalChecks > 0
      ? Math.round((stats.successCount / stats.totalChecks) * 100)
      : null;

  return {
    uptime,
    totalChecks: stats.totalChecks,
    successCount: stats.successCount,
    failureCount: stats.failureCount,
    successRate,
    avgResponseTimeMs: avg,
    minResponseTimeMs: stats.minResponseTime === Infinity ? null : stats.minResponseTime,
    maxResponseTimeMs: stats.maxResponseTime,
  };
}

module.exports = { checkHealth, getStatus, getCheckHistory, getStats };
