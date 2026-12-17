const Venue = require('../models/Venue');
const Queue = require('../models/Queue');
const QueueToken = require('../models/QueueToken');
const VendorApplication = require('../models/VendorApplication');
const User = require('../models/User');
const notify = require('../services/notificationService');

// ---------- Approvals ----------

const getPendingVendors = async (req, res) => {
  try {
    const venues = await Venue.find({ approvalStatus: 'pending' }).populate('ownerId', 'name email phone');
    res.json({ venues });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch pending vendors', error: err.message });
  }
};

const approveVendor = async (req, res) => {
  try {
    const venue = await Venue.findById(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found' });

    venue.approvalStatus = 'approved';
    await venue.save();

    await VendorApplication.findOneAndUpdate(
      { venueId: venue._id, status: 'pending' },
      { status: 'approved', reviewedBy: req.user._id, reviewedAt: new Date() },
      { sort: { submittedAt: -1 } }
    );

    notify.vendorApproved(venue, (await User.findById(venue.ownerId))?.email);

    res.json({ message: 'Vendor approved', venue });
  } catch (err) {
    res.status(500).json({ message: 'Approval failed', error: err.message });
  }
};

const rejectVendor = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason) return res.status(400).json({ message: 'A rejection reason is required' });

    const venue = await Venue.findById(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found' });

    venue.approvalStatus = 'rejected';
    await venue.save();

    await VendorApplication.findOneAndUpdate(
      { venueId: venue._id, status: 'pending' },
      { status: 'rejected', reviewedBy: req.user._id, reviewedAt: new Date(), rejectionReason: reason },
      { sort: { submittedAt: -1 } }
    );

    notify.vendorRejected(venue, reason, (await User.findById(venue.ownerId))?.email);

    res.json({ message: 'Vendor rejected', venue });
  } catch (err) {
    res.status(500).json({ message: 'Rejection failed', error: err.message });
  }
};

// ---------- Live oversight ----------

