import React, { useEffect, useMemo, useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import Icon from './Icon';
import './CollectionsPanel.css';

export default function CollectionsPanel({ open, onClose, catalog, focusTitle, onOpen }) {
  const library = useLibrary();
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    if (!open) return;
    setConfirmId(null);
    setRenaming(null);
    if (focusTitle && library.collections.length) setOpenId(library.collections[0].id);
  }, [open, focusTitle, library.collections.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const byId = useMemo(() => {
    const map = new Map();
    catalog.forEach(item => map.set(item.id, item));
    return map;
  }, [catalog]);

  if (!open) return null;

  const create = () => {
    const id = library.createCollection(name);
    if (id) {
      setName('');
      setOpenId(id);
    }
  };

  return (
    <div className="col-backdrop" onPointerDown={onClose}>
      <aside
        className="col-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Collections"
        onPointerDown={event => event.stopPropagation()}
      >
        <header className="col-head">
          <div>
            <p className="col-eyebrow">Library</p>
            <h2>Collections</h2>
          </div>
          <button type="button" className="col-close" onClick={onClose} aria-label="Close collections">
            <Icon name="close" size={14} />
          </button>
        </header>

        {focusTitle && (
          <p className="col-focus">
            Adding <strong>{focusTitle.title}</strong> — pick a collection below, or create one.
          </p>
        )}

        <div className="col-new">
          <input
            value={name}
            onChange={event => setName(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') create();
            }}
            placeholder="New collection, e.g. Weekend sci-fi"
            aria-label="New collection name"
            maxLength={40}
          />
          <button type="button" className="btn btn-red btn-sm" onClick={create} disabled={!name.trim()}>
            Create
          </button>
        </div>

        {!library.collections.length ? (
          <div className="col-empty">
            <strong>No collections yet.</strong>
            <span>Group titles into lists like “Sunday night”, “Watch with mum” or “4K showpieces”.</span>
          </div>
        ) : (
          <ul className="col-list">
            {library.collections.map(col => {
              const isOpen = openId === col.id || (focusTitle && library.collections.length === 1);
              return (
                <li key={col.id} className="col-item" data-open={isOpen || undefined}>
                  <div className="col-item__head">
                    {renaming === col.id ? (
                      <input
                        className="col-item__rename"
                        defaultValue={col.name}
                        autoFocus
                        onBlur={event => {
                          library.renameCollection(col.id, event.target.value);
                          setRenaming(null);
                        }}
                        onKeyDown={event => {
                          if (event.key === 'Enter') event.currentTarget.blur();
                          if (event.key === 'Escape') setRenaming(null);
                        }}
                        aria-label={`Rename ${col.name}`}
                      />
                    ) : (
                      <button
                        type="button"
                        className="col-item__title"
                        onClick={() => setOpenId(current => (current === col.id ? null : col.id))}
                        aria-expanded={isOpen}
                      >
                        <span className="col-item__glyph" aria-hidden="true"><Icon name="layers" size={14} /></span>
                        <span>
                          <strong>{col.name}</strong>
                          <em>{col.items.length} {col.items.length === 1 ? 'title' : 'titles'}</em>
                        </span>
                      </button>
                    )}
                    <div className="col-item__actions">
                      {focusTitle && (
                        <button
                          type="button"
                          className="btn btn-red btn-sm"
                          data-on={col.items.includes(focusTitle.id) || undefined}
                          onClick={() => library.toggleInCollection(col.id, focusTitle.id)}
                        >
                          {col.items.includes(focusTitle.id)
                            ? <><Icon name="check" size={13} /> Added</>
                            : <><Icon name="plus" size={13} /> Add</>}
                        </button>
                      )}
                      <button
                        type="button"
                        className="col-icon"
                        onClick={() => setRenaming(col.id)}
                        aria-label={`Rename ${col.name}`}
                      >
                        <Icon name="pencil" size={13} />
                      </button>
                      {confirmId === col.id ? (
                        <button
                          type="button"
                          className="col-icon col-icon--danger"
                          onClick={() => {
                            library.deleteCollection(col.id);
                            setConfirmId(null);
                          }}
                          aria-label={`Confirm delete ${col.name}`}
                        >
                          <Icon name="check" size={13} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="col-icon"
                          onClick={() => setConfirmId(col.id)}
                          aria-label={`Delete ${col.name}`}
                        >
                          <Icon name="trash" size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="col-items">
                      {col.items.length === 0 && <span className="col-items__empty">Empty — add something.</span>}
                      {col.items.map(id => {
                        const item = byId.get(id);
                        if (!item) return null;
                        return (
                          <div key={id} className="col-chip">
                            <button type="button" className="col-chip__open" onClick={() => onOpen?.(item)}>
                              <img src={item.src} alt="" loading="lazy" />
                              <span>{item.title}</span>
                            </button>
                            <button
                              type="button"
                              className="col-chip__x"
                              onClick={() => library.toggleInCollection(col.id, id)}
                              aria-label={`Remove ${item.title} from ${col.name}`}
                            >
                              <Icon name="close" size={11} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <footer className="col-foot">
          <span>
            {library.collectionCount} {library.collectionCount === 1 ? 'collection' : 'collections'} ·{' '}
            {library.collections.reduce((sum, col) => sum + col.items.length, 0)} saved titles
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Done</button>
        </footer>
      </aside>
    </div>
  );
}
