import { NextResponse } from 'next/server';
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set('jf_session', '', { path: '/', maxAge: 0 });
  return res;
}
