'use strict';

require('dotenv').config();

if (process.env.NODE_ENV === 'production') {
  console.error('ERROR: seed.js must not run in production. Aborting.');
  process.exit(1);
}

const mongoose = require('mongoose');
const User = require('./models/User');
const Item = require('./models/Item');
const Log = require('./models/Log');
const Notification = require('./models/Notification');
const { computeStatus } = require('./utils/expiryStatus');

/** Return a Date at UTC midnight offset by `days` from today */
function utcDay(days) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

async function runSeed({ skipConnect = false } = {}) {
  if (!skipConnect) {
    await mongoose.connect(process.env.MONGO_URI);
  }

  // ── Demo account ─────────────────────────────────────────────────────────
  const DEMO_EMAIL = 'demo@shelflife.app';
  const DEMO_PASSWORD = 'demo1234';

  let user = await User.findOne({ email: DEMO_EMAIL });
  if (!user) {
    user = new User({ email: DEMO_EMAIL, passwordHash: DEMO_PASSWORD });
    await user.save(); // pre-save hook hashes the password
  }
  const userId = user._id;

  // Delete only this user's data
  await Item.deleteMany({ userId });
  await Log.deleteMany({ userId });
  await Notification.deleteMany({ userId });

  // ── Items ─────────────────────────────────────────────────────────────────
  // pricePerUnit is $/stored-unit so that qty × price = correct dollar value
  const itemDefs = [
    { name: 'Yoghurt',       category: 'dairy',     quantity: { value: 500, unit: 'g' },    pricePerUnit: 0.006,  expiryDate: utcDay(0)   },
    { name: 'Chicken breast',category: 'meat',      quantity: { value: 600, unit: 'g' },    pricePerUnit: 0.020,  expiryDate: utcDay(-1)  },
    { name: 'Pasta',         category: 'pantry',    quantity: { value: 1,   unit: 'kg' },   pricePerUnit: 2.50,   expiryDate: utcDay(60)  },
    { name: 'Spinach',       category: 'produce',   quantity: { value: 200, unit: 'g' },    pricePerUnit: 0.009,  expiryDate: utcDay(2)   },
    { name: 'Cheddar',       category: 'dairy',     quantity: { value: 400, unit: 'g' },    pricePerUnit: 0.0125, expiryDate: utcDay(20)  },
    { name: 'Sourdough',     category: 'bakery',    quantity: { value: 1,   unit: 'pack' }, pricePerUnit: null,   expiryDate: utcDay(3)   },
    { name: 'Orange juice',  category: 'beverages', quantity: { value: 1,   unit: 'l' },    pricePerUnit: 3.50,   expiryDate: utcDay(7)   },
    { name: 'Frozen peas',   category: 'frozen',    quantity: { value: 500, unit: 'g' },    pricePerUnit: 0.004,  expiryDate: utcDay(180) },
  ];

  const items = await Item.insertMany(itemDefs.map(d => ({ ...d, userId })));

  // Build a name → item map for convenience
  const byName = {};
  for (const it of items) byName[it.name] = it;

  // ── Log definitions ───────────────────────────────────────────────────────
  // Each log's snapshotExpiry is chosen so that
  //   computeStatus(snapshotExpiry, 3, logDate) === intendedStatus
  //
  // Log 1: Pasta T-28, snapshotExpiry T+4  → fresh consumed  $0.50
  // Log 2: Spinach T-2, snapshotExpiry T   → expiring_soon consumed $0.90  (rescued + saved, priced)
  // Log 3: Yoghurt T-15, snapshotExpiry T-13 → expiring_soon wasted $1.50
  // Log 4: Chicken T-1, snapshotExpiry T-3  → expired wasted $6.00
  // Log 5: Chicken T,   snapshotExpiry T-2  → expired consumed (not saved)
  // Log 6: OJ T-5, snapshotExpiry T+7      → fresh consumed $1.75
  // Log 7: Sourdough T-1, snapshotExpiry T+1 → expiring_soon consumed (no price)
  // Log 8: Cheddar T-10, snapshotExpiry T+10 → fresh wasted $1.25

  const logDefs = [
    {
      item: byName['Pasta'],
      logDate: utcDay(-28), snapshotExpiry: utcDay(4),
      type: 'consumed', qtyValue: 0.2,
    },
    {
      item: byName['Spinach'],
      logDate: utcDay(-2), snapshotExpiry: utcDay(0),
      type: 'consumed', qtyValue: 100,
    },
    {
      item: byName['Yoghurt'],
      logDate: utcDay(-15), snapshotExpiry: utcDay(-13),
      type: 'wasted', qtyValue: 250,
    },
    {
      item: byName['Chicken breast'],
      logDate: utcDay(-1), snapshotExpiry: utcDay(-3),
      type: 'wasted', qtyValue: 300,
    },
    {
      item: byName['Chicken breast'],
      logDate: utcDay(0), snapshotExpiry: utcDay(-2),
      type: 'consumed', qtyValue: 200,
    },
    {
      item: byName['Orange juice'],
      logDate: utcDay(-5), snapshotExpiry: utcDay(7),
      type: 'consumed', qtyValue: 0.5,
    },
    {
      item: byName['Sourdough'],
      logDate: utcDay(-1), snapshotExpiry: utcDay(1),
      type: 'consumed', qtyValue: 1,
    },
    {
      item: byName['Cheddar'],
      logDate: utcDay(-10), snapshotExpiry: utcDay(10),
      type: 'wasted', qtyValue: 100,
    },
  ];

  const logDocs = logDefs.map(({ item, logDate, snapshotExpiry, type, qtyValue }) => {
    const unit = item.quantity.unit;
    const pricePerUnit = item.pricePerUnit;
    const itemStatusAtLog = computeStatus(snapshotExpiry, 3, logDate);

    return {
      userId,
      itemId: item._id,
      type,
      quantity: { value: qtyValue, unit },
      snapshot: {
        name: item.name,
        category: item.category,
        unit,
        pricePerUnit,
        expiryDate: snapshotExpiry,
      },
      itemStatusAtLog,
      loggedAt: logDate,
    };
  });

  await Log.insertMany(logDocs);

  // ── Print expected dashboard totals ───────────────────────────────────────
  let savedValue = 0, savedCount = 0;
  let rescuedValue = 0, rescuedCount = 0;
  let wastedValue = 0, wastedCount = 0;
  let itemsExcluded = 0;

  for (const log of logDocs) {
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

  console.log('\n── Seed complete ───────────────────────────────────');
  console.log(`Demo account : ${DEMO_EMAIL} / demo1234`);
  console.log(`Items created: ${items.length}`);
  console.log(`Logs created : ${logDocs.length}`);
  console.log('\nExpected dashboard totals:');
  console.log(`  savedValue    = $${savedValue.toFixed(2)}  (${savedCount} items)`);
  console.log(`  rescuedValue  = $${rescuedValue.toFixed(2)}  (${rescuedCount} items)`);
  console.log(`  wastedValue   = $${wastedValue.toFixed(2)}  (${wastedCount} items)`);
  console.log(`  itemsExcluded = ${itemsExcluded}`);
  console.log(`  saveRate      = ${saveRate != null ? (saveRate * 100).toFixed(2) + '%' : 'N/A'}`);
  console.log('────────────────────────────────────────────────────\n');

  if (!skipConnect) {
    await mongoose.disconnect();
  }
}

// Run directly
if (require.main === module) {
  runSeed().catch(err => { console.error(err); process.exit(1); });
}

module.exports = { runSeed };
