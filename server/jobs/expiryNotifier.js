const cron = require('node-cron');
const Item = require('../models/Item');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { computeStatus } = require('../utils/expiryStatus');

/**
 * Run the daily expiry notification job.
 *
 * For every non-deleted item whose status is 'expiring_soon' or 'expired',
 * upsert a Notification for today's UTC date. The unique index on
 * (userId, itemId, notifDate) ensures running this twice produces no duplicates.
 */
async function runNotifierJob() {
  try {
    const todayStr = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD" UTC

    // Load all users so we can use their individual expiringSoonDays setting
    const users = await User.find({}).select('_id expiringSoonDays');
    const userMap = new Map(users.map(u => [u._id.toString(), u.expiringSoonDays]));

    // Fetch all non-deleted items — only the fields we need
    const items = await Item.find({ isDeleted: false, 'quantity.value': { $gt: 0 } }).select(
      'userId name expiryDate'
    );

    const ops = [];

    for (const item of items) {
      const expiringSoonDays = userMap.get(item.userId.toString()) ?? 3;
      const status = computeStatus(item.expiryDate, expiringSoonDays);

      if (status !== 'expiring_soon' && status !== 'expired') continue;

      ops.push({
        updateOne: {
          filter: {
            userId: item.userId,
            itemId: item._id,
            notifDate: todayStr,
          },
          update: {
            $setOnInsert: {
              userId: item.userId,
              itemId: item._id,
              itemName: item.name,
              type: status,
              notifDate: todayStr,
              read: false,
            },
          },
          upsert: true,
        },
      });
    }

    if (ops.length > 0) {
      await Notification.bulkWrite(ops, { ordered: false });
    }

    return { processed: ops.length, date: todayStr };
  } catch (err) {
    console.error('expiryNotifier job error:', err.message);
    throw err;
  }
}

function startCron() {
  // Run at 08:00 UTC every day
  cron.schedule('0 8 * * *', runNotifierJob);
}

module.exports = { startCron, runNotifierJob };
