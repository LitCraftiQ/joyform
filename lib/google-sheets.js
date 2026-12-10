import { OAuth2Client } from 'google-auth-library';

export function getSheetsOAuthClient() {
  const clientId =
    process.env.GOOGLE_SHEETS_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  const clientSecret =
    process.env.GOOGLE_SHEETS_CLIENT_SECRET;

  const redirectUri =
    process.env.GOOGLE_SHEETS_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      'Google Sheets OAuth is not configured. Check your environment variables.'
    );
  }

  return new OAuth2Client(
    clientId,
    clientSecret,
    redirectUri
  );
}

export function getExpectedHeaders(form) {
  return [
    'Timestamp',
    ...(form.fields || []).map(
      (field) => field.label || 'Untitled question'
    ),
  ];
}

async function sheetsRequest(client, url, options = {}) {
  const response = await client.request({
    url,
    ...options,
  });

  return response.data;
}

export async function createSpreadsheet(client, form) {
  const title =
    `${form.title || 'JoyForm'} - Responses`.slice(0, 100);

  const created = await sheetsRequest(
    client,
    'https://sheets.googleapis.com/v4/spreadsheets',
    {
      method: 'POST',
      data: {
        properties: { title },
        sheets: [
          {
            properties: {
              title: 'Responses',
            },
          },
        ],
      },
    }
  );

  const spreadsheetId = created.spreadsheetId;
  const sheetTitle =
    created.sheets?.[0]?.properties?.title || 'Responses';

  await sheetsRequest(
    client,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
    {
      method: 'PUT',
      params: {
        valueInputOption: 'RAW',
      },
      data: {
        values: [getExpectedHeaders(form)],
      },
    }
  );

  return {
    spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetTitle,
  };
}

