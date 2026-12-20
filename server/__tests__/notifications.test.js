require('dotenv').config();
const request = require('supertest');
const app = require('../app');
const { connectTestDB, disconnectTestDB } = require('./helpers/db');
const { runNotifierJob } = require('../jobs/expiryNotifier');
const Item = require('../models/Item');
const Notification = require('../models/Notification');
const User = require('../models/User');

let token;
let userId;

beforeAll(async () => {
  await connectTestDB();

  const r = await request(app)
    .post('/api/auth/register')
    .send({ email: 'notifs@example.com', password: 'password123' });
  token = r.body.token;
  userId = r.body.userId;
});

afterAll(async () => {
  await disconnectTestDB();
});

async function createItemWithExpiry(daysFromNow, name = 'TestItem') {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  const expiryDate = new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
  const user = await User.findById(userId);
  return Item.create({
    userId: user._id,
    name,
    category: 'pantry',
    quantity: { value: 100, unit: 'g' },
    expiryDate,
  });
}

describe('runNotifierJob', () => {
  beforeEach(async () => {
    await Notification.deleteMany({});
    await Item.deleteMany({});
  });

  it('creates notifications for expiring_soon and expired items', async () => {
    await createItemWithExpiry(1, 'ExpiringSoon');   // within default 3-day window
    await createItemWithExpiry(-1, 'AlreadyExpired');
    await createItemWithExpiry(30, 'FreshItem');     // should NOT get a notification

    await runNotifierJob();

    const notifs = await Notification.find({ userId });
    expect(notifs.length).toBe(2);
    const types = notifs.map(n => n.type).sort();
    expect(types).toEqual(['expired', 'expiring_soon']);
  });

  it('is idempotent — running the job twice creates no duplicates', async () => {
    await createItemWithExpiry(1, 'ExpiringItem');

    await runNotifierJob();
    await runNotifierJob();

    const notifs = await Notification.find({ userId });
    expect(notifs.length).toBe(1);
  });

  it('skips deleted items', async () => {
    const item = await createItemWithExpiry(1, 'DeletedItem');
    await Item.findByIdAndUpdate(item._id, { isDeleted: true });

    await runNotifierJob();

    const notifs = await Notification.find({ userId });
    expect(notifs.length).toBe(0);
  });

  it('fresh items do not get notifications', async () => {
    await createItemWithExpiry(30, 'FreshItem');

    await runNotifierJob();

    const notifs = await Notification.find({ userId });
    expect(notifs.length).toBe(0);
  });

  it('zero-quantity items do not get notifications', async () => {
    const item = await createItemWithExpiry(1, 'FinishedItem');
    await Item.findByIdAndUpdate(item._id, { 'quantity.value': 0 });

    await runNotifierJob();

    const notifs = await Notification.find({ userId });
    expect(notifs.length).toBe(0);
  });
});

describe('GET /api/notifications', () => {
  beforeAll(async () => {
    await Notification.deleteMany({});
    await Item.deleteMany({});
    await createItemWithExpiry(1, 'BellItem');
    await createItemWithExpiry(-2, 'ExpiredItem');
    await runNotifierJob();
  });

  it('returns notifications for the user, newest first', async () => {
    const res = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
  });

  it('filters by read=false', async () => {
    const res = await request(app)
      .get('/api/notifications?read=false')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(n => n.read === false)).toBe(true);
  });
});

describe('PATCH /api/notifications/:id/read', () => {
  let notifId;

  beforeAll(async () => {
    await Notification.deleteMany({});
    await Item.deleteMany({});
    await createItemWithExpiry(1, 'ReadItem');
    await runNotifierJob();
    const notifs = await Notification.find({ userId });
    notifId = notifs[0]._id.toString();
  });

  it('marks a notification as read', async () => {
    const res = await request(app)
      .patch(`/api/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.read).toBe(true);
  });

  it('returns 404 for unknown id', async () => {
    const fake = '64a1b2c3d4e5f6a7b8c9d0e1';
    const res = await request(app)
      .patch(`/api/notifications/${fake}/read`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/notifications/read-all', () => {
  beforeAll(async () => {
    await Notification.deleteMany({});
    await Item.deleteMany({});
    await createItemWithExpiry(1, 'ReadAll1');
    await createItemWithExpiry(-1, 'ReadAll2');
    await runNotifierJob();
  });

  it('marks all notifications as read', async () => {
    const res = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.updated).toBe(2);

    const check = await request(app)
      .get('/api/notifications?read=false')
      .set('Authorization', `Bearer ${token}`);
    expect(check.body.length).toBe(0);
  });
});
