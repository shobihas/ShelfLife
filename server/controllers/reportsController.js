const mongoose = require('mongoose');
const Log = require('../models/Log');

async function getWasteReport(req, res, next) {
  try {
    const { startDate, endDate, category } = req.query;

    const match = {
      userId: new mongoose.Types.ObjectId(req.userId),
      type: 'wasted',
    };
    if (startDate || endDate) {
      match.loggedAt = {};
      if (startDate) match.loggedAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) match.loggedAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }
    if (category) match['snapshot.category'] = category;

    const pipeline = [
      { $match: match },
      {
        $facet: {
          // Group by category+unit — never sum across different units
          byGroup: [
            {
              $group: {
                _id: { category: '$snapshot.category', unit: '$snapshot.unit' },
                wastedCount: { $sum: 1 },
                wastedQuantity: { $sum: '$quantity.value' },
                // Money total only for logs that have a price
                wastedValue: {
                  $sum: {
                    $cond: [
                      { $ne: ['$snapshot.pricePerUnit', null] },
                      { $multiply: ['$quantity.value', '$snapshot.pricePerUnit'] },
                      0,
                    ],
                  },
                },
                // Count priced vs unpriced within each group
                pricedCount: {
                  $sum: { $cond: [{ $ne: ['$snapshot.pricePerUnit', null] }, 1, 0] },
                },
              },
            },
            { $sort: { '_id.category': 1, '_id.unit': 1 } },
          ],
          // Separate branch: total logs without a price
          excluded: [
            { $match: { 'snapshot.pricePerUnit': null } },
            { $count: 'count' },
          ],
        },
      },
    ];

    const [result] = await Log.aggregate(pipeline);

    const rows = result.byGroup.map(g => ({
      category: g._id.category,
      unit: g._id.unit,
      wastedCount: g.wastedCount,
      wastedQuantity: g.wastedQuantity,
      wastedValue: g.pricedCount > 0 ? g.wastedValue : null,
    }));

    res.json({
      rows,
      itemsExcluded: result.excluded[0]?.count ?? 0,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getWasteReport };
