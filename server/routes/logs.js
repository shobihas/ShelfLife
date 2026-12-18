const router = require('express').Router();
const auth = require('../middleware/auth');
const { createLog, listLogs } = require('../controllers/logsController');

router.post('/', auth, createLog);
router.get('/', auth, listLogs);

module.exports = router;
