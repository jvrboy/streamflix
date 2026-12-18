import React, { useEffect, useState } from 'react';
import { useParty } from '../context/PartyContext';
import { useSettings } from '../context/SettingsContext';
import './PartyPanel.css';

const REACTIONS = ['❤️', '😂', '🔥', '👏', '😱'];

export default function PartyPanel({ open, onClose, notify }) {
  const { party, members, isHost, createParty, joinParty, leaveParty, react } = useParty();
  const settings = useSettings();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setError('');
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const inviteLink = party
    ? `${window.location.origin}${window.location.pathname}?party=${party.code}`
    : '';

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      notify?.('Invite link copied');
      setTimeout(() => setCopied(false), 1600);
    } catch (err) {
      setCopied(false);
      notify?.('Copy failed — select the link manually');
    }
  };

  if (!open) return null;

  return (
    <div className="party-backdrop" onPointerDown={onClose}>
      <aside
        className="party"
        role="dialog"
        aria-modal="true"
        aria-label="Watch party"
        onPointerDown={event => event.stopPropagation()}
      >
        <header className="party__head">
          <div>
            <p className="party__kicker">Watch together</p>
            <h2>Same-device watch party</h2>
          </div>
          <button type="button" className="party__x" onClick={onClose} aria-label="Close watch party">✕</button>
        </header>

        {!party ? (
          <>
            <section className="party__start">
              <p>
                Start a room and every tab of this browser follows the same playhead — press play in
                one tab and the others follow. It is a same-device feature: the link only works in
                this browser, on this device.
              </p>
              <button
                type="button"
                className="btn btn-red"
                onClick={() => {
                  const created = createParty({ titleName: 'Movie night' });
                  notify?.(`Party ${created.code} created`);
                }}
              >
                Start a party
              </button>
            </section>

            <section className="party__join">
              <label htmlFor="party-code">Join with a code</label>
              <div className="party__joinrow">
                <input
                  id="party-code"
                  value={code}
                  placeholder="ABC123"
                  maxLength={6}
                  onChange={(event) => { setCode(event.target.value.toUpperCase()); setError(''); }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      const result = joinParty(code);
                      if (!result.ok) setError(result.reason);
                      else { notify?.(`Joined ${result.party.code}`); setCode(''); }
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    const result = joinParty(code);
                    if (!result.ok) setError(result.reason);
                    else { notify?.(`Joined ${result.party.code}`); setCode(''); }
                  }}
                >
                  Join
                </button>
              </div>
              {error && <p className="party__error">{error}</p>}
            </section>
          </>
        ) : (
          <>
            <section className="party__code">
              <span>Room code</span>
              <strong>{party.code}</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={copyInvite}>
                {copied ? '✓ Copied' : 'Copy invite link'}
              </button>
              <em className="party__scope">Opens in another tab of this browser</em>
            </section>

            <section className="party__members">
              <p className="party__label">In the room · {Math.max(members.length, 1)}</p>
              <ul>
                {members.map(member => (
                  <li key={member.id}>
                    <span className="party__avatar">{member.avatarUrl
                      ? <img src={member.avatarUrl} alt="" />
                      : (member.name || 'G').slice(0, 1)}</span>
                    <span>{member.name}{member.id === party.hostId ? ' · host' : ''}</span>
                    <i className="party__dot" aria-hidden="true" />
                  </li>
                ))}
                {!members.length && <li className="party__empty">Just you so far</li>}
              </ul>
            </section>

            <section className="party__controls">
              <button
                type="button"
                className="party__switch"
                data-on={settings.partySync || undefined}
                onClick={() => settings.set('partySync', !settings.partySync)}
                aria-pressed={!!settings.partySync}
              >
                <span>Sync playback</span>
                <i aria-hidden="true" />
              </button>
              <button
                type="button"
                className="party__switch"
                data-on={settings.partyReactions || undefined}
                onClick={() => settings.set('partyReactions', !settings.partyReactions)}
                aria-pressed={!!settings.partyReactions}
              >
                <span>Show reactions</span>
                <i aria-hidden="true" />
              </button>
            </section>

            <section className="party__react">
              <p className="party__label">Send a reaction</p>
              <div>
                {REACTIONS.map(emoji => (
                  <button key={emoji} type="button" onClick={() => react(emoji)} aria-label={`React ${emoji}`}>
                    {emoji}
                  </button>
                ))}
              </div>
            </section>

            <button type="button" className="party__leave" onClick={() => { leaveParty(); notify?.('Left the party'); }}>
              {isHost ? 'End party for everyone' : 'Leave party'}
            </button>
          </>
        )}
      </aside>
    </div>
  );
}
