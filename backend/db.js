const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

if (!process.env.DATABASE_URL) {
    console.error('❌ DATABASE_URL is not set. Copy backend/.env.example to backend/.env and add your Supabase connection string.');
    process.exit(1);
}

// Return ratings as numbers, as MySQL did (pg returns numeric columns as text)
types.setTypeParser(types.builtins.NUMERIC, Number);

let host;
try { host = new URL(process.env.DATABASE_URL).hostname; }
catch (e) {
    console.error('❌ DATABASE_URL is not a valid connection string. If the password has symbols such as @ or #, URL-encode them.');
    process.exit(1);
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 15000,
    // Encrypt the connection and check that it really is Supabase answering
    ssl: ['localhost', '127.0.0.1'].includes(host)
        ? false
        : { ca: fs.readFileSync(path.join(__dirname, 'supabase-ca.crt'), 'utf8') }
});

// An idle connection can drop when the internet does; the pool opens a new one
pool.on('error', err => console.error('⚠️ Database connection lost:', err.message));

module.exports = pool;
