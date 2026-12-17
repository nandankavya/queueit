const Slot = require('../models/Slot');

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

// QueueIt currently uses one local business timezone across Indian venues.
const localDate = date => new Date(date.getTime() + 330 * 60000).toISOString().slice(0,10);
const todayStr = () => localDate(new Date());
const parseHHMM = (dateBase, hhmm) => new Date(localDate(dateBase) + 'T' + hhmm + ':00+05:30');

/**
 * Resolves the open window for a venue on a given date, honoring:
 *   1. exceptionDates (holidays / one-off closures) — checked first, wins over weeklyHours
 *   2. weeklyHours for that day-of-week — isClosed or missing entry = closed
 *   3. recurring daily breaks within that day's hours (e.g. lunch)
 * Returns { open: Date, close: Date, breaks: [{start:Date,end:Date,label}] } or null if closed.
 */
const getVenueOpenWindowForDate = (venue, dateObj) => {
  const dateStr = localDate(dateObj);

  const exception = (venue.exceptionDates || []).find(
    (ex) => new Date(ex.date).toISOString().split('T')[0] === dateStr
  );
  if (exception && exception.isClosed) return null;

  const dayKey = DAY_KEYS[new Date(dateStr).getUTCDay()];
  const hours = (venue.weeklyHours || []).find((h) => h.day === dayKey);

  if (!hours || hours.isClosed || !hours.open || !hours.close) return null;

  const open = parseHHMM(dateObj, hours.open);
  const close = parseHHMM(dateObj, hours.close);
  if (close <= open) return null;

  const breaks = (hours.breaks || [])
    .filter((b) => b.start && b.end)
    .map((b) => ({ start: parseHHMM(dateObj, b.start), end: parseHHMM(dateObj, b.end), label: b.label || 'Break' }));

  return { open, close, breaks };
};

const overlapsBreak = (slotTime, breaks) =>
  breaks.some((b) => slotTime >= b.start && slotTime < b.end);

/**
 * Generates (or returns existing) slots for a queue on a given date, using the venue's
 * real weekly hours + exception dates + recurring breaks. slot[n+1] = slot[n] + averageServiceTime.
 * Only call this once per queue per day — if slots already exist, return them as-is
 * so already-booked slots are never regenerated/overwritten.
 * Returns { slots, closed, reason } — slots is [] when the venue is closed that day.
 */
const getOrGenerateSlotsForDay = async ({ queue, venue, dateStr, bufferSeconds = 0 }) => {
  const existing = await Slot.find({ queueId: queue._id, date: dateStr }).sort({ slotTime: 1 });
  if (existing.length > 0) return { slots: existing, closed: false, reason: null };

  const dateObj = new Date(`${dateStr}T00:00:00+05:30`);
  const window = getVenueOpenWindowForDate(venue, dateObj);

  if (!window) {
    return { slots: [], closed: true, reason: 'Closed today' };
  }

  const slotWidthMs = (queue.averageServiceTime + bufferSeconds) * 1000;
  const toCreate = [];

  let cursor = new Date(window.open);
  while (cursor < window.close) {
    if (!overlapsBreak(cursor, window.breaks)) {
      toCreate.push({
        queueId: queue._id,
        venueId: venue._id,
        date: dateStr,
        slotTime: new Date(cursor),
        capacity: queue.counters,
        bookings: []
      });
    }
    cursor = new Date(cursor.getTime() + slotWidthMs);
  }

  if (toCreate.length === 0) {
    return { slots: [], closed: true, reason: 'No bookable slots today' };
  }

  const created = await Slot.insertMany(toCreate);
  return { slots: created, closed: false, reason: null };
};

module.exports = { todayStr, getOrGenerateSlotsForDay, getVenueOpenWindowForDate };
