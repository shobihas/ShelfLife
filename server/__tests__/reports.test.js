require('dotenv').config();
const request = require('supertest');
const app = require('../app');
const { connectTestDB, disconnectTestDB } = require('./helpers/db');
const Log = require('../models/Log');
const User = require('../models/User');
const Item = require('../models/Item');

let token;
let userId;

beforeAll(async () => {
  await connectTestDB();

  const r = await request(app)
    .post('/api/auth/register')
    .send({ email: 'reports@example.com', password: 'password123' });
  token = r.body.token;
  userId = r.body.userId;
});

afterAll(async () => {
  await disconnectTestDB();
});

/** Directly insert a log doc with given fields (bypasses HTTP route) */
async function insertLog(overrides) {
  const user = await User.findById(userId);
  const defaults = {
    userId: user._id,
    itemId: new (require('mongoose').Types.ObjectId)(),
    type: 'wasted',
    quantity: { value: 100, unit: 'g' },
    snapshot: {
      name: 'TestItem',
      category: 'pantry',
      unit: 'g',
      pricePerUnit: 2.0,
      expiryDate: new Date(),
    },
    itemStatusAtLog: 'fresh',
    loggedAt: new Date(),
  };
  return Log.create({ ...defaults, ...overrides });
}

describe('GET /api/reports/waste', () => {
  beforeEach(async () => {
    await Log.deleteMany({});
  });

  it('groups wasted logs by category+unit and computes wastedValue', async () => {
    // 100g pantry @ 2.00/g = 200
    await insertLog({ quantity: { value: 100, unit: 'g' }, snapshot: { name: 'Oats', category: 'pantry', unit: 'g', pricePerUnit: 2.0, expiryDate: new Date() } });
    // 50g pantry @ 2.00/g = 100
    await insertLog({ quantity: { value: 50, unit: 'g' }, snapshot: { name: 'Rice', category: 'pantry', unit: 'g', pricePerUnit: 2.0, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/reports/waste')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.rows.length).toBe(1);
    expect(res.body.rows[0].category).toBe('pantry');
    expect(res.body.rows[0].unit).toBe('g');
    expect(res.body.rows[0].wastedCount).toBe(2);
    expect(res.body.rows[0].wastedValue).toBeCloseTo(300);
    expect(res.body.itemsExcluded).toBe(0);
  });

  it('keeps different units in separate rows (unit segregation)', async () => {
    // 100g pantry
    await insertLog({ quantity: { value: 100, unit: 'g' }, snapshot: { name: 'Oats', category: 'pantry', unit: 'g', pricePerUnit: 1.0, expiryDate: new Date() } });
    // 1kg pantry — must NOT be summed with grams
    await insertLog({ quantity: { value: 1, unit: 'kg' }, snapshot: { name: 'Rice', category: 'pantry', unit: 'kg', pricePerUnit: 3.0, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/reports/waste')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.rows.length).toBe(2);
    const units = res.body.rows.map(r => r.unit).sort();
    expect(units).toEqual(['g', 'kg']);
  });

  it('counts unpriced logs as itemsExcluded and sets wastedValue to null for unpriced rows', async () => {
    // Unpriced log
    await insertLog({ quantity: { value: 100, unit: 'g' }, snapshot: { name: 'Mystery', category: 'other', unit: 'g', pricePerUnit: null, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/reports/waste')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.itemsExcluded).toBe(1);
    const otherRow = res.body.rows.find(r => r.category === 'other');
    expect(otherRow.wastedValue).toBeNull();
  });

  it('filters by category', async () => {
    await insertLog({ snapshot: { name: 'Milk', category: 'dairy', unit: 'g', pricePerUnit: 1.0, expiryDate: new Date() } });
    await insertLog({ snapshot: { name: 'Oats', category: 'pantry', unit: 'g', pricePerUnit: 1.0, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/reports/waste?category=dairy')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.rows.every(r => r.category === 'dairy')).toBe(true);
  });

  it('only counts type=wasted (not consumed) logs', async () => {
    await insertLog({ type: 'consumed', snapshot: { name: 'Oats', category: 'pantry', unit: 'g', pricePerUnit: 1.0, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/reports/waste')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.rows.length).toBe(0);
  });
});

describe('GET /api/dashboard', () => {
  beforeEach(async () => {
    await Log.deleteMany({});
  });

  it('returns zeroed totals when no logs exist', async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.saveRate).toBeNull();
    expect(res.body.savedValue).toBe(0);
    expect(res.body.wastedValue).toBe(0);
  });

  it('saveRate is null when denominator is zero', async () => {
    // Only unpriced logs — no money values accumulate
    await insertLog({
      type: 'consumed',
      itemStatusAtLog: 'fresh',
      snapshot: { name: 'Free', category: 'other', unit: 'pcs', pricePerUnit: null, expiryDate: new Date() },
    });
    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.saveRate).toBeNull();
  });

  it('computes saveRate correctly', async () => {
    // saved: 100g @ 2 = 200
    await insertLog({ type: 'consumed', itemStatusAtLog: 'fresh', quantity: { value: 100, unit: 'g' }, snapshot: { name: 'A', category: 'pantry', unit: 'g', pricePerUnit: 2.0, expiryDate: new Date() } });
    // wasted: 100g @ 2 = 200
    await insertLog({ type: 'wasted', itemStatusAtLog: 'fresh', quantity: { value: 100, unit: 'g' }, snapshot: { name: 'B', category: 'pantry', unit: 'g', pricePerUnit: 2.0, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.savedValue).toBeCloseTo(200);
    expect(res.body.wastedValue).toBeCloseTo(200);
    expect(res.body.saveRate).toBeCloseTo(0.5);
  });

  it('rescued is a subset of saved', async () => {
    // expiring_soon consumed = rescued + saved
    await insertLog({ type: 'consumed', itemStatusAtLog: 'expiring_soon', quantity: { value: 50, unit: 'g' }, snapshot: { name: 'C', category: 'pantry', unit: 'g', pricePerUnit: 1.0, expiryDate: new Date() } });
    // fresh consumed = saved but not rescued
    await insertLog({ type: 'consumed', itemStatusAtLog: 'fresh', quantity: { value: 50, unit: 'g' }, snapshot: { name: 'D', category: 'pantry', unit: 'g', pricePerUnit: 1.0, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.savedCount).toBe(2);
    expect(res.body.rescuedCount).toBe(1);
    expect(res.body.rescuedValue).toBeCloseTo(50);
  });

  it('consumed-after-expiry is not counted as saved', async () => {
    await insertLog({ type: 'consumed', itemStatusAtLog: 'expired', quantity: { value: 100, unit: 'g' }, snapshot: { name: 'E', category: 'pantry', unit: 'g', pricePerUnit: 2.0, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.savedValue).toBe(0);
    expect(res.body.savedCount).toBe(0);
  });

  it('itemsExcluded counts logs without pricePerUnit', async () => {
    await insertLog({ type: 'consumed', itemStatusAtLog: 'fresh', snapshot: { name: 'Free', category: 'other', unit: 'pcs', pricePerUnit: null, expiryDate: new Date() } });
    await insertLog({ type: 'wasted', snapshot: { name: 'Free2', category: 'other', unit: 'pcs', pricePerUnit: null, expiryDate: new Date() } });

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.itemsExcluded).toBe(2);
  });

  it('filters by date range', async () => {
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    await insertLog({ loggedAt: yesterday, type: 'consumed', itemStatusAtLog: 'fresh', quantity: { value: 100, unit: 'g' }, snapshot: { name: 'Old', category: 'pantry', unit: 'g', pricePerUnit: 1.0, expiryDate: new Date() } });

    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const tomorrowStr = tomorrow.toISOString().slice(0, 10);
    const twoDaysAgo = new Date();
    twoDaysAgo.setUTCDate(twoDaysAgo.getUTCDate() - 2);
    const twoDaysAgoStr = twoDaysAgo.toISOString().slice(0, 10);

    const res = await request(app)
      .get(`/api/dashboard?startDate=${twoDaysAgoStr}&endDate=${tomorrowStr}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.savedCount).toBeGreaterThan(0);
  });
});
