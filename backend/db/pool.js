const { Pool } = require('pg');

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://carboncoin:dev_change_me@localhost:5432/carboncoin';

const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

module.exports = pool;
