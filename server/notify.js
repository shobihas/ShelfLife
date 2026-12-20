'use strict';

// Runs the daily expiry notification job once, without waiting for the cron schedule.
require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { runNotifierJob } = require('./jobs/expiryNotifier');

async function main() {
  try {
    await connectDB();
    const { processed, date } = await runNotifierJob();
    console.log(`Checked ${date}: ${processed} item(s) expiring soon or expired.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('Failed to run the notification job:', err.message);
  process.exitCode = 1;
});
