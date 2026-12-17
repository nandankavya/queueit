const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/auth');
const {
  getPendingVendors,
  approveVendor,
  rejectVendor,
  toggleSuspendVenue,
  getAllVenues,
  getApprovalHistory,
  getVenueActivityRecords,
  getAnalytics,
  getAnalyticsCsv,
  testEmail, getNotificationFeed
} = require('../controllers/adminController');

router.use(protect, requireRole('admin'));

router.get('/vendors/pending', getPendingVendors);
router.patch('/vendors/:id/approve', approveVendor);
router.patch('/vendors/:id/reject', rejectVendor);

router.get('/venues', getAllVenues);
router.patch('/venues/:id/suspend', toggleSuspendVenue);

router.get('/records/approvals', getApprovalHistory);
router.get('/records/venue/:venueId', getVenueActivityRecords);

router.get('/analytics', getAnalytics);
router.get('/analytics/csv', getAnalyticsCsv);

router.post('/notifications/test', testEmail);
router.get('/notifications', getNotificationFeed);

module.exports = router;
