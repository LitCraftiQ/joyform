
import { NextResponse } from 'next/server';
import { getDB } from '@/lib/db';
import { dupId } from '@/lib/dedupe';
import { appendFormResponse } from '@/lib/google-sheets';

export const runtime = 'nodejs';


async function notify(form, answers) {
  const recipient = form.notificationEmail || form.email;

  if (!process.env.SMTP_HOST) {
    console.error('Email failed: SMTP_HOST is missing.');
    return;
  }

  if (!recipient) {
    console.error('Email failed: no recipient email is configured.');
    return;
  }

  try {
    const nodemailer = (await import('nodemailer')).default;

    const port = Number(process.env.SMTP_PORT || 587);

    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
    });

    console.log('Checking SMTP connection...');

    await transport.verify();

    console.log('SMTP connection verified.');

    const spreadsheetUrl =
      form.googleSheet?.spreadsheetUrl ||
      (form.googleSheet?.spreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${form.googleSheet.spreadsheetId}/edit`
        : '');

    const escapeHtml = (value) =>
      String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]);

    const details = (form.fields || [])
      .map((field) =>
        `${field.label}: ${answers[field.id] || ''}`
      )
      .join('\n');

    const htmlDetails = (form.fields || [])
      .map((field) =>
        `<p><strong>${escapeHtml(field.label)}:</strong> ${escapeHtml(answers[field.id] || '')}</p>`
      )
      .join('');

    const result = await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipient,
      subject: `New response: ${form.title}`,

      text: `
A new response has been received for ${form.title}.

Your live Google Spreadsheet:
${spreadsheetUrl || 'Google Spreadsheet is not connected.'}

Response details:
${details}
      `,

      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;">
          <h2>New Form Response</h2>

          <p>A new response has been received for
          <strong>${escapeHtml(form.title)}</strong>.</p>

          ${
            spreadsheetUrl
              ? `<p>
                  <a href="${escapeHtml(spreadsheetUrl)}"
                    style="background:#1a73e8;color:white;
                    padding:12px 20px;text-decoration:none;
                    border-radius:5px;display:inline-block;">
                    Open Live Google Spreadsheet
                  </a>
                </p>`
              : '<p>Google Spreadsheet is not connected.</p>'
          }

          <h3>Response Details</h3>
          ${htmlDetails}
        </div>
      `,
    });

    console.log('Email accepted by SMTP server:', {
      recipient,
      messageId: result.messageId,
      accepted: result.accepted,
      rejected: result.rejected,
    });

  } catch (error) {
    console.error('Email notification failed:', {
      message: error.message,
      code: error.code,
      command: error.command,
      response: error.response,
    });
  }
}

// async function notify(form, answers) {
//   if (!process.env.SMTP_HOST) {
//     console.error('Email failed: SMTP_HOST is missing.');
//     return;
//   }

//   if (!form.email) {
//     console.error('Email failed: form.email is missing.');
//     return;
//   }

//   try {
//     const nodemailer = (await import('nodemailer')).default;

//     const transport = nodemailer.createTransport({
//       host: process.env.SMTP_HOST,
//       port: Number(process.env.SMTP_PORT || 587),
//       secure: Number(process.env.SMTP_PORT || 587) === 465,
//       auth: process.env.SMTP_USER
//         ? {
//             user: process.env.SMTP_USER,
//             pass: process.env.SMTP_PASS,
//           }
//         : undefined,
//     });

//     const spreadsheetUrl =
//       form.googleSheet?.spreadsheetUrl ||
//       (form.googleSheet?.spreadsheetId
//         ? `https://docs.google.com/spreadsheets/d/${form.googleSheet.spreadsheetId}/edit`
//         : '');

//     const details = (form.fields || [])
//       .map(
//         (field) =>
//           `${field.label}: ${answers[field.id] || ''}`
//       )
//       .join('\n');

