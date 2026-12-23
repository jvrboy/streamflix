import React, { useEffect, useRef } from 'react';
import './ProfileMenu.css';

/**
 * Profile switcher + account block (AUTH-PATTERN): when signed in the account
 * section shows the name/email and a sign-out action; guests see a
 * "Guest · this device" badge with an inline sign-in CTA. Device profiles
 * below remain exactly what they were.
 */
export default function ProfileMenu({ open, onClose, account, profiles, activeId, onSelect, onManage }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onClose();
    };
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="pmenu" ref={ref} role="menu" aria-label="Account and profiles">
      {account && account.user && (
        <div className="pmenu__account">
          <div className="pmenu__acct-row">
            <span className="pmenu__acct-avatar" aria-hidden="true">
              {account.user.name.trim().slice(0, 1).toUpperCase()}
            </span>
            <span className="pmenu__acct-text">
              <strong>{account.user.name}</strong>
              <em>{account.user.email}</em>
            </span>
          </div>
          <p className="pmenu__acct-sync">
            {account.synced
              ? '✓ My List, watch history and settings sync across your devices'
              : 'Sync is retrying — your last change may not be saved yet'}
          </p>
          <button type="button" role="menuitem" className="pmenu__signout" onClick={account.onSignOut}>
            Sign out
          </button>
        </div>
      )}
      {account && !account.user && (
        <div className="pmenu__account pmenu__account--guest">
          <div className="pmenu__acct-row">
            <span className="pmenu__acct-avatar pmenu__acct-avatar--guest" aria-hidden="true">◐</span>
            <span className="pmenu__acct-text">
              <strong>Guest</strong>
              <em>this device only</em>
            </span>
          </div>
          <button type="button" role="menuitem" className="pmenu__signin" onClick={account.onSignIn}>
            Sign in to sync your list &amp; history
          </button>
        </div>
      )}

      <p className="pmenu__title">Switch profile</p>
      {profiles.map(profile => {
        const active = profile.id === activeId;
        return (
          <button
            key={profile.id}
            type="button"
            role="menuitem"
            className="pmenu__row"
            data-active={active || undefined}
            onClick={() => onSelect(profile)}
          >
            <img src={profile.miniAvatarUrl || profile.avatarUrl} alt="" />
            <span className="pmenu__text">
              <strong>{profile.name}</strong>
              <em>{profile.title}</em>
            </span>
            {profile.kid && <span className="pmenu__tag pmenu__tag--kids">KIDS</span>}
            {profile.hasPin && !profile.kid && <span className="pmenu__tag">PIN</span>}
            {active && <span className="pmenu__tick" aria-hidden="true">✓</span>}
          </button>
        );
      })}
      <button type="button" role="menuitem" className="pmenu__manage" onClick={onManage}>
        Manage profiles →
      </button>
    </div>
  );
}
