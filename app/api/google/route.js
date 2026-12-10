import { NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import { load, save, rand } from '@/lib/db';
import { setSession } from '@/lib/auth';

const CID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

// Receives the Google ID token from the browser, verifies it with Google, then logs the person in.
export async function POST(req) {
  if (!CID) return NextResponse.json({ error: 'Google sign-in is not configured (NEXT_PUBLIC_GOOGLE_CLIENT_ID missing).' }, { status: 500 });
  const { credential } = await req.json();
  let p;
  try {
    const t = await new OAuth2Client(CID).verifyIdToken({ idToken: String(credential || ''), audience: CID });
    p = t.getPayload();
  } catch { return NextResponse.json({ error: 'Google sign-in failed. Try again.' }, { status: 401 }); }
  if (!p?.email || !p.email_verified) return NextResponse.json({ error: 'Your Google email is not verified.' }, { status: 401 });
  const email = p.email.toLowerCase(), d = load();
  let u = Object.values(d.users).find((x) => x.sub === p.sub || x.email === email);
  if (!u) { const id = rand(12); u = d.users[id] = { id, created: Date.now() }; }
  Object.assign(u, { email, sub: p.sub, name: p.name || '', picture: p.picture || '' });
  save(d);
  const res = NextResponse.json({ ok: true });
  setSession(res, u.id);
  return res;
}
