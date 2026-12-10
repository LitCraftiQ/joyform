// Simple JSON-file store so the project runs with zero setup.
// For production/Vercel, replace load()/save() with Postgres, Supabase, etc. (see README).
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
const file = path.join(process.cwd(), 'data', 'db.json');
export const load = () => { try { return { forms: {}, subs: {}, users: {}, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { return { forms: {}, subs: {}, users: {} }; } };
export const save = (d) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(d, null, 2)); };
export const rand = (n) => [...crypto.randomBytes(n * 2)].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('').slice(0, n);