//     await transport.sendMail({
//       from: process.env.SMTP_FROM || process.env.SMTP_USER,
//       to: form.notificationEmail || form.email,
//       subject: `New response: ${form.title}`,

//       text: `
// A new response has been received for ${form.title}.

// Your live Google Spreadsheet:
// ${spreadsheetUrl || 'Google Spreadsheet is not connected.'}

// Response details:
// ${details}
//       `,

//       html: `
//         <div style="font-family:Arial,sans-serif;padding:20px;">
//           <h2>New Form Response</h2>

//           <p>A new response has been received for
//           <strong>${form.title}</strong>.</p>

//           ${
//             spreadsheetUrl
//               ? `<p>
//                   <a href="${spreadsheetUrl}"
//                     style="background:#1a73e8;color:white;
//                     padding:12px 20px;text-decoration:none;
//                     border-radius:5px;display:inline-block;">
//                     Open Live Google Spreadsheet
//                   </a>
//                 </p>`
//               : '<p>Google Spreadsheet is not connected.</p>'
//           }

//           <h3>Response Details</h3>

//           ${details
//             .split('\n')
//             .map(
//               (line) =>
//                 `<p>${line.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`
//             )
//             .join('')}
//         </div>
//       `,
//     });

//     console.log('Email notification sent to:', form.email);

//   } catch (error) {
//     console.error('Email notification failed:', error);
//   }
// }


export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const db = await getDB();

    const form = await db.collection('forms').findOne({ _id: id });

    if (!form) {
      return NextResponse.json({ error: 'not found' }, { status: 404 });
    }

    const body = await request.json();
    const raw = body.answers || {};
    const answers = {};

    for (const field of form.fields || []) {
      answers[field.id] = String(raw[field.id] ?? '').trim().slice(0, 5000);
    }

    const missing = (form.fields || []).find(
      (field) => field.required && !answers[field.id]
    );

    if (missing) {
      return NextResponse.json(
        { error: `Please fill in "${missing.label}"` },
        { status: 400 }
      );
    }

    const submissionId = dupId(form, answers);

    const submission = {
      _id: submissionId,
      id: submissionId,
      formId: id,
      answers,
      at: Date.now(),
      status: 'New',
      note: '',
      dups: 0,
    };

    let inserted = false;

    try {
      const result = await db.collection('submissions').updateOne(
        { _id: submissionId },
        { $setOnInsert: submission },
        { upsert: true }
      );

      inserted = result.upsertedCount === 1;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }

    if (!inserted) {
      await db.collection('submissions').updateOne(
        { _id: submissionId },
        { $inc: { dups: 1 } }
      );

      return NextResponse.json({ duplicate: true });
    }

    if (form.googleSheet?.refreshToken) {
      try {
        await appendFormResponse(form, answers, submission.at);

        await db.collection('forms').updateOne(
          { _id: id },
          {
            $set: {
              'googleSheet.lastSyncAt': Date.now(),
              'googleSheet.lastSyncError': '',
            },
          }
        );
      } catch (error) {
        console.error('Google Sheets sync failed:', error);

        await db.collection('forms').updateOne(
          { _id: id },
          {
            $set: {
              'googleSheet.lastSyncError':
                error.message || 'Google Sheets sync failed.',
            },
          }
        );
      }
    }

    
// Send notification only once per form.
// MongoDB makes this check atomic, preventing duplicate emails.
const notificationClaim = await db.collection('forms').updateOne(
  {
    _id: id,
    notificationSent: { $ne: true },
  },
  {
    $set: {
      notificationSent: true,
      notificationSentAt: Date.now(),
    },
  }
);

if (notificationClaim.modifiedCount === 1) {
  console.log('First response: sending notification email.');
  await notify(form, answers);
} else {
  console.log('Notification already sent for this form. Skipping email.');
}


    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Submit response error:', error);

    return NextResponse.json(
      { error: 'Unable to submit your response. Please try again.' },
      { status: 500 }
    );
  }
}
