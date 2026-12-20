const User = require('../models/User');

async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.userId).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const { expiringSoonDays } = req.body;
    if (expiringSoonDays !== undefined) {
      if (
        typeof expiringSoonDays !== 'number' ||
        expiringSoonDays < 1 ||
        expiringSoonDays > 14 ||
        !Number.isInteger(expiringSoonDays)
      ) {
        return res.status(400).json({ error: 'expiringSoonDays must be an integer between 1 and 14' });
      }
    }
    const user = await User.findByIdAndUpdate(
      req.userId,
      { expiringSoonDays },
      { returnDocument: 'after', runValidators: true }
    ).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    next(err);
  }
}

module.exports = { getMe, updateMe };
