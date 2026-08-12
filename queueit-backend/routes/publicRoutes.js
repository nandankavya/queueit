const express = require('express');
const router = express.Router();
const { listVenues, getVenueDetail } = require('../controllers/publicController');

router.get('/venues', listVenues);
router.get('/venues/:id', getVenueDetail);

module.exports = router;
