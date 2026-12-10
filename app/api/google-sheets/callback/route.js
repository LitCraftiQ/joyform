
import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { load, save } from '@/lib/db';

import {
  connectExistingSpreadsheet,
  createSpreadsheet,
  getSheetsOAuthClient,
} from '@/lib/google-sheets';

const sign = (value) =>
  crypto
    .createHmac(
      'sha256',
      process.env.SESSION_SECRET || 'dev-only-secret'
    )
    .update(value)
    .digest('hex');

function dashboardUrl(request, name, value) {
  const url = new URL('/', request.url);
  url.searchParams.set(name, value);

  return NextResponse.redirect(url);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);

  const code = searchParams.get('code');
  const state = searchParams.get('state') || '';
  const oauthError = searchParams.get('error');

  if (oauthError) {
    return dashboardUrl(
      request,
      'sheetsError',
      'Google authorization was cancelled or denied.'
    );
  }

  if (!code || !state.includes('.')) {
    return dashboardUrl(
      request,
      'sheetsError',
      'Google Sheets authorization could not be verified.'
    );
  }

  const [payload, signature] = state.split('.');
  const expected = sign(payload);

  const validSignature =
    signature &&
    signature.length === expected.length &&
    crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected)
    );

  let stateData;

  try {
    stateData = JSON.parse(
      Buffer.from(payload, 'base64url').toString()
    );
  } catch {}

  const nonce = request.cookies.get('jf_sheets_state')?.value;
  const user = await getUser();

  if (
    !validSignature ||
    !stateData ||
    !nonce ||
    nonce !== stateData.nonce ||
    !user ||
    user.id !== stateData.userId
  ) {
    const response = dashboardUrl(
      request,
      'sheetsError',
      'Google Sheets authorization expired. Please try again.'
    );

    response.cookies.delete('jf_sheets_state');
    return response;
  }

  const d = load();
  const form = d.forms[stateData.formId];

  if (!form || form.ownerId !== user.id) {
    const response = dashboardUrl(
      request,
      'sheetsError',
      'Form not found or access denied.'
    );

    response.cookies.delete('jf_sheets_state');
    return response;
  }

  try {
    const client = getSheetsOAuthClient();

    const { tokens } = await client.getToken(code);

    const refreshToken =
      tokens.refresh_token ||
      form.googleSheet?.refreshToken;

    if (!refreshToken) {
      throw new Error(
        'Google did not provide a refresh token. Revoke JoyForm access in your Google Account and connect again.'
      );
    }

    client.setCredentials({
      refresh_token: refreshToken,
    });

    const sheet =
      stateData.mode === 'create'
        ? await createSpreadsheet(client, form)
        : await connectExistingSpreadsheet(
            client,
            stateData.spreadsheetId,
            form
          );

    form.googleSheet = {
      ...sheet,
      refreshToken,
      connectedAt: Date.now(),
      lastSyncAt: null,
      lastSyncError: '',
    };

    save(d);

    const response = dashboardUrl(
      request,
      'sheetsConnected',
      form.id
    );

    response.cookies.delete('jf_sheets_state');

    return response;
  } catch (error) {
    console.error('Google Sheets connection failed:', error);

    const response = dashboardUrl(
      request,
      'sheetsError',
      error.message || 'Unable to connect Google Sheets.'
    );

    response.cookies.delete('jf_sheets_state');

    return response;
  }
}
