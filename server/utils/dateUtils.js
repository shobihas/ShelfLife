/**
 * Parse a date string (YYYY-MM-DD or ISO) and return a Date at UTC midnight.
 * This prevents timezone shifts from moving the day boundary.
 */
function toUtcMidnight(dateString) {
  if (!dateString) return null;
  // If already a Date object, extract date part
  const str = dateString instanceof Date
    ? dateString.toISOString().slice(0, 10)
    : String(dateString).slice(0, 10);
  return new Date(`${str}T00:00:00.000Z`);
}

module.exports = { toUtcMidnight };
