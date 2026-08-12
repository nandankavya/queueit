const mongoose = require('mongoose');

const scheduledBreakSchema = new mongoose.Schema(
  {
    start: String, // '13:00'
    end: String,   // '14:00'
    label: { type: String, default: 'Break' }
  },
  { _id: false }
);

const weeklyHourSchema = new mongoose.Schema(
  {
    day: { type: String, enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], required: true },
    open: String, // '09:00'
    close: String, // '18:00'
    isClosed: { type: Boolean, default: false },
    breaks: [scheduledBreakSchema] // recurring daily breaks, e.g. lunch — baked into hours, no live interruption
  },
  { _id: false }
);

const exceptionDateSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    isClosed: { type: Boolean, default: true },
    note: String
  },
  { _id: false }
);

const staffAssignmentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedQueueIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Queue' }]
  },
  { _id: false }
);

const venueSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    category: { type: String, required: true }, // cafe, gym, clinic, salon, etc.
    description: String,
    logoUrl: String,
    address: { type: String, required: true },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null }
    },
    contactPerson: String,
    phone: String,
    email: String,

    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },
    verificationDocUrl: String,

    weeklyHours: [weeklyHourSchema],
    exceptionDates: [exceptionDateSchema],

    pausedToday: { type: Boolean, default: false }, // ad-hoc pause / break, today only
    pauseLabel: { type: String, default: null },     // e.g. "Tea break"
    pauseReturnEstimate: { type: Date, default: null },

    suspended: { type: Boolean, default: false }, // admin emergency off-switch
    suspendReason: { type: String, default: null },

    bookingCutoffMinutes: { type: Number, default: 15 },

    staff: [staffAssignmentSchema],

    queues: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Queue' }]
  },
  { timestamps: true }
);

module.exports = mongoose.model('Venue', venueSchema);
