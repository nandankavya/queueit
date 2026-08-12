const mongoose = require('mongoose');

const vendorApplicationSchema = new mongoose.Schema(
  {
    venueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Venue', required: true },
    submittedAt: { type: Date, default: Date.now },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },

    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: null },

    resubmissionOf: { type: mongoose.Schema.Types.ObjectId, ref: 'VendorApplication', default: null }
  },
  { timestamps: true }
);

module.exports = mongoose.model('VendorApplication', vendorApplicationSchema);
