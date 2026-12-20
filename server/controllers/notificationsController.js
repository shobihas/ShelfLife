const Notification = require('../models/Notification');

async function listNotifications(req, res, next) {
  try {
    const filter = { userId: req.userId };
    if (req.query.read === 'true') filter.read = true;
    if (req.query.read === 'false') filter.read = false;

    const notifications = await Notification.find(filter).sort({ createdAt: -1 });
    res.json(notifications);
  } catch (err) {
    next(err);
  }
}

async function markOneRead(req, res, next) {
  try {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { read: true },
      { returnDocument: 'after' }
    );
    if (!notif) return res.status(404).json({ error: 'Notification not found' });
    res.json(notif);
  } catch (err) {
    next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    const result = await Notification.updateMany(
      { userId: req.userId, read: false },
      { read: true }
    );
    res.json({ updated: result.modifiedCount });
  } catch (err) {
    next(err);
  }
}

module.exports = { listNotifications, markOneRead, markAllRead };
