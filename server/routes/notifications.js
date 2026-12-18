const router = require('express').Router();
const auth = require('../middleware/auth');
const { listNotifications, markOneRead, markAllRead } = require('../controllers/notificationsController');

router.get('/', auth, listNotifications);
router.patch('/read-all', auth, markAllRead);
router.patch('/:id/read', auth, markOneRead);

module.exports = router;
