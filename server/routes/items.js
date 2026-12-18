const router = require('express').Router();
const auth = require('../middleware/auth');
const { listItems, createItem, getItem, updateItem, deleteItem } = require('../controllers/itemsController');

router.get('/', auth, listItems);
router.post('/', auth, createItem);
router.get('/:id', auth, getItem);
router.patch('/:id', auth, updateItem);
router.delete('/:id', auth, deleteItem);

module.exports = router;
