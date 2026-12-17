const Queue = require('../models/Queue');
const Venue = require('../models/Venue');
const Slot = require('../models/Slot');
const QueueToken = require('../models/QueueToken');
const { getOrGenerateSlotsForDay } = require('../services/slotService');
const { recomputeQueue } = require('../services/recomputeService');
const { getIO } = require('../services/socket');

const { todayStr } = require('../services/slotService');

const ensureSlotsFor = async (queue, dateStr = todayStr()) => {
  const venue = await Venue.findById(queue.venueId);
  return { venue, ...(await getOrGenerateSlotsForDay({ queue, venue, dateStr })) };
};

const getNextTokenNumber = async (queueId) => {
  const lastToken = await QueueToken.findOne({ queueId }).sort({ tokenNumber: -1 });
  return lastToken ? lastToken.tokenNumber + 1 : 1;
};

const currentEtaMinutes = async (queue) => {
  const waitingCount = await QueueToken.countDocuments({ queueId: queue._id, status: 'waiting' });
  const avg = queue.rollingAvgServiceTime || queue.averageServiceTime;
  return Math.round((waitingCount * avg) / 60);
};

const venueIsOpenNow = (venue) => {
  if (!venue || venue.approvalStatus !== 'approved') return { open: false, reason: 'Venue unavailable' };
  if (venue.suspended) return { open: false, reason: 'This venue has been temporarily suspended.' };
  if (venue.pausedToday) return { open: false, reason: venue.pauseLabel || 'This venue is on a short break right now.' };
  return { open: true, reason: null };
};

// POST /api/queues/:id/join — "Join now" flow
const joinNow = async (req, res) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue || !queue.isActive) {
      return res.status(404).json({ message: 'Queue not found or currently paused' });
    }

    const existingActive = await QueueToken.findOne({ userId: req.user._id, queueId: queue._id, status: 'waiting' });
    if (existingActive) {
      return res.status(409).json({ message: 'You already have an active token in this queue', existingTokenId: existingActive._id });
    }

    const { venue, slots: candidateSlots, closed, reason } = await ensureSlotsFor(queue);
    if (!venue) return res.status(404).json({ message: 'Venue not found' });

    const openState = venueIsOpenNow(venue);
    if (!openState.open) return res.status(409).json({ message: openState.reason });
    if (closed) return res.status(409).json({ message: reason || 'This queue is not accepting customers right now.' });

    let assignedSlot = null;
    for (const slot of candidateSlots) {
      if (slot.slotTime <= new Date()) continue;
      const activeBookings = slot.bookings.filter((b) => b.status !== 'cancelled');
      if (activeBookings.length < slot.capacity) {
        assignedSlot = slot;
        break;
      }
    }

    if (!assignedSlot) {
      return res.status(409).json({ message: 'No open slots available today. Please try again later or contact the merchant.' });
    }

    assignedSlot.bookings.push({ userId: req.user._id, source: 'walk_in', status: 'reserved' });
    await assignedSlot.save();

    const tokenNumber = await getNextTokenNumber(queue._id);
    const estimatedWaitMinutesAtJoin = await currentEtaMinutes(queue);

    const token = await QueueToken.create({
      userId: req.user._id,
      queueId: queue._id,
      slotId: assignedSlot._id,
      tokenNumber,
      status: 'waiting',
      scheduledFor: null,
      estimatedWaitMinutesAtJoin
    });

    await recomputeQueue(queue._id);

    res.status(201).json({
      message: 'Joined queue successfully',
      token,
      estimatedTime: assignedSlot.slotTime
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to join queue', error: err.message });
  }
};

// GET /api/queues/:id/slots?date=YYYY-MM-DD — list open slots for "Book a slot"
const getAvailableSlots = async (req, res) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue) return res.status(404).json({ message: 'Queue not found' });

    const dateStr = req.query.date || todayStr();
    const venue = await Venue.findById(queue.venueId);
    if (!venue) return res.status(404).json({ message: 'Venue not found' });

    const { slots, closed, reason } = await getOrGenerateSlotsForDay({ queue, venue, dateStr });

    if (closed) {
      return res.json({ slots: [], closed: true, reason });
    }

    const availableSlots = slots
      .map((slot) => {
        const activeBookings = slot.bookings.filter((b) => b.status !== 'cancelled');
        return {
          _id: slot._id,
          slotTime: slot.slotTime,
          capacity: slot.capacity,
          seatsLeft: slot.capacity - activeBookings.length
        };
      })
      .filter((s) => s.seatsLeft > 0 && s.slotTime > new Date());

    res.json({ slots: availableSlots, closed: false, reason: null });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch slots', error: err.message });
  }
};

