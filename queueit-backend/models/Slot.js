const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    source: { type: String, enum: ['walk_in', 'booked'], required: true },
    status: {
      type: String,
      enum: ['reserved', 'checked_in', 'served', 'no_show', 'cancelled'],
      default: 'reserved'
    },
    claimedAt: { type: Date, default: Date.now },
    checkedInAt: { type: Date, default: null }
  },
  { _id: true }
);

const slotSchema = new mongoose.Schema(
  {
    queueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Queue', required: true },
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Venue', required: true },
    date: { type: String, required: true }, // 'YYYY-MM-DD'
    slotTime: { type: Date, required: true },
    capacity: { type: Number, required: true }, // = queue.counters at generation time
    bookings: [bookingSchema],

    // Set when a BOOKED slot's holder cancels — surfaces the merchant-side popup with
    // 4 resolution options. Walk-in cancellations never touch this (silent auto-promote).
    pendingAction: {
      active: { type: Boolean, default: false },
      cancelledUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      cancelledUserName: { type: String, default: null },
      cancelledAt: { type: Date, default: null }
    }
  },
  { timestamps: true }
);

// Helper: is this slot full (ignoring cancelled bookings)?
slotSchema.methods.isFull = function () {
  const activeBookings = this.bookings.filter((b) => b.status !== 'cancelled');
  return activeBookings.length >= this.capacity;
};

slotSchema.index({ queueId: 1, date: 1, slotTime: 1 });

module.exports = mongoose.model('Slot', slotSchema);
