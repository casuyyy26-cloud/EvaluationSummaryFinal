// One-time copy of the portal's data from the local MySQL (XAMPP) database to Supabase.
// Run from the backend folder with MySQL started in XAMPP:  node copy-from-mysql.js
// It only reads from MySQL. If anything fails, Supabase is left as it was.
const mysql = require('mysql');
const pool = require('./db');

// Parents before children, so that every reference exists when it is needed
const TABLES = {
    school_years: ['year_string', 'is_archived'],
    evaluation_types: ['type_id', 'type_name'],
    faculty: ['faculty_id', 'faculty_name', 'department'],
    evaluation_summaries: ['summary_id', 'faculty_id', 'type_id', 'school_year', 'average_rating', 'date_uploaded'],
    rating_history: ['faculty_id', 'type_id', 'school_year', 'score', 'date_logged'],
    grade_breakdowns: ['faculty_id', 'grade_level', 'average_rating', 'school_year'],
    comments: ['summary_id', 'comment_text', 'sentiment_score'],
    users: ['id', 'name', 'email', 'password', 'role', 'faculty_name']
};
const IDENTITY = { faculty: 'faculty_id', evaluation_summaries: 'summary_id', users: 'id' };
const BATCH = 500;

const source = mysql.createConnection({
    host: process.env.MYSQLHOST || 'localhost',
    user: process.env.MYSQLUSER || 'root',
    password: process.env.MYSQLPASSWORD || '',
    database: process.env.MYSQLDATABASE || 'faculty_evaluation_db',
    port: process.env.MYSQLPORT || 3306
});
const readMySQL = (sql, params) => new Promise((resolve, reject) =>
    source.query(sql, params, (err, rows) => err ? reject(err) : resolve(rows)));

async function copy(target) {
    const notCopied = [];
    const sourceTables = (await readMySQL('SHOW TABLES')).map(row => Object.values(row)[0]);
    sourceTables.filter(t => !TABLES[t.toLowerCase()]).forEach(t => notCopied.push(`table ${t}`));

    for (const table of Object.keys(TABLES)) {
        if (table === 'evaluation_types') continue; // filled in by the setup SQL
        const { rows } = await target.query(`SELECT 1 FROM ${table} LIMIT 1`);
        if (rows.length) throw new Error(`Supabase table "${table}" already has data, so nothing was copied.`);
    }

    for (const [table, wanted] of Object.entries(TABLES)) {
        const sourceName = sourceTables.find(t => t.toLowerCase() === table);
        if (!sourceName) throw new Error(`MySQL has no table "${table}".`);

        const columns = await readMySQL('SHOW COLUMNS FROM ??', [sourceName]);
        const present = wanted.filter(w => columns.some(c => c.Field.toLowerCase() === w));
        const missing = wanted.filter(w => !present.includes(w));
        if (missing.length) console.warn(`⚠️ ${table}: MySQL has no ${missing.join(', ')}, so the default is used.`);
        columns.filter(c => !wanted.includes(c.Field.toLowerCase()) && c.Key !== 'PRI')
            .forEach(c => notCopied.push(`column ${sourceName}.${c.Field}`));

        // Primary key order keeps comments and history in the order they were added
        const keys = columns.filter(c => c.Key === 'PRI').map(c => c.Field);
        const rows = await readMySQL('SELECT * FROM ??' + (keys.length ? ' ORDER BY ??' : ''), [sourceName, keys]);
        const fields = present.map(w => columns.find(c => c.Field.toLowerCase() === w).Field);

        const onConflict = table === 'evaluation_types' ? ' ON CONFLICT (type_id) DO UPDATE SET type_name = EXCLUDED.type_name' : '';
        for (let i = 0; i < rows.length; i += BATCH) {
            const params = [];
            const values = rows.slice(i, i + BATCH).map(row =>
                `(${fields.map(f => `$${params.push(row[f])}`).join(', ')})`);
            await target.query(`INSERT INTO ${table} (${present.join(', ')}) VALUES ${values.join(', ')}${onConflict}`, params);
        }

        const { rows: [{ count }] } = await target.query(`SELECT count(*)::int AS count FROM ${table}`);
        if (table !== 'evaluation_types' && count !== rows.length) throw new Error(`${table}: MySQL has ${rows.length} rows but Supabase got ${count}.`);
        console.log(`   ${table}: ${rows.length} rows`);

        if (IDENTITY[table]) {
            await target.query(`SELECT setval(pg_get_serial_sequence($1, $2), max(${IDENTITY[table]})) FROM ${table}`, [table, IDENTITY[table]]);
        }
    }
    return notCopied;
}

(async () => {
    let target;
    try {
        target = await pool.connect();
        await target.query('BEGIN');
        console.log('Copying from MySQL to Supabase...');
        const notCopied = await copy(target);
        await target.query('COMMIT');
        console.log('✅ All data copied. Your MySQL database was not changed.');
        if (notCopied.length) console.warn(`⚠️ Not copied, because the portal does not use them: ${notCopied.join(', ')}`);
    } catch (err) {
        if (target) await target.query('ROLLBACK').catch(() => {});
        console.error('❌ Nothing was copied:', err.message || err.code);
        process.exitCode = 1;
    } finally {
        if (target) target.release();
        source.destroy();
        await pool.end();
    }
})();
