const express = require('express');
const cors = require('cors');
const sqlite3Lib = require('sqlite3');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const path = require('path');
require('dotenv').config(); // .env betöltése

const sqlite3 = sqlite3Lib.verbose();

// ====== Környezeti változók (.env) ======
const {
  JWT_SECRET,
  SMTP_HOST,
  SMTP_PORT,
  SMTP_USER,
  SMTP_PASS,
  SMTP_FROM,
  FRONTEND_URL,
  BASE_URL,
  VERIFY_EXPIRES_MIN,
  DB_PATH,
  PORT
} = process.env;

// ====== Adatbázis ======
console.log('📘 Using database file:', path.resolve(DB_PATH));
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error('❌ SQLite connection error:', err.message);
  else console.log('✅ SQLite database connected successfully!');
});

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: Number(SMTP_PORT),
  secure: Number(SMTP_PORT) === 465, 
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

const MAIL_FROM = SMTP_FROM || SMTP_USER;

// ====== Express app ======
const app = express();
app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());


// --- Schema helpers (SQLite) ---
function ensureColumn(table, column, type) {
  const sql = `PRAGMA table_info(${table})`;
  db.all(sql, (err, rows) => {
    if (err) {
      console.error(`PRAGMA error for ${table}:`, err.message);
      return;
    }
    const has = rows.some(r => r.name === column);
    if (has) {
      console.log(`✓ Column '${column}' already exists in '${table}'`);
    } else {
      const alter = `ALTER TABLE ${table} ADD COLUMN ${column} ${type}`;
      db.run(alter, (e) => {
        if (e) console.error(`ALTER error for ${table}.${column}:`, e.message);
        else   console.log(`➕ Added column '${column}' to '${table}'`);
      });
    }
  });
}



app.post('/api/user/avatar', verifyToken, (req, res) => {
  const { avatarUrl } = req.body;
  if (!avatarUrl) return res.status(400).json({ message: 'avatarUrl is required' });

  db.run(
    `UPDATE users SET avatar_url = ? WHERE id = ?`,
    [avatarUrl, req.user.id],
    function (err) { 

      if (err) {
        console.error('Update avatar_url error:', err.message);
        return res.status(500).json({ message: 'DB error' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ message: 'User not found' });
      }
      return res.json({ ok: true });
    }
  );
});


// --- SCHEMA: create if not exists ---
db.serialize(() => {
  // 1) Tables
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL,
      password TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS comics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // 2) Missing columns (safe ALTERs)
  ensureColumn('users',  'first_login', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('users',  'avatar_url',  'TEXT');
  ensureColumn('comics', 'content',     'TEXT');

  ensureColumn('users', 'verification_token', 'TEXT');  
  ensureColumn('users', 'verification_expires', 'TEXT');

  // 🔹 Add these two for password reset:
  ensureColumn('users', 'reset_token',          'TEXT');
  ensureColumn('users', 'reset_token_expires',  'INTEGER');

  // (Optional but useful) index for quick token lookups:
  db.run(`CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_token)`);
});




// --- Auth middleware ---
function verifyToken(req, res, next) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Missing token' });
  }
  const token = h.slice(7).trim();
  try {
    req.user = jwt.verify(token, JWT_SECRET); // pl. { id, email }
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
}

function ensureUserExists(req, res, next) {
  db.get('SELECT id FROM users WHERE id = ?', [req.user.id], (err, row) => {
    if (err) return res.status(500).json({ message: 'DB error' });
    if (!row) return res.status(401).json({ message: 'User no longer exists' });
    next();
  });
}


