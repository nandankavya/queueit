const mongoose = require('mongoose');

const queueTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    queueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Queue', required: true },
    slotId: { type: mongoose.Schema.Types.ObjectId, ref: 'Slot', required: true },
    tokenNumber: { type: Number, required: true },

    joinedAt: { type: Date, default: Date.now },

    status: {
      type: String,
      enum: ['waiting', 'served', 'skipped', 'cancelled'],
      default: 'waiting'
    },

    scheduledFor: { type: Date, default: null }, // null = walk-in, timestamp = booked slot
    checkedIn: { type: Boolean, default: false },

    lastNotifiedThreshold: { type: Number, default: null }, // e.g. 15 -> already sent 15-min heads-up

    // Captured for the estimated-vs-actual analytic. estimatedWaitMinutesAtJoin is the
    // ETA shown to the customer the moment they joined/booked; actualWaitMinutes is filled
    // in once they're served or skipped, computed from joinedAt -> resolvedAt.
    estimatedWaitMinutesAtJoin: { type: Number, default: null },
    actualWaitMinutes: { type: Number, default: null },
    resolvedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

queueTokenSchema.index({ queueId: 1, status: 1 });
queueTokenSchema.index({ userId: 1 });

module.exports = mongoose.model('QueueToken', queueTokenSchema);
