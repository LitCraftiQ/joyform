
import { NextResponse } from 'next/server';
import { getDB } from '@/lib/db';
import { getUser } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const db = await getDB();

    const form = await db.collection('forms').findOne({ _id: id });

    if (!form) {
      return NextResponse.json({ error: 'not found' }, { status: 404 });
    }

    const { _id, ownerId, workKey, googleSheet, ...publicForm } = form;

    return NextResponse.json({ form: publicForm });
  } catch (error) {
    console.error('Get form error:', error);
    return NextResponse.json({ error: 'Unable to load form.' }, { status: 500 });
  }
}

export async function DELETE(_request, { params }) {
  try {
    const user = await getUser();
    const { id } = await params;

    if (!user) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    const db = await getDB();

    const form = await db.collection('forms').findOne({
      _id: id,
      ownerId: user.id,
    });

    if (!form) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    }

    await Promise.all([
      db.collection('forms').deleteOne({ _id: id }),
      db.collection('submissions').deleteMany({ formId: id }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete form error:', error);
    return NextResponse.json({ error: 'Unable to delete form.' }, { status: 500 });
  }
}
