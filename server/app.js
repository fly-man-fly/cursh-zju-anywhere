require('dotenv').config();

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const express = require('express');
const multer = require('multer');

const { db, migrate } = require('./db');
const { signToken, verifyToken } = require('./auth');
const { evaluateMatch } = require('./matching');
const { sendVerificationCode } = require('./mail');

// ── Upload storage ──
const uploadsDir = path.resolve(__dirname, '../public/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, name);
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

const app = express();
const PORT = Number(process.env.PORT || 4000);
const NODE_ENV = process.env.NODE_ENV || 'development';
const VALID_ROLES = ['undergraduate', 'graduate', 'alumni', 'both'];
const VALID_MEET_FREQUENCY = ['weekly', 'biweekly', 'monthly', 'flexible'];
const ALLOWED_EMAIL_DOMAINS = (process.env.ALLOWED_EMAIL_DOMAINS || 'zju.edu.cn')
  .split(',')
  .map((x) => x.trim().toLowerCase())
  .filter(Boolean);

migrate();

// Simple in-memory rate limiter for verification codes
const codeRateLimit = new Map();
function checkCodeRateLimit(email) {
  const now = Date.now();
  const record = codeRateLimit.get(email);
  if (record && now - record.last < 60 * 1000 && record.count >= 3) {
    return false;
  }
  if (!record || now - record.last > 60 * 1000) {
    codeRateLimit.set(email, { count: 1, last: now });
  } else {
    record.count++;
    record.last = now;
  }
  return true;
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.resolve(__dirname, '../public')));
app.use('/uploads', express.static(uploadsDir));

function nowIso() {
  return new Date().toISOString();
}

function random6Code() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function isSchoolEmail(email) {
  if (!email || !email.includes('@')) return false;
  const domain = email.toLowerCase().split('@')[1];
  return ALLOWED_EMAIL_DOMAINS.includes(domain);
}

function normalizeCsv(input) {
  if (Array.isArray(input)) {
    return input.map((x) => String(x).trim()).filter(Boolean).join(',');
  }
  return String(input || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .join(',');
}

function normalizeDate(input) {
  const str = String(input || '').trim();
  if (!str) return null;
  const t = new Date(str).getTime();
  if (Number.isNaN(t)) return null;
  return new Date(t).toISOString();
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const payload = verifyToken(token);
    const user = db.prepare('SELECT id, email, role FROM users WHERE id = ?').get(payload.uid);
    if (!user) return res.status(401).json({ error: 'Invalid token user' });

    req.user = user;
    next();
  } catch (_err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, now: nowIso() });
});

app.post('/api/auth/request-code', (req, res) => {
  const email = (req.body?.email || '').trim().toLowerCase();

  if (!isSchoolEmail(email)) {
    return res.status(400).json({ error: 'Only approved ZJU email domains are allowed' });
  }

  if (!checkCodeRateLimit(email)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
  }

  const code = random6Code();
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.prepare('INSERT INTO verification_codes (email, code, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    email,
    code,
    expiresAt,
    createdAt
  );

  const resp = { success: true, message: 'Verification code generated' };
  if (NODE_ENV !== 'production') resp.dev_code = code;

  // 异步发送邮件，不阻塞响应
  sendVerificationCode(email, code).catch(() => {});

  return res.json(resp);
});

