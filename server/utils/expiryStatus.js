const { toUtcMidnight } = require('./dateUtils');

/**
 * Compute expiry status without storing it.
 *
 * Rules (all comparisons in UTC midnight):
 *   expiryDate < today               → 'expired'
 *   today <= expiryDate <= today + N  → 'expiring_soon'   (item expiring today is NOT expired)
 *   expiryDate > today + N            → 'fresh'
 *
 * @param {Date|string} expiryDate
 * @param {number} expiringSoonDays  (default 3)
 * @param {Date|string|null} referenceDate  Optional. When provided, used as "today" instead of new Date(). Useful for computing historical status.
 * @returns {'fresh'|'expiring_soon'|'expired'}
 */
function computeStatus(expiryDate, expiringSoonDays = 3, referenceDate = null) {
  const expiry = toUtcMidnight(expiryDate);
  const today = toUtcMidnight(referenceDate ?? new Date());
  const threshold = new Date(today.getTime() + expiringSoonDays * 24 * 60 * 60 * 1000);

  if (expiry < today) return 'expired';
  if (expiry <= threshold) return 'expiring_soon';
  return 'fresh';
}

module.exports = { computeStatus };
