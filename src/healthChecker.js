const axios = require('axios');
const { logger } = require('./logger');
const config = require('./config');

let lastCheck = null;
let lastResponseTime = null;
let lastStatus = 'unknown';
let lastCheck2 = null;
let lastResponseTime2 = null;
let lastStatus2 = 'unknown';
const checkHistory = [];
const checkHistory2 = [];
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

const stats2 = {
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

async function checkHealthForUrl(url, attempt, stats, checkHistory) {
  const start = Date.now();

  try {
    const response = await axios.get(url, { timeout: 15000 });
    const responseTime = Date.now() - start;

    const timestamp = new Date().toISOString();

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
      url: url,
    });
    if (checkHistory.length > MAX_HISTORY) checkHistory.shift();

    logger.info({
      event: 'health_check_success',
      status: response.status,
      responseTimeMs: responseTime,
      attempt,
      timestamp,
      url: url,
    });

    return { status: response.status, responseTime, healthy: true };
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
      url: url,
    };

    if (err.response) {
      errorDetails.status = err.response.status;
      errorDetails.responseData = err.response.data;
    }

    logger.warn(errorDetails);

    return { status: err.response ? err.response.status : null, responseTime, healthy: false, error: err.message };
  }
}

async function checkHealth() {
  // Check first URL with retries
  for (let attempt = 1; attempt <= config.retryCount; attempt++) {
    const result = await checkHealthForUrl(config.backendUrl, attempt, stats, checkHistory);
    
    if (result.healthy) {
      const timestamp = new Date().toISOString();
      lastCheck = timestamp;
      lastResponseTime = result.responseTime;
      lastStatus = 'healthy';
      break;
    } else if (attempt === config.retryCount) {
      const timestamp = new Date().toISOString();
      lastCheck = timestamp;
      lastResponseTime = result.responseTime;
      lastStatus = 'unhealthy';

      stats.totalChecks++;
      stats.failureCount++;
      stats.totalResponseTime += result.responseTime;
      if (result.responseTime < stats.minResponseTime) stats.minResponseTime = result.responseTime;
      if (result.responseTime > stats.maxResponseTime) stats.maxResponseTime = result.responseTime;

      checkHistory.push({
        status: result.status,
        responseTimeMs: result.responseTime,
        timestamp,
        healthy: false,
        error: result.error,
        url: config.backendUrl,
      });
      if (checkHistory.length > MAX_HISTORY) checkHistory.shift();

      logger.error({
        event: 'health_check_exhausted',
        attempts: config.retryCount,
        error: result.error,
        timestamp,
        url: config.backendUrl,
      });
    } else {
      logger.info({ event: 'health_check_retry', attempt, nextAttempt: attempt + 1, url: config.backendUrl });
      await sleep(config.retryDelayMs);
    }
  }

  // Check second URL with retries
  for (let attempt = 1; attempt <= config.retryCount; attempt++) {
    const result = await checkHealthForUrl(config.backendUrl2, attempt, stats2, checkHistory2);
    
    if (result.healthy) {
      const timestamp = new Date().toISOString();
      lastCheck2 = timestamp;
      lastResponseTime2 = result.responseTime;
      lastStatus2 = 'healthy';
      break;
    } else if (attempt === config.retryCount) {
      const timestamp = new Date().toISOString();
      lastCheck2 = timestamp;
      lastResponseTime2 = result.responseTime;
      lastStatus2 = 'unhealthy';

      stats2.totalChecks++;
      stats2.failureCount++;
      stats2.totalResponseTime += result.responseTime;
      if (result.responseTime < stats2.minResponseTime) stats2.minResponseTime = result.responseTime;
      if (result.responseTime > stats2.maxResponseTime) stats2.maxResponseTime = result.responseTime;

      checkHistory2.push({
        status: result.status,
        responseTimeMs: result.responseTime,
        timestamp,
        healthy: false,
        error: result.error,
        url: config.backendUrl2,
      });
      if (checkHistory2.length > MAX_HISTORY) checkHistory2.shift();

      logger.error({
        event: 'health_check_exhausted',
        attempts: config.retryCount,
        error: result.error,
        timestamp,
        url: config.backendUrl2,
      });
    } else {
      logger.info({ event: 'health_check_retry', attempt, nextAttempt: attempt + 1, url: config.backendUrl2 });
      await sleep(config.retryDelayMs);
    }
  }
}

function getStatus() {
  return {
    service: 'EchoPeak Monitor',
    backend_status: lastStatus,
    last_check: lastCheck,
    response_time_ms: lastResponseTime,
    backend_status_2: lastStatus2,
    last_check_2: lastCheck2,
    response_time_ms_2: lastResponseTime2,
  };
}

function getCheckHistory() {
  return [...checkHistory];
}

function getCheckHistory2() {
  return [...checkHistory2];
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

function getStats2() {
  const uptime = Math.floor((Date.now() - stats2.startTime) / 1000);
  const avg =
    stats2.totalChecks > 0
      ? Math.round(stats2.totalResponseTime / stats2.totalChecks)
      : null;
  const successRate =
    stats2.totalChecks > 0
      ? Math.round((stats2.successCount / stats2.totalChecks) * 100)
      : null;

  return {
    uptime,
    totalChecks: stats2.totalChecks,
    successCount: stats2.successCount,
    failureCount: stats2.failureCount,
    successRate,
    avgResponseTimeMs: avg,
    minResponseTimeMs: stats2.minResponseTime === Infinity ? null : stats2.minResponseTime,
    maxResponseTimeMs: stats2.maxResponseTime,
  };
}

module.exports = { checkHealth, getStatus, getCheckHistory, getCheckHistory2, getStats, getStats2 };
