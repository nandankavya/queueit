const mongoose = require('mongoose');

const queueSchema = new mongoose.Schema(
  {
    name: { type: String, required: true }, // e.g. "Treadmills", "Haircut"
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Venue', required: true },
    isActive: { type: Boolean, default: true },

    counters: { type: Number, default: 1 }, // parallel staff/stations -> slot.capacity
    maxPerDay: { type: Number, default: 100 },

    averageServiceTime: { type: Number, required: true }, // seconds, vendor-declared seed value
    rollingAvgServiceTime: { type: Number }, // auto-updated from real serves

    gracePeriodMinutes: { type: Number, default: 5 },
    delayOffsetMinutes: { type: Number, default: 0 }, // manual "running late" flag

    nowServing: { type: Number, default: 0 } // current token number being served
  },
  { timestamps: true }
);

module.exports = mongoose.model('Queue', queueSchema);