const toggleSuspendVenue = async (req, res) => {
  try {
    const venue = await Venue.findById(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found' });

    venue.suspended = !venue.suspended;
    venue.suspendReason = venue.suspended ? (req.body.reason || 'Suspended by admin') : null;
    await venue.save();

    res.json({ message: venue.suspended ? 'Venue suspended' : 'Venue reactivated', venue });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update suspension status', error: err.message });
  }
};

// GET /api/admin/venues — every venue on the platform, for the picker + live oversight table
const getAllVenues = async (req, res) => {
  try {
    const venues = await Venue.find().populate('ownerId', 'name phone email').populate('queues').sort({ createdAt: -1 });

    const withCounts = await Promise.all(
      venues.map(async (v) => {
        const queueIds = v.queues.map((q) => q._id);
        const waitingCount = await QueueToken.countDocuments({ queueId: { $in: queueIds }, status: 'waiting' });
        return { ...v.toObject(), waitingCount };
      })
    );

    res.json({ venues: withCounts });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch venues', error: err.message });
  }
};

// ---------- Records: two sub-sections ----------

// A) Approval History — admin's own approve/reject decisions
const getApprovalHistory = async (req, res) => {
  try {
    const { status, dateFrom, dateTo, businessName, reviewedBy } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (reviewedBy) filter.reviewedBy = reviewedBy;
    if (dateFrom || dateTo) {
      filter.submittedAt = {};
      if (dateFrom) filter.submittedAt.$gte = new Date(dateFrom);
      if (dateTo) filter.submittedAt.$lte = new Date(`${dateTo}T23:59:59`);
    }

    let applications = await VendorApplication.find(filter)
      .sort({ submittedAt: -1 })
      .limit(500)
      .populate('venueId', 'name category')
      .populate('reviewedBy', 'name');

    if (businessName) {
      const s = businessName.toLowerCase();
      applications = applications.filter((a) => a.venueId?.name?.toLowerCase().includes(s));
    }

    res.json({ applications });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch approval history', error: err.message });
  }
};

// B) Vendor Activity Records — a chosen venue's actual queue activity, same shape as
// the merchant's own Records tab. Pulls from QueueTokens, no separate storage.
const getVenueActivityRecords = async (req, res) => {
  try {
    const venue = await Venue.findById(req.params.venueId).populate('queues');
    if (!venue) return res.status(404).json({ message: 'Venue not found' });

    const queueIds = venue.queues.map((q) => q._id);
    const { status, bookingType, dateFrom, dateTo, search } = req.query;

    const filter = { queueId: { $in: queueIds } };
    if (status) filter.status = status;
    if (bookingType === 'walk_in') filter.scheduledFor = null;
    if (bookingType === 'booked') filter.scheduledFor = { $ne: null };
    if (dateFrom || dateTo) {
      filter.joinedAt = {};
      if (dateFrom) filter.joinedAt.$gte = new Date(dateFrom);
      if (dateTo) filter.joinedAt.$lte = new Date(`${dateTo}T23:59:59`);
    }

    let records = await QueueToken.find(filter).sort({ joinedAt: -1 }).limit(500)
      .populate('userId', 'name phone').populate('queueId', 'name');

    if (search) {
      const s = search.toLowerCase();
      records = records.filter((r) => r.userId?.name?.toLowerCase().includes(s) || r.userId?.phone?.includes(s));
    }

    res.json({ venue: { _id: venue._id, name: venue.name }, records, queues: venue.queues.map((q) => ({ _id: q._id, name: q.name })) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch vendor activity', error: err.message });
  }
};

// ---------- Analytics ----------

const buildAnalytics = async ({ venueId, dateFrom, dateTo }) => {
  let queueIds = null;
  if (venueId) {
    const venue = await Venue.findById(venueId).populate('queues');
    if (!venue) return null;
    queueIds = venue.queues.map((q) => q._id);
  }

  const filter = {};
  if (queueIds) filter.queueId = { $in: queueIds };
  if (dateFrom || dateTo) {
    filter.joinedAt = {};
    if (dateFrom) filter.joinedAt.$gte = new Date(dateFrom);
    if (dateTo) filter.joinedAt.$lte = new Date(`${dateTo}T23:59:59`);
  }

  const tokens = await QueueToken.find(filter).populate('queueId', 'name venueId');

  const servedByDate = {};
  const hourCounts = Array(24).fill(0);
  let estimatedTotal = 0, actualTotal = 0, comparableCount = 0;

  for (const t of tokens) {
    if (t.status === 'served' || t.status === 'skipped') {
      const dateKey = new Date(t.joinedAt).toISOString().split('T')[0];
      servedByDate[dateKey] = servedByDate[dateKey] || { served: 0, skipped: 0 };
      servedByDate[dateKey][t.status === 'served' ? 'served' : 'skipped'] += 1;
      hourCounts[new Date(t.joinedAt).getHours()] += 1;
    }
    if (t.estimatedWaitMinutesAtJoin != null && t.actualWaitMinutes != null) {
      estimatedTotal += t.estimatedWaitMinutesAtJoin;
      actualTotal += t.actualWaitMinutes;
      comparableCount += 1;
    }
  }

  const daily = Object.entries(servedByDate).map(([date, counts]) => ({ date, ...counts })).sort((a, b) => a.date.localeCompare(b.date));
  const peakHour = hourCounts.indexOf(Math.max(...hourCounts));

  return {
    totalTokens: tokens.length,
    totalServed: tokens.filter((t) => t.status === 'served').length,
    totalSkipped: tokens.filter((t) => t.status === 'skipped').length,
    totalCancelled: tokens.filter((t) => t.status === 'cancelled').length,
    daily,
    peakHour: hourCounts.some((c) => c > 0) ? peakHour : null,
    hourCounts,
    avgEstimatedMinutes: comparableCount ? Math.round(estimatedTotal / comparableCount) : null,
    avgActualMinutes: comparableCount ? Math.round(actualTotal / comparableCount) : null,
    comparableCount
  };
};

const getAnalytics = async (req, res) => {
  try {
    const { venueId, dateFrom, dateTo } = req.query;
    const data = await buildAnalytics({ venueId, dateFrom, dateTo });
    if (data === null) return res.status(404).json({ message: 'Venue not found' });
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: 'Failed to compute analytics', error: err.message });
  }
};

const getAnalyticsCsv = async (req, res) => {
  try {
    const { venueId, dateFrom, dateTo } = req.query;

    let queueIds = null;
    if (venueId) {
      const venue = await Venue.findById(venueId).populate('queues');
      if (!venue) return res.status(404).json({ message: 'Venue not found' });
      queueIds = venue.queues.map((q) => q._id);
    }

    const filter = {};
    if (queueIds) filter.queueId = { $in: queueIds };
    if (dateFrom || dateTo) {
      filter.joinedAt = {};
      if (dateFrom) filter.joinedAt.$gte = new Date(dateFrom);
      if (dateTo) filter.joinedAt.$lte = new Date(`${dateTo}T23:59:59`);
    }

    const tokens = await QueueToken.find(filter).populate('userId', 'name phone').populate('queueId', 'name').sort({ joinedAt: -1 }).limit(5000);

    const header = 'Token,Queue,Customer,Phone,Status,Type,Joined At,Resolved At,Estimated Wait (min),Actual Wait (min)\n';
    const rows = tokens.map((t) => [
      t.tokenNumber,
      t.queueId?.name || '',
      t.userId?.name || '',
      t.userId?.phone || '',
      t.status,
      t.scheduledFor ? 'Booked' : 'Walk-in',
      new Date(t.joinedAt).toISOString(),
      t.resolvedAt ? new Date(t.resolvedAt).toISOString() : '',
      t.estimatedWaitMinutesAtJoin ?? '',
      t.actualWaitMinutes ?? ''
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="queueit-records.csv"');
    res.send(header + rows);
  } catch (err) {
    res.status(500).json({ message: 'Failed to export CSV', error: err.message });
  }
};

// ---------- Notification feed (demo visibility into the mock transport) ----------

const getNotificationFeed = async (req, res) => {
  res.json({ notifications: notify.getRecent(50), provider: notify.provider, testMode: notify.testMode, liveSendingEnabled: notify.isLiveSendingEnabled() });
};

let nextTestAt = 0;
const testEmail = async (req, res) => {
  if (!notify.isLiveSendingEnabled()) return res.status(409).json({ message: 'Email is disabled.' });
  const to = notify.testMode ? req.body?.email : req.user.email;
  if (typeof to !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) {
    return res.status(400).json({message: 'Enter the Resend account email.'});
  }
  if (Date.now() < nextTestAt) return res.status(429).json({message:'Wait one minute before testing again.'});
  nextTestAt = Date.now() + 60000;
  const result = await notify.testEmail(to);
  if (!result.delivered) return res.status(502).json({message: 'Test submission failed. Check your sender settings and recipient.'});
  res.json({message:'Accepted by ' + notify.provider + '. Check your inbox.'});
};

module.exports = {
  testEmail,
  getPendingVendors, approveVendor, rejectVendor, toggleSuspendVenue, getAllVenues,
  getApprovalHistory, getVenueActivityRecords, getAnalytics, getAnalyticsCsv, getNotificationFeed
};
