import React, { useEffect, useRef } from 'react';
import './ProfileMenu.css';

export default function ProfileMenu({ open, onClose, profiles, activeHandle, onSelect, onManage }) {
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
    <div className="pmenu" ref={ref} role="menu" aria-label="Switch profile">
      <p className="pmenu__title">Switch profile</p>
      {profiles.map(profile => {
        const active = profile.handle === activeHandle;
        return (
          <button
            key={profile.handle}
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
            {profile.kids && <span className="pmenu__tag pmenu__tag--kids">KIDS</span>}
            {profile.pin && !profile.kids && <span className="pmenu__tag">PIN</span>}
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
