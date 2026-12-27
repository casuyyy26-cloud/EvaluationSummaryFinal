const express = require('express');
const multer = require('multer');
const xlsx = require('xlsx');
const cors = require('cors');
const path = require('path');
const pool = require('./db');
const { isHashed, hashPassword, checkPassword, hashStoredPasswords } = require('./passwords');

let sentiment;
try {
    const Sentiment = require('sentiment');
    sentiment = new Sentiment();
} catch (e) {
    console.warn("⚠️ Sentiment lib missing. Run 'npm install sentiment'");
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../frontend')));

hashStoredPasswords(pool)
    .then(count => {
        console.log('✅ Supabase Connected!');
        if (count > 0) console.log(`🔒 Encrypted ${count} stored password(s).`);
    })
    .catch(err => console.error('❌ DB Connection Failed:', err.message));

const upload = multer({ storage: multer.memoryStorage() });
const queryDB = async (sql, params = []) => (await pool.query(sql, params)).rows;

let globalTeacherMap = {};

// =========================================================
// 📊 SUMMARY & DEPARTMENT ROUTES
// =========================================================
app.get('/api/summary', async (req, res) => {
    try {
        // Only show records from school years that are NOT archived
        const sql = `
            SELECT 
                f.Faculty_Name as faculty_name,
                f.Department as department,
                e.School_Year as school_year,
                MAX(CASE WHEN t.Type_Name = 'Student' THEN e.Average_Rating ELSE 0 END) as student_rating,
                MAX(CASE WHEN t.Type_Name = 'Peer' THEN e.Average_Rating ELSE 0 END) as peer_rating,
                MAX(CASE WHEN t.Type_Name = 'Head' THEN e.Average_Rating ELSE 0 END) as coordinator_rating,
                MAX(CASE WHEN t.Type_Name = 'Principal' THEN e.Average_Rating ELSE 0 END) as principal_rating
            FROM Faculty f
            INNER JOIN Evaluation_Summaries e ON f.Faculty_ID = e.Faculty_ID
            INNER JOIN Evaluation_Types t ON e.Type_ID = t.Type_ID
            INNER JOIN School_Years sy ON e.School_Year = sy.Year_String
            WHERE sy.is_archived = false
            GROUP BY f.Faculty_ID, f.Faculty_Name, f.Department, e.School_Year
            ORDER BY f.Faculty_ID, e.School_Year
        `;
        const rows = await queryDB(sql);

        const finalArray = rows.map(f => {
            const nums = [f.student_rating, f.peer_rating, f.coordinator_rating, f.principal_rating].map(Number);
            const valid = nums.filter(n => n > 0);
            const overall = valid.length > 0 ? (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2) : 0;
            return { ...f, overall_rating: overall };
        });

        res.json(finalArray);
    } catch (err) {
        res.status(500).json({ error: "Server Error Fetching Summary" });
    }
});

app.post('/api/update-department', async (req, res) => {
    const { facultyName, department } = req.body;
    try {
        await queryDB("UPDATE Faculty SET Department = $1 WHERE Faculty_Name = $2", [department, facultyName]);
        res.json({ success: true, message: "Department updated!" });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// =========================================================
// 🔍 STUDENT GRADE BREAKDOWN ROUTE
// =========================================================
app.get('/api/student-breakdown/:name', async (req, res) => {
    try {
        const sql = `
            SELECT gb.Grade_Level AS "Grade_Level", gb.Average_Rating AS "Average_Rating" 
            FROM Grade_Breakdowns gb
            JOIN Faculty f ON gb.Faculty_ID = f.Faculty_ID
            WHERE f.Faculty_Name = $1
            ORDER BY gb.Grade_Level ASC
        `;
        const results = await queryDB(sql, [req.params.name]);
        res.json(results || []);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =========================================================
// 📤 UPLOAD ROUTE
// =========================================================
app.post('/api/upload', upload.single('ExcelFile'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received.' });

    const targetSchoolYear = req.body.schoolYear || '2025-2026';
    const manualType = req.body.ratingType;

    const detectionRules = [
        { regex: /student|learner/i, typeId: 1, type: 'Student' },
        { regex: /peer|coworker|co-worker/i, typeId: 2, type: 'Peer' },
        { regex: /head|coordinator|supervisor/i, typeId: 3, type: 'Head' },
        { regex: /principal|admin/i, typeId: 4, type: 'Principal' }
    ];
    const fallbackMap = {
        'student': { typeId: 1, type: 'Student' }, 'peer': { typeId: 2, type: 'Peer' },
        'head': { typeId: 3, type: 'Head' }, 'principal': { typeId: 4, type: 'Principal' }
    };

    // All or nothing: a dropped connection must not leave half a file imported
    let client;
    try {
        client = await pool.connect();
        const queryDB = async (sql, params = []) => (await client.query(sql, params)).rows;
        await queryDB('BEGIN');

        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        let processedCount = 0;
        let processedTypes = [];

        for (const sheetName of workbook.SheetNames) {
            let rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);
            if (rawData.length > 0) {
                const headers = Object.keys(rawData[0]);
                let teacherIndex = 0;
                for (const header of headers) {
                    const hUpper = header.toUpperCase();
                    if (['TIMESTAMP', 'DATE', 'GRADE LEVEL', 'SECTION'].some(x => hUpper.includes(x))) continue;
                    let name = header.trim();
                    let isNumbered = false;
                    const bracketMatch = name.match(/^(.*?)\[/);
                    if (bracketMatch) name = bracketMatch[1].trim();
                    else {
                        const numMatch = name.match(/^([^\d]+)(\d+)$/);
                        if (numMatch) { isNumbered = true; name = numMatch[1].trim(); }
                        else name = name.replace(/[-_]$/, '').trim();
                    }
                    if (!isNumbered) {
                        const code = String.fromCharCode(65 + teacherIndex);
                        if (name.length > 2) {
                            if (!globalTeacherMap[code] || globalTeacherMap[code].length <= 2) {
                                globalTeacherMap[code] = name;
                                await queryDB(`UPDATE Faculty SET Faculty_Name = $1 WHERE Faculty_Name = $2`, [name, code]);
                            }
                        }
                        teacherIndex++;
                    }
                }
            }
        }

        for (const sheetName of workbook.SheetNames) {
            let rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);
            if (rawData.length === 0) continue;

            let targetSettings = null;
            const sheetMatch = detectionRules.find(r => r.regex.test(sheetName));
            if (sheetMatch) targetSettings = sheetMatch;
            if (!targetSettings) {
                const fileMatch = detectionRules.find(r => r.regex.test(req.file.originalname));
                if (fileMatch) targetSettings = fileMatch;
            }
            if (!targetSettings && manualType && fallbackMap[manualType]) targetSettings = fallbackMap[manualType];
            if (!targetSettings) continue;

            const typeId = targetSettings.typeId;
            processedTypes.push(targetSettings.type);

            const firstKey = Object.keys(rawData[0])[0];
            const isHeader = (k) => k.toUpperCase().includes('TIME') || k.toUpperCase().includes('EMAIL') || k.toUpperCase().includes('GRADE');
            if (firstKey && !isHeader(firstKey)) rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { range: 1 });

            const headers = Object.keys(rawData[0] || {});
            const teacherGroups = {};
            const ignoreList = ['TIMESTAMP', 'DATE', 'TIME', 'EMAIL', 'USERNAME', 'NAME', 'STUDENT', 'ID', 'LRN', 'GRADE LEVEL', 'GRADE', 'SECTION', 'COURSE', 'SUBJECT', 'CLASS', 'DEPARTMENT', 'SEMESTER', 'SCHOOL YEAR', 'TERM', 'REMARKS', 'COMMENTS', 'SUGGESTIONS', 'FEEDBACK', 'TOTAL', 'SCORE', 'AVERAGE'];
            let previousGroupName = null;

            headers.forEach(header => {
                // Whole words only, so names like DAVID are not skipped for containing ID
                if (ignoreList.some(meta => new RegExp(`\\b${meta}\\b`, 'i').test(header))) return;
                let name = header.trim();
                let isNumbered = false;
                const bracketMatch = name.match(/^(.*?)\[/);
                if (bracketMatch) name = bracketMatch[1].trim();
                else {
                    const numMatch = name.match(/^([^\d]+)(\d+)$/);
                    if (numMatch) { isNumbered = true; name = numMatch[1].trim(); }
                    else name = name.replace(/[-_]$/, '').trim();
                }
                if (name.length <= 2 && globalTeacherMap[name]) name = globalTeacherMap[name];
                if (name.length > 50) return;
                if (isNumbered && previousGroupName) name = previousGroupName;
                if (!teacherGroups[name]) { teacherGroups[name] = []; previousGroupName = name; }
                teacherGroups[name].push(header);
            });

            for (const [facultyName, cols] of Object.entries(teacherGroups)) {
                if (facultyName.length <= 2 && globalTeacherMap[facultyName]) continue;

                let totalScore = 0, count = 0;
                let comments = [];
                let gradeData = {};
                let autoDepartments = new Set();

                rawData.forEach(row => {
                    const rowGrade = row['GRADE LEVEL'] || row['Grade Level'] || row['grade level'] || 'Unknown Grade';
                    const cleanGrade = String(rowGrade).trim().toUpperCase();

                    cols.forEach(col => {
                        const rawVal = row[col];
                        if (rawVal === undefined || rawVal === null || rawVal === '') return;
                        const strVal = String(rawVal).trim();
                        if (strVal === '') return;
                        const isPureNumber = !isNaN(strVal) && !isNaN(parseFloat(strVal));

                        if (isPureNumber) {
                            const val = parseFloat(strVal);
                            if (val > 0 && val <= 10) {
                                totalScore += val; count++;
                                if (!gradeData[cleanGrade]) gradeData[cleanGrade] = { score: 0, count: 0 };
                                gradeData[cleanGrade].score += val;
                                gradeData[cleanGrade].count++;
                                if (cleanGrade.includes('11') || cleanGrade.includes('12')) autoDepartments.add('Senior High School');
                                else if (cleanGrade.includes('7') || cleanGrade.includes('8') || cleanGrade.includes('9') || cleanGrade.includes('10')) autoDepartments.add('Junior High School');
                                else if (cleanGrade.includes('1 ') || cleanGrade.includes('2') || cleanGrade.includes('3') || cleanGrade.includes('4') || cleanGrade.includes('5') || cleanGrade.includes('6')) autoDepartments.add('Elementary');
                            }
                        } else {
                            if (strVal.length > 1 && /[^0-9.,\s-]/.test(strVal) && strVal.toLowerCase() !== 'undefined' && strVal.toLowerCase() !== 'null') {
                                comments.push(strVal);
                            }
                        }
                    });
                });

                const average = count > 0 ? parseFloat((totalScore / count).toFixed(2)) : 0;
                let facultyId;
                const facRows = await queryDB("SELECT Faculty_ID FROM Faculty WHERE Faculty_Name = $1", [facultyName]);
                if (facRows && facRows.length > 0) facultyId = facRows[0].faculty_id;
                else {
                    const insertRes = await queryDB("INSERT INTO Faculty (Faculty_Name) VALUES ($1) RETURNING Faculty_ID", [facultyName]);
                    facultyId = insertRes[0].faculty_id;
                }

                if (targetSettings.type === 'Student' && autoDepartments.size > 0) {
                    const mappedDept = Array.from(autoDepartments).join(' & ');
                    await queryDB("UPDATE Faculty SET Department = $1 WHERE Faculty_ID = $2", [mappedDept, facultyId]);
                }

                await queryDB("INSERT INTO Rating_History (Faculty_ID, Type_ID, Score, Date_Logged, School_Year) VALUES ($1, $2, $3, NOW(), $4)", [facultyId, typeId, average, targetSchoolYear]);

                const summaryRows = await queryDB("SELECT Summary_ID, Average_Rating FROM Evaluation_Summaries WHERE Faculty_ID = $1 AND Type_ID = $2 AND School_Year = $3", [facultyId, typeId, targetSchoolYear]);
                let summaryId;

                if (summaryRows && summaryRows.length > 0) {
                    summaryId = summaryRows[0].summary_id;
                    const oldAvg = parseFloat(summaryRows[0].average_rating || 0);
                    let finalAvg = average;
                    if (oldAvg > 0 && average > 0) finalAvg = ((oldAvg + average) / 2).toFixed(2);
                    else if (oldAvg > 0) finalAvg = oldAvg;
                    await queryDB("UPDATE Evaluation_Summaries SET Average_Rating = $1, Date_Uploaded = NOW() WHERE Summary_ID = $2", [finalAvg, summaryId]);
                } else {
                    const insertSumm = await queryDB("INSERT INTO Evaluation_Summaries (Faculty_ID, Type_ID, School_Year, Average_Rating) VALUES ($1, $2, $3, $4) RETURNING Summary_ID", [facultyId, typeId, targetSchoolYear, average]);
                    summaryId = insertSumm[0].summary_id;
                }

                if (targetSettings.type === 'Student') {
                    for (const [gradeName, gData] of Object.entries(gradeData)) {
                        if (gData.count > 0) {
                            const gAverage = parseFloat((gData.score / gData.count).toFixed(2));
                            const gbRows = await queryDB("SELECT ID, Average_Rating FROM Grade_Breakdowns WHERE Faculty_ID = $1 AND Grade_Level = $2 AND School_Year = $3", [facultyId, gradeName, targetSchoolYear]);
                            if (gbRows.length > 0) {
                                const oldGAvg = parseFloat(gbRows[0].average_rating);
                                const finalGAvg = ((oldGAvg + gAverage) / 2).toFixed(2);
                                await queryDB("UPDATE Grade_Breakdowns SET Average_Rating = $1 WHERE ID = $2", [finalGAvg, gbRows[0].id]);
                            } else {
                                await queryDB("INSERT INTO Grade_Breakdowns (Faculty_ID, Grade_Level, Average_Rating, School_Year) VALUES ($1, $2, $3, $4)", [facultyId, gradeName, gAverage, targetSchoolYear]);
                            }
                        }
                    }
                }

                if (comments.length > 0) {
                    // One statement for all comments, since each round trip to Supabase takes time
                    const scores = comments.map(text => sentiment ? sentiment.analyze(text).score : null);
                    await queryDB("INSERT INTO Comments (Summary_ID, Comment_Text, Sentiment_Score) SELECT $1::int, * FROM unnest($2::text[], $3::int[])", [summaryId, comments, scores]);
                }
                processedCount++;
            }
        }
        await queryDB('COMMIT');
        const uniqueTypes = [...new Set(processedTypes)].join(', ');
        res.json({ message: `Success! Tagged to ${targetSchoolYear}. Processed: ${uniqueTypes}`, processed: processedCount });
    } catch (e) {
        console.error("❌ Upload Error:", e);
        if (client) await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: e.message });
    } finally {
        if (client) client.release();
    }
});

// =========================================================
// 💬 COMMENTS, ANALYTICS, SENTIMENT
// =========================================================
app.get('/api/comments', async (req, res) => {
    try {
        const sql = `
            SELECT f.Faculty_Name as faculty_name, string_agg(c.Comment_Text, ' | ' ORDER BY c.Comment_ID) as comments 
            FROM Faculty f 
            JOIN Evaluation_Summaries e ON f.Faculty_ID = e.Faculty_ID 
            JOIN Comments c ON e.Summary_ID = c.Summary_ID 
            JOIN School_Years sy ON e.School_Year = sy.Year_String
            WHERE sy.is_archived = false
            GROUP BY f.Faculty_ID, f.Faculty_Name 
            ORDER BY f.Faculty_Name ASC
        `;
        const results = await queryDB(sql);
        res.json(results);
    } catch (err) { res.status(500).json({ error: "Server Error" }); }
});

// Get faculty name matching a user's name from their email (for teacher analytics view)
app.get('/api/user-faculty-name', async (req, res) => {
    const { email } = req.query;
    if (!email) return res.status(400).json({ error: 'Email required' });
    try {
        const rows = await queryDB("SELECT faculty_name FROM users WHERE email = $1", [email]);
        if (!rows || rows.length === 0) return res.json({ faculty_name: null });
        res.json({ faculty_name: rows[0].faculty_name || null });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// Analytics filtered by specific school year (for individual faculty view)
app.get('/api/analytics-by-year/:name/:year', async (req, res) => {
    try {
        const sql = `
            SELECT rh.Score as score, rh.Date_Logged as date_logged, t.Type_Name as rating_type
            FROM Rating_History rh
            JOIN Faculty f ON rh.Faculty_ID = f.Faculty_ID
            JOIN Evaluation_Types t ON rh.Type_ID = t.Type_ID
            WHERE f.Faculty_Name = $1
            AND EXISTS (
                SELECT 1 FROM Evaluation_Summaries es
                JOIN School_Years sy ON es.School_Year = sy.Year_String
                WHERE es.Faculty_ID = rh.Faculty_ID
                AND es.Type_ID = rh.Type_ID
                AND es.School_Year = $2
            )
            ORDER BY rh.Date_Logged ASC, rh.History_ID ASC
        `;
        const results = await queryDB(sql, [req.params.name, req.params.year]);
        res.json(results || []);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/analytics/:name', async (req, res) => {
    try {
        // Only show history entries linked to non-archived school years
        const sql = `
            SELECT rh.Score as score, rh.Date_Logged as date_logged, t.Type_Name as rating_type
            FROM Rating_History rh
            JOIN Faculty f ON rh.Faculty_ID = f.Faculty_ID
            JOIN Evaluation_Types t ON rh.Type_ID = t.Type_ID
            WHERE f.Faculty_Name = $1
            AND EXISTS (
                SELECT 1 FROM Evaluation_Summaries es
                JOIN School_Years sy ON es.School_Year = sy.Year_String
                WHERE es.Faculty_ID = rh.Faculty_ID
                AND es.Type_ID = rh.Type_ID
                AND sy.is_archived = false
            )
            ORDER BY rh.Date_Logged ASC, rh.History_ID ASC
        `;
        const results = await queryDB(sql, [req.params.name]);
        res.json(results || []);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/sentiment/:name', async (req, res) => {
    if (!sentiment) return res.json({ total: 0, note: "Lib Missing" });
    try {
        const sql = `
            SELECT c.Comment_Text, c.Sentiment_Score 
            FROM Comments c 
            JOIN Evaluation_Summaries e ON c.Summary_ID = e.Summary_ID 
            JOIN Faculty f ON e.Faculty_ID = f.Faculty_ID 
            JOIN School_Years sy ON e.School_Year = sy.Year_String
            WHERE f.Faculty_Name = $1 AND sy.is_archived = false
        `;
        const rows = await queryDB(sql, [req.params.name]);
        let stats = { total: 0, very_positive: 0, positive: 0, neutral: 0, negative: 0, very_negative: 0 };
        if (rows && rows.length > 0) {
            stats.total = rows.length;
            rows.forEach(row => {
                let score = row.sentiment_score !== null ? row.sentiment_score : sentiment.analyze(row.comment_text).score;
                if (score > 3) stats.very_positive++;
                else if (score > 0) stats.positive++;
                else if (score === 0) stats.neutral++;
                else if (score > -3) stats.negative++;
                else stats.very_negative++;
            });
        }
        res.json(stats);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// =========================================================
// 🔧 RENAME & RESET
// =========================================================
app.post('/api/rename', async (req, res) => {
    const { oldName, newName } = req.body;
    try {
        const oldFacRows = await queryDB("SELECT Faculty_ID FROM Faculty WHERE Faculty_Name = $1", [oldName]);
        if (oldFacRows.length === 0) return res.status(404).json({ error: "Old name not found in database." });
        const oldId = oldFacRows[0].faculty_id;
        const newFacRows = await queryDB("SELECT Faculty_ID FROM Faculty WHERE Faculty_Name = $1", [newName]);
        if (newFacRows.length === 0) {
            await queryDB("UPDATE Faculty SET Faculty_Name = $1 WHERE Faculty_ID = $2", [newName, oldId]);
            return res.json({ message: `Successfully renamed '${oldName}' to '${newName}'.` });
        } else {
            const newId = newFacRows[0].faculty_id;
            await queryDB("UPDATE Rating_History SET Faculty_ID = $1 WHERE Faculty_ID = $2", [newId, oldId]);
            // Skip any summary the target already has for the same type and year
            await queryDB(`
                UPDATE Evaluation_Summaries o SET Faculty_ID = $1
                WHERE o.Faculty_ID = $2 AND NOT EXISTS (
                    SELECT 1 FROM Evaluation_Summaries n
                    WHERE n.Faculty_ID = $3 AND n.Type_ID = o.Type_ID AND n.School_Year = o.School_Year
                )`, [newId, oldId, newId]);
            await queryDB("DELETE FROM Faculty WHERE Faculty_ID = $1", [oldId]);
            return res.json({ message: `Successfully merged '${oldName}' into existing '${newName}'.` });
        }
    } catch (e) { res.status(500).json({ error: "Database Error." }); }
});

app.post('/api/reset', async (req, res) => {
    try {
        await queryDB("TRUNCATE Comments, Evaluation_Summaries, Rating_History, Faculty, Grade_Breakdowns RESTART IDENTITY");
        globalTeacherMap = {};
        res.json({ message: "Database Reset Successful" });
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// =========================================================
// 👤 USER ROUTES
// =========================================================
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const [u] = await queryDB("SELECT * FROM users WHERE email = $1", [email]);
        if (u && await checkPassword(password, u.password)) {
            if (!isHashed(u.password)) await queryDB("UPDATE users SET password = $1 WHERE id = $2", [await hashPassword(password), u.id]);
            res.json({ success: true, message: 'Login successful!', user: { id: u.id, name: u.name, email: u.email, role: u.role } });
        } else res.status(401).json({ error: 'Invalid email or password.' });
    } catch (err) { res.status(500).json({ error: 'Database connection error.' }); }
});

app.post('/api/signup', async (req, res) => {
    const { name, email, password, role, faculty_name } = req.body;
    try {
        if (typeof password !== 'string' || !password) return res.status(400).json({ error: 'Password is required.' });
        const existing = await queryDB("SELECT * FROM users WHERE email = $1", [email]);
        if (existing.length > 0) return res.status(400).json({ error: 'Email already registered.' });
        await queryDB("INSERT INTO users (name, email, password, role, faculty_name) VALUES ($1, $2, $3, $4, $5)", [name, email, await hashPassword(password), role || 'teacher', faculty_name || null]);
        res.json({ success: true, message: 'Account created successfully!' });
    } catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

// Link or update a user's faculty record

app.post('/api/change-password', async (req, res) => {
    const { email, currentPassword, newPassword } = req.body;
    try {
        if (typeof newPassword !== 'string' || !newPassword) return res.status(400).json({ error: "New password is required." });
        const [user] = await queryDB("SELECT * FROM users WHERE email = $1", [email]);
        if (!user || !await checkPassword(currentPassword, user.password)) return res.status(401).json({ error: "Incorrect current password." });
        await queryDB("UPDATE users SET password = $1 WHERE id = $2", [await hashPassword(newPassword), user.id]);
        res.json({ success: true, message: "Password updated successfully!" });
    } catch (err) { res.status(500).json({ error: "Database error." }); }
});

app.get('/api/users', async (req, res) => {
    try { res.json(await queryDB("SELECT id, name, email, role, faculty_name FROM users ORDER BY role ASC, name ASC")); }
    catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

app.delete('/api/users/:id', async (req, res) => {
    try { await queryDB("DELETE FROM users WHERE id = $1", [req.params.id]); res.json({ success: true }); }
    catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

// =========================================================
// 📅 SCHOOL YEAR ROUTES
// =========================================================

// Active years only (for upload dropdowns)
app.get('/api/school-years', async (req, res) => {
    try {
        const years = await queryDB('SELECT Year_String AS "Year_String" FROM School_Years WHERE is_archived = false ORDER BY Year_String DESC');
        res.json(years);
    } catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

// All years including archived (for Archive page)
app.get('/api/school-years/all', async (req, res) => {
    try {
        const years = await queryDB('SELECT Year_String AS "Year_String", is_archived FROM School_Years ORDER BY Year_String DESC');
        res.json(years);
    } catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

// Add new school year
app.post('/api/school-years', async (req, res) => {
    const { year } = req.body;
    if (!year) return res.status(400).json({ error: "Year is required" });
    try {
        await queryDB("INSERT INTO School_Years (Year_String) VALUES ($1)", [year]);
        res.json({ success: true, message: "School Year added successfully!" });
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: "School Year already exists." });
        res.status(500).json({ error: 'Database error.' });
    }
});

// Delete a school year and all related data
app.post('/api/school-years/delete/:year', async (req, res) => {
    try {
        const year = req.params.year;

        // CASCADE handles everything automatically:
        // School_Years → Evaluation_Summaries → Comments
        // School_Years → Rating_History
        // School_Years → Grade_Breakdowns
        await queryDB("DELETE FROM School_Years WHERE Year_String = $1", [year]);

        // Clean up Faculty members that have no remaining evaluation data
        await queryDB(`
            DELETE FROM Faculty 
            WHERE Faculty_ID NOT IN (
                SELECT DISTINCT Faculty_ID FROM Evaluation_Summaries
            )
            AND Faculty_ID NOT IN (
                SELECT DISTINCT Faculty_ID FROM Rating_History
            )
        `);

        res.json({ success: true, message: `"${year}" and all related data deleted successfully.` });
    } catch (err) {
        console.error("Delete year error:", err);
        res.status(500).json({ error: err.message });
    }
});

// Archive a school year
app.post('/api/school-years/archive/:year', async (req, res) => {
    try {
        await queryDB("UPDATE School_Years SET is_archived = true WHERE Year_String = $1", [req.params.year]);
        res.json({ success: true, message: `"${req.params.year}" has been archived successfully.` });
    } catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

// Restore a school year
app.post('/api/school-years/restore/:year', async (req, res) => {
    try {
        await queryDB("UPDATE School_Years SET is_archived = false WHERE Year_String = $1", [req.params.year]);
        res.json({ success: true, message: `"${req.params.year}" has been restored successfully.` });
    } catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

app.get('/api/import-history', async (req, res) => {
    try {
        res.json(await queryDB(`
            SELECT to_char(rh.Date_Logged AT TIME ZONE $1, 'Mon FMDD, YYYY FMHH12:MI AM') AS logged, rh.School_Year AS school_year,
                   t.Type_Name AS type, COUNT(*)::int AS faculty
            FROM Rating_History rh JOIN Evaluation_Types t ON rh.Type_ID = t.Type_ID
            GROUP BY logged, rh.School_Year, t.Type_Name
            ORDER BY MAX(rh.Date_Logged) DESC LIMIT 8`, [Intl.DateTimeFormat().resolvedOptions().timeZone]));
    } catch (err) { res.status(500).json({ error: 'Database error.' }); }
});

app.listen(3000, () => { console.log(`🚀 Server is LIVE on port 3000!`); });