// POST /api/slots/:slotId/book — "Book a slot" flow
const bookSlot = async (req, res) => {
  try {
    const slot = await Slot.findById(req.params.slotId);
    if (!slot) return res.status(404).json({ message: 'Slot not found' });

    if (slot.slotTime <= new Date()) return res.status(409).json({ message: 'This time has passed. Choose another time.' });
    const queue = await Queue.findById(slot.queueId);
    if (!queue || !queue.isActive) {
      return res.status(409).json({ message: 'This queue is currently paused and not accepting bookings' });
    }

    const venue = await Venue.findById(slot.venueId);
    const openState = venueIsOpenNow(venue);
    if (!openState.open) return res.status(409).json({ message: openState.reason });

    const existingActive = await QueueToken.findOne({ userId: req.user._id, queueId: slot.queueId, status: 'waiting' });
    if (existingActive) {
      return res.status(409).json({ message: 'You already have an active token in this queue', existingTokenId: existingActive._id });
    }

    const activeBookings = slot.bookings.filter((b) => b.status !== 'cancelled');
    if (activeBookings.length >= slot.capacity) {
      return res.status(409).json({ message: 'This slot was just taken. Please pick another.' });
    }

    slot.bookings.push({ userId: req.user._id, source: 'booked', status: 'reserved' });
    await slot.save();

    const tokenNumber = await getNextTokenNumber(slot.queueId);
    const estimatedWaitMinutesAtJoin = await currentEtaMinutes(queue);

    const token = await QueueToken.create({
      userId: req.user._id,
      queueId: slot.queueId,
      slotId: slot._id,
      tokenNumber,
      status: 'waiting',
      scheduledFor: slot.slotTime,
      estimatedWaitMinutesAtJoin
    });

    await recomputeQueue(slot.queueId);
    require('../services/notificationService').booking(req.user, queue, token);

    res.status(201).json({ message: 'Slot booked successfully', token });
  } catch (err) {
    res.status(500).json({ message: 'Failed to book slot', error: err.message });
  }
};

// PATCH /api/tokens/:tokenId/checkin — user confirms arrival for a booked slot
const checkIn = async (req, res) => {
  try {
    const token = await QueueToken.findById(req.params.tokenId);
    if (!token) return res.status(404).json({ message: 'Token not found' });
    if (String(token.userId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not your token' });
    }

    if (!token.scheduledFor || token.status !== 'waiting') return res.status(409).json({ message: 'No active booking to check in.' });
    token.checkedIn = true;
    await token.save();

    const slot = await Slot.findById(token.slotId);
    if (slot) {
      const booking = slot.bookings.find((b) => b.status === 'reserved' && String(b.userId) === String(req.user._id));
      if (booking) {
        booking.status = 'checked_in';
        booking.checkedInAt = new Date();
        await slot.save();
      }
    }

    res.json({ message: 'Checked in', token });
  } catch (err) {
    res.status(500).json({ message: 'Check-in failed', error: err.message });
  }
};

// PATCH /api/tokens/:tokenId/cancel — user leaves queue / cancels booking
const cancelToken = async (req, res) => {
  try {
    const token = await QueueToken.findById(req.params.tokenId);
    if (!token) return res.status(404).json({ message: 'Token not found' });
    if (String(token.userId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not your token' });
    }
    if (token.status !== 'waiting') {
      return res.status(409).json({ message: 'This token is no longer active' });
    }

    const wasBooked = Boolean(token.scheduledFor);

    token.status = 'cancelled';
    token.resolvedAt = new Date();
    await token.save();

    const slot = await Slot.findById(token.slotId);
    const queue = await Queue.findById(token.queueId);

    if (slot) {
      const booking = slot.bookings.find((b) => String(b.userId) === String(req.user._id));
      if (booking) booking.status = 'cancelled';

      if (wasBooked) {
        // Booked-slot cancellations trigger the merchant-side popup — walk-ins auto-promote silently.
        slot.pendingAction = {
          active: true,
          cancelledUserId: req.user._id,
          cancelledUserName: req.user.name,
          cancelledAt: new Date()
        };
        await slot.save();

        const io = getIO();
        io.to(`venue:${String(slot.venueId)}`).emit('slot-cancelled', {
          slotId: String(slot._id),
          queueId: String(slot.queueId),
          queueName: queue?.name,
          slotTime: slot.slotTime,
          cancelledUserName: req.user.name
        });
      } else {
        await slot.save();
      }
    }

    if (queue) await recomputeQueue(queue._id);

    res.json({ message: wasBooked ? 'Booking cancelled' : 'You left the queue', token });
  } catch (err) {
    res.status(500).json({ message: 'Cancellation failed', error: err.message });
  }
};

// GET /api/tokens/:tokenId — live status for the tracking page (position + ETA)
const getTokenStatus = async (req, res) => {
  try {
    const token = await QueueToken.findById(req.params.tokenId).populate('queueId');
    if (!token) return res.status(404).json({ message: 'Token not found' });
    if (String(token.userId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not your token' });
    }

    const queue = token.queueId;

    const position = await QueueToken.countDocuments({
      queueId: queue._id,
      status: 'waiting',
      tokenNumber: { $lt: token.tokenNumber }
    });

    const avgServiceTime = queue.rollingAvgServiceTime || queue.averageServiceTime;
    const scheduledDelay = token.scheduledFor ? Math.max(0, (token.scheduledFor - Date.now()) / 1000) : 0;
    const estimatedSecondsRemaining = Math.max(position * avgServiceTime, scheduledDelay);

    res.json({
      token,
      queueName: queue.name,
      nowServing: queue.nowServing,
      position,
      estimatedMinutesRemaining: Math.round(estimatedSecondsRemaining / 60)
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch token status', error: err.message });
  }
};

module.exports = { joinNow, getAvailableSlots, bookSlot, checkIn, cancelToken, getTokenStatus };
