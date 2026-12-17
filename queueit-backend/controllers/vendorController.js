const Venue = require('../models/Venue');
const Queue = require('../models/Queue');
const Slot = require('../models/Slot');
const QueueToken = require('../models/QueueToken');
const VendorApplication = require('../models/VendorApplication');
const User = require('../models/User');
const { getOrGenerateSlotsForDay } = require('../services/slotService');
const { recomputeQueue } = require('../services/recomputeService');
const { getIO } = require('../services/socket');
const notify = require('./../services/notificationService');

const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const { todayStr } = require('../services/slotService');

// Every walk-in / merchant-added customer needs a real User record now that email
// is mandatory platform-wide (it's how every notification actually gets sent).
const findOrCreateGuestUser = async ({ name, phone, email }) => {
  let user = await User.findOne({ $or: [{ phone: phone.trim() }, { email: email.trim().toLowerCase() }] });
  if (!user) {
    user = await User.create({ name: name.trim(), phone: phone.trim(), email: email.trim().toLowerCase(), role: 'user' });
  }
  return user;
};

// Keeps rollingAvgServiceTime honest: a light exponential moving average so one
// unusually fast/slow customer doesn't swing the ETA for everyone else behind them.
const MIN_SERVICE_SECONDS = 20;
const MAX_SERVICE_SECONDS = 60 * 60 * 4;
const updateRollingAverage = (queue, actualSeconds) => {
  const clamped = Math.min(Math.max(actualSeconds, MIN_SERVICE_SECONDS), MAX_SERVICE_SECONDS);
  const prev = queue.rollingAvgServiceTime || queue.averageServiceTime;
  queue.rollingAvgServiceTime = Math.round(prev * 0.7 + clamped * 0.3);
};

const finalizeToken = async (token, status) => {
  token.status = status;
  token.resolvedAt = new Date();
  token.actualWaitMinutes = Math.max(0, Math.round((token.resolvedAt - token.joinedAt) / 60000));
  await token.save();

  getIO().to('token:' + token._id).emit('status-update', { status });
  const user = await User.findById(token.userId);
  if (user) {
    user.history.push({ queueId: token.queueId, tokenNumber: token.tokenNumber, status, servedAt: token.resolvedAt });
    await user.save();
  }
  return token;
};

// ---------- Access control: owner (full access) vs staff (scoped to assigned queues) ----------

// A vendor owns their venue outright. A staff account only gets in if they're
// listed on venue.staff AND the specific queue they're touching is in their
// assignedQueueIds — this is the "Staff role scoped to specific sub-queues"
// piece that was left unenforced until now.
const resolveQueueAccess = async (req, queueId) => {
  const queue = await Queue.findById(queueId);
  if (!queue) return { error: [404, 'Queue not found'] };

  const venue = await Venue.findById(queue.venueId);
  if (!venue) return { error: [404, 'Venue not found'] };

  if (req.user.role === 'vendor') {
    if (String(venue.ownerId) !== String(req.user._id)) return { error: [403, 'Not your queue'] };
    return { queue, venue, isOwner: true };
  }

  if (req.user.role === 'staff') {
    const assignment = venue.staff.find((s) => String(s.userId) === String(req.user._id));
    const hasAccess = assignment && assignment.assignedQueueIds.some((id) => String(id) === String(queueId));
    if (!hasAccess) return { error: [403, "You're not assigned to this queue"] };
    return { queue, venue, isOwner: false };
  }

  return { error: [403, 'Not authorized'] };
};

const resolveOwnedVenue = async (req) => {
  const venue = await Venue.findOne({ ownerId: req.user._id });
  if (!venue) return { error: [404, 'No venue found for this account'] };
  return { venue };
};

// ---------- Venue setup (owner only — enforced again here in case routing changes) ----------

