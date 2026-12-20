const os = require('os');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;

async function connectTestDB() {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  // The MongoDB driver loads `os` with a dynamic import(), which Jest does not
  // support by default, so connecting would hang. Passing it in avoids the import.
  await mongoose.connect(uri, { runtimeAdapters: { os } });
}

async function disconnectTestDB() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

module.exports = { connectTestDB, disconnectTestDB };