app.post('/api/auth/verify-code', (req, res) => {
  const email = (req.body?.email || '').trim().toLowerCase();
  const code = (req.body?.code || '').trim();
  const password = String(req.body?.password || '');
  const role = (req.body?.role || '').trim();

  if (!isSchoolEmail(email)) {
    return res.status(400).json({ error: 'Only approved ZJU email domains are allowed' });
  }
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Invalid code format' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 chars' });
  if (!VALID_ROLES.includes(role)) {
    return res.status(400).json({ error: `Role must be one of: ${VALID_ROLES.join(', ')}` });
  }

  const row = db
    .prepare(
      `SELECT id, email, code, expires_at, used
       FROM verification_codes
       WHERE email = ? AND code = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(email, code);

  if (!row || row.used) return res.status(400).json({ error: 'Code invalid or already used' });
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Code expired' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const ts = nowIso();

  const existingUser = db.prepare('SELECT id, email, role FROM users WHERE email = ?').get(email);
  let user;

  if (existingUser) {
    db.prepare('UPDATE users SET password_hash = ?, role = ?, updated_at = ? WHERE id = ?').run(
      passwordHash,
      role,
      ts,
      existingUser.id
    );
    user = { ...existingUser, role };
  } else {
    const result = db
      .prepare(
        'INSERT INTO users (email, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(email, passwordHash, role, ts, ts);

    db.prepare('INSERT INTO profiles (user_id, meet_frequency, max_travel_hours, last_active_at) VALUES (?, ?, ?, ?)').run(
      result.lastInsertRowid,
      'monthly',
      4,
      ts
    );

    user = { id: result.lastInsertRowid, email, role };
  }

  db.prepare('UPDATE verification_codes SET used = 1 WHERE id = ?').run(row.id);

  const token = signToken(user);
  return res.json({ success: true, token, user });
});

app.post('/api/auth/login', (req, res) => {
  const email = (req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  const user = db.prepare('SELECT id, email, role, password_hash FROM users WHERE email = ?').get(email);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const ok = bcrypt.compareSync(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  db.prepare('UPDATE users SET updated_at = ? WHERE id = ?').run(nowIso(), user.id);
  db.prepare('UPDATE profiles SET last_active_at = ? WHERE user_id = ?').run(nowIso(), user.id);

  const token = signToken(user);
  return res.json({ success: true, token, user: { id: user.id, email: user.email, role: user.role } });
});

app.get('/api/me', authMiddleware, (req, res) => {
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(req.user.id);
  if (profile && profile.photos) {
    try { profile.photos = JSON.parse(profile.photos); } catch (_e) { profile.photos = []; }
  }
  return res.json({ user: req.user, profile });
});

app.put('/api/me/profile', authMiddleware, (req, res) => {
  const p = req.body || {};

  const meetFrequency = VALID_MEET_FREQUENCY.includes(p.meet_frequency) ? p.meet_frequency : 'monthly';
  const maxTravelHours = Math.max(0, Math.min(24, Number(p.max_travel_hours || 0))) || 0;

  const payload = {
    nickname: p.nickname || null,
    gender: p.gender || null,
    birth_year: Number.isInteger(p.birth_year) ? p.birth_year : null,
    campus_or_institute: p.campus_or_institute || null,
    grade: p.grade || null,
    hobbies: p.hobbies || null,
    current_status: p.current_status || null,
    current_city: p.current_city || null,
    target_cities: normalizeCsv(p.target_cities),
    future_cities: normalizeCsv(p.future_cities),
    relationship_goal: p.relationship_goal || null,
    meet_frequency: meetFrequency,
    availability_slots: normalizeCsv(p.availability_slots),
    max_travel_hours: maxTravelHours,
    next_hangzhou_date: normalizeDate(p.next_hangzhou_date),
    accepts_long_distance: p.accepts_long_distance ? 1 : 0,
    bio: p.bio || null,
    last_active_at: nowIso()
  };

  db.prepare(
    `UPDATE profiles
     SET nickname = ?, gender = ?, birth_year = ?, campus_or_institute = ?, grade = ?, hobbies = ?, current_status = ?,
         current_city = ?, target_cities = ?, future_cities = ?, relationship_goal = ?, meet_frequency = ?,
         availability_slots = ?, max_travel_hours = ?, next_hangzhou_date = ?,
         accepts_long_distance = ?, bio = ?, last_active_at = ?
     WHERE user_id = ?`
  ).run(
    payload.nickname,
    payload.gender,
    payload.birth_year,
    payload.campus_or_institute,
    payload.grade,
    payload.hobbies,
    payload.current_status,
    payload.current_city,
    payload.target_cities,
    payload.future_cities,
    payload.relationship_goal,
    payload.meet_frequency,
    payload.availability_slots,
    payload.max_travel_hours,
    payload.next_hangzhou_date,
    payload.accepts_long_distance,
    payload.bio,
    payload.last_active_at,
    req.user.id
  );

  return res.json({ success: true });
});

app.get('/api/matches', authMiddleware, (req, res) => {
  const limit = Math.min(Number(req.query.limit || 30), 60);
  const me = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(req.user.id);

  if (!me) return res.status(400).json({ error: 'Please complete profile first' });

  const candidates = db
    .prepare(
      `SELECT u.id, u.email, u.role,
              p.nickname, p.gender, p.birth_year, p.campus_or_institute, p.grade, p.hobbies, p.current_status,
              p.current_city, p.target_cities, p.future_cities, p.relationship_goal,
              p.meet_frequency, p.availability_slots, p.max_travel_hours, p.next_hangzhou_date,
              p.accepts_long_distance, p.bio, p.last_active_at
       FROM users u
       JOIN profiles p ON u.id = p.user_id
       WHERE u.id != ?
         AND u.id NOT IN (
           SELECT to_user_id FROM passes WHERE from_user_id = ?
         )
         AND u.id NOT IN (
           SELECT to_user_id FROM likes WHERE from_user_id = ?
         )`
    )
    .all(req.user.id, req.user.id, req.user.id);

  const ranked = candidates
    .map((candidate) => {
      const result = evaluateMatch(me, candidate);
      return { ...candidate, score: result.score, flags: result.flags };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => ({
      user_id: x.id,
      email_masked: x.email.replace(/(.{2}).+(@.*)/, '$1***$2'),
      role: x.role,
      nickname: x.nickname,
      gender: x.gender,
      birth_year: x.birth_year,
      campus_or_institute: x.campus_or_institute,
      grade: x.grade,
      hobbies: x.hobbies,
      current_status: x.current_status,
      current_city: x.current_city,
      target_cities: x.target_cities,
      future_cities: x.future_cities,
      relationship_goal: x.relationship_goal,
      meet_frequency: x.meet_frequency,
      availability_slots: x.availability_slots,
      max_travel_hours: x.max_travel_hours,
      next_hangzhou_date: x.next_hangzhou_date,
      accepts_long_distance: Boolean(x.accepts_long_distance),
      bio: x.bio,
      score: x.score,
      flags: x.flags
    }));

  return res.json({ matches: ranked });
});

app.post('/api/pass/:targetUserId', authMiddleware, (req, res) => {
  const targetUserId = Number(req.params.targetUserId);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ error: 'Invalid target user id' });
  }

  if (targetUserId === req.user.id) return res.status(400).json({ error: 'Cannot pass yourself' });

  db.prepare('INSERT OR IGNORE INTO passes (from_user_id, to_user_id, created_at) VALUES (?, ?, ?)').run(
    req.user.id,
    targetUserId,
    nowIso()
  );

  return res.json({ success: true });
});

// ── Like / Mutual Match ──

app.post('/api/like/:targetUserId', authMiddleware, (req, res) => {
  const targetUserId = Number(req.params.targetUserId);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ error: 'Invalid target user id' });
  }
  if (targetUserId === req.user.id) return res.status(400).json({ error: 'Cannot like yourself' });

  db.prepare('INSERT OR IGNORE INTO likes (from_user_id, to_user_id, created_at) VALUES (?, ?, ?)').run(
    req.user.id,
    targetUserId,
    nowIso()
  );

  const mutual = db
    .prepare('SELECT id FROM likes WHERE from_user_id = ? AND to_user_id = ?')
    .get(targetUserId, req.user.id);

  return res.json({ success: true, mutual: Boolean(mutual) });
});

app.get('/api/mutual-likes', authMiddleware, (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.role,
              p.nickname, p.gender, p.birth_year, p.campus_or_institute, p.grade,
              p.current_city, p.bio, p.avatar, p.hobbies
       FROM likes l1
       JOIN likes l2 ON l1.from_user_id = l2.to_user_id AND l1.to_user_id = l2.from_user_id
       JOIN users u ON u.id = l1.to_user_id
       JOIN profiles p ON p.user_id = u.id
       WHERE l1.from_user_id = ?
       ORDER BY l1.created_at DESC`
    )
    .all(req.user.id);

  const matches = rows.map((r) => ({
    user_id: r.id,
    email_masked: r.email.replace(/(.{2}).+(@.*)/, '$1***$2'),
    role: r.role,
    nickname: r.nickname,
    gender: r.gender,
    birth_year: r.birth_year,
    campus_or_institute: r.campus_or_institute,
    grade: r.grade,
    current_city: r.current_city,
    bio: r.bio,
    avatar: r.avatar,
    hobbies: r.hobbies
  }));

  return res.json({ matches });
});

