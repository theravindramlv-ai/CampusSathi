const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

// Load Neon's root .env.local first, then optional backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function main() {
  // Prefer direct/unpooled connection for schema DDL on Neon
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Check .env.local or backend/.env.');
  }

  const isLocalhost =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  const client = new Client({
    connectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
  });

  const schemaSql = fs.readFileSync(
    path.resolve(__dirname, '../../../docs/SCHEMA.sql'),
    'utf8'
  );
  const seedSql = fs.readFileSync(path.resolve(__dirname, 'seed.sql'), 'utf8');

  try {
    await client.connect();
    console.log('Connected to PostgreSQL.');

    await client.query(schemaSql);
    console.log('Schema applied (docs/SCHEMA.sql).');

    await client.query(seedSql);
    console.log('Seed data applied (backend/src/scripts/seed.sql).');

    const tables = await client.query(`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);
    const skillsCount = await client.query('SELECT COUNT(*)::int AS count FROM skills');
    const locationsCount = await client.query('SELECT COUNT(*)::int AS count FROM campus_locations');

    console.log('Tables:', tables.rows.map((r) => r.tablename).join(', '));
    console.log(`Seeded: ${skillsCount.rows[0].count} skills, ${locationsCount.rows[0].count} campus locations.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Database initialization failed:', err.code || '', err.message || err);
  if (Array.isArray(err.errors)) {
    for (const sub of err.errors) {
      console.error('  -', sub.code || '', sub.message || sub);
    }
  }
  process.exit(1);
});
