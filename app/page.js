'use client';

import { useEffect, useState, useCallback } from 'react';
import Script from 'next/script';
import Hero from '@/components/Hero';

const CID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

const TYPES = {
  text: 'Short text',
  email: 'Email',
  phone: 'Phone',
  number: 'Number',
  long: 'Long text',
  select: 'Dropdown',
};

const post = (url, body) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });


  const blank = () => ({
    title: '',
    desc: '',
    email: '',
    fields: [
      {
        id: 'f1',
        label: '',
        type: 'text',
        required: true,
        key: true,
        options: '',
      },
      {
        id: 'f2',
        label: '',
        type: 'email',
        required: true,
        key: true,
        options: '',
      },
    ],
  });
  

function Footer() {
  return (
    <footer
      style={{
        marginTop: 60,
        padding: '28px 20px',
        borderTop: '1px solid var(--border, #e5e7eb)',
        textAlign: 'center',
      }}
    >
      <p className="mut" style={{ marginBottom: 12 }}>
        © {new Date().getFullYear()} JoyForm. All rights reserved.
      </p>

      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: 20,
          fontSize: 14,
        }}
      >
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
      </div>
    </footer>
  );
}

export default function Dashboard() {
  const [auth, setAuth] = useState(null);
  const [forms, setForms] = useState([]);
  const [draft, setDraft] = useState(null);
  const [user, setUser] = useState(null);
  const [gsi, setGsi] = useState(false);
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedFormId, setCopiedFormId] = useState('');

  const load = useCallback(async () => {
    const response = await fetch('/api/forms');

    if (response.status === 401) {
      setAuth(false);
      return;
    }

    const result = await response.json();

    setForms(result.forms);
    setUser(result.user);
    setAuth(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Display Google Sheets connection errors.
  // useEffect(() => {
  //   const params = new URLSearchParams(window.location.search);
  //   const sheetsError = params.get('sheetsError');

  //   if (sheetsError) {
  //     setErr(sheetsError);
  //   }

  //   if (params.has('sheetsConnected') || sheetsError) {
  //     window.history.replaceState({}, '', window.location.pathname);
  //   }
  // }, []);
  
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
  
    const sheetsError = params.get('sheetsError');
    const connectedFormId = params.get('sheetsConnected');
  
    if (sheetsError) {
      setErr(sheetsError);
      setNotice('');
    }
  
    if (connectedFormId) {
      setErr('');
      setNotice('Google Sheets connected successfully.');
      load();
    }
  
    if (connectedFormId || sheetsError) {
      window.history.replaceState(
        {},
        '',
        window.location.pathname
      );
    }
  }, [load]);

  // Google sign-in.
  useEffect(() => {
    if (auth !== false || !gsi || !CID || !window.google) return;

    window.google.accounts.id.initialize({
      client_id: CID,
      auto_select: true,
      cancel_on_tap_outside: false,

      callback: async (response) => {
        const result = await post('/api/google', {
          credential: response.credential,
        });

        const data = await result.json();

        if (result.ok) {
          setErr('');
          load();
        } else {
          setErr(data.error || 'Sign-in failed.');
        }
      },
    });

    window.google.accounts.id.renderButton(
      document.getElementById('gbtn'),
      {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 300,
      }
    );

    window.google.accounts.id.prompt();
  }, [auth, gsi, load]);

  // Loading screen.
  if (auth === null) {
    return (
      <>
        <Hero title="Loading…" sub="" />
        <div className="w" />
        <Footer />
      </>
    );
  }

  // Sign-in screen.
  if (auth === false) {
    return (
      <>
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onReady={() => setGsi(true)}
        />

        <Hero
          title="Welcome to JoyForm"
          sub="Build forms that never save duplicates."
        />

        <div className="w">
          <div className="card" style={{ maxWidth: 420 }}>
            <h2>Sign in</h2>

            <p className="mut">
              Use the Google account you're already signed in with.
              No new password needed.
            </p>

            {CID ? (
              <div
                id="gbtn"
                style={{ minHeight: 44, marginTop: 12 }}
              />
            ) : (
              <div className="msg bad">
                Google sign-in isn't set up yet. Add
                NEXT_PUBLIC_GOOGLE_CLIENT_ID to .env.local.
              </div>
            )}

            {err && <div className="msg bad">{err}</div>}
          </div>
        </div>

        <Footer />
      </>
    );
  }

  // Form editor.
  if (draft) {
    const set = (key, value) => {
      setDraft((current) => ({
        ...current,
        [key]: value,
      }));
    };

    const setF = (index, key, value) => {
      set(
        'fields',
        draft.fields.map((field, i) =>
          i === index
            ? { ...field, [key]: value }
            : field
        )
      );
    };

    return (
      <>
        <Hero
          title="Edit form"
          sub="Choose questions, the collector email, and what counts as a duplicate."
        />

        <div className="w">
          <div className="card">
            <label style={{ marginTop: 0 }}>Title</label>

            <input
              placeholder="Untitled form"
              value={draft.title}
              onChange={(e) => set('title', e.target.value)}
            />

            <label>Description</label>

            <textarea
              value={draft.desc}
              onChange={(e) => set('desc', e.target.value)}
            />

            <label>
              Collector email (gets each new response if SMTP is configured)
            </label>

            <input
              type="email"
              placeholder="you@example.com"
              value={draft.email}
              onChange={(e) => set('email', e.target.value)}
            />
          </div>

          {/* Google Sheets integration */}
          <div
            className="card"
            style={{
              marginTop: 18,
              background: '#f8f6ff',
            }}
          >
            <h3 style={{ marginTop: 0 }}>
              Google Sheets integration
            </h3>

            <p className="mut">
              Automatically send every accepted response to a
              spreadsheet. New responses are appended to the bottom.
            </p>

            <label>Spreadsheet destination</label>

            <select
              value={
                draft.sheetAction ||
                (draft.googleSheet ? 'keep' : 'none')
              }
              onChange={(e) => set('sheetAction', e.target.value)}
            >
              <option value="none">No Google Sheets sync</option>

              {draft.googleSheet && (
                <option value="keep">
                  Keep current spreadsheet connection
                </option>
              )}

              <option value="create">
                Automatically create a new spreadsheet
              </option>

              <option value="existing">
                Connect an existing Google spreadsheet
              </option>

              {draft.googleSheet && (
                <option value="disconnect">
                  Disconnect Google Sheets
                </option>
              )}
            </select>

            {draft.sheetAction === 'existing' && (
              <>
                <label>Existing Google Sheets URL</label>

                <input
                  type="url"
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  value={draft.spreadsheetUrl || ''}
                  onChange={(e) =>
                    set('spreadsheetUrl', e.target.value)
                  }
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

          {/* Form questions */}
          {draft.fields.map((field, index) => (
            <div className="fe" key={field.id}>
              <label>Question {index + 1}</label>

              <input
                placeholder={
                  index === 0
                    ? 'Full name'
                    : index === 1
                      ? 'Email'
                      : 'New question'
                }
                value={field.label}
                onChange={(e) =>
                  setF(index, 'label', e.target.value)
                }
              />

              <div className="row" style={{ marginTop: 8 }}>
                <select
                  value={field.type}
                  onChange={(e) =>
                    setF(index, 'type', e.target.value)
                  }
                >
                  {Object.entries(TYPES).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value}
                    </option>
                  ))}
                </select>

                <button
                  className="d"
                  onClick={() =>
                    set(
                      'fields',
                      draft.fields.filter((_, i) => i !== index)
                    )
                  }
                >
                  Remove
                </button>
              </div>

              {field.type === 'select' && (
                <>
                  <label>Options (comma separated)</label>

                  <input
                    value={field.options}
                    onChange={(e) =>
                      setF(index, 'options', e.target.value)
                    }
                  />
                </>
              )}

              <label className="chk">
                <input
                  type="checkbox"
                  checked={field.required}
                  onChange={(e) =>
                    setF(index, 'required', e.target.checked)
                  }
                />
                Required
              </label>

              <label className="chk">
                <input
                  type="checkbox"
                  checked={field.key}
                  onChange={(e) =>
                    setF(index, 'key', e.target.checked)
                  }
                />
                Use to detect duplicates
              </label>
            </div>
          ))}

          <div className="row">
            <button
              onClick={() =>
                set('fields', [
                  ...draft.fields,
                  {
                    id: 'f' + Date.now().toString(36),
                    label: '',
                    type: 'text',
                    required: false,
                    key: false,
                    options: '',
                  },
                ])
              }
            >
              + Add question
            </button>
          </div>

          <div className="card mut">
            <b>Duplicate rule:</b> A submission is a duplicate when
            all selected answers match an existing one, ignoring
            capital letters and extra spaces. If no questions are
            selected, all answers are compared. Duplicates are not saved.
          </div>

          {err && <div className="msg bad">{err}</div>}

          <div className="row">
            <button
              className="p"
              onClick={async () => {
                setErr('');

                if (!draft.title.trim()) {
                  setErr('Please enter a form title.');
                  return;
                }
                
                if (draft.fields.some((field) => !field.label.trim())) {
                  setErr('Please enter a question for every field.');
                  return;
                }

                const action =
                  draft.sheetAction ||
                  (draft.googleSheet ? 'keep' : 'none');

                if (
                  action === 'existing' &&
                  !draft.spreadsheetUrl?.trim()
                ) {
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
        </div>

        <Footer />
      </>
    );
  }

  // Dashboard.
  const origin =
    typeof window === 'undefined' ? '' : location.origin;

  const total = forms.reduce((sum, form) => sum + form.count, 0);
  const blocked = forms.reduce((sum, form) => sum + form.dups, 0);

  return (
    <>
      <Hero
        title="Your forms"
        sub="Collect clean answers. Duplicates are saved only once."
      >
        <p style={{ marginTop: 16 }} className="row">
          <button
            className="g"
            onClick={() =>
              setDraft({
                ...blank(),
                email: user?.email || '',
              })
            }
          >
            + New form
          </button>

          <button
            className="g"
            onClick={async () => {
              await fetch('/api/logout', { method: 'POST' });
              window.google?.accounts.id.disableAutoSelect();
              setAuth(false);
            }}
          >
            Sign out ({user?.email})
          </button>
        </p>
      </Hero>

      {err && <div className="msg bad">{err}</div>}

      {notice && <div className="msg">{notice}</div>}

      <div className="w">
        {/* Statistics */}
        <div className="stats">
          <div className="stat">
            <b>{forms.length}</b>
            <span>Forms</span>
          </div>

          <div className="stat">
            <b>{total}</b>
            <span>Unique responses</span>
          </div>

          <div className="stat">
            <b>{blocked}</b>
            <span>Duplicates blocked</span>
          </div>
        </div>

        {!forms.length && (
          <div className="card mut">
            No forms yet. Tap “New form” to start.
          </div>
        )}

        {/* Form list */}
        {forms.map((form) => (
          <div className="card" key={form.id}>
            <div
              className="row"
              style={{ justifyContent: 'space-between' }}
            >
              <div>
                <h2>{form.title}</h2>

                {form.googleSheet?.spreadsheetUrl && (
                  <p className="mut">
                    Google Sheets:{' '}
                    <a
                      href={form.googleSheet.spreadsheetUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open connected spreadsheet
                    </a>

                    {form.googleSheet.lastSyncError
                      ? ' · Last sync error: ' +
                        form.googleSheet.lastSyncError
                      : ''}
                  </p>
                )}

                <span className="mut">
                  {form.email
                    ? 'Collector: ' + form.email
                    : 'No collector email set'}
                </span>
              </div>

              <span className="chip">
                {form.count} response
                {form.count === 1 ? '' : 's'}
              </span>
            </div>

            
            <label>Form link (send to respondents)</label>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <input
                readOnly
                value={`${origin}/f/${form.id}`}
                onFocus={(e) => e.target.select()}
                style={{
                  flex: 1,
                  minWidth: 0,
                }}
              />

              <button
                type="button"
                className="p"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `${origin}/f/${form.id}`
                    );

                    setCopiedFormId(form.id);

                    window.setTimeout(() => {
                      setCopiedFormId((current) =>
                        current === form.id ? '' : current
                      );
                    }, 2000);
                  } catch (error) {
                    setErr('Unable to copy link. Please copy it manually.');
                  }
                }}
              >
                {copiedFormId === form.id ? 'Link copied!' : 'Copy link'}
              </button>
            </div>

            <div className="row" style={{ marginTop: 14 }}>
              <a href={`/w/${form.workKey}`}>
                <button className="p">Open responses</button>
              </a>

              <button
                onClick={() =>
                  setDraft({
                    ...JSON.parse(JSON.stringify(form)),
                    sheetAction: form.googleSheet ? 'keep' : 'none',
                    spreadsheetUrl: '',
                  })
                }
              >
                Edit
              </button>

              <button
                className="d"
                onClick={async () => {
                  if (confirm !== form.id) {
                    setConfirm(form.id);
                    return;
                  }

                  await fetch('/api/forms/' + form.id, {
                    method: 'DELETE',
                  });

                  setConfirm('');
                  load();
                }}
              >
                {confirm === form.id
                  ? 'Tap again to confirm'
                  : 'Delete'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Footer />
    </>
  );
}