// ── Messaging ──

app.post('/api/messages', authMiddleware, (req, res) => {
  const toUserId = Number(req.body?.to_user_id);
  const content = String(req.body?.content || '').trim();

  if (!Number.isInteger(toUserId) || toUserId <= 0) {
    return res.status(400).json({ error: 'Invalid target user id' });
  }
  if (!content) return res.status(400).json({ error: 'Message content is required' });
  if (content.length > 2000) return res.status(400).json({ error: 'Message too long (max 2000 chars)' });
  if (toUserId === req.user.id) return res.status(400).json({ error: 'Cannot message yourself' });

  const mutual = db
    .prepare('SELECT id FROM likes WHERE from_user_id = ? AND to_user_id = ?')
    .get(req.user.id, toUserId);
  const reverse = db
    .prepare('SELECT id FROM likes WHERE from_user_id = ? AND to_user_id = ?')
    .get(toUserId, req.user.id);

  if (!mutual || !reverse) {
    return res.status(403).json({ error: 'Can only message mutual matches' });
  }

  const result = db
    .prepare('INSERT INTO messages (from_user_id, to_user_id, content, created_at) VALUES (?, ?, ?, ?)')
    .run(req.user.id, toUserId, content, nowIso());

  return res.json({ success: true, message_id: result.lastInsertRowid });
});