export async function connectExistingSpreadsheet(
  client,
  spreadsheetId,
  form
) {
  const base =
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;

  const metadata = await sheetsRequest(
    client,
    `${base}?fields=spreadsheetId,spreadsheetUrl,sheets.properties`
  );

  const sheetTitle =
    metadata.sheets?.[0]?.properties?.title;

  if (!sheetTitle) {
    throw new Error('The spreadsheet has no worksheet.');
  }

  const values = await sheetsRequest(
    client,
    `${base}/values/${encodeURIComponent(`${sheetTitle}!1:1`)}`
  );

  const existingHeaders = values.values?.[0] || [];
  const expectedHeaders = getExpectedHeaders(form);

  if (!existingHeaders.length) {
    await sheetsRequest(
      client,
      `${base}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
      {
        method: 'PUT',
        params: {
          valueInputOption: 'RAW',
        },
        data: {
          values: [expectedHeaders],
        },
      }
    );
  } else {
    const matches =
      existingHeaders.length === expectedHeaders.length &&
      expectedHeaders.every(
        (header, index) =>
          String(existingHeaders[index] || '').trim() === header
      );

    if (!matches) {
      throw new Error(
        `Spreadsheet headers must match: ${expectedHeaders.join(' | ')}`
      );
    }
  }

  return {
    spreadsheetId,
    spreadsheetUrl:
      metadata.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetTitle,
  };
}

export async function appendFormResponse(
  form,
  answers,
  timestamp
) {
  const connection = form.googleSheet;

  if (
    !connection?.refreshToken ||
    !connection?.spreadsheetId ||
    !connection?.sheetTitle
  ) {
    return { synced: false };
  }

  const client = getSheetsOAuthClient();

  client.setCredentials({
    refresh_token: connection.refreshToken,
  });

  const row = [
    new Date(timestamp).toISOString(),
    ...(form.fields || []).map(
      (field) => answers[field.id] ?? ''
    ),
  ];

  const range = `${connection.sheetTitle}!A:ZZ`;

  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(connection.spreadsheetId)}/values/${encodeURIComponent(range)}:append`;

  await sheetsRequest(client, url, {
    method: 'POST',
    params: {
      valueInputOption: 'RAW',
      insertDataOption: 'INSERT_ROWS',
    },
    data: {
      majorDimension: 'ROWS',
      values: [row],
    },
  });

  return {
    synced: true,
    spreadsheetUrl: connection.spreadsheetUrl,
  };
}
// import { OAuth2Client } from 'google-auth-library';

// export function getSheetsOAuthClient() {
//   const clientId =
//     process.env.GOOGLE_SHEETS_CLIENT_ID ||
//     process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

//   const clientSecret = process.env.GOOGLE_SHEETS_CLIENT_SECRET;
//   const redirectUri = process.env.GOOGLE_SHEETS_REDIRECT_URI;

//   if (!clientId || !clientSecret || !redirectUri) {
//     throw new Error('Google Sheets OAuth is not configured.');
//   }

//   return new OAuth2Client(clientId, clientSecret, redirectUri);
// }

// export function getExpectedHeaders(form) {
//   return [
//     'Timestamp',
//     ...(form.fields || []).map(
//       (field) => field.label || 'Untitled question'
//     ),
//   ];
// }

// async function sheetsRequest(client, url, options = {}) {
//   const response = await client.request({
//     url,
//     ...options,
//   });

//   return response.data;
// }

// // Automatically create a new spreadsheet.
// export async function createSpreadsheet(client, form) {
//   const title = `${form.title || 'JoyForm'} - Responses`.slice(0, 100);

//   const created = await sheetsRequest(
//     client,
//     'https://sheets.googleapis.com/v4/spreadsheets',
//     {
//       method: 'POST',
//       data: {
//         properties: { title },
//         sheets: [
//           {
//             properties: {
//               title: 'Responses',
//             },
//           },
//         ],
//       },
//     }
//   );

//   const spreadsheetId = created.spreadsheetId;
//   const sheetTitle =
//     created.sheets?.[0]?.properties?.title || 'Responses';

//   const headers = getExpectedHeaders(form);

//   await sheetsRequest(
//     client,
//     `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
//     {
//       method: 'PUT',
//       params: { valueInputOption: 'RAW' },
//       data: { values: [headers] },
//     }
//   );

//   return {
//     spreadsheetId,
//     spreadsheetUrl:
//       created.spreadsheetUrl ||
//       `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
//     sheetTitle,
//   };
// }

// // Connect an existing spreadsheet.
// export async function connectExistingSpreadsheet(
//   client,
//   spreadsheetId,
//   form
// ) {
//   const base =
//     `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;

//   const metadata = await sheetsRequest(
//     client,
//     `${base}?fields=spreadsheetId,spreadsheetUrl,sheets.properties`
//   );

//   const sheetTitle = metadata.sheets?.[0]?.properties?.title;

//   if (!sheetTitle) {
//     throw new Error('The spreadsheet has no worksheet.');
//   }

//   const values = await sheetsRequest(
//     client,
//     `${base}/values/${encodeURIComponent(`${sheetTitle}!1:1`)}`
//   );

//   const existingHeaders = values.values?.[0] || [];
//   const expectedHeaders = getExpectedHeaders(form);

//   // Add headers if the worksheet is empty.
//   if (existingHeaders.length === 0) {
//     await sheetsRequest(
//       client,
//       `${base}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
//       {
//         method: 'PUT',
//         params: { valueInputOption: 'RAW' },
//         data: { values: [expectedHeaders] },
//       }
//     );
//   } else {
//     // Prevent writing into an incompatible spreadsheet.
//     const matches =
//       existingHeaders.length === expectedHeaders.length &&
//       expectedHeaders.every(
//         (header, index) =>
//           String(existingHeaders[index] || '').trim() === header
//       );

//     if (!matches) {
//       throw new Error(
//         `Spreadsheet headers must match: ${expectedHeaders.join(' | ')}`
//       );
//     }
//   }

//   return {
//     spreadsheetId,
//     spreadsheetUrl:
//       metadata.spreadsheetUrl ||
//       `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
//     sheetTitle,
//   };
// }

// // Append every accepted submission to the bottom.
// export async function appendFormResponse(form, answers, timestamp) {
//   const connection = form.googleSheet;

//   if (
//     !connection?.refreshToken ||
//     !connection?.spreadsheetId ||
//     !connection?.sheetTitle
//   ) {
//     return { synced: false };
//   }

//   const client = getSheetsOAuthClient();

//   client.setCredentials({
//     refresh_token: connection.refreshToken,
//   });

//   const timestampText = new Date(timestamp).toLocaleString('en-GB', {
//     day: '2-digit',
//     month: '2-digit',
//     year: 'numeric',
//     hour: '2-digit',
//     minute: '2-digit',
//     second: '2-digit',
//     hour12: false,
//   });

//   const row = [
//     timestampText,
//     ...(form.fields || []).map(
//       (field) => answers[field.id] ?? ''
//     ),
//   ];

//   const range = `${connection.sheetTitle}!A:ZZ`;

//   const url =
//     `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(connection.spreadsheetId)}/values/${encodeURIComponent(range)}:append`;

//   await sheetsRequest(client, url, {
//     method: 'POST',
//     params: {
//       valueInputOption: 'RAW',
//       insertDataOption: 'INSERT_ROWS',
//     },
//     data: {
//       majorDimension: 'ROWS',
//       values: [row],
//     },
//   });

//   return {
//     synced: true,
//     spreadsheetUrl: connection.spreadsheetUrl,
//   };
// }
