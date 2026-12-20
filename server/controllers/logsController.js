const Item = require('../models/Item');
const Log = require('../models/Log');
const { computeStatus } = require('../utils/expiryStatus');
const User = require('../models/User');

async function createLog(req, res, next) {
  try {
    const { itemId, type, quantity } = req.body;

    if (!itemId || !type || !quantity || quantity.value == null || !quantity.unit) {
      return res.status(400).json({ error: 'itemId, type, and quantity {value, unit} are required' });
    }
    if (!['consumed', 'wasted'].includes(type)) {
      return res.status(400).json({ error: 'type must be consumed or wasted' });
    }
    // Number.isFinite rejects NaN, Infinity, and non-number types (strings, etc.)
    // without coercion, which is important because Mongoose does not cast values
    // inside aggregation pipeline updates.
    if (!Number.isFinite(quantity.value) || quantity.value < 0.001) {
      return res.status(400).json({ error: 'quantity.value must be a finite number >= 0.001' });
    }

    // Fetch current item to validate unit and check remaining quantity
    const item = await Item.findOne({ _id: itemId, userId: req.userId, isDeleted: false });
    if (!item) return res.status(404).json({ error: 'Item not found' });

    // Unit must match
    if (quantity.unit !== item.quantity.unit) {
      return res.status(400).json({
        error: `Unit mismatch: item uses ${item.quantity.unit}, log sent ${quantity.unit}`,
      });
    }

    // Atomic decrement — 1e-9 epsilon absorbs IEEE 754 drift from prior $inc ops
    // without allowing a real overdraft (MongoDB serialises each findOneAndUpdate).
    // The aggregation pipeline update rounds to 9 d.p. and clamps to 0 so float
    // errors do not accumulate across sequential logs.
    const updated = await Item.findOneAndUpdate(
      {
        _id: itemId,
        userId: req.userId,
        isDeleted: false,
        'quantity.value': { $gte: quantity.value - 1e-9 },
      },
      [{
        $set: {
          'quantity.value': {
            $max: [0, { $round: [{ $subtract: ['$quantity.value', quantity.value] }, 9] }],
          },
        },
      }],
      { returnDocument: 'after', updatePipeline: true }
    );

    if (!updated) {
      return res.status(409).json({ error: 'Insufficient quantity remaining (or concurrent update conflict)' });
    }

    // Compute item status at log time
    const user = await User.findById(req.userId).select('expiringSoonDays');
    const itemStatusAtLog = computeStatus(item.expiryDate, user ? user.expiringSoonDays : 3);

    const log = await Log.create({
      userId: req.userId,
      itemId: item._id,
      type,
      quantity: { value: quantity.value, unit: quantity.unit },
      snapshot: {
        name: item.name,
        category: item.category,
        unit: item.quantity.unit,
        pricePerUnit: item.pricePerUnit,
        expiryDate: item.expiryDate,
      },
      itemStatusAtLog,
    });

    res.status(201).json(log);
  } catch (err) {
    next(err);
  }
}

async function listLogs(req, res, next) {
  try {
    const { type, startDate, endDate, category } = req.query;
    const filter = { userId: req.userId };

    if (type) filter.type = type;
    if (category) filter['snapshot.category'] = category;
    if (startDate || endDate) {
      filter.loggedAt = {};
      if (startDate) filter.loggedAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) filter.loggedAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    const logs = await Log.find(filter).sort({ loggedAt: -1 });
    res.json(logs);
  } catch (err) {
    next(err);
  }
}

module.exports = { createLog, listLogs };
