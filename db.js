const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

// కనెక్షన్ చెక్ చేయడం కోసం
pool.connect((err, client, release) => {
  if (err) {
    return console.error('డేటాబేస్ కనెక్ట్ చేయడంలో ఎర్రర్ వచ్చింది:', err.stack);
  }
  console.log('PostgreSQL Database కి సక్సెస్‌ఫుల్‌గా కనెక్ట్ అయింది! 🎉');
  release();
});

module.exports = pool;