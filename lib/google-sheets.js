
import { JWT } from 'google-auth-library';

const SHEETS_API =
  'https://sheets.googleapis.com/v4/spreadsheets';

const DRIVE_API =
  'https://www.googleapis.com/drive/v3/files';

export function getSheetsClient() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(
    /\\n/g,
    '\n'
  );

  if (!email || !key) {
    throw new Error('Google service account credentials are missing.');
  }

  return new JWT({
    email,
    key,
    scopes: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive',
    ],
  });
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
  await client.authorize();

  const response = await client.request({
    url,
    ...options,
  });

  return response.data;
}

// --------------------------------------------------
// FORMAT SPREADSHEET
// --------------------------------------------------

async function formatSpreadsheet(
  client,
  spreadsheetId,
  sheetId,
  form
) {
  const columnCount = (form.fields || []).length + 1;

  await sheetsRequest(
    client,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      data: {
        requests: [
          // Keep the header visible while scrolling.
          {
            updateSheetProperties: {
              properties: {
                sheetId,
                gridProperties: {
                  frozenRowCount: 1,
                },
              },
              fields: 'gridProperties.frozenRowCount',
            },
          },

          // Header styling only.
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: columnCount,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: {
                    red: 0.898,
                    green: 0.929,
                    blue: 0.965,
                  },
                  textFormat: {
                    foregroundColor: {
                      red: 0.14,
                      green: 0.23,
                      blue: 0.34,
                    },
                    bold: true,
                    fontSize: 11,
                  },
                  horizontalAlignment: 'LEFT',
                  verticalAlignment: 'MIDDLE',
                  wrapStrategy: 'WRAP',
                  borders: {
                    bottom: {
                      style: 'SOLID',
                      color: {
                        red: 0.78,
                        green: 0.82,
                        blue: 0.87,
                      },
                    },
                  },
                },
              },
              fields: 'userEnteredFormat',
            },
          },

          // Plain white response cells with readable text.
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 1,
                endRowIndex: 1000,
                startColumnIndex: 0,
                endColumnIndex: columnCount,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: {
                    red: 1,
                    green: 1,
                    blue: 1,
                  },
                  textFormat: {
                    foregroundColor: {
                      red: 0.16,
                      green: 0.18,
                      blue: 0.21,
                    },
                    fontSize: 10,
                  },
                  verticalAlignment: 'MIDDLE',
                  wrapStrategy: 'WRAP',
                  borders: {
                    bottom: {
                      style: 'SOLID',
                      color: {
                        red: 0.91,
                        green: 0.92,
                        blue: 0.94,
                      },
                    },
                  },
                },
              },
              fields: 'userEnteredFormat',
            },
          },

          // Readable timestamp format.
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 1,
                endRowIndex: 1000,
                startColumnIndex: 0,
                endColumnIndex: 1,
              },
              cell: {
                userEnteredFormat: {
                  numberFormat: {
                    type: 'DATE_TIME',
                    pattern: 'dd mmm yyyy, hh:mm:ss AM/PM',
                  },
                },
              },
              fields: 'userEnteredFormat.numberFormat',
            },
          },

          // Header height.
          {
            updateDimensionProperties: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: 0,
                endIndex: 1,
              },
              properties: {
                pixelSize: 44,
              },
              fields: 'pixelSize',
            },
          },

          // Comfortable response row height.
          {
            updateDimensionProperties: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: 1,
                endIndex: 1000,
              },
              properties: {
                pixelSize: 42,
              },
              fields: 'pixelSize',
            },
          },

          // Automatically size every column to its content.
          {
            autoResizeDimensions: {
              dimensions: {
                sheetId,
                dimension: 'COLUMNS',
                startIndex: 0,
                endIndex: columnCount,
              },
            },
          },
        ],
      },
    }
  );
}

// --------------------------------------------------
// SHARE SPREADSHEET WITH OWNER
// --------------------------------------------------

async function shareSpreadsheet(
  client,
  spreadsheetId,
  userEmail
) {
  if (!userEmail) {
    throw new Error(
      'The form owner email is missing. Cannot share the spreadsheet.'
    );
  }

  await sheetsRequest(
    client,
    `${DRIVE_API}/${encodeURIComponent(spreadsheetId)}/permissions`,
    {
      method: 'POST',
      params: {
        sendNotificationEmail: false,
      },
      data: {
        type: 'user',
        role: 'writer',
        emailAddress: userEmail,
      },
    }
  );
}

// --------------------------------------------------
// CREATE NEW SPREADSHEET
// --------------------------------------------------

