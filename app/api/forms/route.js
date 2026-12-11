import { NextResponse } from 'next/server';
import { getDB, rand } from '@/lib/db';
import { getUser } from '@/lib/auth';

export const runtime = 'nodejs';

function publicSheet(sheet) {
  if (!sheet) return null;

  const { refreshToken, ...safe } = sheet;

  return safe;
}

export async function GET() {
  try {
    const user = await getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'auth' },
        { status: 401 }
      );
    }

    const db = await getDB();

    const forms = await db.collection('forms')
      .find(
        { ownerId: user.id },
        { projection: { _id: 0 } }
      )
      .sort({ created: -1 })
      .toArray();

    const ids = forms.map((form) => form.id);

    const submissions = ids.length
      ? await db.collection('submissions')
          .find(
            { formId: { $in: ids } },
            {
              projection: {
                formId: 1,
                dups: 1,
              },
            }
          )
          .toArray()
      : [];

    const counts = new Map();

    for (const submission of submissions) {
      const current = counts.get(submission.formId) || {
        count: 0,
        dups: 0,
      };

      current.count += 1;
      current.dups += submission.dups || 0;

      counts.set(submission.formId, current);
    }

    return NextResponse.json({
      forms: forms.map((form) => ({
        ...form,
        googleSheet: publicSheet(form.googleSheet),
        ...(counts.get(form.id) || {
          count: 0,
          dups: 0,
        }),
      })),

      user: {
        email: user.email,
      },
    });
  } catch (error) {
    console.error('Load forms error:', error);

    return NextResponse.json(
      { error: 'Unable to load forms.' },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const user = await getUser();

    if (!user) {
      return NextResponse.json(
        { error: 'auth' },
        { status: 401 }
      );
    }

    const body = await request.json();

    const db = await getDB();

    const forms = db.collection('forms');

    const old = body.id
      ? await forms.findOne({ _id: body.id })
      : null;

    if (old && old.ownerId !== user.id) {
      return NextResponse.json(
        { error: 'forbidden' },
        { status: 403 }
      );
    }

    const id = old?._id || rand(12);

    const form = {
      _id: id,
      id,

      title: String(body.title || 'Untitled form').slice(0, 200),
      desc: String(body.desc || '').slice(0, 2000),
      email: String(body.email || user.email).trim(),
notificationEmail: user.email,
ownerId: user.id,

      fields: (Array.isArray(body.fields) ? body.fields : [])
        .map((field) => ({
          id: String(field.id),
          label: String(field.label || ''),
          type: field.type || 'text',
          required: !!field.required,
          key: !!field.key,
          options: String(field.options || ''),
        })),

      created: old?.created || Date.now(),
      workKey: old?.workKey || rand(24),

      googleSheet: ['disconnect', 'none'].includes(body.sheetAction)
        ? null
        : (old?.googleSheet || null),
    };

    await forms.replaceOne(
      { _id: id },
      form,
      { upsert: true }
    );

    const {
      _id,
      ownerId,
      googleSheet,
      ...safeForm
    } = form;

    return NextResponse.json({
      form: {
        ...safeForm,
        googleSheet: publicSheet(googleSheet),
      },
    });
  } catch (error) {
    console.error('Save form error:', error);

    return NextResponse.json(
      { error: 'Unable to save form.' },
      { status: 500 }
    );
  }
}

// import { NextResponse } from 'next/server';
// import { load, save, rand } from '@/lib/db';
// import { getUser } from '@/lib/auth';

// export async function GET() {
//   const user = await getUser();

//   if (!user) {
//     return NextResponse.json(
//       { error: 'auth' },
//       { status: 401 }
//     );
//   }

//   const d = load();

//   const forms = Object.values(d.forms)
//     .filter((f) => f.ownerId === user.id)
//     .sort((a, b) => b.created - a.created)
//     .map((f) => {
//       const subs = Object.values(d.subs).filter(
//         (s) => s.formId === f.id
//       );

//       const googleSheet = f.googleSheet
//         ? {
//             spreadsheetId: f.googleSheet.spreadsheetId,
//             spreadsheetUrl: f.googleSheet.spreadsheetUrl,
//             sheetTitle: f.googleSheet.sheetTitle,
//             connectedAt: f.googleSheet.connectedAt,
//             lastSyncAt: f.googleSheet.lastSyncAt,
//             lastSyncError: f.googleSheet.lastSyncError || '',
//           }
//         : null;

//       return {
//         ...f,
//         googleSheet,
//         count: subs.length,
//         dups: subs.reduce(
//           (total, s) => total + (s.dups || 0),
//           0
//         ),
//       };
//     });

//   return NextResponse.json({
//     forms,
//     user: { email: user.email },
//   });
// }

// export async function POST(req) {
//   const user = await getUser();

//   if (!user) {
//     return NextResponse.json(
//       { error: 'auth' },
//       { status: 401 }
//     );
//   }

//   const b = await req.json();
//   const d = load();

//   const old = b.id && d.forms[b.id];

//   if (old && old.ownerId !== user.id) {
//     return NextResponse.json(
//       { error: 'forbidden' },
//       { status: 403 }
//     );
//   }

//   let id = old ? b.id : rand(5);

//   while (!old && d.forms[id]) {
//     id = rand(5);
//   }

//   d.forms[id] = {
//     id,
//     title: String(b.title || 'Untitled form').slice(0, 200),
//     desc: String(b.desc || '').slice(0, 2000),
//     email: String(b.email || user.email).trim(),
//     ownerId: user.id,

//     fields: (b.fields || []).map((f) => ({
//       id: String(f.id),
//       label: String(f.label || ''),
//       type: f.type || 'text',
//       required: !!f.required,
//       key: !!f.key,
//       options: String(f.options || ''),
//     })),

//     created: old ? old.created : Date.now(),
//     workKey: old ? old.workKey : rand(10),

//     googleSheet: ['disconnect', 'none'].includes(b.sheetAction)
//       ? null
//       : (old?.googleSheet || null),
//   };

//   save(d);

//   // Never return the refresh token to the browser.
//   const savedForm = { ...d.forms[id] };

//   if (savedForm.googleSheet) {
//     const { refreshToken, ...safeSheet } =
//       savedForm.googleSheet;

//     savedForm.googleSheet = safeSheet;
//   }

//   return NextResponse.json({
//     form: savedForm,
//   });
// }
