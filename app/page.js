'use client';
import { useEffect, useState, useCallback } from 'react';
import Script from 'next/script';
import Hero from '@/components/Hero';
const CID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const TYPES = { text: 'Short text', email: 'Email', phone: 'Phone', number: 'Number', long: 'Long text', select: 'Dropdown' };
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const blank = () => ({ title: 'Untitled form', desc: '', email: '', fields: [
  { id: 'f1', label: 'Full name', type: 'text', required: true, key: true, options: '' },
  { id: 'f2', label: 'Email', type: 'email', required: true, key: true, options: '' }] });

export default function Dashboard() {
  const [auth, setAuth] = useState(null), [forms, setForms] = useState([]), [draft, setDraft] = useState(null), [user, setUser] = useState(null), [gsi, setGsi] = useState(false), [err, setErr] = useState(''), [confirm, setConfirm] = useState('');
  const load = useCallback(async () => {
    const r = await fetch('/api/forms');
    if (r.status === 401) return setAuth(false);
    const j = await r.json(); setForms(j.forms); setUser(j.user); setAuth(true);
  }, []);
  useEffect(() => { load(); }, [load]);


useEffect(() => {
  const params = new URLSearchParams(window.location.search);
  const sheetsError = params.get('sheetsError');

  if (sheetsError) {
    setErr(sheetsError);
  }

  if (params.has('sheetsConnected') || sheetsError) {
    window.history.replaceState({}, '', window.location.pathname);
  }
}, []);

  // Google One Tap + button: if a Google account is already signed in on this browser, it offers one-click sign-in
  useEffect(() => {
    if (auth !== false || !gsi || !CID || !window.google) return;
    window.google.accounts.id.initialize({ client_id: CID, auto_select: true, cancel_on_tap_outside: false,
      callback: async (r) => { const x = await post('/api/google', { credential: r.credential }); const j = await x.json(); if (x.ok) { setErr(''); load(); } else setErr(j.error || 'Sign-in failed'); } });
    window.google.accounts.id.renderButton(document.getElementById('gbtn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 300 });
    window.google.accounts.id.prompt();
  }, [auth, gsi, load]);

  if (auth === null) return <><Hero title="Loading…" sub="" /><div className="w" /></>;
  if (auth === false) return (<>
    <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={() => setGsi(true)} />
    <Hero title="Welcome to JoyForm" sub="Build forms that never save duplicates." /><div className="w"><div className="card" style={{ maxWidth: 420 }}>
      <h2>Sign in</h2><p className="mut">Use the Google account you're already signed in with. No new password needed.</p>
      {CID ? <div id="gbtn" style={{ minHeight: 44, marginTop: 12 }} /> : <div className="msg bad">Google sign-in isn't set up yet. Add NEXT_PUBLIC_GOOGLE_CLIENT_ID to .env.local (see README).</div>}
      {err && <div className="msg bad">{err}</div>}</div></div></>);

  if (draft) {
    const set = (k, v) => setDraft({ ...draft, [k]: v });
    const setF = (i, k, v) => set('fields', draft.fields.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
    return (<><Hero title="Edit form" sub="Choose questions, the collector email, and what counts as a duplicate." /><div className="w">
      <div className="card"><label style={{ marginTop: 0 }}>Title</label><input value={draft.title} onChange={(e) => set('title', e.target.value)} />
        <label>Description</label><textarea value={draft.desc} onChange={(e) => set('desc', e.target.value)} />
        <label>Collector email (gets each new response if SMTP is configured)</label><input type="email" placeholder="you@example.com" value={draft.email} onChange={(e) => set('email', e.target.value)} /></div>

<div className="card" style={{ marginTop: 18, background: '#f8f6ff' }}>
  <h3 style={{ marginTop: 0 }}>Google Sheets integration</h3>

  <p className="mut">
    Automatically send every accepted response to a spreadsheet.
    New responses are appended to the bottom.
  </p>

  <label>Spreadsheet destination</label>

  <select
    value={draft.sheetAction || (draft.googleSheet ? 'keep' : 'none')}
    onChange={(e) => set('sheetAction', e.target.value)}
  >
    <option value="none">No Google Sheets sync</option>

    {draft.googleSheet && (
      <option value="keep">Keep current spreadsheet connection</option>
    )}

    <option value="create">
      Automatically create a new spreadsheet
    </option>

    <option value="existing">
      Connect an existing Google spreadsheet
    </option>

    {draft.googleSheet && (
      <option value="disconnect">Disconnect Google Sheets</option>
    )}
  </select>

  {draft.sheetAction === 'existing' && (
    <>
      <label>Existing Google Sheets URL</label>

      <input
        type="url"
        placeholder="https://docs.google.com/spreadsheets/d/..."
        value={draft.spreadsheetUrl || ''}
        onChange={(e) => set('spreadsheetUrl', e.target.value)}
      />
    </>
  )}

  {draft.googleSheet && (
    <p className="mut">
      Currently connected:{' '}
      <a
        href={draft.googleSheet.spreadsheetUrl}
        target="_blank"
        rel="noreferrer"
      >
        Open spreadsheet
      </a>
    </p>
  )}
</div>

      {draft.fields.map((f, i) => (<div className="fe" key={f.id}>
        <label>Question {i + 1}</label><input value={f.label} onChange={(e) => setF(i, 'label', e.target.value)} />
        <div className="row" style={{ marginTop: 8 }}><select value={f.type} onChange={(e) => setF(i, 'type', e.target.value)}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button className="d" onClick={() => set('fields', draft.fields.filter((_, j) => j !== i))}>Remove</button></div>
        {f.type === 'select' && <><label>Options (comma separated)</label><input value={f.options} onChange={(e) => setF(i, 'options', e.target.value)} /></>}
        <label className="chk"><input type="checkbox" checked={f.required} onChange={(e) => setF(i, 'required', e.target.checked)} /> Required</label>
        <label className="chk"><input type="checkbox" checked={f.key} onChange={(e) => setF(i, 'key', e.target.checked)} /> Use to detect duplicates</label></div>))}
      <div className="row"><button onClick={() => set('fields', [...draft.fields, { id: 'f' + Date.now().toString(36), label: 'New question', type: 'text', required: false, key: false, options: '' }])}>+ Add question</button></div>
      <div className="card mut">🔁 <b>Duplicate rule:</b> a submission is a duplicate when all ticked answers match an existing one (ignoring capitals and extra spaces). If none are ticked, all answers are compared. Duplicates are not saved.</div>

      <div className="row">
  <button
    className="p"
    onClick={async () => {
      setErr('');

      const action =
        draft.sheetAction || (draft.googleSheet ? 'keep' : 'none');

      if (action === 'existing' && !draft.spreadsheetUrl?.trim()) {
        setErr('Enter the Google Sheets URL first.');
        return;
      }

      const response = await post('/api/forms', draft);
      const result = await response.json();

      if (!response.ok) {
        setErr(result.error || 'Unable to save form.');
        return;
      }

      if (action === 'create' || action === 'existing') {
        const url = new URL(
          '/api/google-sheets/connect',
          window.location.origin
        );

        url.searchParams.set('formId', result.form.id);
        url.searchParams.set('mode', action);

        if (action === 'existing') {
          url.searchParams.set(
            'spreadsheetUrl',
            draft.spreadsheetUrl.trim()
          );
        }

        window.location.href = url.toString();
        return;
      }

      setDraft(null);
      load();
    }}
  >
    Save form
  </button>

  <button onClick={() => setDraft(null)}>
    Cancel
  </button>
</div>

    </div></>);
  }

  const origin = typeof window === 'undefined' ? '' : location.origin;
  const total = forms.reduce((n, f) => n + f.count, 0), blocked = forms.reduce((n, f) => n + f.dups, 0);
  return (<><Hero title="Your forms" sub="Collect clean answers. Duplicates are saved only once.">
    <p style={{ marginTop: 16 }} className="row"><button className="g" onClick={() => setDraft({ ...blank(), email: user?.email || '' })}>+ New form</button><button className="g" onClick={async () => { await fetch('/api/logout', { method: 'POST' }); window.google?.accounts.id.disableAutoSelect(); setAuth(false); }}>Sign out ({user?.email})</button></p></Hero>
    <div className="w">
      <div className="stats"><div className="stat"><b>{forms.length}</b><span>Forms</span></div><div className="stat"><b>{total}</b><span>Unique responses</span></div><div className="stat"><b>{blocked}</b><span>Duplicates blocked</span></div></div>
      {!forms.length && <div className="card mut">No forms yet. Tap “New form” to start.</div>}
      {forms.map((f) => (<div className="card" key={f.id}>
        <div className="row" style={{ justifyContent: 'space-between' }}><div>
          <h2>{f.title}</h2>
          {f.googleSheet?.spreadsheetUrl && (
  <p className="mut">
    Google Sheets:{' '}
    <a
      href={f.googleSheet.spreadsheetUrl}
      target="_blank"
      rel="noreferrer"
    >
      Open connected spreadsheet
    </a>

    {f.googleSheet.lastSyncError
      ? ' · Last sync error: ' + f.googleSheet.lastSyncError
      : ''}
  </p>
)}
          <span className="mut">{f.email ? 'Collector: ' + f.email : 'No collector email set'}</span></div><span className="chip">{f.count} response{f.count === 1 ? '' : 's'}</span></div>
        <label>Form link (send to respondents)</label><input readOnly value={`${origin}/f/${f.id}`} onFocus={(e) => e.target.select()} />
        <label>Work-list link (send to people working on the list)</label><input readOnly value={`${origin}/w/${f.workKey}`} onFocus={(e) => e.target.select()} />
        <div className="row" style={{ marginTop: 14 }}><a href={`/w/${f.workKey}`}><button className="p">Open responses</button></a>
        <button
          onClick={() =>
            setDraft({
              ...JSON.parse(JSON.stringify(f)),
              sheetAction: f.googleSheet ? 'keep' : 'none',
              spreadsheetUrl: '',
            })
          }
        >
          Edit
        </button>
          <button className="d" onClick={async () => { if (confirm !== f.id) return setConfirm(f.id); await fetch('/api/forms/' + f.id, { method: 'DELETE' }); setConfirm(''); load(); }}>{confirm === f.id ? 'Tap again to confirm' : 'Delete'}</button></div></div>))}
    </div></>);
}
