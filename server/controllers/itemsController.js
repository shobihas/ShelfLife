const Item = require('../models/Item');
const { computeStatus } = require('../utils/expiryStatus');
const { toUtcMidnight } = require('../utils/dateUtils');
const User = require('../models/User');

function attachStatus(item, expiringSoonDays) {
  const obj = item.toObject();
  obj.status = computeStatus(obj.expiryDate, expiringSoonDays);
  return obj;
}

async function getExpiringSoonDays(userId) {
  const user = await User.findById(userId).select('expiringSoonDays');
  return user ? user.expiringSoonDays : 3;
}

async function listItems(req, res, next) {
  try {
    const { category, status } = req.query;
    const expiringSoonDays = await getExpiringSoonDays(req.userId);

    const filter = { userId: req.userId, isDeleted: false, 'quantity.value': { $gt: 0 } };
    if (category) filter.category = category;

    const items = await Item.find(filter).sort({ expiryDate: 1 });
    let result = items.map(i => attachStatus(i, expiringSoonDays));

    if (status) {
      result = result.filter(i => i.status === status);
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function createItem(req, res, next) {
  try {
    const { name, category, quantity, pricePerUnit, expiryDate } = req.body;
    if (!name || !category || !quantity || !expiryDate) {
      return res.status(400).json({ error: 'name, category, quantity and expiryDate are required' });
    }
    const expiringSoonDays = await getExpiringSoonDays(req.userId);
    const item = await Item.create({
      userId: req.userId,
      name,
      category,
      quantity: { value: quantity.value, unit: quantity.unit },
      pricePerUnit: pricePerUnit ?? null,
      expiryDate: toUtcMidnight(expiryDate),
    });
    res.status(201).json(attachStatus(item, expiringSoonDays));
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ error: err.message });
    next(err);
  }
}

async function getItem(req, res, next) {
  try {
    const expiringSoonDays = await getExpiringSoonDays(req.userId);
    const item = await Item.findOne({ _id: req.params.id, userId: req.userId, isDeleted: false });
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json(attachStatus(item, expiringSoonDays));
  } catch (err) {
    next(err);
  }
}

async function updateItem(req, res, next) {
  try {
    const { name, category, quantity, pricePerUnit, expiryDate } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (category !== undefined) updates.category = category;
    if (quantity !== undefined) updates.quantity = { value: quantity.value, unit: quantity.unit };
    if (pricePerUnit !== undefined) updates.pricePerUnit = pricePerUnit;
    if (expiryDate !== undefined) updates.expiryDate = toUtcMidnight(expiryDate);

    const expiringSoonDays = await getExpiringSoonDays(req.userId);
    const item = await Item.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId, isDeleted: false },
      updates,
      { returnDocument: 'after', runValidators: true }
    );
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json(attachStatus(item, expiringSoonDays));
  } catch (err) {
    if (err.name === 'ValidationError') return res.status(400).json({ error: err.message });
    next(err);
  }
}

async function deleteItem(req, res, next) {
  try {
    const item = await Item.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId, isDeleted: false },
      { isDeleted: true },
      { returnDocument: 'after' }
    );
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json({ message: 'Item deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listItems, createItem, getItem, updateItem, deleteItem };
