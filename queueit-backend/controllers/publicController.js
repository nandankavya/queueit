const Venue = require('../models/Venue');
const Queue = require('../models/Queue');
const QueueToken = require('../models/QueueToken');
const { getVenueOpenWindowForDate } = require('../services/slotService');

// Is this venue mid-way through one of its own recurring daily breaks right now
// (e.g. lunch)? Distinct from the ad-hoc pausedToday flag — this one is scheduled
// and shows a label + return estimate instead of a generic "closed" state.
const scheduledBreakNow = (venue) => {
  const now = new Date();
  const window = getVenueOpenWindowForDate(venue, now);
  if (!window) return null;
  const active = window.breaks.find((b) => now >= b.start && now < b.end);
  return active ? { label: active.label, returnEstimate: active.end } : null;
};

// GET /api/venues — browse approved, non-suspended venues (home screen)
const listVenues = async (req, res) => {
  try {
    const venues = await Venue.find({ approvalStatus: 'approved', suspended: false })
      .select('name category address logoUrl weeklyHours pausedToday pauseLabel pauseReturnEstimate location');

    const withBreakState = venues.map((v) => {
      const obj = v.toObject();
      obj.scheduledBreak = scheduledBreakNow(v);
      return obj;
    });

    res.json({ venues: withBreakState });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch venues', error: err.message });
  }
};

// GET /api/venues/:id — venue detail + its queues, each with live waiting count
const getVenueDetail = async (req, res) => {
  try {
    const venue = await Venue.findOne({
      _id: req.params.id,
      approvalStatus: 'approved',
      suspended: false
    });
    if (!venue) return res.status(404).json({ message: 'Venue not found' });

    const queues = await Queue.find({ venueId: venue._id });

    const queuesWithCounts = await Promise.all(
      queues.map(async (q) => {
        const waitingCount = await QueueToken.countDocuments({ queueId: q._id, status: 'waiting' });
        return {
          _id: q._id,
          name: q.name,
          isActive: q.isActive,
          nowServing: q.nowServing,
          waitingCount,
          averageServiceTime: q.rollingAvgServiceTime || q.averageServiceTime
        };
      })
    );

    res.json({ venue, queues: queuesWithCounts, scheduledBreak: scheduledBreakNow(venue) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch venue', error: err.message });
  }
};

module.exports = { listVenues, getVenueDetail };
