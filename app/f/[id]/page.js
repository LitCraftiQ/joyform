
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Script from 'next/script';

export default function Fill() {
  const { id } = useParams();
  const [form, setForm] = useState(null);
  const [err, setErr] = useState('');
  const [ans, setAns] = useState({});
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
const [respondent, setRespondent] = useState(null);
const [googleError, setGoogleError] = useState('');

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

useEffect(() => {
  if (!googleReady || !form || !GOOGLE_CLIENT_ID || !window.google) return;

  window.google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    auto_select: false,
    callback: (response) => {
      try {
        const payload = response.credential.split('.')[1]
          .replace(/-/g, '+')
          .replace(/_/g, '/');

        const decoded = decodeURIComponent(
          Array.from(atob(payload))
            .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
            .join('')
        );

        const account = JSON.parse(decoded);

        setRespondent({
          name: account.name || '',
          email: account.email || '',
          picture: account.picture || '',
          credential: response.credential,
        });

        setGoogleError('');
      } catch {
        setGoogleError('Unable to connect this Google account.');
      }
    },
  });

  const button = document.getElementById('jf-google-button');

  if (button) {
    button.innerHTML = '';

    window.google.accounts.id.renderButton(button, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      width: 250,
    });
  }
}, [googleReady, form, GOOGLE_CLIENT_ID]);

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/forms/' + id, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error('This form was not found or is no longer available.');
        }
        return response.json();
      })
      .then((data) => setForm(data.form))
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setErr(error.message || 'This form could not be loaded.');
        }
      });

    return () => controller.abort();
  }, [id]);

  function updateAnswer(fieldId, value) {
    setAns((current) => ({
      ...current,
      [fieldId]: value,
    }));
  }

  function clearForm() {
    setAns({});
    setOut(null);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setOut(null);

    try {
      const response = await fetch(`/api/forms/${id}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          answers: ans,
          respondent: respondent?.credential || null,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setOut({
          bad: data.error || 'Your response could not be submitted. Please try again.',
        });
      } else if (data.duplicate) {
        setOut({
          bad: 'This response has already been submitted. Duplicate responses are not accepted.',
        });
      } else {
        setOut({ done: true });
      }
    } catch {
      setOut({
        bad: 'A connection error occurred. Check your internet connection and try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  if (err) {
    return (
      <main className="jf-respondent">
        <div className="jf-form-shell">
          <section className="jf-intro-card jf-error-card">
            <div className="jf-brand">JoyForm</div>
            <h1>Form unavailable</h1>
            <p>{err}</p>
          </section>
          <p className="jf-footer">
            Powered by <strong>JoyForm</strong>
          </p>
        </div>
      </main>
    );
  }

  if (!form) {
    return (
      <main className="jf-respondent">
        <div className="jf-form-shell">
          <section className="jf-intro-card jf-loading-card">
            <div className="jf-brand">JoyForm</div>
            <p>Loading form…</p>
          </section>
        </div>
      </main>
    );
  }

  const fields = Array.isArray(form.fields) ? form.fields : [];

  return (
    <main className="jf-respondent">
      <div className="jf-form-shell">

        {/* Form introduction */}
        <header className="jf-intro-card">
          <div className="jf-brand">JoyForm</div>

          <h1>{form.title || 'Untitled form'}</h1>

          {form.desc ? (
            <p className="jf-form-description">{form.desc}</p>
          ) : null}

          <div className="jf-form-meta">
            No sign-in required
            <span aria-hidden="true">·</span>
            Your response is collected securely
          </div>
        </header>

        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onReady={() => setGoogleReady(true)}
        />

        <section className="jf-account-card">
          {respondent ? (
            <>
              <div className="jf-account-info">
                {respondent.picture ? (
                  <img
                    src={respondent.picture}
                    alt=""
                    className="jf-account-avatar"
                  />
                ) : (
                  <div className="jf-account-avatar jf-account-placeholder">
                    {respondent.name?.charAt(0) || 'G'}
                  </div>
                )}

                <div className="jf-account-details">
                  <strong>{respondent.name}</strong>
                  <span>{respondent.email}</span>
                  <small>Google account connected</small>
                </div>

                <span className="jf-account-check">✓</span>
              </div>

              <div className="jf-account-switch">
                <span>Using this account for your response</span>
                <span>Switch account below</span>
              </div>
            </>
          ) : (
            <div className="jf-account-details">
              <strong>Connect your Google account</strong>
              <span>Optional. You can also submit without connecting.</span>
            </div>
          )}

          {GOOGLE_CLIENT_ID ? (
            <div className="jf-google-button-wrap">
              <div id="jf-google-button" />
            </div>
          ) : (
            <p className="jf-account-unavailable">
              Google account connection is currently unavailable. You can still submit.
            </p>
          )}

          {googleError && (
            <p className="jf-account-error">{googleError}</p>
          )}
        </section>

        {/* Submission success */}
        {out?.done ? (
          <section className="jf-question-card jf-success-card" aria-live="polite">
            <div className="jf-success-mark" aria-hidden="true">
              ✓
            </div>

            <h2>Your response has been recorded.</h2>

            <p>
              Thank you for taking the time to complete this form.
            </p>
          </section>
        ) : (

          /* Form questions */
          <form onSubmit={submit}>

            {fields.map((field, index) => {
              const fieldId = `jf-field-${field.id || index}`;
              const value = ans[field.id] ?? '';
              const label = field.label || `Question ${index + 1}`;

              return (
                <section
                  className="jf-question-card"
                  key={field.id || index}
                >
                  <label
                    className="jf-question-label"
                    htmlFor={fieldId}
                  >
                    {label}

                    {field.required ? (
                      <span
                        className="jf-required"
                        aria-label="required"
                      >
                        {' '}*
                      </span>
                    ) : null}
                  </label>

                  {field.type === 'long' ? (

                    <textarea
                      id={fieldId}
                      className="jf-answer-input jf-answer-textarea"
                      value={value}
                      onChange={(event) =>
                        updateAnswer(field.id, event.target.value)
                      }
                      placeholder="Your answer"
                      required={Boolean(field.required)}
                      rows={2}
                    />

                  ) : field.type === 'select' ? (

                    <select
                      id={fieldId}
                      className="jf-answer-input jf-answer-select"
                      value={value}
                      onChange={(event) =>
                        updateAnswer(field.id, event.target.value)
                      }
                      required={Boolean(field.required)}
                    >
                      <option value="">Choose</option>

                      {(field.options || '')
                        .split(',')
                        .map((option) => option.trim())
                        .filter(Boolean)
                        .map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                    </select>

                  ) : (

                    <input
                      id={fieldId}
                      className="jf-answer-input"
                      type={
                        {
                          email: 'email',
                          number: 'number',
                          phone: 'tel',
                        }[field.type] || 'text'
                      }
                      inputMode={
                        field.type === 'number' ? 'decimal' : undefined
                      }
                      value={value}
                      onChange={(event) =>
                        updateAnswer(field.id, event.target.value)
                      }
                      placeholder="Your answer"
                      required={Boolean(field.required)}
                    />

                  )}
                </section>
              );
            })}

            {out?.bad ? (
              <div className="jf-form-alert" role="alert">
                {out.bad}
              </div>
            ) : null}

            {/* Form actions */}
            <div className="jf-form-actions">
              <button
                className="jf-submit-button"
                type="submit"
                disabled={busy}
              >
                {busy ? 'Submitting…' : 'Submit'}
              </button>

              <button
                className="jf-clear-button"
                type="button"
                onClick={clearForm}
                disabled={busy}
              >
                Clear form
              </button>
            </div>

          </form>
        )}

        {/* Footer */}
        <footer className="jf-footer">
          Your response will be shared with the owner of this form.

          <div>
            Powered by <strong>JoyForm</strong>
          </div>
        </footer>

      </div>
    </main>
  );
}
