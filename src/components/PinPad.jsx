import React, { useEffect, useRef, useState } from 'react';
import './PinPad.css';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];

export default function PinPad({ open, profile, onClose, onSuccess }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const liveRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setValue('');
    setError('');
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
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
  }, [open, onClose]);

  const push = (digit) => {
    setError('');
    setValue(current => {
      if (current.length >= 4) return current;
      const next = current + digit;
      if (next.length === 4) window.setTimeout(() => submit(next), 160);
      return next;
    });
  };

  const submit = (code) => {
    if (code === profile?.pin) {
      onSuccess();
      return;
    }
    setError('Wrong PIN — try again');
    setShake(true);
    window.setTimeout(() => setShake(false), 420);
    setValue('');
    liveRef.current?.focus();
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

        <p className="pin__demo">Demo PIN <kbd>{profile?.pin || '1234'}</kbd></p>
      </div>
    </div>
  );
}
