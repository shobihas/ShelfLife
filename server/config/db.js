const mongoose = require('mongoose');

async function connectDB(uri) {
  const conn = await mongoose.connect(uri || process.env.MONGO_URI);
  console.log(`MongoDB connected: ${conn.connection.host}`);
}

module.exports = connectDB;