const registerVenue = async (req, res) => {
  try {
    const { name, category, description, logoUrl, address, contactPerson, phone, email, weeklyHours, verificationDocUrl, location } = req.body;

    if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Please enter a business name' });
    if (!category || category.trim().length < 2) return res.status(400).json({ message: 'Please enter a category (e.g. barber, clinic, gym)' });
    if (!address || address.trim().length < 4) return res.status(400).json({ message: 'Please enter a valid address' });

    const alreadyExists = await Venue.findOne({ ownerId: req.user._id });
    if (alreadyExists) return res.status(409).json({ message: 'You already have a registered venue on this account' });

    const defaultHours = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => ({
      day, open: '09:00', close: '21:00', isClosed: day === 'sun', breaks: []
    }));

    const venue = await Venue.create({
      name: name.trim(), category: category.trim(), description, logoUrl, address: address.trim(),
      contactPerson, phone, email, weeklyHours: weeklyHours && weeklyHours.length ? weeklyHours : defaultHours,
      verificationDocUrl,
      location: location && location.lat != null && location.lng != null ? location : undefined,
      ownerId: req.user._id,
      approvalStatus: process.env.AUTO_APPROVE_VENDORS === 'true' ? 'approved' : 'pending'
    });

    await VendorApplication.create({
      venueId: venue._id,
      status: venue.approvalStatus,
      ...(venue.approvalStatus === 'approved' ? { reviewedAt: new Date() } : {})
    });

    res.status(201).json({ venue });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const firstError = Object.values(err.errors)[0]?.message || 'Invalid input';
      return res.status(400).json({ message: firstError });
    }
    res.status(500).json({ message: 'Venue registration failed', error: err.message });
  }
};

const getMyVenue = async (req, res) => {
  try {
    const venue = await Venue.findOne({ ownerId: req.user._id }).populate('queues').populate('staff.userId', 'name email phone');
    if (!venue) return res.status(404).json({ message: 'No venue found for this account' });
    res.json({ venue });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch venue', error: err.message });
  }
};

// GET /api/vendor/staff/me — a staff account's scoped view: which venue, which
// queues they can actually touch. Everything else (settings, records, full
// venue data) stays owner-only.
const getMyStaffScope = async (req, res) => {
  try {
    const venue = await Venue.findOne({ 'staff.userId': req.user._id }).populate('queues');
    if (!venue) return res.status(404).json({ message: 'You are not assigned to any venue yet' });

    const assignment = venue.staff.find((s) => String(s.userId) === String(req.user._id));
    const assignedIds = new Set((assignment?.assignedQueueIds || []).map(String));
    const assignedQueues = venue.queues.filter((q) => assignedIds.has(String(q._id)));

    res.json({ venue: { _id: venue._id, name: venue.name, pausedToday: venue.pausedToday, pauseLabel: venue.pauseLabel }, queues: assignedQueues });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch staff scope', error: err.message });
  }
};

const updateMyVenue = async (req, res) => {
  try {
    const { venue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const allowedFields = [
      'description', 'logoUrl', 'contactPerson', 'phone', 'email',
      'weeklyHours', 'exceptionDates', 'bookingCutoffMinutes', 'verificationDocUrl', 'location'
    ];
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) venue[field] = req.body[field];
    });

    await venue.save();
    res.json({ venue });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const firstError = Object.values(err.errors)[0]?.message || 'Invalid input';
      return res.status(400).json({ message: firstError });
    }
    res.status(500).json({ message: 'Failed to update venue', error: err.message });
  }
};

