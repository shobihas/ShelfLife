require('dotenv').config();
const request = require('supertest');
const app = require('../app');
const { connectTestDB, disconnectTestDB } = require('./helpers/db');

let token;
let itemId;
const INITIAL_QTY = 500;

beforeAll(async () => {
  await connectTestDB();

  const r = await request(app)
    .post('/api/auth/register')
    .send({ email: 'logs@example.com', password: 'password123' });
  token = r.body.token;

  // Create a fresh item with known quantity
  const item = await request(app)
    .post('/api/items')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: 'Oats',
      category: 'pantry',
      quantity: { value: INITIAL_QTY, unit: 'g' },
      pricePerUnit: 0.01,
      expiryDate: (() => {
        const d = new Date();
        d.setUTCDate(d.getUTCDate() + 60);
        return d.toISOString().slice(0, 10);
      })(),
    });
  itemId = item.body._id;
});

afterAll(async () => {
  await disconnectTestDB();
});

describe('POST /api/logs', () => {
  it('logs consumption and decrements quantity', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, type: 'consumed', quantity: { value: 100, unit: 'g' } });

    expect(res.status).toBe(201);
    expect(res.body.type).toBe('consumed');
    expect(res.body.quantity.value).toBe(100);
    expect(res.body.itemStatusAtLog).toBe('fresh');

    // Remaining should be 400
    const item = await request(app)
      .get(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(item.body.quantity.value).toBe(400);
  });

  it('snapshot preserves item name, category, unit, price, expiryDate', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, type: 'wasted', quantity: { value: 50, unit: 'g' } });

    expect(res.status).toBe(201);
    expect(res.body.snapshot.name).toBe('Oats');
    expect(res.body.snapshot.category).toBe('pantry');
    expect(res.body.snapshot.unit).toBe('g');
    expect(res.body.snapshot.pricePerUnit).toBe(0.01);
    expect(res.body.snapshot.expiryDate).toBeDefined();
  });

  it('returns 400 for unit mismatch', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, type: 'consumed', quantity: { value: 1, unit: 'kg' } });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/unit mismatch/i);
  });

  it('returns 409 when quantity exceeds remaining', async () => {
    // Current remaining: 350g. Try to log 1000g.
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, type: 'consumed', quantity: { value: 1000, unit: 'g' } });
    expect(res.status).toBe(409);
  });

  it('rejects quantity.value below 0.001 with 400', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, type: 'consumed', quantity: { value: 0.0001, unit: 'g' } });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/0\.001/);
  });

  it('rejects non-numeric quantity.value with 400', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, type: 'consumed', quantity: { value: 'abc', unit: 'g' } });
    expect(res.status).toBe(400);
  });

  it('three sequential 0.1 kg logs from 0.3 kg all succeed; fourth returns 409', async () => {
    const expiryDate = (() => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + 30);
      return d.toISOString().slice(0, 10);
    })();
    const itemRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'FloatItem', category: 'pantry', quantity: { value: 0.3, unit: 'kg' }, expiryDate });
    const floatId = itemRes.body._id;

    const r1 = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: floatId, type: 'consumed', quantity: { value: 0.1, unit: 'kg' } });
    expect(r1.status).toBe(201);
    const after1 = await request(app).get(`/api/items/${floatId}`).set('Authorization', `Bearer ${token}`);
    expect(after1.body.quantity.value).toBeCloseTo(0.2, 9);

    const r2 = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: floatId, type: 'consumed', quantity: { value: 0.1, unit: 'kg' } });
    expect(r2.status).toBe(201);
    const after2 = await request(app).get(`/api/items/${floatId}`).set('Authorization', `Bearer ${token}`);
    expect(after2.body.quantity.value).toBeCloseTo(0.1, 9);

    const r3 = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: floatId, type: 'consumed', quantity: { value: 0.1, unit: 'kg' } });
    expect(r3.status).toBe(201);
    const after3 = await request(app).get(`/api/items/${floatId}`).set('Authorization', `Bearer ${token}`);
    expect(after3.body.quantity.value).toBe(0);

    const r4 = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: floatId, type: 'consumed', quantity: { value: 0.1, unit: 'kg' } });
    expect(r4.status).toBe(409);
  });

  it('concurrent overdraft: only one of two racing logs succeeds', async () => {
    // Create a fresh item with exactly 100g
    const itemRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'RaceItem',
        category: 'pantry',
        quantity: { value: 100, unit: 'g' },
        expiryDate: (() => {
          const d = new Date();
          d.setUTCDate(d.getUTCDate() + 10);
          return d.toISOString().slice(0, 10);
        })(),
      });
    const raceItemId = itemRes.body._id;

    // Fire two simultaneous 100g logs — together they exceed the 100g supply
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/logs')
        .set('Authorization', `Bearer ${token}`)
        .send({ itemId: raceItemId, type: 'consumed', quantity: { value: 100, unit: 'g' } }),
      request(app)
        .post('/api/logs')
        .set('Authorization', `Bearer ${token}`)
        .send({ itemId: raceItemId, type: 'consumed', quantity: { value: 100, unit: 'g' } }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('returns 400 for missing fields', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId, type: 'consumed' }); // missing quantity
    expect(res.status).toBe(400);
  });
});

describe('GET /api/logs', () => {
  it('returns logs for the user', async () => {
    const res = await request(app)
      .get('/api/logs')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('filters by type=wasted', async () => {
    const res = await request(app)
      .get('/api/logs?type=wasted')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(l => l.type === 'wasted')).toBe(true);
  });

  it('filters by category', async () => {
    const res = await request(app)
      .get('/api/logs?category=pantry')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(l => l.snapshot.category === 'pantry')).toBe(true);
  });
});