export async function createSpreadsheet(
  client,
  form,
  userEmail
) {
  const formName = form.title || 'Untitled Form';
  const spreadsheetTitle = `${formName} - Responses`.slice(0, 100);

  const created = await sheetsRequest(
    client,
    SHEETS_API,
    {
      method: 'POST',
      data: {
        properties: {
          title: spreadsheetTitle,
        },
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
  const sheet = created.sheets?.[0]?.properties;

  if (!spreadsheetId || sheet?.sheetId === undefined) {
    throw new Error('Google could not create the spreadsheet.');
  }

  const sheetId = sheet.sheetId;
  const sheetTitle = sheet.title || 'Responses';

  // Write the form question headers.
  await sheetsRequest(
    client,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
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

  // Apply the spreadsheet formatting.
  await formatSpreadsheet(
    client,
    spreadsheetId,
    sheetId,
    form
  );

  // Share the spreadsheet with the form owner's account.
  await shareSpreadsheet(
    client,
    spreadsheetId,
    userEmail
  );

  return {
    spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetTitle,
  };
}

// --------------------------------------------------
// CONNECT EXISTING SPREADSHEET
// --------------------------------------------------

export async function connectExistingSpreadsheet(
  client,
  spreadsheetId,
  form
) {
  const base =
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}`;

  const metadata = await sheetsRequest(
    client,
    `${base}?fields=spreadsheetId,spreadsheetUrl,sheets.properties`
  );

  const sheet = metadata.sheets?.[0]?.properties;

  if (!sheet || sheet.sheetId === undefined) {
    throw new Error('The spreadsheet has no valid worksheet.');
  }

  const sheetId = sheet.sheetId;
  const sheetTitle = sheet.title;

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

  // Apply the same formatting to the existing worksheet.
  await formatSpreadsheet(
    client,
    spreadsheetId,
    sheetId,
    form
  );

  return {
    spreadsheetId,
    spreadsheetUrl:
      metadata.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetTitle,
  };
}

// --------------------------------------------------
// APPEND FORM SUBMISSION
// --------------------------------------------------

export async function appendFormResponse(
  form,
  answers,
  timestamp
) {
  const connection = form.googleSheet;

  if (
    !connection?.spreadsheetId ||
    !connection?.sheetTitle
  ) {
    return { synced: false };
  }

  const client = getSheetsClient();

  // Store timestamp as a real spreadsheet date value.
  const dateValue =
    new Date(timestamp).getTime() / 86400000 + 25569;

  const row = [
    dateValue,
    ...(form.fields || []).map(
      (field) => answers[field.id] ?? ''
    ),
  ];

  const range = `${connection.sheetTitle}!A:ZZ`;

  await sheetsRequest(
    client,
    `${SHEETS_API}/${encodeURIComponent(connection.spreadsheetId)}/values/${encodeURIComponent(range)}:append`,
    {
      method: 'POST',
      params: {
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
      },
      data: {
        majorDimension: 'ROWS',
        values: [row],
      },
    }
  );

  // Resize columns again so new answers are included.
  const metadata = await sheetsRequest(
    client,
    `${SHEETS_API}/${encodeURIComponent(connection.spreadsheetId)}?fields=sheets.properties`
  );

  const sheet = metadata.sheets?.find(
    (item) => item.properties?.title === connection.sheetTitle
  );

  if (sheet?.properties?.sheetId !== undefined) {
    const columnCount = (form.fields || []).length + 1;

    await sheetsRequest(
      client,
      `${SHEETS_API}/${encodeURIComponent(connection.spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        data: {
          requests: [
            {
              autoResizeDimensions: {
                dimensions: {
                  sheetId: sheet.properties.sheetId,
                  dimension: 'COLUMNS',
                  startIndex: 0,
                  endIndex: columnCount,
                },
              },
            },
          ],
        },
      }
    );
  }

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

//   const clientSecret =
//     process.env.GOOGLE_SHEETS_CLIENT_SECRET;

//   const redirectUri =
//     process.env.GOOGLE_SHEETS_REDIRECT_URI;

//   if (!clientId || !clientSecret || !redirectUri) {
//     throw new Error(
//       'Google Sheets OAuth is not configured. Check your environment variables.'
//     );
//   }

//   return new OAuth2Client(
//     clientId,
//     clientSecret,
//     redirectUri
//   );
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

// export async function createSpreadsheet(client, form) {
//   const title =
//     `${form.title || 'JoyForm'} - Responses`.slice(0, 100);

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

//   await sheetsRequest(
//     client,
//     `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
//     {
//       method: 'PUT',
//       params: {
//         valueInputOption: 'RAW',
//       },
//       data: {
//         values: [getExpectedHeaders(form)],
//       },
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

//   const sheetTitle =
//     metadata.sheets?.[0]?.properties?.title;

//   if (!sheetTitle) {
//     throw new Error('The spreadsheet has no worksheet.');
//   }

//   const values = await sheetsRequest(
//     client,
//     `${base}/values/${encodeURIComponent(`${sheetTitle}!1:1`)}`
//   );

//   const existingHeaders = values.values?.[0] || [];
//   const expectedHeaders = getExpectedHeaders(form);

//   if (!existingHeaders.length) {
//     await sheetsRequest(
//       client,
//       `${base}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
//       {
//         method: 'PUT',
//         params: {
//           valueInputOption: 'RAW',
//         },
//         data: {
//           values: [expectedHeaders],
//         },
//       }
//     );
//   } else {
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

// export async function appendFormResponse(
//   form,
//   answers,
//   timestamp
// ) {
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

//   const row = [
//     new Date(timestamp).toISOString(),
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