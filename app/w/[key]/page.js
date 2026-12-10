
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Hero from '@/components/Hero';

const STAT = ['New', 'In progress', 'Done'];

function formatTimestamp(timestamp) {
  if (!timestamp) return '—';

  return new Date(timestamp).toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export default function Work() {
  const { key } = useParams();

  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [tool, setTool] = useState('');

  const editing = useRef(false);

  const load = useCallback(async () => {
    if (editing.current) return;

    const r = await fetch('/api/work/' + key);

    if (r.ok) {
      setData(await r.json());
    }
  }, [key]);

  useEffect(() => {
    load();

    const t = setInterval(load, 8000);

    return () => clearInterval(t);
  }, [load]);

  if (!data) {
    return (
      <>
        <Hero title="Loading…" sub="" />
        <div className="w" />
      </>
    );
  }

  const { form, subs, admin } = data;

  const rows = subs.filter((r) =>
    !q ||
    JSON.stringify(r.answers).toLowerCase().includes(q.toLowerCase()) ||
    formatTimestamp(r.at).toLowerCase().includes(q.toLowerCase())
  );

  const patch = async (id, p) => {
    await fetch('/api/work/' + key, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...p }),
    });

    editing.current = false;
    load();
  };

  // Same column structure for CSV and Google Sheets.
  const table = (sep) => {
    const c = (v) =>
      sep === '\t'
        ? String(v ?? '').replace(/[\t\n\r]+/g, ' ')
        : '"' + String(v ?? '').replace(/"/g, '""') + '"';

    const headers = [
      'Timestamp',
      ...form.fields.map((f) => f.label),
      'Status',
      'Note',
    ];

    const records = rows.map((r) => [
      formatTimestamp(r.at),
      ...form.fields.map((f) => r.answers[f.id]),
      r.status,
      r.note,
    ]);

    return [headers, ...records]
      .map((row) => row.map(c).join(sep))
      .join('\n');
  };

  const csv = () => {
    const a = document.createElement('a');

    a.href = URL.createObjectURL(
      new Blob([table(',')], { type: 'text/csv;charset=utf-8;' })
    );

    a.download =
      (form.title || 'responses').replace(/\W+/g, '_') + '.csv';

    a.click();
    URL.revokeObjectURL(a.href);
  };

  const copy = async () => {
    const t = table('\t');

    setTool(t);

    try {
      await navigator.clipboard.writeText(t);
    } catch {}
  };

  const mail = () => {
    location.href = `mailto:${form.email}?subject=${encodeURIComponent(
      form.title + ' – responses'
    )}&body=${encodeURIComponent(table('\t').slice(0, 1500))}`;
  };

  const done = subs.filter((s) => s.status === 'Done').length;

  return (
    <>
      <Hero
        title={form.title}
        sub={`${subs.length} unique response${subs.length === 1 ? '' : 's'} · ${done} done${form.email ? ' · collector: ' + form.email : ''}`}
      >
        {admin && (
          <p style={{ marginTop: 14 }}>
            <a href="/">
              <button className="g">← All forms</button>
            </a>
          </p>
        )}
      </Hero>

      <div className="w">

        {/* Search and actions */}
        <div className="card">
          <div className="row">
            <input
              placeholder="Search responses…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />

            <button onClick={csv}>Download CSV</button>

            <button onClick={copy}>Copy for Sheets</button>

            {form.email && (
              <button onClick={mail}>Email list</button>
            )}
          </div>

          {tool && (
            <>
              <label>Select all and paste into Google Sheets or Excel</label>

              <textarea
                readOnly
                value={tool}
                onFocus={(e) => e.target.select()}
                style={{ fontFamily: 'monospace', fontSize: 12 }}
              />
            </>
          )}
        </div>

        {/* Response table */}
        <div className="card tw jf-response-wrapper">
          <table className="jf-response-table">

            <thead>
              <tr>
                <th className="jf-timestamp-heading">
                  Timestamp
                </th>

                {form.fields.map((f) => (
                  <th key={f.id}>{f.label}</th>
                ))}

                <th>Status</th>
                <th>Note</th>

                {admin && <th />}
              </tr>
            </thead>

            <tbody>
              {!rows.length && (
                <tr>
                  <td
                    colSpan={form.fields.length + (admin ? 4 : 3)}
                    className="mut"
                  >
                    No responses yet.
                  </td>
                </tr>
              )}

              {rows.map((r) => (
                <tr key={r.id}>

                  {/* Timestamp */}
                  <td className="jf-timestamp-cell">
                    {formatTimestamp(r.at)}
                  </td>

                  {/* Actual form answers */}
                  {form.fields.map((f) => (
                    <td key={f.id}>
                      {r.answers[f.id] || '—'}
                    </td>
                  ))}

                  {/* Status */}
                  <td>
                    <select
                      value={r.status}
                      onChange={(e) =>
                        patch(r.id, { status: e.target.value })
                      }
                    >
                      {STAT.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>

                    {r.dups > 0 && (
                      <div className="dupb">
                        {r.dups} duplicate{r.dups > 1 ? 's' : ''} blocked
                      </div>
                    )}
                  </td>

                  {/* Internal note */}
                  <td>
                    <input
                      defaultValue={r.note}
                      placeholder="Add note"
                      onFocus={() => (editing.current = true)}
                      onBlur={(e) =>
                        patch(r.id, { note: e.target.value })
                      }
                    />
                  </td>

                  {/* Delete */}
                  {admin && (
                    <td>
                      <button
                        className="d"
                        onClick={async () => {
                          await fetch(
                            `/api/work/${key}?id=${r.id}`,
                            { method: 'DELETE' }
                          );

                          load();
                        }}
                      >
                        ✕
                      </button>
                    </td>
                  )}

                </tr>
              ))}
            </tbody>

          </table>
        </div>

      </div>
    </>
  );
}
