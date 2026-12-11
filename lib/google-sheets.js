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

  const headers = getExpectedHeaders(form);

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
  const sheet = created.sheets?.[0]?.properties;
  const sheetId = sheet?.sheetId;
  const sheetTitle = sheet?.title || 'Responses';

  if (!spreadsheetId || sheetId === undefined) {
    throw new Error('Google did not return the spreadsheet details.');
  }

  // Insert headers first
  await sheetsRequest(
    client,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetTitle}!A1`)}`,
    {
      method: 'PUT',
      params: {
        valueInputOption: 'RAW',
      },
      data: {
        values: [headers],
      },
    }
  );

  // Apply spreadsheet formatting
  await formatSpreadsheet(
    client,
    spreadsheetId,
    sheetId,
    headers.length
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
    new Date(timestamp).getTime() / 86400000 + 25569,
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

  const metadata = await sheetsRequest(
    client,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(connection.spreadsheetId)}?fields=sheets.properties`
  );
  
  const sheet = metadata.sheets?.find(
    (item) => item.properties.title === connection.sheetTitle
  );
  
  if (sheet) {
    await formatSpreadsheet(
      client,
      connection.spreadsheetId,
      sheet.properties.sheetId,
      getExpectedHeaders(form).length
    );
  }

  return {
    synced: true,
    spreadsheetUrl: connection.spreadsheetUrl,
  };
}


async function formatSpreadsheet(
  client,
  spreadsheetId,
  sheetId,
  columnCount
) {
  const requests = [
    // 1. Clear old formatting
    {
      repeatCell: {
        range: { sheetId },
        cell: {
          userEnteredFormat: {},
        },
        fields: 'userEnteredFormat',
      },
    },

    // 2. Style the header row only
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
              red: 0.85,
              green: 0.92,
              blue: 0.98,
            },
            textFormat: {
              foregroundColor: {
                red: 0.12,
                green: 0.22,
                blue: 0.35,
              },
              bold: true,
              fontSize: 11,
              fontFamily: 'Arial',
            },
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'WRAP',
          },
        },
        fields: 'userEnteredFormat',
      },
    },

    // 3. Keep all response cells white and readable
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 1,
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
                red: 0.15,
                green: 0.15,
                blue: 0.15,
              },
              bold: false,
              fontSize: 10,
              fontFamily: 'Arial',
            },
            verticalAlignment: 'TOP',
            wrapStrategy: 'WRAP',
          },
        },
        fields: 'userEnteredFormat',
      },
    },

    // 4. Format timestamp as a readable date and time
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: {
              type: 'DATE_TIME',
              pattern: 'dd mmm yyyy, hh:mm:ss',
            },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
          },
        },
        fields:
          'userEnteredFormat.numberFormat,userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment',
      },
    },

    // 5. Freeze the first row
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

    // 6. Give the header enough height
    {
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'ROWS',
          startIndex: 0,
          endIndex: 1,
        },
        properties: {
          pixelSize: 45,
        },
        fields: 'pixelSize',
      },
    },

    // 7. Give every column a comfortable width
    {
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: columnCount,
        },
        properties: {
          pixelSize: 220,
        },
        fields: 'pixelSize',
      },
    },

    // 8. Give timestamp extra width
    {
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: 1,
        },
        properties: {
          pixelSize: 260,
        },
        fields: 'pixelSize',
      },
    },

    // 9. Automatically resize response rows
    {
      autoResizeDimensions: {
        dimensions: {
          sheetId,
          dimension: 'ROWS',
          startIndex: 1,
        },
      },
    },

    // 10. Add subtle borders
    {
      updateBorders: {
        range: {
          sheetId,
          startRowIndex: 0,
          startColumnIndex: 0,
          endColumnIndex: columnCount,
        },
        innerHorizontal: {
          style: 'SOLID',
          color: {
            red: 0.88,
            green: 0.90,
            blue: 0.92,
          },
        },
        innerVertical: {
          style: 'SOLID',
          color: {
            red: 0.88,
            green: 0.90,
            blue: 0.92,
          },
        },
        bottom: {
          style: 'SOLID',
          color: {
            red: 0.82,
            green: 0.85,
            blue: 0.88,
          },
        },
      },
    },
  ];

  await sheetsRequest(
    client,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      data: { requests },
    }
  );
}



