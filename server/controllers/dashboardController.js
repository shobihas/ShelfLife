const mongoose = require('mongoose');
const Log = require('../models/Log');

async function getDashboard(req, res, next) {
  try {
    const { startDate, endDate } = req.query;

    const match = { userId: new mongoose.Types.ObjectId(req.userId) };
    if (startDate || endDate) {
      match.loggedAt = {};
      if (startDate) match.loggedAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) match.loggedAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    // "saved" = consumed where itemStatusAtLog is fresh or expiring_soon
    // "rescued" = consumed where itemStatusAtLog is expiring_soon (subset of saved)
    // "wasted" = type wasted
    // Money totals only where pricePerUnit is not null
    const pipeline = [
      { $match: match },
      {
        $group: {
          _id: null,

          savedCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$type', 'consumed'] },
                    { $in: ['$itemStatusAtLog', ['fresh', 'expiring_soon']] },
                  ],
                },
                1,
                0,
              ],
            },
          },

          wastedCount: {
            $sum: { $cond: [{ $eq: ['$type', 'wasted'] }, 1, 0] },
          },

          rescuedCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$type', 'consumed'] },
                    { $eq: ['$itemStatusAtLog', 'expiring_soon'] },
                  ],
                },
                1,
                0,
              ],
            },
          },

          // Money: only priced logs
          savedValue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$type', 'consumed'] },
                    { $in: ['$itemStatusAtLog', ['fresh', 'expiring_soon']] },
                    { $ne: ['$snapshot.pricePerUnit', null] },
                  ],
                },
                { $multiply: ['$quantity.value', '$snapshot.pricePerUnit'] },
                0,
              ],
            },
          },

          wastedValue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$type', 'wasted'] },
                    { $ne: ['$snapshot.pricePerUnit', null] },
                  ],
                },
                { $multiply: ['$quantity.value', '$snapshot.pricePerUnit'] },
                0,
              ],
            },
          },

          rescuedValue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$type', 'consumed'] },
                    { $eq: ['$itemStatusAtLog', 'expiring_soon'] },
                    { $ne: ['$snapshot.pricePerUnit', null] },
                  ],
                },
                { $multiply: ['$quantity.value', '$snapshot.pricePerUnit'] },
                0,
              ],
            },
          },

          itemsExcluded: {
            $sum: { $cond: [{ $eq: ['$snapshot.pricePerUnit', null] }, 1, 0] },
          },
        },
      },
    ];

    const [raw] = await Log.aggregate(pipeline);

    if (!raw) {
      return res.json({
        savedCount: 0,
        wastedCount: 0,
        rescuedCount: 0,
        savedValue: 0,
        wastedValue: 0,
        rescuedValue: 0,
        saveRate: null,
        itemsExcluded: 0,
      });
    }

    const { savedValue, wastedValue } = raw;
    const denominator = savedValue + wastedValue;
    const saveRate = denominator > 0 ? savedValue / denominator : null;

    res.json({
      savedCount: raw.savedCount,
      wastedCount: raw.wastedCount,
      rescuedCount: raw.rescuedCount,
      savedValue,
      wastedValue,
      rescuedValue: raw.rescuedValue,
      saveRate,
      itemsExcluded: raw.itemsExcluded,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getDashboard };
