'use strict';

const bcrypt = require('bcryptjs');
const { connectTestDB, disconnectTestDB } = require('./helpers/db');
const User = require('../models/User');
const Item = require('../models/Item');
const Log = require('../models/Log');
const { runSeed } = require('../seed');

beforeAll(async () => {
  await connectTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

describe('seed', () => {
  let bystander;

  beforeAll(async () => {
    // Insert a bystander user with one item and one log — seed must never touch these
    bystander = await User.create({ email: 'bystander@example.com', passwordHash: 'password123' });
    await Item.create({
      userId: bystander._id,
      name: 'Bystander item',
      category: 'pantry',
      quantity: { value: 1, unit: 'pcs' },
      expiryDate: new Date(),
    });
    await Log.create({
      userId: bystander._id,
      itemId: new (require('mongoose').Types.ObjectId)(),
      type: 'consumed',
      quantity: { value: 1, unit: 'pcs' },
      snapshot: { name: 'Bystander item', category: 'pantry', unit: 'pcs', pricePerUnit: null, expiryDate: new Date() },
      itemStatusAtLog: 'fresh',
    });

    // First seed run
    await runSeed({ skipConnect: true });
  });

  it('creates exactly 8 items for the demo user', async () => {
    const demo = await User.findOne({ email: 'demo@shelflife.app' });
    const count = await Item.countDocuments({ userId: demo._id });
    expect(count).toBe(8);
  });

  it('creates exactly 8 logs for the demo user', async () => {
    const demo = await User.findOne({ email: 'demo@shelflife.app' });
    const count = await Log.countDocuments({ userId: demo._id });
    expect(count).toBe(8);
  });

  it('computes correct dashboard totals', async () => {
    const demo = await User.findOne({ email: 'demo@shelflife.app' });
    const logs = await Log.find({ userId: demo._id });

    let savedValue = 0, savedCount = 0;
    let rescuedValue = 0, rescuedCount = 0;
    let wastedValue = 0, wastedCount = 0;
    let itemsExcluded = 0;

    for (const log of logs) {
      const { type, itemStatusAtLog, quantity, snapshot } = log;
      const price = snapshot.pricePerUnit;
      const money = price != null ? quantity.value * price : null;

      if (type === 'consumed' && (itemStatusAtLog === 'fresh' || itemStatusAtLog === 'expiring_soon')) {
        savedCount++;
        if (money != null) savedValue += money;
        else itemsExcluded++;
        if (itemStatusAtLog === 'expiring_soon') {
          rescuedCount++;
          if (money != null) rescuedValue += money;
        }
      } else if (type === 'wasted') {
        wastedCount++;
        if (money != null) wastedValue += money;
        else itemsExcluded++;
      }
    }

    const denominator = savedValue + wastedValue;
    const saveRate = denominator > 0 ? savedValue / denominator : null;

    expect(savedValue).toBeCloseTo(3.15, 2);
    expect(savedCount).toBe(4);
    expect(rescuedValue).toBeCloseTo(0.90, 2);
    expect(rescuedCount).toBe(2);
    expect(wastedValue).toBeCloseTo(8.75, 2);
    expect(wastedCount).toBe(3);
    expect(itemsExcluded).toBe(1);
    expect(saveRate).toBeCloseTo(0.2647, 4);
  });

  it('leaves the bystander user\'s data untouched', async () => {
    const itemCount = await Item.countDocuments({ userId: bystander._id });
    const logCount = await Log.countDocuments({ userId: bystander._id });
    expect(itemCount).toBe(1);
    expect(logCount).toBe(1);
  });

  it('is idempotent — re-seeding produces the same 8 items and 8 logs', async () => {
    await runSeed({ skipConnect: true });
    const demo = await User.findOne({ email: 'demo@shelflife.app' });
    const itemCount = await Item.countDocuments({ userId: demo._id });
    const logCount = await Log.countDocuments({ userId: demo._id });
    expect(itemCount).toBe(8);
    expect(logCount).toBe(8);
  });

  it('stores a bcrypt hash for the demo password, not the plaintext', async () => {
    const demo = await User.findOne({ email: 'demo@shelflife.app' });
    expect(demo.passwordHash).not.toBe('demo1234');
    const matches = await bcrypt.compare('demo1234', demo.passwordHash);
    expect(matches).toBe(true);
  });
});
