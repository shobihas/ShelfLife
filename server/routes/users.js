const router = require('express').Router();
const auth = require('../middleware/auth');
const { getMe, updateMe } = require('../controllers/usersController');

router.get('/me', auth, getMe);
router.patch('/me', auth, updateMe);

module.exports = router;
