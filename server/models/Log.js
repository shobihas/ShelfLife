const mongoose = require('mongoose');

const logSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    type: {
      type: String,
      enum: ['consumed', 'wasted'],
      required: true,
    },
    quantity: {
      value: { type: Number, required: true, min: 0.001 },
      unit: { type: String, required: true },
    },
    // Snapshot taken at log time — survives item edits/deletes
    snapshot: {
      name: { type: String, required: true },
      category: { type: String, required: true },
      unit: { type: String, required: true },
      pricePerUnit: { type: Number, default: null },
      expiryDate: { type: Date, required: true },
    },
    // Computed at write time from expiryDate vs loggedAt
    itemStatusAtLog: {
      type: String,
      enum: ['fresh', 'expiring_soon', 'expired'],
      required: true,
    },
    loggedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

// Covers dashboard/report date filters
logSchema.index({ userId: 1, loggedAt: -1 });

module.exports = mongoose.model('Log', logSchema);
