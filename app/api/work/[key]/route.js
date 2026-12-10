
import { NextResponse } from 'next/server';
import { getDB } from '@/lib/db';
import { getUser } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(_request, { params }) {
  try {
    const { key } = await params;
    const db = await getDB();

    const form = await db.collection('forms').findOne({ workKey: key });

    if (!form) {
      return NextResponse.json({ error: 'not found' }, { status: 404 });
    }

    const { _id, workKey, ownerId, googleSheet, ...safeForm } = form;

    const submissions = await db.collection('submissions')
      .find({ formId: form.id }, { projection: { _id: 0 } })
      .sort({ at: 1 })
      .toArray();

    const user = await getUser();

    return NextResponse.json({
      form: safeForm,
      subs: submissions,
      admin: !!user && user.id === ownerId,
    });
  } catch (error) {
    console.error('Load work list error:', error);
    return NextResponse.json({ error: 'Unable to load responses.' }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const { key } = await params;
    const body = await request.json();
    const db = await getDB();

    const form = await db.collection('forms').findOne({ workKey: key });

    if (!form) {
      return NextResponse.json({ error: 'not found' }, { status: 404 });
    }

    const update = {};

    if (['New', 'In progress', 'Done'].includes(body.status)) {
      update.status = body.status;
    }

    if (typeof body.note === 'string') {
      update.note = body.note.slice(0, 2000);
    }

    if (!Object.keys(update).length) {
      return NextResponse.json({ ok: true });
    }

    await db.collection('submissions').updateOne(
      { _id: body.id, formId: form.id },
      { $set: update }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Update response error:', error);
    return NextResponse.json({ error: 'Unable to update response.' }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { key } = await params;
    const user = await getUser();
    const id = new URL(request.url).searchParams.get('id');
    const db = await getDB();

    const form = await db.collection('forms').findOne({ workKey: key });

    if (!user || !form || user.id !== form.ownerId) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    await db.collection('submissions').deleteOne({
      _id: id,
      formId: form.id,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete response error:', error);
    return NextResponse.json({ error: 'Unable to delete response.' }, { status: 500 });
  }
}
