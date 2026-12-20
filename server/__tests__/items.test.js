require('dotenv').config();
const request = require('supertest');
const app = require('../app');
const { connectTestDB, disconnectTestDB } = require('./helpers/db');

let token;
let otherToken;

beforeAll(async () => {
  await connectTestDB();

  // Register primary user
  const r1 = await request(app)
    .post('/api/auth/register')
    .send({ email: 'items@example.com', password: 'password123' });
  token = r1.body.token;

  // Register second user for ownership tests
  const r2 = await request(app)
    .post('/api/auth/register')
    .send({ email: 'other@example.com', password: 'password123' });
  otherToken = r2.body.token;
});

afterAll(async () => {
  await disconnectTestDB();
});

function futureDate(daysFromNow) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function pastDate(daysAgo) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

describe('POST /api/items', () => {
  it('creates an item and returns status', async () => {
    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Milk',
        category: 'dairy',
        quantity: { value: 1, unit: 'l' },
        pricePerUnit: 1.5,
        expiryDate: futureDate(10),
      });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Milk');
    expect(res.body.status).toBe('fresh');
    expect(res.body._id).toBeDefined();
  });

  it('returns 400 for missing required fields', async () => {
    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Milk' });
    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid category', async () => {
    const res = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Widget',
        category: 'gadgets',
        quantity: { value: 1, unit: 'pcs' },
        expiryDate: futureDate(10),
      });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/items', () => {
  let freshId, expiringSoonId, expiredId;

  beforeAll(async () => {
    // expiring soon (today + 1)
    const r1 = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Bread', category: 'bakery', quantity: { value: 2, unit: 'pcs' }, expiryDate: futureDate(1) });
    expiringSoonId = r1.body._id;

    // fresh
    const r2 = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Pasta', category: 'pantry', quantity: { value: 500, unit: 'g' }, expiryDate: futureDate(30) });
    freshId = r2.body._id;

    // expired (past)
    const Item = require('../models/Item');
    const mongoose = require('mongoose');
    // Insert directly to bypass validation on expiryDate in past
    const expiredItem = await Item.create({
      userId: (await require('../models/User').findOne({ email: 'items@example.com' }))._id,
      name: 'OldYogurt',
      category: 'dairy',
      quantity: { value: 100, unit: 'g' },
      expiryDate: new Date(Date.UTC(2020, 0, 1)),
    });
    expiredId = expiredItem._id.toString();
  });

  it('lists all items with computed status', async () => {
    const res = await request(app)
      .get('/api/items')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    const statuses = res.body.map(i => i.status);
    expect(statuses).toContain('fresh');
    expect(statuses).toContain('expiring_soon');
    expect(statuses).toContain('expired');
  });

  it('filters by status=fresh', async () => {
    const res = await request(app)
      .get('/api/items?status=fresh')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(i => i.status === 'fresh')).toBe(true);
  });

  it('filters by status=expiring_soon', async () => {
    const res = await request(app)
      .get('/api/items?status=expiring_soon')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(i => i.status === 'expiring_soon')).toBe(true);
  });

  it('filters by status=expired', async () => {
    const res = await request(app)
      .get('/api/items?status=expired')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(i => i.status === 'expired')).toBe(true);
  });

  it('filters by category', async () => {
    const res = await request(app)
      .get('/api/items?category=pantry')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.every(i => i.category === 'pantry')).toBe(true);
  });
});

describe('GET /api/items/:id', () => {
  let itemId;

  beforeAll(async () => {
    const r = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cheese', category: 'dairy', quantity: { value: 200, unit: 'g' }, expiryDate: futureDate(5) });
    itemId = r.body._id;
  });

  it('returns the item', async () => {
    const res = await request(app)
      .get(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Cheese');
    expect(res.body.status).toBeDefined();
  });

  it('returns 404 for another user\'s item', async () => {
    const res = await request(app)
      .get(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/items/:id', () => {
  let itemId;

  beforeAll(async () => {
    const r = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Butter', category: 'dairy', quantity: { value: 250, unit: 'g' }, expiryDate: futureDate(14) });
    itemId = r.body._id;
  });

  it('updates the item', async () => {
    const res = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Salted Butter', pricePerUnit: 2.5 });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Salted Butter');
    expect(res.body.pricePerUnit).toBe(2.5);
  });

  it('returns 404 for another user trying to update', async () => {
    const res = await request(app)
      .patch(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ name: 'Hacked' });
    expect(res.status).toBe(404);
  });
});

describe('zero-quantity items', () => {
  it('item with quantity 0 is hidden from GET /api/items', async () => {
    const expiryDate = (() => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + 10);
      return d.toISOString().slice(0, 10);
    })();
    const r = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'FinishedItem', category: 'other', quantity: { value: 1, unit: 'pcs' }, expiryDate });
    const id = r.body._id;

    // Log all of it
    await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ itemId: id, type: 'consumed', quantity: { value: 1, unit: 'pcs' } });

    const list = await request(app)
      .get('/api/items')
      .set('Authorization', `Bearer ${token}`);
    expect(list.body.find(i => i._id === id)).toBeUndefined();
  });
});

describe('DELETE /api/items/:id', () => {
  let itemId;

  beforeAll(async () => {
    const r = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'ToDelete', category: 'other', quantity: { value: 1, unit: 'pcs' }, expiryDate: futureDate(10) });
    itemId = r.body._id;
  });

  it('soft deletes the item', async () => {
    const res = await request(app)
      .delete(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it('item is gone from list after deletion', async () => {
    const res = await request(app)
      .get('/api/items')
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.find(i => i._id === itemId)).toBeUndefined();
  });

  it('returns 404 fetching deleted item', async () => {
    const res = await request(app)
      .get(`/api/items/${itemId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });
});