app.get('/api/messages/:userId', authMiddleware, (req, res) => {
  const otherUserId = Number(req.params.userId);
  if (!Number.isInteger(otherUserId) || otherUserId <= 0) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const limit = Math.min(Number(req.query.limit || 50), 200);
  const before = req.query.before;

  let query = `
    SELECT m.id, m.from_user_id, m.to_user_id, m.content, m.read, m.created_at
    FROM messages m
    WHERE ((m.from_user_id = ? AND m.to_user_id = ?) OR (m.from_user_id = ? AND m.to_user_id = ?))`;
  const params = [req.user.id, otherUserId, otherUserId, req.user.id];

  if (before) {
    query += ' AND m.id < ?';
    params.push(Number(before));
  }

  query += ' ORDER BY m.id DESC LIMIT ?';
  params.push(limit);

  const messages = db.prepare(query).all(...params).reverse();

  db.prepare(
    `UPDATE messages SET read = 1 WHERE from_user_id = ? AND to_user_id = ? AND read = 0`
  ).run(otherUserId, req.user.id);

  return res.json({ messages });
});

app.get('/api/conversations', authMiddleware, (req, res) => {
  const rows = db
    .prepare(
      `SELECT
         u.id AS other_user_id,
         u.email,
         p.nickname,
         p.avatar,
         m.content AS last_message,
         m.created_at AS last_message_at,
         (SELECT COUNT(*) FROM messages WHERE from_user_id = u.id AND to_user_id = ? AND read = 0) AS unread_count
       FROM (
         SELECT
           CASE WHEN from_user_id = ? THEN to_user_id ELSE from_user_id END AS other_id,
           MAX(id) AS max_id
         FROM messages
         WHERE from_user_id = ? OR to_user_id = ?
         GROUP BY other_id
       ) latest
       JOIN messages m ON m.id = latest.max_id
       JOIN users u ON u.id = latest.other_id
       JOIN profiles p ON p.user_id = u.id
       ORDER BY m.created_at DESC`
    )
    .all(req.user.id, req.user.id, req.user.id, req.user.id);

  const conversations = rows.map((r) => ({
    user_id: r.other_user_id,
    nickname: r.nickname,
    avatar: r.avatar,
    email_masked: r.email.replace(/(.{2}).+(@.*)/, '$1***$2'),
    last_message: r.last_message,
    last_message_at: r.last_message_at,
    unread_count: r.unread_count
  }));

  return res.json({ conversations });
});

// ── Verification Code Login ──

