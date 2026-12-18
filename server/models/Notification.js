const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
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
    itemName: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ['expiring_soon', 'expired'],
      required: true,
    },
    // "YYYY-MM-DD" UTC string — dedup key so the cron is idempotent
    notifDate: {
      type: String,
      required: true,
    },
    read: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// DB-enforced dedup: one notification per user+item+day
notificationSchema.index({ userId: 1, itemId: 1, notifDate: 1 }, { unique: true });

module.exports = mongoose.model('Notification', notificationSchema);
