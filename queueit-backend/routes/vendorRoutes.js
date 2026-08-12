const express = require('express');
const router = express.Router();
const { protect, requireRole } = require('../middleware/auth');
const {
  registerVenue,
  getMyVenue,
  getMyStaffScope,
  updateMyVenue,
  toggleAdhocPause,
  createQueue,
  getStaff,
  addStaffMember,
  removeStaffMember,
  getQueueTokens,
  serveNext,
  skipCurrent,
  togglePauseQueue,
  addWalkIn,
  getPendingActions,
  getAllPendingActions,
  getShiftCandidates,
  resolvePendingSlot,
  getVendorRecords
} = require('../controllers/vendorController');

router.use(protect, requireRole('vendor', 'staff'));

// Owner-only: full venue management, staff management, records
router.post('/venues', requireRole('vendor'), registerVenue);
router.get('/venues/me', requireRole('vendor'), getMyVenue);
router.patch('/venues/me', requireRole('vendor'), updateMyVenue);
router.patch('/venues/me/pause', requireRole('vendor'), toggleAdhocPause);
router.get('/venues/me/pending-actions', requireRole('vendor'), getAllPendingActions);

router.get('/staff', requireRole('vendor'), getStaff);
router.post('/staff', requireRole('vendor'), addStaffMember);
router.delete('/staff/:userId', requireRole('vendor'), removeStaffMember);

router.get('/records', requireRole('vendor'), getVendorRecords);

router.post('/queues', requireRole('vendor'), createQueue);

// Staff's own scoped view
router.get('/staff/me', requireRole('staff'), getMyStaffScope);

// Queue operations: open to the owner OR a staff member assigned to that specific queue
// (enforced inside the controller via resolveQueueAccess)
router.get('/queues/:queueId/tokens', getQueueTokens);
router.patch('/queues/:queueId/serve', serveNext);
router.patch('/queues/:queueId/skip', skipCurrent);
router.patch('/queues/:queueId/pause', togglePauseQueue);
router.post('/queues/:queueId/walkin', addWalkIn);
router.get('/queues/:queueId/pending-actions', getPendingActions);
router.get('/queues/:queueId/shift-candidates', getShiftCandidates);

router.post('/slots/:slotId/resolve', resolvePendingSlot);

module.exports = router;
