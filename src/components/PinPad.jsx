import React, { useEffect, useRef, useState } from 'react';
import './PinPad.css';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];

/**
 * 4-digit PIN gate. Verification goes to the backend
 * (POST /api/v1/profiles/:id/verify — hashed server-side, rate limited),
 * so there is no PIN to hint at and no default.
 */
export default function PinPad({ open, profile, onClose, onVerify, onSuccess }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [shake, setShake] = useState(false);
  const liveRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setValue('');
    setError('');
    setChecking(false);
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (checking) return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        push(event.key);
      }
      if (event.key === 'Backspace') {
        event.preventDefault();
        setValue(current => current.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose, checking]);

  const push = (digit) => {
    setError('');
    setValue(current => {
      if (current.length >= 4) return current;
      const next = current + digit;
      if (next.length === 4) window.setTimeout(() => submit(next), 160);
      return next;
    });
  };

  const fail = (message) => {
    setError(message);
    setShake(true);
    window.setTimeout(() => setShake(false), 420);
    setValue('');
    liveRef.current?.focus();
  };

  const submit = async (code) => {
    if (!onVerify) {
      onSuccess?.();
      return;
    }
    setChecking(true);
    try {
      await onVerify(code);
      setChecking(false);
      onSuccess?.();
    } catch (err) {
      setChecking(false);
      // the server says why (wrong PIN / rate limited / offline)
      fail(err && err.message ? err.message : 'Wrong PIN — try again');
    }
  };

  if (!open) return null;

  return (
    <div className="pin-backdrop" onPointerDown={onClose}>
      <div
        className={`pin ${shake ? 'is-shaking' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={`Enter PIN for ${profile?.name || 'profile'}`}
        onPointerDown={e => e.stopPropagation()}
      >
        <button type="button" className="pin__close" onClick={onClose} aria-label="Cancel">✕</button>
        <div className="pin__avatar">
          {profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : <span>{(profile?.name || 'G').slice(0, 1)}</span>}
          <i aria-hidden="true">🔒</i>
        </div>
        <h2>{profile?.name || 'This profile'}</h2>
        <p className="pin__hint">Enter the 4-digit PIN to switch profiles.</p>

        <div className="pin__dots" ref={liveRef} tabIndex={-1} aria-live="polite">
          {[0, 1, 2, 3].map(index => (
            <span key={index} data-filled={value.length > index || undefined} />
          ))}
        </div>

        <p className={`pin__error ${error ? '' : 'is-hidden'}`}>{error || 'placeholder'}</p>

        <div className="pin__pad">
          {KEYS.map(key => (
            <button
              key={key}
              type="button"
              className="pin__key"
              data-kind={key.length > 1 ? 'soft' : 'digit'}
              disabled={checking}
              onClick={() => {
                if (key === 'back') setValue(current => current.slice(0, -1));
                else if (key === 'clear') setValue('');
                else push(key);
              }}
              aria-label={key === 'back' ? 'Delete' : key === 'clear' ? 'Clear' : key}
            >
              {key === 'back' ? '⌫' : key === 'clear' ? 'C' : key}
            </button>
          ))}
        </div>

        <p className="pin__hint">{checking ? 'Checking…' : 'PINs are set per profile and verified by the server.'}</p>
      </div>
    </div>
  );
}
