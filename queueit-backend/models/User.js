const mongoose = require('mongoose');

const historyEntrySchema = new mongoose.Schema(
  {
    queueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Queue' },
    tokenNumber: Number,
    status: { type: String, enum: ['waiting', 'served', 'skipped', 'cancelled'] },
    servedAt: Date
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
        message: 'Please enter a valid email address'
      }
    },
    phone: {
      type: String,
      required: true,
      unique: true,
      validate: {
        validator: (v) => /^[6-9]\d{9}$/.test(v),
        message: 'Please enter a valid 10-digit phone number'
      }
    },
    password: { type: String }, // omit if using Google sign-in
    googleId: { type: String },
    city: { type: String, trim: true },
    role: {
      type: String,
      enum: ['user', 'vendor', 'staff', 'admin'],
      default: 'user'
    },
    history: [historyEntrySchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
