require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { startCron } = require('./jobs/expiryNotifier');

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  startCron();
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}).catch(err => {
  console.error('Failed to connect to MongoDB', err);
  process.exit(1);
});
