import { NextResponse } from 'next/server';
import { load, save } from '@/lib/db';
import { getUser } from '@/lib/auth';
const find = (d, key) => Object.values(d.forms).find((f) => f.workKey === key);
export async function GET(_r, { params }) {
  const { key } = await params, d = load(), f = find(d, key);
  if (!f) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const { workKey, ownerId, googleSheet, ...form } = f;
  const u = await getUser();
  const subs = Object.values(d.subs).filter((s) => s.formId === f.id).sort((a, b) => a.at - b.at);
  return NextResponse.json({ form, subs, admin: !!u && u.id === ownerId });
}
export async function PATCH(req, { params }) {
  const { key } = await params, d = load(), f = find(d, key), b = await req.json();
  const s = f && d.subs[b.id];
  if (!s || s.formId !== f.id) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (['New', 'In progress', 'Done'].includes(b.status)) s.status = b.status;
  if (typeof b.note === 'string') s.note = b.note.slice(0, 2000);
  save(d);
  return NextResponse.json({ ok: true });
}
export async function DELETE(req, { params }) {
  const { key } = await params, d = load(), f = find(d, key), u = await getUser(), id = new URL(req.url).searchParams.get('id');
  if (!u || !f || u.id !== f.ownerId) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (d.subs[id]?.formId === f.id) { delete d.subs[id]; save(d); }
  return NextResponse.json({ ok: true });
}
