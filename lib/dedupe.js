// Duplicate detection: normalise the "key" answers, hash them, use the hash as the record id.
// Same info => same id => the second submission can never create a second record.
export function norm(v, t) {
  v = String(v ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  if (t === 'phone') v = v.replace(/\D/g, '');
  if (t === 'number' && v !== '' && !isNaN(v)) v = String(Number(v));
  return v;
}
function h53(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
export function dupId(form, answers) {
  let ks = form.fields.filter((f) => f.key);
  if (!ks.length) ks = form.fields;
  return form.id + '-' + h53(ks.map((f) => norm(answers[f.id], f.type)).join('\u241f'));
}
