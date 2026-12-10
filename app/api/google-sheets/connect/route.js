import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { getDB } from '@/lib/db';
import { getSheetsOAuthClient } from '@/lib/google-sheets';

export const runtime = 'nodejs';

function sign(value) {
  const secret = process.env.SESSION_SECRET;

  if (!secret) {
    throw new Error('SESSION_SECRET is not configured.');
  }

  return crypto
    .createHmac('sha256', secret)
    .update(value)
    .digest('hex');
}

export async function GET(request) {
  try {
    const user = await getUser();

    if (!user) {
      return NextResponse.redirect(
        new URL('/?sheetsError=Please%20sign%20in%20again.', request.url)
      );
    }

    const params = new URL(request.url).searchParams;

    const formId = params.get('formId') || '';
    const mode = params.get('mode');
    const spreadsheetUrl = params.get('spreadsheetUrl') || '';

    if (!['create', 'existing'].includes(mode)) {
      throw new Error('Invalid spreadsheet mode.');
    }

    const db = await getDB();

    const form = await db.collection('forms').findOne({
      _id: formId,
      ownerId: user.id,
    });

    if (!form) {
      throw new Error('Form not found or access denied.');
    }

    let spreadsheetId = '';

    if (mode === 'existing') {
      const match = spreadsheetUrl.match(
        /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/
      );

      if (!match) {
        throw new Error('Enter a valid Google Sheets URL.');
      }

      spreadsheetId = match[1];
    }

    const client = getSheetsOAuthClient();

    const nonce = crypto.randomBytes(24).toString('hex');

    const payload = Buffer.from(
      JSON.stringify({
        nonce,
        userId: user.id,
        formId,
        mode,
        spreadsheetId,
      })
    ).toString('base64url');

    const state = `${payload}.${sign(payload)}`;

    const googleUrl = client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: true,
      scope: [
        'https://www.googleapis.com/auth/spreadsheets',
      ],
      state,
    });

    const response = NextResponse.redirect(googleUrl);

    response.cookies.set('jf_sheets_state', nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    });

    return response;
  } catch (error) {
    console.error('Start Google Sheets OAuth error:', error);

    const url = new URL('/', request.url);

    url.searchParams.set(
      'sheetsError',
      error.message || 'Unable to start Google authorization.'
    );

    return NextResponse.redirect(url);
  }
}
// import crypto from 'crypto';
// import { NextResponse } from 'next/server';
// import { getUser } from '@/lib/auth';
// import { load } from '@/lib/db';
// import { getSheetsOAuthClient } from '@/lib/google-sheets';

// const sign = (value) =>
//   crypto
//     .createHmac(
//       'sha256',
//       process.env.SESSION_SECRET || 'dev-only-secret'
//     )
//     .update(value)
//     .digest('hex');

// export async function GET(request) {
//   const user = await getUser();

//   if (!user) {
//     return NextResponse.json(
//       { error: 'Sign in before connecting Google Sheets.' },
//       { status: 401 }
//     );
//   }

//   const { searchParams } = new URL(request.url);

//   const formId = searchParams.get('formId') || '';
//   const mode = searchParams.get('mode');
//   const spreadsheetUrl = searchParams.get('spreadsheetUrl') || '';

//   const form = load().forms[formId];

//   if (!form || form.ownerId !== user.id) {
//     return NextResponse.json(
//       { error: 'Form not found or access denied.' },
//       { status: 404 }
//     );
//   }

//   if (!['create', 'existing'].includes(mode)) {
//     return NextResponse.json(
//       { error: 'Invalid spreadsheet mode.' },
//       { status: 400 }
//     );
//   }

//   let spreadsheetId = '';

//   if (mode === 'existing') {
//     const match = spreadsheetUrl.match(
//       /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/
//     );

//     if (!match) {
//       return NextResponse.json(
//         { error: 'Enter a valid Google Sheets URL.' },
//         { status: 400 }
//       );
//     }

//     spreadsheetId = match[1];
//   }

//   try {
//     const client = getSheetsOAuthClient();

//     const nonce = crypto.randomBytes(24).toString('hex');

//     const payload = Buffer.from(
//       JSON.stringify({
//         nonce,
//         userId: user.id,
//         formId,
//         mode,
//         spreadsheetId,
//       })
//     ).toString('base64url');

//     const state = `${payload}.${sign(payload)}`;

//     const redirect = NextResponse.redirect(
//       client.generateAuthUrl({
//         access_type: 'offline',
//         prompt: 'consent',
//         include_granted_scopes: true,
//         scope: [
//           'https://www.googleapis.com/auth/spreadsheets',
//         ],
//         state,
//       })
//     );

//     redirect.cookies.set('jf_sheets_state', nonce, {
//       httpOnly: true,
//       secure: process.env.NODE_ENV === 'production',
//       sameSite: 'lax',
//       path: '/',
//       maxAge: 600,
//     });

//     return redirect;
//   } catch (error) {
//     const target = new URL('/', request.url);
//     target.searchParams.set('sheetsError', error.message);

//     return NextResponse.redirect(target);
//   }
// }