app.post('/api/auth/login-code', (req, res) => {
  const email = (req.body?.email || '').trim().toLowerCase();
  const code = (req.body?.code || '').trim();

  if (!isSchoolEmail(email)) {
    return res.status(400).json({ error: 'Only approved ZJU email domains are allowed' });
  }
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Invalid code format' });

  const user = db.prepare('SELECT id, email, role FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'No account found with this email. Please register first.' });

  const row = db
    .prepare(
      `SELECT id, email, code, expires_at, used
       FROM verification_codes
       WHERE email = ? AND code = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(email, code);

  if (!row || row.used) return res.status(400).json({ error: 'Code invalid or already used' });
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Code expired' });
  }

  db.prepare('UPDATE verification_codes SET used = 1 WHERE id = ?').run(row.id);
  db.prepare('UPDATE users SET updated_at = ? WHERE id = ?').run(nowIso(), user.id);
  db.prepare('UPDATE profiles SET last_active_at = ? WHERE user_id = ?').run(nowIso(), user.id);

  const token = signToken(user);
  return res.json({ success: true, token, user: { id: user.id, email: user.email, role: user.role } });
});

// ── Forgot Password ──

app.post('/api/auth/reset-password', (req, res) => {
  const email = (req.body?.email || '').trim().toLowerCase();
  const code = (req.body?.code || '').trim();
  const newPassword = String(req.body?.new_password || '');

  if (!isSchoolEmail(email)) {
    return res.status(400).json({ error: 'Only approved ZJU email domains are allowed' });
  }
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Invalid code format' });
  if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 chars' });

  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'No account found with this email' });

  const row = db
    .prepare(
      `SELECT id, code, expires_at, used
       FROM verification_codes
       WHERE email = ? AND code = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(email, code);

  if (!row || row.used) return res.status(400).json({ error: 'Code invalid or already used' });
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Code expired' });
  }

  const passwordHash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(passwordHash, nowIso(), user.id);
  db.prepare('UPDATE verification_codes SET used = 1 WHERE id = ?').run(row.id);

  return res.json({ success: true, message: 'Password reset successfully' });
});

app.post('/api/upload/avatar', authMiddleware, upload.single('avatar'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `/uploads/${req.file.filename}`;
  db.prepare('UPDATE profiles SET avatar = ? WHERE user_id = ?').run(url, req.user.id);
  return res.json({ success: true, url });
});

app.post('/api/upload/photos', authMiddleware, upload.array('photos', 6), (req, res) => {
  if (!req.files || !req.files.length) return res.status(400).json({ error: 'No files uploaded' });
  const existing = db.prepare('SELECT photos FROM profiles WHERE user_id = ?').get(req.user.id);
  let current = [];
  try { current = JSON.parse(existing?.photos || '[]'); } catch (_e) {}
  const newUrls = req.files.map((f) => `/uploads/${f.filename}`);
  const merged = [...current, ...newUrls].slice(0, 6);
  db.prepare('UPDATE profiles SET photos = ? WHERE user_id = ?').run(JSON.stringify(merged), req.user.id);
  return res.json({ success: true, photos: merged });
});

app.delete('/api/upload/photos/:filename', authMiddleware, (req, res) => {
  const filename = req.params.filename;
  const existing = db.prepare('SELECT photos FROM profiles WHERE user_id = ?').get(req.user.id);
  let current = [];
  try { current = JSON.parse(existing?.photos || '[]'); } catch (_e) {}
  const updated = current.filter((p) => !p.includes(filename));
  db.prepare('UPDATE profiles SET photos = ? WHERE user_id = ?').run(JSON.stringify(updated), req.user.id);
  // delete file
  const filePath = path.join(uploadsDir, filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  return res.json({ success: true, photos: updated });
});

app.post('/api/report', authMiddleware, (req, res) => {
  const targetUserId = Number(req.body?.target_user_id);
  const reason = String(req.body?.reason || '').trim();

  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ error: 'Invalid target user id' });
  }
  if (!reason) return res.status(400).json({ error: 'Reason is required' });

  db.prepare(
    'INSERT INTO reports (reporter_user_id, target_user_id, reason, created_at) VALUES (?, ?, ?, ?)'
  ).run(req.user.id, targetUserId, reason, nowIso());

  return res.json({ success: true });
});

app.get('*', (_req, res) => {
  res.sendFile(path.resolve(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`[zju-match] server running at http://localhost:${PORT}`);
});
