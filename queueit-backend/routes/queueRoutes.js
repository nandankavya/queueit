const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  joinNow,
  getAvailableSlots,
  bookSlot,
  checkIn,
  cancelToken,
  getTokenStatus
} = require('../controllers/queueController');

// Browsing available slots doesn't require login, but joining/booking does
router.get('/queues/:id/slots', getAvailableSlots);

router.post('/queues/:id/join', protect, joinNow);
router.post('/slots/:slotId/book', protect, bookSlot);
router.get('/tokens/:tokenId', protect, getTokenStatus);
router.patch('/tokens/:tokenId/checkin', protect, checkIn);
router.patch('/tokens/:tokenId/cancel', protect, cancelToken);

module.exports = router;
