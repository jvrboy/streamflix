import React, { useEffect } from 'react';
import { APP_VERSION, CHANGELOG } from '../data/changelog';
import './WhatsNew.css';

export default function WhatsNew({ open, onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="wn-backdrop" onPointerDown={onClose}>
      <div
        className="wn"
        role="dialog"
        aria-modal="true"
        aria-label="What's new"
        onPointerDown={e => e.stopPropagation()}
      >
        <header className="wn__head">
          <div>
            <p className="eyebrow">Release notes</p>
            <h2><img className="wn__mark" src="/brand/logo-96.png" alt="" />What's new</h2>
            <p className="wn__sub">You're running v{APP_VERSION} — the newest build.</p>
          </div>
          <button type="button" className="wn__close" onClick={onClose} aria-label="Close release notes">✕</button>
        </header>

        <div className="wn__body">
          {CHANGELOG.map((release, index) => (
            <article key={release.version} className="wn__release" data-latest={index === 0 || undefined}>
              <div className="wn__release-head">
                <span className="wn__pill">v{release.version}</span>
                <strong>{release.title}</strong>
                <em>{release.date}</em>
                {index === 0 && <span className="wn__tag">new</span>}
              </div>
              <ul className="wn__list">
                {release.items.map(item => (
                  <li key={item.text}>
                    <span className="wn__icon" aria-hidden="true">{item.icon}</span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <footer className="wn__foot">
          <span>Updates ship with the app — no restart needed.</span>
          <button type="button" className="btn btn-red btn-sm" onClick={onClose}>Got it</button>
        </footer>
      </div>
    </div>
  );
}