// PATCH /api/vendor/venues/me/pause — ad-hoc break, separate from scheduled weekly hours.
const toggleAdhocPause = async (req, res) => {
  try {
    const { venue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const { active, label, returnEstimate } = req.body;

    venue.pausedToday = active !== undefined ? Boolean(active) : !venue.pausedToday;
    venue.pauseLabel = venue.pausedToday ? (label || 'On a short break') : null;
    venue.pauseReturnEstimate = venue.pausedToday && returnEstimate ? new Date(returnEstimate) : null;

    await venue.save();

    for (const queueId of venue.queues) await recomputeQueue(queueId);

    res.json({ message: venue.pausedToday ? 'Venue paused' : 'Venue resumed', venue });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update break status', error: err.message });
  }
};

// ---------- Staff management (owner only) ----------

const getStaff = async (req, res) => {
  try {
    const { venue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });
    const populated = await venue.populate('staff.userId', 'name email phone');
    res.json({ staff: populated.staff, queues: await Queue.find({ venueId: venue._id }) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch staff', error: err.message });
  }
};

// POST /api/vendor/staff — invite/add a staff member scoped to specific queues
const addStaffMember = async (req, res) => {
  try {
    const { venue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const { name, email, phone, assignedQueueIds } = req.body;
    if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Please enter a name' });
    if (!email || !EMAIL_REGEX.test(email.trim())) return res.status(400).json({ message: 'Please enter a valid email' });
    if (!phone || !PHONE_REGEX.test(phone.trim())) return res.status(400).json({ message: 'Please enter a valid 10-digit phone number' });

    let user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user?.password || user.phone !== phone.trim() || !['staff','user'].includes(user.role)) {
      return res.status(409).json({ message: 'Use the email and phone of a registered customer or staff account with a password.' });
    }
    if (!Array.isArray(assignedQueueIds) || !assignedQueueIds.length ||
        assignedQueueIds.some(id => !venue.queues.some(q => String(q) === id))) {
      return res.status(400).json({ message: 'Select at least one queue belonging to this venue.' });
    }
    if (user.role === 'user') {
      user.role = 'staff';
      await user.save();
    }

    const alreadyStaff = venue.staff.find((s) => String(s.userId) === String(user._id));
    if (alreadyStaff) {
      alreadyStaff.assignedQueueIds = assignedQueueIds || [];
    } else {
      venue.staff.push({ userId: user._id, assignedQueueIds: assignedQueueIds || [] });
    }
    await venue.save();

    notify.staffAdded(user, venue.name);

    res.status(201).json({ message: `${user.name} added as staff`, staffId: user._id });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add staff member', error: err.message });
  }
};

const removeStaffMember = async (req, res) => {
  try {
    const { venue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });

    venue.staff = venue.staff.filter((s) => String(s.userId) !== String(req.params.userId));
    await venue.save();

    res.json({ message: 'Staff member removed' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to remove staff member', error: err.message });
  }
};

// ---------- Queue management ----------

const createQueue = async (req, res) => {
  try {
    const { venue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });
    if (venue.approvalStatus !== 'approved') return res.status(403).json({ message: 'Venue is not yet approved' });

    const { name, counters, maxPerDay, averageServiceTime, gracePeriodMinutes } = req.body;

    if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Please enter a queue/service name' });
    const parsedAvgTime = Number(averageServiceTime);
    if (!parsedAvgTime || parsedAvgTime <= 0) return res.status(400).json({ message: 'Average service time must be a positive number of seconds' });
    const parsedCounters = Number(counters) || 1;
    if (parsedCounters < 1) return res.status(400).json({ message: 'Counters must be at least 1' });

    const queue = await Queue.create({
      name: name.trim(),
      venueId: venue._id,
      counters: parsedCounters,
      maxPerDay: maxPerDay || 100,
      averageServiceTime: parsedAvgTime,
      rollingAvgServiceTime: parsedAvgTime,
      gracePeriodMinutes: gracePeriodMinutes || 5
    });

    venue.queues.push(queue._id);
    await venue.save();

    res.status(201).json({ queue });
  } catch (err) {
    res.status(500).json({ message: 'Queue creation failed', error: err.message });
  }
};

const getQueueTokens = async (req, res) => {
  try {
    const { queue, venue, error } = await resolveQueueAccess(req, req.params.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const tokens = await QueueToken.find({ queueId: queue._id, status: 'waiting' })
      .sort({ tokenNumber: 1 })
      .populate('userId', 'name phone email');

    res.json({ queue, venue: { pausedToday: venue.pausedToday, pauseLabel: venue.pauseLabel }, tokens });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch tokens', error: err.message });
  }
};

const serveNext = async (req, res) => {
  try {
    const { queue, error } = await resolveQueueAccess(req, req.params.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const current = await QueueToken.findOne({ queueId: queue._id, status: 'waiting' }).sort({ tokenNumber: 1 });
    if (!current) return res.status(404).json({ message: 'No one is currently waiting' });

    const actualSeconds = (new Date() - current.joinedAt) / 1000;
    updateRollingAverage(queue, actualSeconds);

    await finalizeToken(current, 'served');

    const slot = await Slot.findById(current.slotId);
    if (slot) {
      const booking = slot.bookings.find((b) => String(b.userId) === String(current.userId));
      if (booking) booking.status = 'served';
      await slot.save();
    }

    queue.nowServing = current.tokenNumber;
    await queue.save();

    const next = await QueueToken.findOne({ queueId: queue._id, status: 'waiting' }).sort({ tokenNumber: 1 }).populate('userId', 'name email');
    if (next && (!next.scheduledFor || next.checkedIn || next.scheduledFor <= new Date())) notify.yourTurn(next.userId, queue.name, next.tokenNumber);

    await recomputeQueue(queue._id);

    res.json({ message: 'Marked as served', served: current, next: next || null });
  } catch (err) {
    res.status(500).json({ message: 'Failed to serve next', error: err.message });
  }
};

const skipCurrent = async (req, res) => {
  try {
    const { queue, error } = await resolveQueueAccess(req, req.params.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const current = await QueueToken.findOne({ queueId: queue._id, status: 'waiting' }).sort({ tokenNumber: 1 });
    if (!current) return res.status(404).json({ message: 'No one is currently waiting' });

    await finalizeToken(current, 'skipped');

    const slot = await Slot.findById(current.slotId);
    if (slot) {
      const booking = slot.bookings.find((b) => String(b.userId) === String(current.userId));
      if (booking) booking.status = 'no_show';
      await slot.save();
    }

    const next = await QueueToken.findOne({ queueId: queue._id, status: 'waiting' }).sort({ tokenNumber: 1 });

    await recomputeQueue(queue._id);

    res.json({ message: 'Marked as skipped', skipped: current, next: next || null });
  } catch (err) {
    res.status(500).json({ message: 'Failed to skip', error: err.message });
  }
};

const togglePauseQueue = async (req, res) => {
  try {
    const { queue, error } = await resolveQueueAccess(req, req.params.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });

    queue.isActive = !queue.isActive;
    await queue.save();
    await recomputeQueue(queue._id);

    res.json({ message: queue.isActive ? 'Queue resumed' : 'Queue paused', queue });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update queue status', error: err.message });
  }
};

// POST /api/vendor/queues/:queueId/walkin — merchant (or scoped staff) adds a walk-in manually
const addWalkIn = async (req, res) => {
  try {
    const { queue, venue, error } = await resolveQueueAccess(req, req.params.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });
    if (!queue.isActive) return res.status(409).json({ message: 'Queue is paused — resume it before adding walk-ins' });

    const { name, phone, email } = req.body;
    if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Please enter a name' });
    if (!phone || !PHONE_REGEX.test(phone.trim())) return res.status(400).json({ message: 'Please enter a valid 10-digit phone number' });
    if (!email || !EMAIL_REGEX.test(email.trim())) return res.status(400).json({ message: 'Please enter a valid email — needed for queue updates' });

    const user = await findOrCreateGuestUser({ name, phone, email });

    const { slots } = await getOrGenerateSlotsForDay({ queue, venue, dateStr: todayStr() });

    let assignedSlot = null;
    for (const slot of slots) {
      if (slot.slotTime <= new Date()) continue;
      const activeBookings = slot.bookings.filter((b) => b.status !== 'cancelled');
      if (activeBookings.length < slot.capacity) { assignedSlot = slot; break; }
    }
    if (!assignedSlot) return res.status(409).json({ message: 'No open slots left today' });

    assignedSlot.bookings.push({ userId: user._id, source: 'walk_in', status: 'reserved' });
    await assignedSlot.save();

    const lastToken = await QueueToken.findOne({ queueId: queue._id }).sort({ tokenNumber: -1 });
    const tokenNumber = lastToken ? lastToken.tokenNumber + 1 : 1;

    const token = await QueueToken.create({
      userId: user._id, queueId: queue._id, slotId: assignedSlot._id, tokenNumber, status: 'waiting', scheduledFor: null
    });

    await recomputeQueue(queue._id);

    res.status(201).json({ message: `${user.name} added to the queue`, token });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add walk-in', error: err.message });
  }
};

// ---------- Cancellation popup (booked-slot cancellations) ----------

const getPendingActions = async (req, res) => {
  try {
    const { queue, error } = await resolveQueueAccess(req, req.params.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const slots = await Slot.find({ queueId: queue._id, date: todayStr(), 'pendingAction.active': true }).sort({ slotTime: 1 });
    res.json({ pendingActions: slots });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch pending actions', error: err.message });
  }
};

// GET /api/vendor/venues/me/pending-actions — across every queue, for the dashboard badge (owner only)
const getAllPendingActions = async (req, res) => {
  try {
    const { venue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const slots = await Slot.find({ venueId: venue._id, date: todayStr(), 'pendingAction.active': true })
      .populate('queueId', 'name')
      .sort({ slotTime: 1 });

    res.json({ pendingActions: slots });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch pending actions', error: err.message });
  }
};

// Later-waiting tokens eligible to shift into an opened slot
const getShiftCandidates = async (req, res) => {
  try {
    const { queue, error } = await resolveQueueAccess(req, req.params.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const { slotId } = req.query;
    const openedSlot = slotId ? await Slot.findById(slotId) : null;

    let tokens = await QueueToken.find({ queueId: queue._id, status: 'waiting' })
      .sort({ tokenNumber: 1 })
      .populate('userId', 'name phone');

    // Only offer customers whose current slot is genuinely later than the one that
    // opened up — moving someone already ahead of the opening doesn't make sense.
    if (openedSlot) {
      tokens = tokens.filter((t) => !t.scheduledFor || new Date(t.scheduledFor) > new Date(openedSlot.slotTime));
    }

    res.json({ candidates: tokens });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch candidates', error: err.message });
  }
};

// POST /api/vendor/slots/:slotId/resolve — the 4-option popup resolution
const resolvePendingSlot = async (req, res) => {
  try {
    const slot = await Slot.findById(req.params.slotId);
    if (!slot) return res.status(404).json({ message: 'Slot not found' });

    const { error } = await resolveQueueAccess(req, slot.queueId);
    if (error) return res.status(error[0]).json({ message: error[1] });

    const venue = await Venue.findById(slot.venueId);
    const queue = await Queue.findById(slot.queueId);
    const { action, name, phone, email, tokenId } = req.body;

    if (action === 'add_someone') {
      if (!name || name.trim().length < 2) return res.status(400).json({ message: 'Please enter a name' });
      if (!phone || !PHONE_REGEX.test(phone.trim())) return res.status(400).json({ message: 'Please enter a valid 10-digit phone number' });
      if (!email || !EMAIL_REGEX.test(email.trim())) return res.status(400).json({ message: 'Please enter a valid email' });

      const user = await findOrCreateGuestUser({ name, phone, email });

      slot.bookings.push({ userId: user._id, source: 'booked', status: 'reserved' });

      const lastToken = await QueueToken.findOne({ queueId: queue._id }).sort({ tokenNumber: -1 });
      const tokenNumber = lastToken ? lastToken.tokenNumber + 1 : 1;
      await QueueToken.create({ userId: user._id, queueId: queue._id, slotId: slot._id, tokenNumber, status: 'waiting', scheduledFor: slot.slotTime });
    } else if (action === 'shift_someone') {
      if (!tokenId) return res.status(400).json({ message: 'Please choose who to move up' });
      const token = await QueueToken.findById(tokenId);
      if (!token || token.status !== 'waiting') return res.status(404).json({ message: 'That customer is no longer waiting' });

      const oldSlot = await Slot.findById(token.slotId);
      if (oldSlot && String(oldSlot._id) !== String(slot._id)) {
        const oldBooking = oldSlot.bookings.find((b) => String(b.userId) === String(token.userId) && b.status !== 'cancelled');
        if (oldBooking) oldBooking.status = 'cancelled';
        await oldSlot.save();
      }

      slot.bookings.push({ userId: token.userId, source: token.scheduledFor ? 'booked' : 'walk_in', status: 'reserved' });
      token.slotId = slot._id;
      token.scheduledFor = slot.slotTime;
      await token.save();

      const user = await User.findById(token.userId);
      notify.slotShifted(user, queue.name, slot.slotTime);
    } else if (action === 'shift_everyone') {
      const laterSlots = await Slot.find({ queueId: slot.queueId, date: slot.date, slotTime: { $gt: slot.slotTime } }).sort({ slotTime: 1 });
      let target = slot;
      for (const source of laterSlots) {
        const activeBookings = source.bookings.filter((b) => b.status !== 'cancelled');
        for (const booking of activeBookings) {
          booking.status = 'cancelled';
          target.bookings.push({ userId: booking.userId, source: booking.source, status: 'reserved' });
          const token = await QueueToken.findOne({ slotId: source._id, userId: booking.userId, status: 'waiting' });
          if (token) {
            token.slotId = target._id;
            token.scheduledFor = target.slotTime;
            await token.save();
            const user = await User.findById(booking.userId);
            notify.slotShifted(user, queue.name, target.slotTime);
          }
        }
        await source.save();
        await target.save();
        target = source;
      }
    } else if (action === 'leave_open') {
      // no-op — just dismiss below
    } else {
      return res.status(400).json({ message: 'Unknown action' });
    }

    slot.pendingAction = { active: false, cancelledUserId: null, cancelledUserName: null, cancelledAt: null };
    await slot.save();

    if (queue) await recomputeQueue(queue._id);
    const io = getIO();
    io.to(`venue:${String(venue._id)}`).emit('pending-actions-update');

    res.json({ message: 'Resolved' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to resolve slot', error: err.message });
  }
};

// ---------- Records tab (owner only) ----------

const getVendorRecords = async (req, res) => {
  try {
    const { venue: ownedVenue, error } = await resolveOwnedVenue(req);
    if (error) return res.status(error[0]).json({ message: error[1] });
    const venue = await ownedVenue.populate('queues');

    const queueIds = venue.queues.map((q) => q._id);
    const { queueId, status, bookingType, dateFrom, dateTo, search } = req.query;

    const filter = { queueId: { $in: queueIds } };
    if (queueId) filter.queueId = queueId;
    if (status) filter.status = status;
    if (bookingType === 'walk_in') filter.scheduledFor = null;
    if (bookingType === 'booked') filter.scheduledFor = { $ne: null };
    if (dateFrom || dateTo) {
      filter.joinedAt = {};
      if (dateFrom) filter.joinedAt.$gte = new Date(dateFrom);
      if (dateTo) filter.joinedAt.$lte = new Date(`${dateTo}T23:59:59`);
    }

    let records = await QueueToken.find(filter)
      .sort({ joinedAt: -1 })
      .limit(500)
      .populate('userId', 'name phone email')
      .populate('queueId', 'name');

    if (search) {
      const s = search.toLowerCase();
      records = records.filter((r) => r.userId?.name?.toLowerCase().includes(s) || r.userId?.phone?.includes(s) || r.userId?.email?.toLowerCase().includes(s));
    }

    res.json({ records, queues: venue.queues.map((q) => ({ _id: q._id, name: q.name })) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch records', error: err.message });
  }
};

module.exports = {
  registerVenue, getMyVenue, getMyStaffScope, updateMyVenue, toggleAdhocPause, createQueue,
  getStaff, addStaffMember, removeStaffMember,
  getQueueTokens, serveNext, skipCurrent, togglePauseQueue, addWalkIn,
  getPendingActions, getAllPendingActions, getShiftCandidates, resolvePendingSlot,
  getVendorRecords
};
