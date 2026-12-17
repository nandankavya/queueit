const Queue = require('../models/Queue');
const QueueToken = require('../models/QueueToken');
const { getIO } = require('./socket');
const notify = require('./notificationService');

const HEADS_UP_THRESHOLDS = [5, 15];

/**
 * Recomputes position + ETA for every waiting token in a queue, fires heads-up
 * notifications for anyone who has just crossed a threshold, and pushes fresh
 * numbers to every open tracking page + the vendor dashboard via socket.
 *
 * Call this after ANY event that could shift wait times: serve, skip, cancel,
 * new join/booking, pause/resume, or a merchant-side slot resolution.
 */
const recomputeQueue = async (queueId) => {
  const queue = await Queue.findById(queueId);
  if (!queue) return;

  const waiting = await QueueToken.find({ queueId, status: 'waiting' })
    .sort({ tokenNumber: 1 })
    .populate('userId', 'name email');

  const avgServiceTime = queue.rollingAvgServiceTime || queue.averageServiceTime;
  const io = getIO();

  for (let i = 0; i < waiting.length; i++) {
    const token = waiting[i];
    const position = i; // people strictly ahead
    const estimatedMinutesRemaining = Math.round(Math.max(position * avgServiceTime, token.scheduledFor ? (token.scheduledFor - Date.now()) / 1000 : 0) / 60);

    let crossed = null;
    for (const threshold of HEADS_UP_THRESHOLDS) {
      const alreadySent = token.lastNotifiedThreshold != null && token.lastNotifiedThreshold <= threshold;
      if (position > 0 && estimatedMinutesRemaining > 0 && estimatedMinutesRemaining <= threshold && !alreadySent) {
        crossed = threshold;
        break;
      }
    }
    if (crossed !== null) {
      token.lastNotifiedThreshold = crossed;
      await token.save();
      notify.headsUp(token.userId, queue.name, estimatedMinutesRemaining);
    }

    io.to(`token:${token._id}`).emit('status-update', {
      tokenId: String(token._id),
      position,
      estimatedMinutesRemaining,
      nowServing: queue.nowServing
    });
  }

  // Tell every vendor dashboard tab watching this queue to refresh its waiting list
  io.to(`queue:${queueId}`).emit('queue-update', { queueId: String(queueId) });
  io.to(`venue:${String(queue.venueId)}`).emit('queue-update', { queueId: String(queueId) });
};

module.exports = { recomputeQueue };
