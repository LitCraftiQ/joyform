import crypto from 'crypto';
import { cookies } from 'next/headers';
import { getDB } from './db';

function getSecret() {
  const secret = process.env.SESSION_SECRET;

  if (!secret) {
    throw new Error('SESSION_SECRET is not configured.');
  }

  return secret;
}

function sign(value) {
  return crypto
    .createHmac('sha256', getSecret())
    .update(value)
    .digest('hex');
}

export function setSession(response, userId) {
  response.cookies.set(
    'jf_session',
    `${userId}.${sign(userId)}`,
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    }
  );
}

export async function getUser() {
  const cookieStore = await cookies();
  const session = cookieStore.get('jf_session')?.value;

  if (!session) return null;

  const separator = session.lastIndexOf('.');

  if (separator < 1) return null;

  const userId = session.slice(0, separator);
  const signature = session.slice(separator + 1);

  const expected = sign(userId);

  if (
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected)
    )
  ) {
    return null;
  }

  const db = await getDB();

  return db.collection('users').findOne(
    { _id: userId },
    { projection: { _id: 0 } }
  );
}