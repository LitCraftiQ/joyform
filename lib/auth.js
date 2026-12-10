import crypto from 'crypto';
import { cookies } from 'next/headers';
import { load } from './db';
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s) { if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not set'); return 'dev-only-secret'; }
  return s;
};
const sign = (v) => crypto.createHmac('sha256', secret()).update(v).digest('hex');
export function setSession(res, uid) {
  res.cookies.set('jf_session', uid + '.' + sign(uid), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
}
export async function getUser() {
  const c = (await cookies()).get('jf_session')?.value;
  if (!c) return null;
  const [uid, sig] = c.split('.'), ok = uid && sign(uid);
  if (!sig || sig.length !== ok.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(ok))) return null;
  return load().users[uid] || null;
}
