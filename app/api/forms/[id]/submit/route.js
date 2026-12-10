
import { NextResponse } from 'next/server';
import { getDB } from '@/lib/db';
import { dupId } from '@/lib/dedupe';
import { appendFormResponse } from '@/lib/google-sheets';

export const runtime = 'nodejs';


async function notify(form, answers) {
  if (!process.env.SMTP_HOST || !form.email) return;

  try {
    const nodemailer = (await import('nodemailer')).default;

    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
    });

    const spreadsheetUrl = form.googleSheet?.spreadsheetUrl;

    const answerText = (form.fields || [])
      .map((field) => `${field.label}: ${answers[field.id] || ''}`)
      .join('\n');

    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: form.email,
      subject: `New response: ${form.title}`,
      text: [
        `A new response was received for ${form.title}.`,
        '',
        answerText,
        '',
        spreadsheetUrl
          ? `Open your spreadsheet: ${spreadsheetUrl}`
          : 'No Google spreadsheet is connected yet.',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;color:#273142;">
          <h2>New form response</h2>
          <p>A new response was received for <strong>${form.title}</strong>.</p>
          ${
            spreadsheetUrl
              ? `<p><a href="${spreadsheetUrl}" style="display:inline-block;padding:12px 20px;background:#315BCE;color:#fff;text-decoration:none;border-radius:6px;">Open Spreadsheet</a></p>`
              : '<p>No Google spreadsheet is connected yet.</p>'
          }
        </div>
      `,
    });
  } catch (error) {
    console.error('Email notification failed:', error);
  }
}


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

    // if (form.googleSheet?.refreshToken) {
    //   try {
    //     await appendFormResponse(form, answers, submission.at);

    //     await db.collection('forms').updateOne(
    //       { _id: id },
    //       {
    //         $set: {
    //           'googleSheet.lastSyncAt': Date.now(),
    //           'googleSheet.lastSyncError': '',
    //         },
    //       }
    //     );
    //   } catch (error) {
    //     console.error('Google Sheets sync failed:', error);

    //     await db.collection('forms').updateOne(
    //       { _id: id },
    //       {
    //         $set: {
    //           'googleSheet.lastSyncError':
    //             error.message || 'Google Sheets sync failed.',
    //         },
    //       }
    //     );
    //   }
    // }

    if (form.googleSheet?.spreadsheetId) {
      try {
        await appendFormResponse(
          form,
          answers,
          submission.at
        );
      } catch (error) {
        console.error('Google Sheets sync error:', error);
    
        await db.collection('forms').updateOne(
          { _id: form._id },
          {
            $set: {
              'googleSheet.lastSyncError': error.message,
            },
          }
        );
      }
    }

    await notify(form, answers);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Submit response error:', error);

    return NextResponse.json(
      { error: 'Unable to submit your response. Please try again.' },
      { status: 500 }
    );
  }
}
