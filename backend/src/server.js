const path = require('path');
const dotenv = require('dotenv');

// Load Neon's root .env.local first, then optional backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`CampusSaathi API running on http://localhost:${PORT}`);
});
