const dns = require('dns');
const net = require('net');
const { Pool } = require('pg');

// Avoid Node 22 Happy Eyeballs IPv6 timeouts on networks with high latency to cloud Postgres
dns.setDefaultResultOrder('ipv4first');
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false);
}

const isLocalhost =
  !process.env.DATABASE_URL ||
  process.env.DATABASE_URL.includes('localhost') ||
  process.env.DATABASE_URL.includes('127.0.0.1');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Cloud Postgres providers (Neon, Supabase) require SSL
  ssl: isLocalhost ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

module.exports = pool;
