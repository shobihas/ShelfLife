const router = require('express').Router();
const auth = require('../middleware/auth');
const { getWasteReport } = require('../controllers/reportsController');

router.get('/waste', auth, getWasteReport);

module.exports = router;
