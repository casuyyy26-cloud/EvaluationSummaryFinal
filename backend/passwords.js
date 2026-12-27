const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const PREFIX = 'scrypt$';
const COST = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const isHashed = stored => stored.startsWith(PREFIX);

async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const key = await scrypt(password, salt, 64, COST);
    return `${PREFIX}${salt}$${key.toString('hex')}`;
}

// A password typed straight into the users table in Supabase is not hashed yet.
// It still works, and the next login or server start replaces it with its hash.
async function checkPassword(password, stored) {
    if (typeof password !== 'string') return false;
    if (!isHashed(stored)) return password === stored;
    const [, salt, key] = stored.split('$');
    return crypto.timingSafeEqual(await scrypt(password, salt, 64, COST), Buffer.from(key, 'hex'));
}

// Replace any readable passwords left in the users table with their hashes
async function hashStoredPasswords(pool) {
    const { rows } = await pool.query('SELECT id, password FROM users');
    const readable = rows.filter(user => !isHashed(user.password));
    for (const user of readable) {
        await pool.query('UPDATE users SET password = $1 WHERE id = $2 AND password = $3',
            [await hashPassword(user.password), user.id, user.password]);
    }
    return readable.length;
}

module.exports = { isHashed, hashPassword, checkPassword, hashStoredPasswords };
