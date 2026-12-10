import { NextResponse } from 'next/server';
import { load, save } from '@/lib/db';
import { getUser } from '@/lib/auth';
export async function GET(_r, { params }) {
  const { id } = await params;
  const f = load().forms[id];
  if (!f) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const { workKey, ownerId, googleSheet, ...pub } = f; // never expose the work-list key publicly
  return NextResponse.json({ form: pub });
}
export async function DELETE(_r, { params }) {
  const user = await getUser(), { id } = await params, d = load();
  if (!user || d.forms[id]?.ownerId !== user.id) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  delete d.forms[id];
  for (const k of Object.keys(d.subs)) if (d.subs[k].formId === id) delete d.subs[k];
  save(d);
  return NextResponse.json({ ok: true });
}
