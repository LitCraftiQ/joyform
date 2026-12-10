
import { NextResponse } from 'next/server';
import { load, save, rand } from '@/lib/db';
import { getUser } from '@/lib/auth';

export async function GET() {
  const user = await getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'auth' },
      { status: 401 }
    );
  }

  const d = load();

  const forms = Object.values(d.forms)
    .filter((f) => f.ownerId === user.id)
    .sort((a, b) => b.created - a.created)
    .map((f) => {
      const subs = Object.values(d.subs).filter(
        (s) => s.formId === f.id
      );

      const googleSheet = f.googleSheet
        ? {
            spreadsheetId: f.googleSheet.spreadsheetId,
            spreadsheetUrl: f.googleSheet.spreadsheetUrl,
            sheetTitle: f.googleSheet.sheetTitle,
            connectedAt: f.googleSheet.connectedAt,
            lastSyncAt: f.googleSheet.lastSyncAt,
            lastSyncError: f.googleSheet.lastSyncError || '',
          }
        : null;

      return {
        ...f,
        googleSheet,
        count: subs.length,
        dups: subs.reduce(
          (total, s) => total + (s.dups || 0),
          0
        ),
      };
    });

  return NextResponse.json({
    forms,
    user: { email: user.email },
  });
}

export async function POST(req) {
  const user = await getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'auth' },
      { status: 401 }
    );
  }

  const b = await req.json();
  const d = load();

  const old = b.id && d.forms[b.id];

  if (old && old.ownerId !== user.id) {
    return NextResponse.json(
      { error: 'forbidden' },
      { status: 403 }
    );
  }

  let id = old ? b.id : rand(5);

  while (!old && d.forms[id]) {
    id = rand(5);
  }

  d.forms[id] = {
    id,
    title: String(b.title || 'Untitled form').slice(0, 200),
    desc: String(b.desc || '').slice(0, 2000),
    email: String(b.email || user.email).trim(),
    ownerId: user.id,

    fields: (b.fields || []).map((f) => ({
      id: String(f.id),
      label: String(f.label || ''),
      type: f.type || 'text',
      required: !!f.required,
      key: !!f.key,
      options: String(f.options || ''),
    })),

    created: old ? old.created : Date.now(),
    workKey: old ? old.workKey : rand(10),

    googleSheet: ['disconnect', 'none'].includes(b.sheetAction)
      ? null
      : (old?.googleSheet || null),
  };

  save(d);

  // Never return the refresh token to the browser.
  const savedForm = { ...d.forms[id] };

  if (savedForm.googleSheet) {
    const { refreshToken, ...safeSheet } =
      savedForm.googleSheet;

    savedForm.googleSheet = safeSheet;
  }

  return NextResponse.json({
    form: savedForm,
  });
}
