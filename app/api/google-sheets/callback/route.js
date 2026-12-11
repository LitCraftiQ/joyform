import crypto from 'crypto';
import { NextResponse } from 'next/server';

import { getUser } from '@/lib/auth';
import { getDB } from '@/lib/db';

import {
  connectExistingSpreadsheet,
  createSpreadsheet,
  getSheetsOAuthClient,
} from '@/lib/google-sheets';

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

function redirectDashboard(request, name, value) {
  const url = new URL('/', request.url);

  url.searchParams.set(name, value);

  const response = NextResponse.redirect(url);

  response.cookies.delete('jf_sheets_state');

  return response;
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;

  const code = params.get('code');
  const state = params.get('state') || '';
  const oauthError = params.get('error');

  if (oauthError) {
    return redirectDashboard(
      request,
      'sheetsError',
      'Google authorization was cancelled or denied.'
    );
  }

  if (!code || !state.includes('.')) {
    return redirectDashboard(
      request,
      'sheetsError',
      'Google did not return a valid authorization code.'
    );
  }

  try {
    const separator = state.lastIndexOf('.');

    const payload = state.slice(0, separator);
    const signature = state.slice(separator + 1);

    const expected = sign(payload);

    const validSignature =
      /^[a-f0-9]{64}$/i.test(signature) &&
      signature.length === expected.length &&
      crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expected)
      );

    const stateData = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );

    const nonce =
      request.cookies.get('jf_sheets_state')?.value;

    const user = await getUser();

    if (
      !validSignature ||
      !nonce ||
      nonce !== stateData.nonce ||
      !user ||
      user.id !== stateData.userId
    ) {
      return redirectDashboard(
        request,
        'sheetsError',
        'Authorization expired or your login session changed. Please try again.'
      );
    }

    const db = await getDB();

    const forms = db.collection('forms');

    const form = await forms.findOne({
      _id: stateData.formId,
      ownerId: user.id,
    });

    if (!form) {
      return redirectDashboard(
        request,
        'sheetsError',
        'Form not found or access denied.'
      );
    }

    const client = getSheetsOAuthClient();

    // Exchange Google's authorization code for tokens.
    const { tokens } = await client.getToken(code);

    // Google may omit refresh_token on subsequent authorizations.
    const refreshToken =
      tokens.refresh_token ||
      form.googleSheet?.refreshToken;

    if (!refreshToken) {
      throw new Error(
        'Google did not return a refresh token. Remove JoyForm access from your Google Account and connect again.'
      );
    }

    client.setCredentials({
      ...tokens,
      refresh_token: refreshToken,
    });

    // Create a spreadsheet or connect the existing one.
    let sheet;

    if (stateData.mode === 'create') {
      sheet = await createSpreadsheet(client, form);
    } else if (stateData.mode === 'existing') {
      sheet = await connectExistingSpreadsheet(
        client,
        stateData.spreadsheetId,
        form
      );
    } else {
      throw new Error('Invalid spreadsheet connection mode.');
    }

    // Save the connection permanently in MongoDB.
    const result = await forms.updateOne(
      {
        _id: form._id,
        ownerId: user.id,
      },
      {
        $set: {
          notificationEmail: user.email,
        
          googleSheet: {
            ...sheet,
            refreshToken,
            connectedAt: Date.now(),
            lastSyncAt: null,
            lastSyncError: '',
          },
        },
      }
    );

    if (!result.matchedCount) {
      throw new Error('Unable to save the Google Sheets connection.');
    }

    return redirectDashboard(
      request,
      'sheetsConnected',
      form.id
    );
  } catch (error) {
    console.error('Google Sheets callback failed:', error);

    return redirectDashboard(
      request,
      'sheetsError',
      error.message || 'Unable to connect Google Sheets.'
    );
  }
}
// import crypto from 'crypto';
// import { NextResponse } from 'next/server';
// import { getUser } from '@/lib/auth';
// import { load, save } from '@/lib/db';

// import {
//   connectExistingSpreadsheet,
//   createSpreadsheet,
//   getSheetsOAuthClient,
// } from '@/lib/google-sheets';

// const sign = (value) =>
//   crypto
//     .createHmac(
//       'sha256',
//       process.env.SESSION_SECRET || 'dev-only-secret'
//     )
//     .update(value)
//     .digest('hex');

// function dashboardUrl(request, name, value) {
//   const url = new URL('/', request.url);
//   url.searchParams.set(name, value);

//   return NextResponse.redirect(url);
// }

// export async function GET(request) {
//   const { searchParams } = new URL(request.url);

//   const code = searchParams.get('code');
//   const state = searchParams.get('state') || '';
//   const oauthError = searchParams.get('error');

//   if (oauthError) {
//     return dashboardUrl(
//       request,
//       'sheetsError',
//       'Google authorization was cancelled or denied.'
//     );
//   }

//   if (!code || !state.includes('.')) {
//     return dashboardUrl(
//       request,
//       'sheetsError',
//       'Google Sheets authorization could not be verified.'
//     );
//   }

//   const [payload, signature] = state.split('.');
//   const expected = sign(payload);

//   const validSignature =
//     signature &&
//     signature.length === expected.length &&
//     crypto.timingSafeEqual(
//       Buffer.from(signature),
//       Buffer.from(expected)
//     );

//   let stateData;

//   try {
//     stateData = JSON.parse(
//       Buffer.from(payload, 'base64url').toString()
//     );
//   } catch {}

//   const nonce = request.cookies.get('jf_sheets_state')?.value;
//   const user = await getUser();

//   if (
//     !validSignature ||
//     !stateData ||
//     !nonce ||
//     nonce !== stateData.nonce ||
//     !user ||
//     user.id !== stateData.userId
//   ) {
//     const response = dashboardUrl(
//       request,
//       'sheetsError',
//       'Google Sheets authorization expired. Please try again.'
//     );

//     response.cookies.delete('jf_sheets_state');
//     return response;
//   }

//   const d = load();
//   const form = d.forms[stateData.formId];

//   if (!form || form.ownerId !== user.id) {
//     const response = dashboardUrl(
//       request,
//       'sheetsError',
//       'Form not found or access denied.'
//     );

//     response.cookies.delete('jf_sheets_state');
//     return response;
//   }

//   try {
//     const client = getSheetsOAuthClient();

//     const { tokens } = await client.getToken(code);

//     const refreshToken =
//       tokens.refresh_token ||
//       form.googleSheet?.refreshToken;

//     if (!refreshToken) {
//       throw new Error(
//         'Google did not provide a refresh token. Revoke JoyForm access in your Google Account and connect again.'
//       );
//     }

//     client.setCredentials({
//       refresh_token: refreshToken,
//     });

//     const sheet =
//       stateData.mode === 'create'
//         ? await createSpreadsheet(client, form)
//         : await connectExistingSpreadsheet(
//             client,
//             stateData.spreadsheetId,
//             form
//           );

//     form.googleSheet = {
//       ...sheet,
//       refreshToken,
//       connectedAt: Date.now(),
//       lastSyncAt: null,
//       lastSyncError: '',
//     };

//     save(d);

//     const response = dashboardUrl(
//       request,
//       'sheetsConnected',
//       form.id
//     );

//     response.cookies.delete('jf_sheets_state');

//     return response;
//   } catch (error) {
//     console.error('Google Sheets connection failed:', error);

//     const response = dashboardUrl(
//       request,
//       'sheetsError',
//       error.message || 'Unable to connect Google Sheets.'
//     );

//     response.cookies.delete('jf_sheets_state');

//     return response;
//   }
// }
