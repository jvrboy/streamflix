import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';
import './AuthScreen.css';

const FEATURES = [
  {
    glyph: '⇄',
    title: 'Your list, everywhere',
    text: 'My List and Continue watching sync across every device you sign in on.',
  },
  {
    glyph: '◷',
    title: 'Pick up where you left off',
    text: 'Players remember your exact position in the account — not just this browser.',
  },
  {
    glyph: '☺',
    title: 'Guests keep everything',
    text: 'Browsing and playback stay free with no account. Signing in only adds sync.',
  },
];

const emailOk = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const passwordOk = (value) =>
  value.length >= 10 && /[a-z]/i.test(value) && /\d/.test(value);

/**
 * Trellis-style two-panel auth screen (AUTH-PATTERN): brand panel with the
 * value proposition + form panel with Sign in / Create account tabs and an
 * explicit "Continue as guest". All state comes from the backend — errors are
 * the server's own words, never a fake success.
 */
export default function AuthScreen({ open, onClose, notify }) {
  const auth = useAuth();
  const [tab, setTab] = useState('signin'); // signin | create
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const firstField = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setError(null);
    setBusy(false);
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => firstField.current?.focus(), 120);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const creating = tab === 'create';
  const emailValid = emailOk(email);
  const passwordValid = passwordOk(password);
  const nameValid = !creating || name.trim().length >= 2;

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!emailValid || !passwordValid || !nameValid) {
      setError(
        creating
          ? 'Check the fields — a name (2+ characters), a valid email and a password of 10+ characters with a letter and a digit.'
          : 'Enter your email and password.'
      );
      return;
    }
    setBusy(true);
    try {
      const data = creating
        ? await auth.register({ name: name.trim(), email: email.trim(), password })
        : await auth.login(email.trim(), password);
      const who = data && data.user ? data.user.name : '';
      notify(
        creating
          ? `Welcome to StreamFlix, ${who}`
          : `Signed in as ${who}`
      );
      onClose();
    } catch (err) {
      setError((err && err.message) || 'That did not work — please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-backdrop" role="dialog" aria-modal="true" aria-label="Sign in to StreamFlix">
      <div className="auth-card">
        <button type="button" className="auth-close" onClick={onClose} aria-label="Close and keep browsing as a guest">
          <Icon name="close" size={15} />
        </button>

        <aside className="auth-brand">
          <div className="auth-brand__logo">
            <img src="/brand/logo-mark.png" alt="" width="26" height="52" />
            <span className="auth-brand__word">STREAM<i>FLIX</i></span>
          </div>
          <h1 className="auth-brand__title">
            {creating ? 'Create your account.' : 'Welcome back.'}
          </h1>
          <p className="auth-brand__sub">
            Free with ads. An account syncs your list, your progress and your
            settings — the catalogue stays open either way.
          </p>
          <ul className="auth-brand__features">
            {FEATURES.map((feature) => (
              <li key={feature.title}>
                <span className="auth-brand__glyph" aria-hidden="true">{feature.glyph}</span>
                <span>
                  <strong>{feature.title}</strong>
                  <em>{feature.text}</em>
                </span>
              </li>
            ))}
          </ul>
          <p className="auth-brand__privacy">
            Passwords are hashed with scrypt. Sessions are 30-day HttpOnly cookies.
            We store your list, watch positions and settings — nothing else, no
            third-party trackers.
          </p>
        </aside>

        <section className="auth-form">
          <div className="auth-tabs" role="tablist" aria-label="Sign in or create an account">
            <button
              type="button"
              role="tab"
              aria-selected={!creating}
              className="auth-tab"
              data-on={!creating || undefined}
              onClick={() => { setTab('signin'); setError(null); }}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={creating}
              className="auth-tab"
              data-on={creating || undefined}
              onClick={() => { setTab('create'); setError(null); }}
            >
              Create account
            </button>
          </div>

          <form onSubmit={submit} noValidate>
            {creating && (
              <label className="auth-field">
                <span>Name</span>
                <input
                  ref={firstField}
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value.slice(0, 80))}
                  placeholder="Sipho Ndlovu"
                  autoComplete="name"
                  maxLength={80}
                  data-ok={name === '' || nameValid || undefined}
                />
              </label>
            )}

            <label className="auth-field">
              <span>Email</span>
              <input
                ref={creating ? undefined : firstField}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value.trim().slice(0, 254))}
                placeholder="you@example.com"
                autoComplete="email"
                data-ok={email === '' || emailValid || undefined}
              />
            </label>

            <label className="auth-field">
              <span>Password</span>
              <span className="auth-field__wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={creating ? '10+ characters, letters and digits' : 'Your password'}
                  autoComplete={creating ? 'new-password' : 'current-password'}
                  data-ok={password === '' || passwordValid || undefined}
                />
                <button
                  type="button"
                  className="auth-field__peek"
                  onClick={() => setShowPassword((on) => !on)}
                  aria-label={showPassword ? 'Hide the password' : 'Show the password'}
                >
                  {showPassword ? 'hide' : 'show'}
                </button>
              </span>
            </label>

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? (creating ? 'Creating your account…' : 'Signing in…') : creating ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <div className="auth-divider" aria-hidden="true">
            <span>or</span>
          </div>

          <button type="button" className="auth-guest" onClick={onClose}>
            Continue as guest
          </button>
          <p className="auth-guest__note">
            Everything stays free and browsable — your list and progress just stay
            on this device.
          </p>
        </section>
      </div>
    </div>
  );
}
