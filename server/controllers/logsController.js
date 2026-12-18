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
    if (typeof quantity.value !== 'number' || quantity.value <= 0) {
      return res.status(400).json({ error: 'quantity.value must be a positive number' });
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

    // Atomic decrement — guard prevents overdraft and concurrent race
    const updated = await Item.findOneAndUpdate(
      {
        _id: itemId,
        userId: req.userId,
        isDeleted: false,
        'quantity.value': { $gte: quantity.value },
      },
      { $inc: { 'quantity.value': -quantity.value } },
      { new: true }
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
