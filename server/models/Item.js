const mongoose = require('mongoose');

const CATEGORIES = ['produce', 'dairy', 'meat', 'bakery', 'pantry', 'frozen', 'beverages', 'other'];
const UNITS = ['g', 'kg', 'ml', 'l', 'pcs', 'pack'];

const itemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: CATEGORIES,
      required: true,
    },
    quantity: {
      value: {
        type: Number,
        required: true,
        min: 0,
      },
      unit: {
        type: String,
        enum: UNITS,
        required: true,
      },
    },
    pricePerUnit: {
      type: Number,
      min: 0,
      default: null,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Covers cron query and status filters
itemSchema.index({ userId: 1, isDeleted: 1, expiryDate: 1 });

module.exports = mongoose.model('Item', itemSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.UNITS = UNITS;