// --- Email verification mailer (clean version, no signature) ---
async function sendVerificationEmail({ to, username = '', token }) {
  if (!to || !to.includes('@')) {
    throw new Error('No recipients defined');
  }
  if (!BASE_URL) {
    throw new Error('BASE_URL is not set');
  }

  const verifyUrl = `${BASE_URL}/api/verify?token=${encodeURIComponent(token)}`;

  console.log(`📧 Sending verification to: ${to}`);
  console.log(`🔗 Verify URL: ${verifyUrl}`);

  const text = [
    `Hi ${username || 'there'},`,
    `Please verify your email to activate your account:`,
    verifyUrl
  ].join('\n');

  const html = `
    <div style="font:14px/1.45 Inter,Arial,sans-serif;color:#111">
      <p>Hi ${username || 'there'},</p>
      <p>Thank you for signing up! Please verify your email to activate your account.</p>
      <p>
        <a href="${verifyUrl}"
           style="display:inline-block;padding:10px 14px;border:2px solid #111;border-radius:12px;font-weight:800;background:#ffd54d;color:#000;text-decoration:none">
          Verify my email
        </a>
      </p>
      <p>If the button doesn't work, copy this link:<br>
        <span style="word-break:break-all">${verifyUrl}</span>
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      to,
      from: MAIL_FROM,
      subject: 'Verify your email',
      text,
      html,
    });
  } catch (err) {
    console.error('Mail send error:', err?.message || err);
    throw err;
  }
}

async function sendResetEmail({ to, username = '', token }) {
  if (!to || !to.includes('@')) {
   throw new Error('No recipients defined');
  }
  if (!BASE_URL) {
    throw new Error('BASE_URL is not set');
  }

  // A mailben a BACKEND-re mutat a link (mint a verify esetén)
  const resetUrl = `${BASE_URL}/api/reset?token=${encodeURIComponent(token)}`;

  const text = [
    `Hi ${username || 'there'},`,
    `We received a request to reset your Comic It! password.`,
    `If you requested this, open the link below (valid for 30 minutes):`,
    resetUrl
  ].join('\n');

  const html = `
    <div style="font:14px/1.45 Inter,Arial,sans-serif;color:#111">
      <p>Hi ${username || 'there'},</p>
      <p>We received a request to reset your Comic It! password.</p>
      <p>
        <a href="${resetUrl}"
           style="display:inline-block;padding:10px 14px;border:2px solid #111;border-radius:12px;font-weight:800;background:#ffd54d;color:#000;text-decoration:none">
          Get a new password
        </a>
      </p>
      <p>If the button doesn't work, copy this link:<br>
        <span style="word-break:break-all">${resetUrl}</span>
      </p>
    </div>
  `;

  await transporter.sendMail({
    to,
    from: MAIL_FROM,
    subject: 'Reset your password',
    text,
    html,
  });
}
app.get('/api/reset', (req, res) => {
  const front = process.env.FRONTEND_URL || 'http://localhost:5173';
  const token = String(req.query.token || '').trim();
  if (!token) {
    // ha nincs token, akkor pl. a loginra visszaírhatunk hibát
    return res.redirect(`${front}/reset-password?status=missing`);
  }

  // Itt NEM írunk DB-t – csak átirányítjuk a frontendre a tokennel
  return res.redirect(`${front}/reset-password?token=${encodeURIComponent(token)}`);
});




// --- Debug: token ellenőrzés ---
app.get("/api/_debug_token", verifyToken, (req, res) => {
  res.json(req.user);
});

// --- SIGNUP (e-mail verifikációval) ---
app.post("/api/signup", async (req, res) => {
  const rawEmail = (req.body?.email || "").trim().toLowerCase();
  const username  = (req.body?.username || "").trim();
  const password  = (req.body?.password || "");

  if (!rawEmail || !username || !password) {
    return res.status(400).json({ message: "Missing fields" });
  }
  // nagyon minimál email validáció
  if (!rawEmail.includes("@")) {
    return res.status(400).json({ message: "Invalid email" });
  }

  try {
    const hash = await bcrypt.hash(password, 10);

    // verifikációs token + lejárat
    const token = crypto.randomBytes(32).toString("hex");
    const ttlMin = Number(process.env.VERIFY_EXPIRES_MIN || 60);
    const expires = new Date(Date.now() + ttlMin * 60 * 1000).toISOString();

    db.run(
      `INSERT INTO users (email, username, password, verified, verification_token, verification_expires, first_login)
       VALUES (?, ?, ?, 0, ?, ?, 1)`,
      [rawEmail, username, hash, token, expires],
      async function (err) {
        if (err) {
          if (/UNIQUE/i.test(err.message)) {
            return res.status(409).json({ message: "Email already in use" });
          }
          console.error("Signup insert error:", err);
          return res.status(500).json({ message: "DB error", detail: err.message });
        }

        // e-mail küldés
        try {
          await sendVerificationEmail({ to: rawEmail, username, token });
          return res.json({
            message: "Signup ok. Please verify your email to activate the account.",
          });
        } catch (mailErr) {
          console.error("Mail send error (signup):", mailErr);
          // a user már létrejött – engedjük az újraküldést
          return res.status(500).json({
            message: "User created, but email failed. Use /api/resend-verification.",
          });
        }
      }
    );
  } catch (e) {
    console.error("Signup hash error:", e);
    res.status(500).json({ message: "Hash error" });
  }
});


// --- LOGIN (csak verified) ---
app.post('/api/login', async (req, res) => {
  let { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ message: 'Missing fields' });
  }

  // kis normalizálás (opcionális, de hasznos)
  email = String(email).trim().toLowerCase();

  db.get(`SELECT * FROM users WHERE email = ?`, [email], async (err, user) => {
    if (err) {
      console.error('login DB error:', err);
      return res.status(500).json({ message: 'Database error' });
    }

    // 404 – nincs ilyen fiók
    if (!user) {
      return res.status(404).json({ message: 'No account with this email' });
    }

    try {
      // 401 – rossz jelszó
      const ok = await bcrypt.compare(password, user.password);
      if (!ok) {
        return res.status(401).json({ message: 'Invalid email or password' });
      }

      // 403 – nincs verifikálva
      if (!user.verified) {
        return res.status(403).json({
          message: 'Email not verified. Please check your inbox or resend the verification email.',
          needsVerification: true,
        });
      }

      // első sikeres belépés után kérjünk avatart
      const needsAvatarNow = Number(user.first_login) === 1;
      if (needsAvatarNow) {
        db.run(`UPDATE users SET first_login = 0 WHERE id = ?`, [user.id], (e) => {
          if (e) console.error('first_login reset error:', e.message);
        });
      }

      const token = jwt.sign(
        { id: user.id, email: user.email },
        JWT_SECRET,
        { expiresIn: '60d' }
      );

      // (debug)
      console.log('login resp:', {
        id: user.id,
        verified: user.verified,
        first_login: user.first_login,
        needsAvatarNow
      });

      return res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          avatar_url: user.avatar_url || null,
        },
        needsAvatar: needsAvatarNow,
      });
    } catch (e) {
      console.error('bcrypt/JWT error:', e);
      return res.status(500).json({ message: 'Login error' });
    }
  });
});


// --- Saját profil (védett) ---
app.get('/api/me', verifyToken, ensureUserExists, (req, res) => {
  db.get(
    'SELECT id, email, username, avatar_url FROM users WHERE id = ?',
    [req.user.id],
    (err, row) => {
      if (err) return res.status(500).json({ message: 'DB error' });
      if (!row) return res.status(404).json({ message: 'User not found' });
      res.json(row);
    }
  );
});


// --- Comics CRUD (védett) ---
app.post("/api/comics", verifyToken, (req, res) => {
  const { title } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ message: "Title is required" });
  }
  const sql = `INSERT INTO comics (user_id, title) VALUES (?, ?)`;
  db.run(sql, [req.user.id, title.trim()], function (err) {
    if (err) return res.status(500).json({ message: "Error creating comic" });
    res.json({ id: this.lastID, user_id: req.user.id, title: title.trim() });
  });
});

app.get("/api/comics", verifyToken, (req, res) => {
  db.all(
    `SELECT * FROM comics WHERE user_id = ? ORDER BY created_at DESC`,
    [req.user.id],
    (err, rows) => {
      if (err)
        return res.status(500).json({ message: "Error fetching comics" });
      res.json(rows);
    }
  );
});

// --- Email verification endpoint ---
app.get('/api/verify', (req, res) => {
  const front = process.env.FRONTEND_URL || 'http://localhost:5173';
  const token = String(req.query.token || '').trim();
  if (!token) {
    return res.redirect(`${front}/login?verified=error`);
  }

  db.get(
    `SELECT id, verified, verification_expires
       FROM users
      WHERE verification_token = ?`,
    [token],
    (err, row) => {
      if (err) {
        console.error('verify db error:', err.message);
        return res.redirect(`${front}/login?verified=error`);
      }
      if (!row) {
        return res.redirect(`${front}/login?verified=invalid`);
      }

      // expiry check
      const expMs = row.verification_expires ? new Date(row.verification_expires).getTime() : 0;
      if (!expMs || expMs < Date.now()) {
        return res.redirect(`${front}/login?verified=expired`);
      }

      // already verified
      if (row.verified) {
        return res.redirect(`${front}/login?verified=already`);
      }

      // mark verified
      db.run(
        `UPDATE users
            SET verified = 1,
                verification_token = NULL,
                verification_expires = NULL
          WHERE id = ?`,
        [row.id],
        (uErr) => {
          if (uErr) {
            console.error('verify update error:', uErr.message);
            return res.redirect(`${front}/login?verified=error`);
          }
          return res.redirect(`${front}/login?verified=1`);
        }
      );
    }
  );
});

// --- Resend verification endpoint ---

app.post('/api/resend-verification', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ message: 'Email is required' });

  db.get(`SELECT id, username, verified FROM users WHERE email = ?`, [email], (err, row) => {
    if (err) return res.status(500).json({ message: 'DB error' });
    if (!row) return res.status(404).json({ message: 'No account with this email' });
    if (row.verified) return res.status(400).json({ message: 'Already verified' });

    const token = crypto.randomBytes(32).toString('hex');
    const ttlMin = Number(process.env.VERIFY_EXPIRES_MIN || 60);
    const expires = new Date(Date.now() + ttlMin * 60 * 1000).toISOString();

    db.run(
      `UPDATE users SET verification_token = ?, verification_expires = ? WHERE id = ?`,
      [token, expires, row.id],
      async (uErr) => {
        if (uErr) return res.status(500).json({ message: 'DB error' });
        try {
          await sendVerificationEmail({ to: email, username: row.username, token });
          return res.json({ ok: true });
        } catch (mailErr) {
          console.error('send mail error:', mailErr.message);
          return res.status(500).json({ message: 'Could not send email' });
        }
      }
    );
  });
});


// --- Request password reset ---
app.post('/api/request-password-reset', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ message: 'Missing email' });

  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + 10 * 60 * 1000;

  db.run(
    `UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE email = ?`,
    [token, expires, email],
    async function (err) {
      if (err) {
        console.error('DB update error (reset):', err.message);
        return res.status(500).json({ message: 'DB update error' });
      }

      // Biztonsági válasz: mindig ok, ne áruljuk el, létezik-e az e-mail
      if (this.changes === 0) {
        return res.json({ ok: true });
      }

      try {
        await sendResetEmail({ to: email, token });
        return res.json({ ok: true });
      } catch (mailErr) {
        console.error('Mail error (reset):', mailErr.message);
        return res.status(500).json({ message: 'Mail send error' });
      }
    }
  );
});



app.post('/api/reset-password', async (req, res) => {
  const { token, password } = req.body || {};
  if (!token || !password) return res.status(400).json({ message: 'Missing fields' });

  db.get(
    `SELECT id, reset_token_expires FROM users WHERE reset_token = ?`,
    [token],
    async (err, user) => {
      if (err) return res.status(500).json({ message: 'DB error' });
      if (!user) return res.status(400).json({ message: 'Invalid or expired token' });
      if (Date.now() > Number(user.reset_token_expires || 0)) {
        return res.status(400).json({ message: 'Invalid or expired token' });
      }

      try {
        const hash = await bcrypt.hash(password, 10);
        db.run(
          `UPDATE users
             SET password = ?, reset_token = NULL, reset_token_expires = NULL
           WHERE id = ?`,
          [hash, user.id],
          (e2) => {
            if (e2) return res.status(500).json({ message: 'DB update error' });
            return res.json({ ok: true });
          }
        );
      } catch (e) {
        return res.status(500).json({ message: 'Hash error' });
      }
    }
  );
});



app.put("/api/comics/:id", verifyToken, (req, res) => {
  const { title } = req.body;
  if (!title || !title.trim())
    return res.status(400).json({ message: "Title is required" });

  db.run(
    `UPDATE comics
     SET title = ?, updated_at = datetime('now','localtime')
     WHERE id = ? AND user_id = ?`,
    [title.trim(), req.params.id, req.user.id],
    function (err) {
      if (err) return res.status(500).json({ message: "Error updating comic" });
      if (this.changes === 0)
        return res.status(404).json({ message: "Comic not found" });
      res.json({ message: "Comic updated" });
    }
  );
});

app.delete("/api/comics/:id", verifyToken, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Bad id" });

  db.run(
    `DELETE FROM comics WHERE id = ? AND user_id = ?`,
    [id, req.user.id],
    function (err) {
      if (err) {
        console.error("DELETE /api/comics error:", err); // <- látni fogod a valódi okot (pl. SQLITE_BUSY)
        return res.status(500).json({ error: err.message });
      }
      // idempotens: ha nincs ilyen sor, akkor is 204
      return res.sendStatus(204);
    }
  );
});

app.get("/api/comics/:id", verifyToken, (req, res) => {
  db.get(
    `SELECT id, user_id, title, content, created_at, updated_at
     FROM comics WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    (err, row) => {
      if (err) return res.status(500).json({ message: "Error fetching comic" });
      if (!row) return res.status(404).json({ message: "Comic not found" });
      res.json(row);
    }
  );
});

app.put("/api/comics/:id/content", verifyToken, (req, res) => {
  const { content } = req.body; // lehet string vagy object
  const json =
    typeof content === "string" ? content : JSON.stringify(content || {});
  db.run(
    `UPDATE comics
     SET content = ?, updated_at = datetime('now','localtime')
     WHERE id = ? AND user_id = ?`,
    [json, req.params.id, req.user.id],
    function (err) {
      if (err) return res.status(500).json({ message: "Error saving content" });
      if (this.changes === 0)
        return res.status(404).json({ message: "Comic not found" });
      res.json({ message: "Saved" });
    }
  );
});

// --- Szerver indítása ---
app.listen(PORT, () => {
  console.log(`🚀 Backend running at http://localhost:${PORT}`);
});
