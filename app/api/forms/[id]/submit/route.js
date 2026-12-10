
import { NextResponse } from 'next/server';
import { load, save } from '@/lib/db';
import { dupId } from '@/lib/dedupe';
import { appendFormResponse } from '@/lib/google-sheets';

async function notify(form, answers) {
  if (!process.env.SMTP_HOST || !form.email) return;

  try {
    const nm = (await import('nodemailer')).default;

    const transport = nm.createTransport({
      host: process.env.SMTP_HOST,
      port: +(process.env.SMTP_PORT || 587),
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
    });

    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: form.email,
      subject: `New response: ${form.title}`,
      text: form.fields
        .map((f) => `${f.label}: ${answers[f.id] || ''}`)
        .join('\n'),
    });
  } catch (error) {
    console.error('Mail failed:', error.message);
  }
}

export async function POST(req, { params }) {
  const { id } = await params;

  const d = load();
  const form = d.forms[id];

  if (!form) {
    return NextResponse.json(
      { error: 'Form not found.' },
      { status: 404 }
    );
  }

  const body = await req.json();
  const raw = body.answers || {};
  const answers = {};

  for (const field of form.fields) {
    answers[field.id] = String(raw[field.id] ?? '')
      .trim()
      .slice(0, 5000);
  }

  const missing = form.fields.find(
    (field) => field.required && !answers[field.id]
  );

  if (missing) {
    return NextResponse.json(
      { error: `Please fill in "${missing.label}"` },
      { status: 400 }
    );
  }

  const sid = dupId(form, answers);

  // Do not sync duplicate submissions.
  if (d.subs[sid]) {
    d.subs[sid].dups = (d.subs[sid].dups || 0) + 1;
    save(d);

    return NextResponse.json({ duplicate: true });
  }

  const timestamp = Date.now();

  // Save response in JoyForm first.
  d.subs[sid] = {
    id: sid,
    formId: id,
    answers,
    at: timestamp,
    status: 'New',
    note: '',
    dups: 0,
  };

  save(d);

  // Google Sheets synchronization.
  let sheetSynced = false;

  if (form.googleSheet?.refreshToken) {
    try {
      await appendFormResponse(form, answers, timestamp);

      const latest = load();

      if (latest.forms[id]?.googleSheet) {
        latest.forms[id].googleSheet.lastSyncAt = Date.now();
        latest.forms[id].googleSheet.lastSyncError = '';

        save(latest);
      }

      sheetSynced = true;
    } catch (error) {
      console.error('Google Sheets sync failed:', error);

      const latest = load();

      if (latest.forms[id]?.googleSheet) {
        latest.forms[id].googleSheet.lastSyncError =
          error.message || 'Google Sheets sync failed.';

        save(latest);
      }
    }
  }

  // Existing email notification.
  notify(form, answers);

  return NextResponse.json({
    ok: true,
    sheetSynced,
  });
}
