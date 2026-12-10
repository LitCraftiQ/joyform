
import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { getDB } from '@/lib/db';
import {
  getSheetsClient,
  createSpreadsheet,
  connectExistingSpreadsheet,
} from '@/lib/google-sheets';

export const runtime = 'nodejs';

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

    const client = getSheetsClient();

    let connection;

    if (mode === 'create') {
      connection = await createSpreadsheet(
        client,
        form,
        user.email
      );
    } else {
      const match = spreadsheetUrl.match(
        /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/
      );

      if (!match) {
        throw new Error('Enter a valid Google Sheets URL.');
      }

      connection = await connectExistingSpreadsheet(
        client,
        match[1],
        form
      );
    }

    await db.collection('forms').updateOne(
      {
        _id: form._id,
        ownerId: user.id,
      },
      {
        $set: {
          googleSheet: {
            ...connection,
            connectedAt: new Date(),
            serviceAccount: true,
          },
        },
      }
    );

    const url = new URL('/', request.url);
    url.searchParams.set('sheetsConnected', formId);

    return NextResponse.redirect(url);
  } catch (error) {
    console.error('Google Sheets connection error:', error);

    const url = new URL('/', request.url);

    url.searchParams.set(
      'sheetsError',
      error.message || 'Unable to connect Google Sheets.'
    );

    return NextResponse.redirect(url);
  }
}



// import crypto from 'crypto';
// import { NextResponse } from 'next/server';
// import { getUser } from '@/lib/auth';
// import { getDB } from '@/lib/db';
// import { getSheetsOAuthClient } from '@/lib/google-sheets';

// export const runtime = 'nodejs';

// function sign(value) {
//   const secret = process.env.SESSION_SECRET;

//   if (!secret) {
//     throw new Error('SESSION_SECRET is not configured.');
//   }

//   return crypto
//     .createHmac('sha256', secret)
//     .update(value)
//     .digest('hex');
// }

// export async function GET(request) {
//   try {
//     const user = await getUser();

//     if (!user) {
//       return NextResponse.redirect(
//         new URL('/?sheetsError=Please%20sign%20in%20again.', request.url)
//       );
//     }

//     const params = new URL(request.url).searchParams;

//     const formId = params.get('formId') || '';
//     const mode = params.get('mode');
//     const spreadsheetUrl = params.get('spreadsheetUrl') || '';

//     if (!['create', 'existing'].includes(mode)) {
//       throw new Error('Invalid spreadsheet mode.');
//     }

//     const db = await getDB();

//     const form = await db.collection('forms').findOne({
//       _id: formId,
//       ownerId: user.id,
//     });

//     if (!form) {
//       throw new Error('Form not found or access denied.');
//     }

//     let spreadsheetId = '';

//     if (mode === 'existing') {
//       const match = spreadsheetUrl.match(
//         /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/
//       );

//       if (!match) {
//         throw new Error('Enter a valid Google Sheets URL.');
//       }

//       spreadsheetId = match[1];
//     }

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

//     const redirectUri = process.env.GOOGLE_SHEETS_REDIRECT_URI;

// if (
//   redirectUri !==
//   'https://joyform.vercel.app/api/google-sheets/callback'
// ) {
//   throw new Error(`Unexpected Google Sheets redirect URI: ${redirectUri}`);
// }

// const googleUrl = client.generateAuthUrl({
//   redirect_uri: redirectUri,
//   access_type: 'offline',
//   prompt: 'consent',
//   include_granted_scopes: true,
//   scope: [
//     'https://www.googleapis.com/auth/spreadsheets',
//   ],
//   state,
// });

// console.log('Google Sheets OAuth request:', {
//   redirectUri,
//   clientIdConfigured: !!process.env.GOOGLE_SHEETS_CLIENT_ID,
//   clientSecretConfigured: !!process.env.GOOGLE_SHEETS_CLIENT_SECRET,
// });

//     const response = NextResponse.redirect(googleUrl);

//     response.cookies.set('jf_sheets_state', nonce, {
//       httpOnly: true,
//       secure: process.env.NODE_ENV === 'production',
//       sameSite: 'lax',
//       path: '/',
//       maxAge: 600,
//     });

//     return response;
//   } catch (error) {
//     console.error('Start Google Sheets OAuth error:', error);

//     const url = new URL('/', request.url);

//     url.searchParams.set(
//       'sheetsError',
//       error.message || 'Unable to start Google authorization.'
//     );

//     return NextResponse.redirect(url);
//   }
// }