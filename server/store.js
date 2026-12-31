// Lightweight durable JSON store for HeartSync.
// Keeps normalised collections in memory and persists atomically to disk.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = process.env.HEARTSYNC_DATA_DIR || path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'heartsync.json');

const EMPTY = () => ({
  version: 1,
  users: {},
  sessions: {},
  threads: {},
  messages: {},
  memories: {},
  blocks: {},
  reports: [],
  events: [],
  meta: {}
});

function load() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return { ...EMPTY(), ...parsed };
    }
  } catch (err) {
    console.error('[store] failed to load state, starting fresh:', err.message);
  }
  return EMPTY();
}

export const db = load();
let timer = null;

export function uid(prefix) {
  return `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${DATA_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.error('[store] save failed:', err.message);
    }
  }, 60);
  if (typeof timer.unref === 'function') timer.unref();
}

export function saveNow() {
  if (timer) { clearTimeout(timer); timer = null; }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.error('[store] flush failed:', err.message);
  }
}

process.on('exit', saveNow);
process.on('SIGINT', () => { saveNow(); process.exit(0); });
process.on('SIGTERM', () => { saveNow(); process.exit(0); });

export function dataFilePath() { return DATA_FILE; }
