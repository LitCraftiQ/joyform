import { NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import { getDB, rand } from '@/lib/db';
import { setSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

    if (!clientId) {
      return NextResponse.json(
        { error: 'Google sign-in is not configured.' },
        { status: 500 }
      );
    }

    const { credential } = await request.json();

    if (!credential) {
      return NextResponse.json(
        { error: 'Google credential is missing.' },
        { status: 400 }
      );
    }

    const ticket = await new OAuth2Client(clientId).verifyIdToken({
      idToken: String(credential),
      audience: clientId,
    });

    const profile = ticket.getPayload();

    if (
      !profile?.sub ||
      !profile.email ||
      !profile.email_verified
    ) {
      return NextResponse.json(
        { error: 'Your Google email is not verified.' },
        { status: 401 }
      );
    }

    const db = await getDB();
    const users = db.collection('users');

    const email = profile.email.toLowerCase();

    let user = await users.findOne({
      $or: [
        { sub: profile.sub },
        { email },
      ],
    });

    if (!user) {
      const id = rand(20);

      const newUser = {
        _id: id,
        id,
        email,
        sub: profile.sub,
        name: profile.name || '',
        picture: profile.picture || '',
        created: Date.now(),
      };

      try {
        await users.insertOne(newUser);
        user = newUser;
      } catch (error) {
        if (error.code !== 11000) throw error;

        user = await users.findOne({
          $or: [
            { sub: profile.sub },
            { email },
          ],
        });

        if (!user) throw error;
      }
    }

    await users.updateOne(
      { _id: user._id },
      {
        $set: {
          id: user._id,
          email,
          sub: profile.sub,
          name: profile.name || '',
          picture: profile.picture || '',
        },
      }
    );

    const response = NextResponse.json({
      ok: true,
      user: {
        email,
        name: profile.name || '',
      },
    });

    setSession(response, user._id);

    return response;
  } catch (error) {
    console.error('GOOGLE SIGN-IN ERROR:', error);

    return NextResponse.json(
      {
        error: 'Google sign-in failed.',
        details: error.message,
      },
      { status: 500 }
    );
  }
}


// import { NextResponse } from 'next/server';
// import { OAuth2Client } from 'google-auth-library';
// import { load, save, rand } from '@/lib/db';
// import { setSession } from '@/lib/auth';

// const CID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

// // Receives the Google ID token from the browser, verifies it with Google, then logs the person in.
// export async function POST(req) {
//   if (!CID) return NextResponse.json({ error: 'Google sign-in is not configured (NEXT_PUBLIC_GOOGLE_CLIENT_ID missing).' }, { status: 500 });
//   const { credential } = await req.json();
//   let p;
//   try {
//     const t = await new OAuth2Client(CID).verifyIdToken({ idToken: String(credential || ''), audience: CID });
//     p = t.getPayload();
//   } catch { return NextResponse.json({ error: 'Google sign-in failed. Try again.' }, { status: 401 }); }
//   if (!p?.email || !p.email_verified) return NextResponse.json({ error: 'Your Google email is not verified.' }, { status: 401 });
//   const email = p.email.toLowerCase(), d = load();
//   let u = Object.values(d.users).find((x) => x.sub === p.sub || x.email === email);
//   if (!u) { const id = rand(12); u = d.users[id] = { id, created: Date.now() }; }
//   Object.assign(u, { email, sub: p.sub, name: p.name || '', picture: p.picture || '' });
//   save(d);
//   const res = NextResponse.json({ ok: true });
//   setSession(res, u.id);
//   return res;
// }
