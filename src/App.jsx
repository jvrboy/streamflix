import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FlexCarousel from './components/FlexCarousel';
import OptionWheel from './components/OptionWheel';
import FluidGlass from './components/FluidGlass';
import ProfileCard from './components/ProfileCard';
import PixelCard from './components/PixelCard';
import Counter from './components/Counter';
import HoloMosaic from './components/HoloMosaic';
import Threads from './components/Threads';
import FaultyTerminal from './components/FaultyTerminal';
import StreamingPlayer from './components/StreamingPlayer';
import BrainNav from './components/BrainNav';
import CommandPalette from './components/CommandPalette';
import TabView from './components/TabView';
import { TABS } from './navigation/tabs';
import { useTabRouter } from './navigation/useTabRouter';
import { SettingsProvider, useSettings } from './context/SettingsContext';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { NotificationsProvider, useNotifications } from './context/NotificationsContext';
import { CatalogProvider, useCatalog } from './context/CatalogContext';
import { ProfilesProvider, useProfiles } from './context/ProfilesContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import AuthScreen from './components/AuthScreen';
import QuickActions from './components/QuickActions';
import { createPressHandlers } from './lib/pressHandlers';
import TopTen, { rankTopTen } from './components/TopTen';
import ComingSoon from './components/ComingSoon';
import { countdown } from './data/comingSoon';
import SettingsPanel from './components/SettingsPanel';
import ActivityPanel from './components/ActivityPanel';
import ProfileMenu from './components/ProfileMenu';
import PinPad from './components/PinPad';
import MiniPlayer from './components/MiniPlayer';
import PartyPanel from './components/PartyPanel';
import SearchOverlay from './components/SearchOverlay';
import Icon from './components/Icon';
import StatsTab from './components/StatsTab';
import CollectionsPanel from './components/CollectionsPanel';
import TitleSheet from './components/TitleSheet';
import QueuePanel from './components/QueuePanel';
import TvGuide from './components/TvGuide';
import { PartyProvider, useParty } from './context/PartyContext';
import WhatsNew from './components/WhatsNew';
import { APP_VERSION } from './data/changelog';
import { useT } from './i18n/strings';
import { allowsTitle } from './data/catalog';
import { useEpg, liveSlot } from './lib/epg';
import { resolveStreamUrl } from './lib/api';
import { useBecauseYouWatched } from './lib/personalize';
import { useBrowseQuery } from './lib/browseQuery';

const SEEN_KEY = `streamflix.whatsnew.${APP_VERSION}`;

function Shell() {
  const settings = useSettings();
  const party = useParty();
  const library = useLibrary();
  const notifications = useNotifications();
  const auth = useAuth();
  const { catalog, featured, comingSoon, stats, genres, loading: catalogLoading, error: catalogError, reload: reloadCatalog } = useCatalog();
  const { profiles, active, activeId, profileName, kids, loading: profilesLoading, error: profilesError, refresh: refreshProfiles, activate, createProfile, setPin, verifyPin } = useProfiles();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityTab, setActivityTab] = useState('downloads');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [partyOpen, setPartyOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [collectionFocus, setCollectionFocus] = useState(null);
  const [pinTarget, setPinTarget] = useState(null);
  const [mini, setMini] = useState(null);
  const unlocked = useRef(new Set());
  const [genre, setGenre] = useState('All Titles');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [trailerMode, setTrailerMode] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [quick, setQuick] = useState(null);
  const [toast, setToast] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [vw, setVw] = useState(typeof window !== 'undefined' ? window.innerWidth : 1280);
  const router = useTabRouter(TABS, {
    startPage: settings.startPage,
    singleKey: settings.singleKey,
    vimKeys: settings.vimKeys,
  });

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isMobile = vw < 760;

  // first run on a new version: surface the release notes
  useEffect(() => {
    let timer;
    try {
      if (!window.localStorage.getItem(SEEN_KEY)) {
        timer = window.setTimeout(() => {
          setWhatsNewOpen(true);
          window.localStorage.setItem(SEEN_KEY, '1');
        }, 1400);
      }
    } catch (error) {
      /* ignore */
    }
    return () => window.clearTimeout(timer);
  }, []);

  // ⌘K / Ctrl+K / "/" opens the command palette
  useEffect(() => {
    const onKey = (event) => {
      const typing =
        event.target &&
        (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA' || event.target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(open => !open);
        return;
      }
      if (!typing && !event.metaKey && !event.ctrlKey && document.querySelector('[aria-modal="true"]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (!typing && settings.singleKey && event.key === '/') {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === ',') {
        event.preventDefault();
        setSettingsOpen(true);
        return;
      }
      if (!typing && settings.singleKey && !event.metaKey && !event.ctrlKey && event.key === '?') {
        event.preventDefault();
        setSettingsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settings.singleKey]);

  const pushEvent = useCallback(
    (title, body, icon = '•') => notifications.push(title, body, icon),
    [notifications]
  );

  // maturity ceiling + kids mode filter the whole app
  const visibleCatalog = useMemo(
    () => (catalog || []).filter(item => allowsTitle(item, settings)),
    [catalog, settings.maturityLimit, settings.kidsMode] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const t = useT();
  const tabs = useMemo(() => TABS.map(tab => ({ ...tab, label: t(`tab.${tab.id}`) })), [t]);
  const wheelGenres = useMemo(() => ['All Titles', ...(genres || [])], [genres]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleCatalog.filter(item => {
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.genre.toLowerCase().includes(q) ||
          (item.cast || []).some(name => name.toLowerCase().includes(q))
        );
      }
      return genre === 'All Titles' || item.genre === genre;
    });
  }, [genre, search, visibleCatalog]);

  // one handler set per title, cached so a re-render never strands a running hold
  const pressCache = useRef(new Map());
  const pressFor = useCallback((item) => {
    if (!item) return null;
    let handlers = pressCache.current.get(item.id);
    if (!handlers) {
      handlers = createPressHandlers(item, picked => setQuick(picked));
      pressCache.current.set(item.id, handlers);
    }
    return handlers;
  }, []);

  const notify = useCallback((msg, action = null) => {
    setToast({ msg, action });
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(null), action ? 4200 : 2600);
  }, []);

  const toggleListItem = useCallback(
    (item) => {
      const inList = library.has(item.id);
      library.toggle(item.id);
      if (inList && settings.notifyUndo) {
        notify(`Removed ${item.title} from My List`, {
          label: 'Undo',
          onClick: () => {
            library.toggle(item.id);
            notify(`Restored ${item.title}`);
          },
        });
        return;
      }
      notify(inList ? `Removed ${item.title} from My List` : `Added ${item.title} to My List`);
    },
    [library, notify, settings.notifyUndo]
  );

  // tell the party room who we are, and honour ?party=CODE invites
  const joinedFromLink = useRef(false);
  useEffect(() => {
    party.setSelf({
      name: profileName,
      handle: activeId || 'guest',
      avatarUrl: active?.avatar || '',
    });
  }, [party, profileName, activeId, active]);

  // kids mode follows the active profile (server-backed, per device)
  useEffect(() => {
    if (!active) return;
    settings.set('kidsMode', !!active.kid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  useEffect(() => {
    if (joinedFromLink.current) return;
    joinedFromLink.current = true;
    const code = new URLSearchParams(window.location.search).get('party');
    if (!code) return;
    const result = party.joinParty(code);
    if (result.ok) {
      setPartyOpen(true);
      notify(`Joined party ${result.party.code}`);
    } else {
      notify(`Party ${code.toUpperCase()} not found on this device`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openDetail = useCallback(
    (item) => {
      if (!item) return;
      setDetail((catalog || []).find(c => c.id === item.id) || item);
    },
    [catalog]
  );

  const openTitle = useCallback(
    (item) => {
      if (!item) return;
      const found = (catalog || []).find(c => c.id === item.id) || (catalog || []).find(c => c.title === item.title) || item;
      setMini(null);
      setSelected(found);
    },
    [catalog]
  );

  // shareable deep links: #/<tab>?title=<id> opens that title's sheet on load
  // (re-applied once the catalogue arrives from the backend)
  useEffect(() => {
    const apply = () => {
      const match = window.location.hash.match(/[?&]title=([\w-]+)/);
      if (!match || !catalog) return;
      const item = catalog.find(entry => entry.id === match[1]);
      if (!item) return;
      setMini(null);
      setDetail(item);
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [catalog]);

  const remind = useCallback((row, on) => {
    notify(on ? `Reminder set for ${row.title}` : `Reminder removed for ${row.title}`);
    if (on) {
      notifications.push(
        `Reminder: ${row.title}`,
        `${row.tag} · ${countdown(row.release)}. We'll nudge you here when it lands.`,
        'bell'
      );
    }
  }, [notify, notifications]);

  const topTen = useMemo(() => rankTopTen(catalog || [], 10), [catalog]);

  // a finished transfer becomes a toast + a feed entry
  const previousDownloads = useRef({});
  useEffect(() => {
    const next = library.downloads;
    Object.entries(next).forEach(([id, download]) => {
      const was = previousDownloads.current[id];
      if (download.state === 'ready' && was?.state !== 'ready') {
        const item = (catalog || []).find(entry => entry.id === id);
        if (item) {
          notify(`${item.title} is ready offline`);
          pushEvent('Download complete', `${item.title} · ${download.quality} — available offline.`, '⤓');
        }
      }
    });
    previousDownloads.current = next;
  }, [library.downloads, catalog, notify, pushEvent]);

  const activateProfile = useCallback(
    (p) => {
      activate(p);
      settings.set('kidsMode', !!p.kid);
      setProfileMenuOpen(false);
      notify(`Profile: ${p.name}${p.kid ? ' \u00b7 kids' : ''}`);
      pushEvent('Profile switched', `Now watching as ${p.name}`, '\u25ce');
    },
    [activate, notify, pushEvent, settings]
  );

  const chooseProfile = useCallback(
    (p) => {
      if (settings.requirePin && p.hasPin && !unlocked.current.has(p.id)) {
        setPinTarget(p);
        return;
      }
      activateProfile(p);
    },
    [activateProfile, settings.requirePin]
  );

  const toggleDownload = useCallback(
    (item) => {
      const existing = library.downloads[item.id];
      if (existing) {
        library.removeDownload(item.id);
        notify(`${item.title} removed from downloads`);
        return;
      }
      library.startDownload(item.id, settings.downloadQuality);
      notify(`Downloading ${item.title} · ${settings.downloadQuality}`, settings.wifiOnly
        ? null
        : { label: 'Fast mode', onClick: () => notify('Fast mode available on Wi-Fi') });
      pushEvent('Download started', `${item.title} · ${settings.downloadQuality}`, '⤓');
    },
    [library, notify, pushEvent, settings.downloadQuality, settings.wifiOnly]
  );

  const surpriseMe = useCallback(() => {
    const pool = visibleCatalog;
    if (!pool.length) return;
    // never repeat the sheet you are already looking at
    if (detail && pool.length > 1) {
      pick = pool.filter(item => item.id !== detail.id)[Math.floor(Math.random() * (pool.length - 1))];
    }
    notify(`🎲 Shuffled into ${pick.title}`);
    setDetail(pick);
  }, [visibleCatalog, detail, notify]);

  const onSearchChange = (value) => {
    setSearch(value);
    if (value && router.active !== 'browse') router.go('browse');
  };

  const tabProps = {
    isMobile,
    genre,
    setGenre,
    wheelGenres,
    search,
    filtered,
    openTitle,
    openDetail,
    go: router.go,
    chooseProfile,
    settings,
    library,
    toggleListItem,
    toggleDownload,
    notifications,
    pressFor,
    onQuick: setQuick,
    pushEvent,
    notify,
    surpriseMe,
    topTen,
    remind,
    onSignIn: () => setAuthOpen(true),
    onAddToCollection: (item) => {
      setCollectionFocus(item);
      setCollectionsOpen(true);
    },
    // null only while the catalogue is still loading (an empty array after load
    // means "loaded, nothing matches the filters" — a different, honest state)
    catalog: catalog === null ? null : visibleCatalog,
    featured: catalog === null ? null : visibleCatalog,
    catalogReady: catalog !== null,
    comingSoon,
    stats,
    t,
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="logo" type="button" onClick={() => router.go('home')} aria-label="StreamFlix home">
            <img className="logo__mark" src="/brand/logo-mark.png" alt="" width="13" height="26" />
            <span className="logo__word">STREAM<i>FLIX</i></span>
          </button>

          <BrainNav
            tabs={tabs}
            active={router.active}
            onChange={router.go}
            pending={router.pending}
            variant="top"
            onOpenPalette={() => setPaletteOpen(true)}
          />

          <div className="topbar-right">
            <input
              className="search"
              placeholder={t('search.placeholder')}
              value={search}
              onChange={e => onSearchChange(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setSearchOpen(true);
                }
              }}
              aria-label="Search titles — press Enter for the search overlay"
            />
            <button
              className="icon-btn palette-btn"
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
            >
              <span className="kbd-only">⌘K</span>
              <Icon className="touch-only" name="search" size={17} />
            </button>
            <button
              className="icon-btn surprise-btn dice-btn"
              type="button"
              onClick={surpriseMe}
              aria-label="Surprise me — play something random"
              title="Surprise me"
            >
              <Icon name="dice" size={17} />
            </button>
            <button
              className="icon-btn icon-badge collections-btn"
              type="button"
              onClick={() => {
                setCollectionFocus(null);
                setCollectionsOpen(true);
              }}
              aria-label={`Collections — ${library.collectionCount} saved`}
              title="Collections"
            >
              <Icon name="collections" size={17} />
              {library.collectionCount > 0 && <span className="icon-badge__dot">{library.collectionCount}</span>}
            </button>
            <button
              className="icon-btn icon-badge"
              type="button"
              onClick={() => setPartyOpen(true)}
              aria-label={party.inParty ? `Watch party ${party.party.code}` : 'Start a watch party'}
              title="Watch party"
              data-live={party.inParty || undefined}
            >
              <Icon name="party" size={17} />
              {party.inParty && <span className="icon-badge__dot">{Math.max(party.members.length, 1)}</span>}
            </button>
            <button
              className="icon-btn icon-badge"
              type="button"
              onClick={() => {
                setActivityTab('downloads');
                setActivityOpen(true);
              }}
              aria-label="Downloads"
              title="Downloads"
            >
              <Icon name="download" size={17} />
              {library.downloadCount > 0 && <span className="icon-badge__dot">{library.downloadCount}</span>}
            </button>
            <button
              className="icon-btn icon-badge"
              type="button"
              onClick={() => {
                setActivityTab('activity');
                setActivityOpen(true);
              }}
              aria-label="Activity"
              title="Activity"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 1 0 6 8c0 7-3 8-3 8h18s-3-1-3-8" />
                <path d="M13.7 21a2 2 0 0 1-3.4 0" />
              </svg>
              {notifications.unread > 0 && <span className="icon-badge__dot">{notifications.unread}</span>}
            </button>
            <button
              className="icon-btn gear-btn"
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              title="Settings · ⌘,"
            >
              <Icon name="settings" size={17} />
            </button>
            {auth.user ? (
              <button
                type="button"
                className="account-chip"
                onClick={() => setProfileMenuOpen(open => !open)}
                aria-label={`Account: ${auth.user.name} — open the account menu`}
                aria-expanded={profileMenuOpen}
                title={`Signed in as ${auth.user.name}`}
              >
                <span className="account-chip__avatar" aria-hidden="true">
                  {auth.user.name.trim().slice(0, 1).toUpperCase()}
                </span>
                <span className="account-chip__name">{auth.user.name.split(' ')[0]}</span>
              </button>
            ) : !auth.booting && (
              <button
                type="button"
                className="signin-btn"
                onClick={() => setAuthOpen(true)}
                aria-label="Sign in to sync your list and watch history"
                title="Sign in — guests keep everything"
              >
                <Icon name="users" size={15} />
                <span>Sign in</span>
              </button>
            )}
            <span className="tier-badge tier-free" title="StreamFlix is free and ad-supported">
              FREE · ADS
            </span>
            <button
              className="version-chip"
              type="button"
              onClick={() => setWhatsNewOpen(true)}
              title="Release notes"
            >
              v{APP_VERSION}
            </button>
            <div className="profile-wrap">
              <button
                type="button"
                className="avatar-dot avatar-btn"
                aria-label={`Profile ${profileName} — switch profile`}
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen(open => !open)}
              >
                {profileName.slice(0, 1)}
                {kids && <i className="avatar-btn__kids" aria-hidden="true">K</i>}
              </button>
              <ProfileMenu
                open={profileMenuOpen}
                onClose={() => setProfileMenuOpen(false)}
                account={{
                  user: auth.user,
                  synced: !library.syncError,
                  onSignIn: () => {
                    setProfileMenuOpen(false);
                    setAuthOpen(true);
                  },
                  onSignOut: async () => {
                    setProfileMenuOpen(false);
                    try {
                      await auth.logout();
                      notify('Signed out — back to guest mode on this device');
                    } catch (err) {
                      notify('Sign out failed — you are still signed in');
                    }
                  },
                }}
                profiles={(profiles || []).map(p => ({
                  id: p.id,
                  name: p.name,
                  title: p.kid ? 'Kids profile' : 'Profile on this device',
                  avatarUrl: p.avatar,
                  miniAvatarUrl: p.avatar,
                  hasPin: p.has_pin,
                  kid: p.kid,
                }))}
                activeId={activeId}
                onSelect={chooseProfile}
                onManage={() => {
                  setProfileMenuOpen(false);
                  router.go('profiles');
                }}
              />
            </div>
          </div>
        </div>
      </header>

      {(catalogError || library.syncError) && (
        <div className="api-banner" role="alert">
          <span>
            {catalogError
              ? `The catalogue could not be loaded — ${catalogError.message || 'the service is unreachable.'}`
              : 'Your list and watch progress could not be synced to the server — they are still saved on this device.'}
          </span>
          {catalogError && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={reloadCatalog}>Retry</button>
          )}
        </div>
      )}

      <main className="stage">
        <TabView id={router.active} direction={router.direction} onSwipe={router.step}>
          {router.active === 'home' && <HomeTab {...tabProps} />}
          {router.active === 'browse' && <BrowseTab {...tabProps} />}
          {router.active === 'library' && <LibraryTab {...tabProps} />}
          {router.active === 'profiles' && <ProfilesTab {...tabProps} />}
          {router.active === 'live' && <LiveTab {...tabProps} />}
          {router.active === 'stats' && <StatsTab {...tabProps} />}
        </TabView>
      </main>

      <BrainNav
        tabs={tabs}
        active={router.active}
        onChange={router.go}
        pending={router.pending}
        variant="bottom"
      />

      <CommandPalette
        open={paletteOpen}
        tabs={tabs}
        activeTab={router.active}
        catalog={visibleCatalog}
        onClose={() => setPaletteOpen(false)}
        onTab={(id) => router.go(id)}
        onTitle={(item) => openTitle(item)}
        commands={[
          {
            id: 'cmd:settings',
            label: 'Open settings',
            meta: 'Theme, motion, playback, data',
            glyph: '⚙',
            badge: 'app',
            run: () => setSettingsOpen(true),
          },
          {
            id: 'cmd:theme',
            label: 'Cycle theme',
            meta: 'Midnight → Neon → Cinema → Mono',
            glyph: '◑',
            badge: 'app',
            run: () => {
              const order = ['midnight', 'neon', 'cinema', 'mono'];
              const next = order[(order.indexOf(settings.theme) + 1) % order.length];
              settings.set('theme', next);
              notify(`Theme: ${next}`);
            },
          },
          {
            id: 'cmd:lite',
            label: `${settings.lite ? 'Disable' : 'Enable'} lite mode`,
            meta: 'Drop WebGL backdrops for slow devices',
            glyph: '⚡',
            badge: 'app',
            run: () => {
              settings.toggle('lite');
              notify(settings.lite ? 'Lite mode off' : 'Lite mode on — backdrops paused');
            },
          },
          {
            id: 'cmd:list',
            label: 'Open my list',
            meta: `${library.count} saved ${library.count === 1 ? 'title' : 'titles'}`,
            glyph: '♥',
            badge: 'app',
            run: () => router.go('home'),
          },
          {
            id: 'cmd:downloads',
            label: 'Open downloads',
            meta: `${library.downloadCount} on this device`,
            glyph: '⤓',
            badge: 'app',
            run: () => {
              setActivityTab('downloads');
              setActivityOpen(true);
            },
          },
          {
            id: 'cmd:surprise',
            label: 'Surprise me',
            meta: 'Roll the dice and open a random title',
            glyph: '🎲',
            badge: 'app',
            run: surpriseMe,
          },
          {
            id: 'cmd:collections',
            label: `Open collections (${library.collectionCount})`,
            meta: 'Group titles into your own lists',
            glyph: '🗂',
            badge: 'app',
            run: () => {
              setCollectionFocus(null);
              setCollectionsOpen(true);
            },
          },
          {
            id: 'cmd:queue',
            label: `Open queue (${library.queue.length})`,
            meta: 'What plays after this one — reorder or clear it',
            glyph: '≡',
            badge: 'app',
            run: () => setQueueOpen(true),
          },
          {
            id: 'cmd:search',
            label: 'Search titles',
            meta: 'Fuzzy search with genre filters and ratings',
            glyph: '⌕',
            badge: 'app',
            run: () => setSearchOpen(true),
          },
          {
            id: 'cmd:ratings',
            label: `Clear my ratings (${library.ratedCount})`,
            meta: 'Forgets every 👍/👎 and resets For you',
            glyph: '👍',
            badge: 'app',
            run: () => {
              library.clearRatings();
              notify('Ratings cleared — For you will rebuild');
            },
          },
          {
            id: 'cmd:kids',
            label: `${settings.kidsMode ? 'Turn off' : 'Turn on'} kids mode`,
            meta: 'Filters everything to 13+ and below',
            glyph: '☺',
            badge: 'app',
            run: () => {
              settings.set('kidsMode', !settings.kidsMode);
              notify(settings.kidsMode ? 'Kids mode off' : 'Kids mode on — catalogue filtered to 13+');
            },
          },
          {
            id: 'cmd:contrast',
            label: `${settings.contrast === 'high' ? 'Disable' : 'Enable'} high contrast`,
            meta: 'Stronger borders and brighter text',
            glyph: '◧',
            badge: 'app',
            run: () => {
              settings.set('contrast', settings.contrast === 'high' ? 'normal' : 'high');
              notify(settings.contrast === 'high' ? 'Contrast: normal' : 'Contrast: high');
            },
          },
          {
            id: 'cmd:lang',
            label: 'Cycle language',
            meta: 'English → isiZulu → Afrikaans',
            glyph: '文',
            badge: 'app',
            run: () => {
              const order = ['en', 'zu', 'af'];
              const next = order[(order.indexOf(settings.language) + 1) % order.length];
              settings.set('language', next);
              notify(`Language: ${next.toUpperCase()}`);
            },
          },
          {
            id: 'cmd:auth',
            label: auth.user ? `Sign out (${auth.user.name})` : 'Sign in to sync',
            meta: auth.user ? 'End the session on this device' : 'Accounts sync list, history and settings',
            glyph: auth.user ? '⏏' : '⇄',
            badge: 'app',
            run: () => {
              if (auth.user) {
                auth.logout().then(() => notify('Signed out — back to guest mode')).catch(() => notify('Sign out failed'));
              } else {
                setAuthOpen(true);
              }
            },
          },
          {
            id: 'cmd:whatsnew',
            label: "What's new",
            meta: `v${APP_VERSION} release notes`,
            glyph: '✦',
            badge: 'app',
            run: () => setWhatsNewOpen(true),
          },
        ]}
      />

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenWhatsNew={() => {
          setSettingsOpen(false);
          setWhatsNewOpen(true);
        }}
        onSignIn={() => {
          setSettingsOpen(false);
          setAuthOpen(true);
        }}
        notify={notify}
      />

      <WhatsNew open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} />

      <AuthScreen open={authOpen} onClose={() => setAuthOpen(false)} notify={notify} />

      {mini && !selected && (
        <MiniPlayer
          item={mini.item}
          onExpand={() => {
            setSelected(mini.item);
            setMini(null);
          }}
          onClose={() => setMini(null)}
        />
      )}

      <PinPad
        open={!!pinTarget}
        profile={pinTarget}
        onClose={() => setPinTarget(null)}
        onVerify={(code) => verifyPin(pinTarget.id, code)}
        onSuccess={() => {
          unlocked.current.add(pinTarget.id);
          activateProfile(pinTarget);
          setPinTarget(null);
        }}
      />

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        catalog={visibleCatalog}
        initialQuery={search}
        onOpen={openDetail}
        ratings={library.ratings}
        onRate={library.rate}
        library={library}
        notify={notify}
      />

      <TitleSheet
        item={detail}
        catalog={visibleCatalog}
        onClose={() => setDetail(null)}
        onPlay={(item) => {
          setDetail(null);
          openTitle(item);
        }}
        onCollection={(item) => {
          setDetail(null);
          setCollectionFocus(item);
          setCollectionsOpen(true);
        }}
        onTrailer={(item) => {
          setDetail(null);
          setTrailerMode(true);
          openTitle(item);
        }}
        onQueue={(item) => {
          if (library.queue.includes(item.id)) {
            notify(`${item.title} is already in your queue`, { label: 'View', onClick: () => setQueueOpen(true) });
            return;
          }
          library.queueAdd(item.id);
          notify(`${item.title} queued`, { label: 'View queue', onClick: () => setQueueOpen(true) });
        }}
        notify={notify}
      />

      <QuickActions
        item={quick}
        saved={quick ? library.has(quick.id) : false}
        inQueue={quick ? library.queue.includes(quick.id) : false}
        onClose={() => setQuick(null)}
        onPlay={(item) => {
          setQuick(null);
          openTitle(item);
        }}
        onQueue={(item) => {
          if (library.queue.includes(item.id)) {
            notify(`${item.title} is already in your queue`, { label: 'View', onClick: () => setQueueOpen(true) });
            return;
          }
          library.queueAdd(item.id);
          notify(`${item.title} queued`, { label: 'View queue', onClick: () => setQueueOpen(true) });
        }}
        onToggleList={(item) => toggleListItem(item)}
        onTrailer={(item) => {
          setQuick(null);
          setTrailerMode(true);
          openTitle(item);
        }}
        onShare={async (item) => {
          const base = window.location.pathname + (window.location.hash.split('?')[0] || '#/home');
          const url = `${window.location.origin}${base}?title=${item.id}`;
          try {
            await navigator.clipboard.writeText(url);
            notify(`${item.title} link copied`);
          } catch (error) {
            notify(`${item.title}: ${url}`);
          }
        }}
      />

      <QueuePanel
        open={queueOpen}
        onClose={() => setQueueOpen(false)}
        catalog={visibleCatalog}
        queue={library.queue}
        onRemove={library.queueRemove}
        onMove={library.queueMove}
        onClear={library.queueClear}
        onPlayAll={(item) => {
          setQueueOpen(false);
          openTitle(item);
        }}
        onPlay={(item) => {
          setQueueOpen(false);
          openTitle(item);
        }}
      />

      <CollectionsPanel
        open={collectionsOpen}
        onClose={() => {
          setCollectionsOpen(false);
          setCollectionFocus(null);
        }}
        catalog={visibleCatalog}
        focusTitle={collectionFocus}
        onOpen={openDetail}
      />

      <PartyPanel open={partyOpen} onClose={() => setPartyOpen(false)} notify={notify} />

      <ActivityPanel
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        tab={activityTab}
        onTab={setActivityTab}
        onPlay={openTitle}
        notify={notify}
      />

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal modal--player" role="dialog" aria-modal="true" aria-label={selected.title} onClick={e => e.stopPropagation()}>
            <StreamingPlayer
              trailer={trailerMode}
              onTrailerEnd={() => {
                setTrailerMode(false);
                setDetail(selected);
                setSelected(null);
              }}
              itemId={selected.id}
              title={selected.title}
              videoKey={selected.videoKey}
              poster={selected.src}
              onClose={() => {
                if (trailerMode) {
                  setTrailerMode(false);
                  setDetail(selected);
                  setSelected(null);
                  return;
                }
                if (settings.miniOnClose && selected) {
                  setMini({ item: selected });
                  setSelected(null);
                  notify('Playing in the mini player');
                  return;
                }
                setSelected(null);
              }}
              onMinimize={() => {
                setTrailerMode(false);
                setMini({ item: selected });
                setSelected(null);
              }}
              onNext={() => {
                const queued = library.queue.find(id => id !== selected.id);
                const nextItem = queued ? (catalog || []).find(c => c.id === queued) : null;
                if (nextItem) {
                  library.queueRemove(queued);
                  setSelected(nextItem);
                  return;
                }
                const list = catalog || [];
                if (!list.length) return;
                const index = list.findIndex(c => c.id === selected.id);
                setSelected(list[(index + 1) % list.length]);
              }}
            />
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast${queueOpen || detail || selected || paletteOpen || searchOpen || collectionsOpen || activityOpen || settingsOpen || partyOpen ? ' toast--top' : ''}`} role="status">
          <span>{toast.msg}</span>
          {toast.action && (
            <button
              type="button"
              className="toast__action"
              onClick={() => {
                toast.action.onClick();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── HOME ───────────────────────────── */
function HomeTab({ isMobile, openTitle, openDetail, go, settings, library, toggleListItem, t, catalog, featured, comingSoon, stats, notify, surpriseMe, topTen, remind, pressFor, onSignIn }) {
  const auth = useAuth();
  // "Because you watched …" — the server computes it from the account's
  // history when signed in; guests get the same arithmetic over local data.
  // (hook order is fixed — called before the loading early-return)
  const because = useBecauseYouWatched(catalog || [], library.progress, library.updated, auth.user);
  if (!catalog) {
    // the catalogue loads from the backend — show an honest placeholder
    return (
      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">{t('hero.eyebrow')}</p>
          <h1>{t('hero.title1')}<br />{t('hero.title2')}</h1>
          <p className="hero-sub">{t('hero.sub')}</p>
          <p className="hero-hint">Loading the catalogue…</p>
        </div>
        <div className="hero-carousel" aria-busy="true" />
      </section>
    );
  }
  const likedGenres = (() => {
    const scores = {};
    Object.entries(library.ratings || {}).forEach(([id, value]) => {
      const item = catalog.find(entry => entry.id === id);
      if (!item) return;
      scores[item.genre] = (scores[item.genre] || 0) + (value === 'up' ? 2 : -1);
    });
    return Object.entries(scores)
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);
  })();
  const forYou = settings.personalised === false
    ? []
    : catalog
      .filter(item => likedGenres.includes(item.genre) && library.ratings?.[item.id] !== 'down')
      .slice(0, 10);
  const continuing = catalog
    .filter(item => (library.progress[item.id] || 0) > 0.02 && (library.progress[item.id] || 0) < 0.97)
    .sort((a, b) => (library.updated[b.id] || 0) - (library.updated[a.id] || 0))
    .slice(0, 8);
  const listed = library.list
    .map(id => catalog.find(item => item.id === id))
    .filter(Boolean)
    .slice(0, 12);
  const finished = catalog
    .filter(item => (library.progress[item.id] || 0) >= 0.9)
    .sort((a, b) => (library.updated[b.id] || 0) - (library.updated[a.id] || 0))
    .slice(0, 10);
  const becauseItems = (because.items || []).filter(item => allowsTitle(item, settings)).slice(0, 12);

  return (
    <>
      <section className="hero">
        {!settings.lite && (
          <div className="hero-bg">
            <HoloMosaic color="#0b0b0f" metalColor="#e8ebf1" spectrum="full" tileSize={1} gap={0.08} intensity={1.1} speed={0.4} opacity={0.5} />
          </div>
        )}
        <div className="hero-content">
          <p className="eyebrow">{t('hero.eyebrow')}</p>
          <h1>{t('hero.title1')}<br />{t('hero.title2')}</h1>
          <p className="hero-sub">{t('hero.sub')}</p>
          <div className="hero-cta">
            <button className="btn btn-red btn-lg" onClick={() => featured[0] && openTitle(featured[0])}>▶ {t('hero.play')}</button>
            <button className="btn btn-ghost btn-lg" onClick={() => go('browse')}>{t('hero.browse')}</button>
            <button className="btn btn-ghost btn-lg hero-dice" type="button" onClick={() => surpriseMe?.()}>
              <Icon name="dice" size={17} /> Surprise me
            </button>
          </div>
          <p className="hero-hint">
            <span className="only-fine">{t('hero.hint')}</span>
            <span className="only-coarse">{t('hero.hintTouch')}</span>
            <span className="kbd-only"> · press <kbd>2</kbd>–<kbd>5</kbd> to change tab</span>
          </p>
        </div>
        <div className={`hero-carousel ${settings.lite ? 'hero-carousel--lite' : ''}`}>
          {settings.lite ? (
            <div className="lite-row">
              {featured.map(item => (
                <button key={item.id || item.title} type="button" className="lite-card" onClick={() => openDetail(item)}>
                  <img src={item.src} alt={item.alt} loading="lazy" />
                  <span>{item.title}</span>
                </button>
              ))}
            </div>
          ) : (
          <FlexCarousel
            items={featured}
            preset="liquid"
            intro="rise"
            cardHeight={isMobile ? 0.84 : 0.62}
            gap={isMobile ? 10 : 14}
            fit={isMobile ? 'portrait' : 'natural'}
            radius={12}
            squeeze={0.2}
            focusOnClick
            captions
            onSelect={(_i, item) => openDetail(item)}
          />
          )}
        </div>
      </section>

      <section className="stats" aria-label="Catalogue stats">
        <div className="stat">{stats ? <Counter value={stats.title_count} fontSize={34} fontWeight={800} /> : <span className="stat-loading">…</span>}<span className="stat-label">Titles</span></div>
        <div className="stat">{stats ? <Counter value={stats.episode_count} fontSize={34} fontWeight={800} /> : <span className="stat-loading">…</span>}<span className="stat-label">Episodes</span></div>
        <div className="stat">{stats ? <Counter value={stats.coming_soon_count} fontSize={34} fontWeight={800} /> : <span className="stat-loading">…</span>}<span className="stat-label">Coming soon</span></div>
        <div className="stat">{stats ? <Counter value={stats.channel_count} fontSize={34} fontWeight={800} /> : <span className="stat-loading">…</span>}<span className="stat-label">Live channels</span></div>
      </section>

      <TopTen items={topTen} onOpen={openDetail} />

      {(continuing.length > 0 || listed.length > 0 || forYou.length > 0 || finished.length > 0 || becauseItems.length > 0) && (
        <section className="shelves">
          {!auth.user && (continuing.length > 0 || listed.length > 0) && (
            <p className="shelves__guest">
              <span className="shelves__guest-pill">Guest · this device</span>
              <button type="button" onClick={onSignIn}>Sign in to sync</button>
            </p>
          )}
          {forYou.length > 0 && (
            <Shelf
              title="For you"
              hint={`because you liked ${likedGenres.slice(0, 2).join(' · ')}`}
              items={forYou}
              onOpen={openDetail}
              pressFor={pressFor}
            />
          )}
          {becauseItems.length > 0 && because.source && (
            <Shelf
              title={`Because you watched ${because.source.title}`}
              hint={because.computed === 'server' ? 'from your watch history · synced' : 'from your watch history on this device'}
              items={becauseItems}
              onOpen={openDetail}
              pressFor={pressFor}
            />
          )}
          {continuing.length > 0 && (
            <Shelf
              title="Continue watching"
              hint={`${continuing.length} in progress`}
              items={continuing}
              progress={library.progress}
              onOpen={openDetail}
              pressFor={pressFor}
            />
          )}
          {finished.length > 0 && (
            <Shelf
              title="Watch again"
              hint={`${finished.length} finished`}
              items={finished}
              progress={library.progress}
              onOpen={openDetail}
              pressFor={pressFor}
            />
          )}
          {listed.length > 0 && (
            <Shelf
              title="My List"
              hint={`${library.count} saved${auth.user ? ' · synced' : ''}`}
              items={listed}
              onOpen={openDetail}
              onPlay={openTitle}
              onRemove={toggleListItem}
              onMove={library.move}
              pressFor={pressFor}
            />
          )}
        </section>
      )}

      <ComingSoon catalog={catalog} entries={comingSoon} onOpen={openDetail} onRemind={remind} />

      <section className="promo">
        <div className="promo-text">
          <p className="eyebrow">Spotlight</p>
          <h2>Look closer.</h2>
          <p>Our liquid-glass hero bends light in real time. Move your cursor — the glass follows. Click it to morph shapes.</p>
          <div className="hero-cta">
            <button className="btn btn-red" onClick={() => catalog[0] && openDetail(catalog[7] || catalog[0])}>Watch Automaton</button>
            <button className="btn btn-ghost" onClick={() => go('browse')}>Browse all →</button>
          </div>
          <p className="tiny-note">
            StreamFlix is free with ads — playback streams the site’s sample clips from the server.
          </p>
        </div>
        <div className="promo-glass">
          {featured.length > 0 && (settings.lite ? (
            <div className="promo-lite">
              <img src={featured[0].src} alt={featured[0].alt} />
              <p>Lite mode — the liquid-glass lens is paused to save GPU time.</p>
            </div>
          ) : (
          <FluidGlass
            text={'Look closer.\nWatch in 4K.'}
            src={featured[0].src}
            shape="lens"
            size={260}
            refraction={1}
            dispersion={0.35}
            interaction="follow"
          />
          ))}
        </div>
      </section>
    </>
  );
}

/* ── SHELF ── */
function Shelf({ title, hint, items, progress, onOpen, onPlay, onRemove, onMove, pressFor }) {
  return (
    <div className="shelf">
      <div className="shelf__head">
        <h3>{title}</h3>
        <span>{hint}</span>
      </div>
      <div className="shelf__row">
        {items.map((item, index) => {
          const ratio = progress ? progress[item.id] || 0 : 0;
          const press = pressFor?.(item);
          return (
            <article
              key={item.id}
              className="shelf-card"
              onClick={() => {
                if (press?.consumeClick()) return;
                onOpen(item);
              }}
              {...press?.events}
            >
              <div className="shelf-card__img">
                <img src={item.src} alt={item.alt} loading="lazy" />
                <span className="shelf-card__play" aria-hidden="true">▶</span>
                {ratio > 0 && (
                  <span className="shelf-card__bar">
                    <i style={{ width: `${Math.round(ratio * 100)}%` }} />
                  </span>
                )}
              </div>
              <div className="shelf-card__body">
                <strong>{item.title}</strong>
                <em>
                  {ratio > 0 ? `${Math.round(ratio * 100)}% watched` : `${item.year} · ${item.genre}`}
                </em>
              </div>
              <div className="shelf-card__tools">
                {onPlay && (
                  <button
                    type="button"
                    className="shelf-card__tool"
                    aria-label={`Play ${item.title}`}
                    title="Play"
                    onClick={(event) => {
                      event.stopPropagation();
                      onPlay(item);
                    }}
                  >
                    <Icon name="play" size={13} />
                  </button>
                )}
                {onMove && (
                  <>
                    <button
                      type="button"
                      className="shelf-card__tool"
                      aria-label={`Move ${item.title} earlier in My List`}
                      title="Move up"
                      disabled={index === 0}
                      onClick={(event) => {
                        event.stopPropagation();
                        onMove(item.id, -1);
                      }}
                    >
                      <Icon name="chevronUp" size={13} />
                    </button>
                    <button
                      type="button"
                      className="shelf-card__tool"
                      aria-label={`Move ${item.title} later in My List`}
                      title="Move down"
                      disabled={index === items.length - 1}
                      onClick={(event) => {
                        event.stopPropagation();
                        onMove(item.id, 1);
                      }}
                    >
                      <Icon name="chevronDown" size={13} />
                    </button>
                  </>
                )}
                {onRemove && (
                  <button
                    type="button"
                    className="shelf-card__tool"
                    aria-label={`Remove ${item.title} from My List`}
                    title="Remove"
                    onClick={(event) => {
                      event.stopPropagation();
                      onRemove(item);
                    }}
                  >
                    <Icon name="close" size={13} />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// runtime slices for the browse length filter (<100, 100–130, 130+ minutes)
const LENGTHS = [
  { id: 'short', label: 'Under 100m', hint: 'Anything shorter than 100 minutes' },
  { id: 'mid', label: '100–130m', hint: '100 to 130 minutes' },
  { id: 'long', label: '130m+', hint: 'Longer than 130 minutes' },
];

/* ── hover preview: fetches a fresh presigned URL from the backend ── */
function CardPreview({ item, poster }) {
  const [sourceUrl, setSourceUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    if (!item?.videoKey) return undefined;
    resolveStreamUrl(item.videoKey)
      .then((url) => { if (alive) setSourceUrl(url); })
      .catch(() => { /* the poster stays — no fake preview */ });
    return () => { alive = false; };
  }, [item?.videoKey]);
  if (!sourceUrl) return null;
  return (
    <video
      className="card-preview is-on"
      src={sourceUrl}
      poster={poster}
      autoPlay
      muted
      loop
      playsInline
      aria-hidden="true"
    />
  );
}

/* ──────────────────────────── BROWSE ──────────────────────────── */
/**
 * The grid runs real SQL on the backend: genre / kind / search / sort are
 * query params on /api/v1/catalog (debounced); the runtime length slices and
 * the maturity ceiling stay client-side. Last-good rows stay visible while
 * the next query loads; failures get an inline retry.
 */
const KINDS = [
  { id: 'all', label: 'Movies & series' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
];

function BrowseTab({ isMobile, genre, setGenre, wheelGenres, search, openTitle, openDetail, library, toggleListItem, toggleDownload, settings, t, notify, onAddToCollection, pressFor }) {
  const [hovered, setHovered] = React.useState(null);
  const [sort, setSort] = React.useState('match');
  const [length, setLength] = React.useState('any');
  const [kind, setKind] = React.useState('all');

  const query = useBrowseQuery({
    genre: genre && genre !== 'All Titles' ? genre : null,
    kind: kind !== 'all' ? kind : null,
    q: search && search.trim() ? search.trim() : null,
    sort,
  });

  const sorted = React.useMemo(() => {
    const minsOf = item => Number.parseInt(item.duration, 10) || 0;
    return query.rows
      .filter(item => allowsTitle(item, settings))
      .filter(item => {
        if (length === 'short') return minsOf(item) < 100;
        if (length === 'mid') return minsOf(item) >= 100 && minsOf(item) <= 130;
        if (length === 'long') return minsOf(item) > 130;
        return true;
      });
  }, [query.rows, length, settings.maturityLimit, settings.kidsMode]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="browse">
      <div className="section-head">
        <p className="eyebrow">{t('browse.eyebrow')}</p>
        <h2>{t('browse.title')}</h2>
        <p>{t('browse.sub')}</p>
      </div>

      <div className="browse-bar">
        <div className="browse-chips" role="group" aria-label="Filter by genre">
          {wheelGenres.map(name => (
            <button
              key={name}
              type="button"
              className="browse-chip"
              data-on={genre === name || undefined}
              onClick={() => setGenre(name)}
            >
              {name}
            </button>
          ))}
          <span className="browse-divider" aria-hidden="true" />
          {KINDS.map(option => (
            <button
              key={option.id}
              type="button"
              className="browse-chip browse-chip--len"
              data-on={kind === option.id || undefined}
              aria-pressed={kind === option.id}
              onClick={() => setKind(option.id)}
              title="Filter by kind"
            >
              {option.label}
            </button>
          ))}
          <span className="browse-divider" aria-hidden="true" />
          {LENGTHS.map(option => (
            <button
              key={option.id}
              type="button"
              className="browse-chip browse-chip--len"
              data-on={length === option.id || undefined}
              aria-pressed={length === option.id}
              title={option.hint}
              onClick={() => setLength(current => (current === option.id ? 'any' : option.id))}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="browse-tools">
          <button
            type="button"
            className="browse-shuffle"
            onClick={() => {
              if (!sorted.length) {
                notify('Nothing to pick from — clear the filters first');
                return;
              }
              const pick = sorted[Math.floor(Math.random() * sorted.length)];
              notify(`Tonight: ${pick.title}`);
              openDetail(pick);
            }}
            title="Pick a random title from this filter"
          >
            <Icon name="dice" size={14} /> Watch tonight
          </button>
          <div className="browse-sort">
            <span>Sort</span>
            <select value={sort} onChange={event => setSort(event.target.value)} aria-label="Sort titles">
              <option value="match">Top rated</option>
              <option value="new">Newest</option>
              <option value="az">A–Z</option>
              <option value="short">Shortest</option>
            </select>
          </div>
        </div>
      </div>

      {query.error && (
        <div className="browse-error" role="alert">
          <span>The catalogue filter could not be loaded — {query.error.message || 'the service is unreachable.'}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={query.retry}>Retry</button>
        </div>
      )}

      <div className="browse-layout">
        <div className="wheel-box">
          <div className="wheel-head">
            <span>GENRE</span>
            <strong>{search ? `Search: “${search}”` : genre}</strong>
            <em>
              {query.loading ? 'filtering…' : `${sorted.length} ${sorted.length === 1 ? 'title' : 'titles'} · ${sort}`}
              {kind !== 'any' && kind !== 'all' ? ` · ${KINDS.find(option => option.id === kind).label.toLowerCase()}` : ''}
              {length !== 'any' ? ` · ${LENGTHS.find(option => option.id === length).label}` : ''}
            </em>
          </div>
          <OptionWheel
            items={wheelGenres}
            defaultSelected={0}
            textColor="#8a8a9a"
            activeColor="#ffffff"
            side="left"
            fontSize={isMobile ? 1.05 : 1.3}
            spacing={1.55}
            curve={0.75}
            tilt={4.5}
            blur={0.6}
            fade={0.12}
            minOpacity={0.24}
            smoothing={220}
            inset={32}
            loop={false}
            draggable
            onChange={(_index, item) => setGenre(item)}
          />
        </div>
        <div className={`grid${query.loading && sorted.length ? ' grid--refreshing' : ''}`} aria-busy={query.loading || undefined}>
          {!query.loading && sorted.length === 0 && !query.error && (
            <p className="empty">
              {search ? `No titles match “${search}”.` : 'Nothing in this slice.'} Try another genre, clear the
              length filter, or search again.
            </p>
          )}
          {query.loading && sorted.length === 0 && !query.error && (
            <p className="empty" role="status">Loading the catalogue…</p>
          )}
          {sorted.map(item => {
            const press = pressFor?.(item);
            return (
            <article
              key={item.id}
              className="card"
              onClick={() => {
                if (press?.consumeClick()) return;
                openDetail(item);
              }}
              onMouseEnter={() => setHovered(item.id)}
              onMouseLeave={() => setHovered(current => (current === item.id ? null : current))}
              {...press?.events}
            >
              <div className="card-img">
                <img src={item.src} alt={item.alt} loading="lazy" />
                {settings.previews && !settings.lite && hovered === item.id && (
                  <CardPreview item={item} poster={item.src} />
                )}
                <span className="card-age" title={`Rated ${item.maturity}+`}>{item.maturity}+</span>
                <div className="card-rate">
                  {['up', 'down'].map(direction => (
                    <button
                      key={direction}
                      type="button"
                      data-on={library.ratings?.[item.id] === direction || undefined}
                      aria-label={`${direction === 'up' ? 'Like' : 'Dislike'} ${item.title}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        library.rate(item.id, direction);
                        notify?.(`${item.title} ${direction === 'up' ? 'liked' : 'disliked'}`);
                      }}
                    >
                      <Icon name={direction === 'up' ? 'thumbsUp' : 'thumbsDown'} size={13} />
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label={`Add ${item.title} to a collection`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onAddToCollection?.(item);
                    }}
                  >
                    <Icon name="plus" size={13} />
                  </button>
                </div>
                <button
                  type="button"
                  className="card-dl-btn"
                  data-on={library.downloads[item.id] ? true : undefined}
                  aria-label={library.downloads[item.id] ? `Remove download of ${item.title}` : `Download ${item.title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleDownload(item);
                  }}
                >
                  {library.downloads[item.id] ? '✓' : '⤓'}
                </button>
                <button
                  type="button"
                  className="card-list-btn"
                  data-on={library.has(item.id) || undefined}
                  aria-label={library.has(item.id) ? `Remove ${item.title} from My List` : `Add ${item.title} to My List`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleListItem(item);
                  }}
                >
                  {library.has(item.id) ? '✓' : '+'}
                </button>
              </div>
              <div className="card-body">
                <h3>{item.title}</h3>
                <p className="card-meta">{item.year} · {item.genre} · {item.duration} · {item.quality}</p>
                {item.rating && <p className="card-rating">{item.rating}</p>}
                <button className="btn btn-red btn-sm">▶ Play</button>
              </div>
            </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────────── LIBRARY ─────────────────────────── */
/**
 * The Library tab — an honest home for everything saved: My List (synced to
 * the server watchlist — account-scoped when signed in, this device when a
 * guest), the queue, downloads and collections. No paid tiers, no billing.
 */
function LibraryTab({ library, go, t, openDetail, openTitle, catalog, setQueueOpen, onSignIn }) {
  const auth = useAuth();
  const ready = Object.values(library.downloads).filter(d => d.state === 'ready').length;
  const listed = library.list
    .map(id => (catalog || []).find(item => item.id === id))
    .filter(Boolean)
    .slice(0, 12);
  const cards = [
    { id: 'list', label: 'My List', value: library.count, hint: auth.user ? 'Saved for later — synced across your account' : 'Saved for later — synced to this device', go: () => go('home') },
    { id: 'queue', label: 'Queue', value: library.queue.length, hint: 'What plays next', go: () => setQueueOpen?.(true) },
    { id: 'downloads', label: 'Downloads', value: library.downloadCount, hint: ready ? ready + ' ready · site sample media' : 'Site sample media', go: () => go('home') },
    { id: 'collections', label: 'Collections', value: library.collectionCount, hint: 'Your own lists', go: () => go('home') },
  ];
  return (
    <section className="plans">
      <div className="section-head center">
        <p className="eyebrow">{t('library.eyebrow')}</p>
        <h2>{t('library.title')}</h2>
        <p>{t('library.sub')}</p>
      </div>

      <div className="library-sync" role="status">
        {auth.user ? (
          <>
            <span className="library-sync__pill">✓ Synced</span>
            <span className="library-sync__text">
              Signed in as <strong>{auth.user.name}</strong> — My List, watch history and settings follow your
              account to every device{library.syncError ? ' (last sync attempt failed — retrying on the next change)' : ''}.
            </span>
          </>
        ) : (
          <>
            <span className="library-sync__pill library-sync__pill--guest">Guest · this device</span>
            <span className="library-sync__text">
              My List and watch progress are saved on this device only.
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onSignIn}>Sign in to sync</button>
          </>
        )}
      </div>

      <div className="plans-row">
        {cards.map(card => (
          <button
            key={card.id}
            type="button"
            className="plan-card plan-card--library"
            onClick={card.go}
          >
            <span className="plan-tag">{card.label.toUpperCase()}</span>
            <h3>{card.label}</h3>
            <p className="price">{card.value}<span>{card.value === 1 ? 'title' : 'titles'}</span></p>
            <ul><li>{card.hint}</li></ul>
            <span className="btn btn-ghost">Open →</span>
          </button>
        ))}
      </div>

      {listed.length > 0 && (
        <section className="shelves">
          <div className="shelf">
            <div className="shelf__head">
              <h3>{auth.user ? 'My List · synced' : 'On this device'}</h3>
              <span>{library.count} saved</span>
            </div>
            <div className="shelf__row">
              {listed.map(item => (
                <article key={item.id} className="shelf-card" onClick={() => openDetail(item)}>
                  <div className="shelf-card__img">
                    <img src={item.src} alt={item.alt} loading="lazy" />
                    <span className="shelf-card__play" aria-hidden="true">▶</span>
                  </div>
                  <div className="shelf-card__body">
                    <strong>{item.title}</strong>
                    <em>{item.year} · {item.genre}</em>
                  </div>
                  <div className="shelf-card__tools">
                    <button
                      type="button"
                      className="shelf-card__tool"
                      aria-label={`Play ${item.title}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        openTitle(item);
                      }}
                    >
                      <Icon name="play" size={13} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <p className="plans-note">
        StreamFlix is free with ads. {auth.user
          ? 'My List, watch history and settings sync to your account.'
          : 'Everything here lives on this device (My List also syncs to the server watchlist).'}
        Nothing is billed, and there are no paid tiers.
      </p>
    </section>
  );
}

/* ─────────────────────────── PROFILES ─────────────────────────── */
function ProfilesTab({ t, chooseProfile }) {
  const { profiles, activeId, loading, error, refresh, createProfile, setPin } = useProfiles();
  const { notify } = useNotifications();
  const [name, setName] = useState('');
  const [kid, setKid] = useState(false);
  const [avatar, setAvatar] = useState('/avatars/a1.jpg');
  const [pin, setPinField] = useState('');
  const [busy, setBusy] = useState(false);
  const [pinFor, setPinFor] = useState(null); // profile whose PIN is being edited
  const [pinValue, setPinValue] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      await createProfile({ name: clean, kid, avatar, pin: /^\d{4}$/.test(pin) ? pin : null });
      notify(`Profile "${clean}" created`);
      setName('');
      setPinField('');
      setKid(false);
      setAvatar('/avatars/a1.jpg');
    } catch (err) {
      notify(err.message || 'Could not create that profile');
    } finally {
      setBusy(false);
    }
  };

  const savePin = async (event) => {
    event.preventDefault();
    if (!pinFor || busy) return;
    const value = pinValue.trim();
    if (!/^\d{4}$/.test(value)) {
      notify('The PIN must be exactly 4 digits');
      return;
    }
    setBusy(true);
    try {
      await setPin(pinFor.id, value);
      notify(`PIN ${pinFor.has_pin ? 'changed' : 'set'} for ${pinFor.name}`);
      setPinFor(null);
      setPinValue('');
    } catch (err) {
      notify(err.message || 'Could not save that PIN');
    } finally {
      setBusy(false);
    }
  };

  const clearPin = async (profile) => {
    setBusy(true);
    try {
      await setPin(profile.id, null);
      notify(`PIN removed for ${profile.name}`);
    } catch (err) {
      notify(err.message || 'Could not remove that PIN');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="profiles">
      <div className="section-head center">
        <p className="eyebrow">{t('profiles.eyebrow')}</p>
        <h2>{t('profiles.title')}</h2>
        <p>{t('profiles.sub')}</p>
      </div>

      {error && (
        <div className="profile-error" role="alert">
          <span>{error.message || 'Profiles could not be loaded.'}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={refresh}>Retry</button>
        </div>
      )}

      {loading && !profiles && <div className="profile-error" role="status">Loading profiles…</div>}

      <div className="profiles-row">
        {(profiles || []).map(p => (
          <div key={p.id} className="profile-slot" data-active={activeId === p.id || undefined}>
            <ProfileCard
              name={p.name}
              title={p.kid ? 'Kids profile' : 'Profile on this device'}
              handle={p.id}
              status={p.has_pin ? 'PIN protected' : p.kid ? 'Kids profile' : 'Open profile'}
              statusColor={p.has_pin ? '#eab308' : p.kid ? '#22c55e' : '#8b8b96'}
              contactText={activeId === p.id ? 'Watching' : 'Watch'}
              avatarUrl={p.avatar}
              miniAvatarUrl={p.avatar}
              theme="dark"
              radius={16}
              holo={0.8}
              glare={0.5}
              onContactClick={() => chooseProfile?.({ id: p.id, name: p.name, kid: p.kid, hasPin: p.has_pin })}
            />
            <div className="profile-slot__meta">
              {p.kid && <span className="pill pill--kids">KIDS</span>}
              {p.has_pin && <span className="pill">🔒 PIN</span>}
              {activeId === p.id && <span className="pill pill--on">ACTIVE</span>}
            </div>
            <div className="profile-slot__pin">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => { setPinFor(p); setPinValue(''); }}
              >
                {p.has_pin ? 'Change PIN' : 'Set PIN'}
              </button>
              {p.has_pin && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => clearPin(p)} disabled={busy}>
                  Remove PIN
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {pinFor && (
        <form className="pin-edit" onSubmit={savePin}>
          <div className="pin-edit__text">
            <h3>{pinFor.has_pin ? 'Change the PIN' : 'Set a PIN'} · {pinFor.name}</h3>
            <p>4 digits. It is hashed on the server and asked for when switching to this profile.</p>
          </div>
          <div className="pin-edit__form">
            <input
              value={pinValue}
              onChange={(event) => setPinValue(event.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              aria-label={`PIN for ${pinFor.name}`}
            />
            <button type="submit" className="btn btn-red btn-sm" disabled={busy || pinValue.length !== 4}>Save</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPinFor(null)}>Cancel</button>
          </div>
        </form>
      )}

      <form className="profile-new" onSubmit={submit}>
        <div className="profile-new__text">
          <p className="eyebrow"><Icon name="plus" size={13} /> New profile</p>
          <h3>Add a profile</h3>
          <p>Profiles are stored server-side, scoped to this device — PINs are optional and never have a default.</p>
        </div>
        <div className="profile-new__form">
          <input
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, 24))}
            placeholder="Name (up to 24 characters)"
            aria-label="New profile name"
            maxLength={24}
          />
          <div className="profile-new__avatars" role="radiogroup" aria-label="Avatar">
            {['/avatars/a1.jpg', '/avatars/a2.jpg', '/avatars/a3.jpg'].map(src => (
              <button
                key={src}
                type="button"
                role="radio"
                aria-checked={avatar === src}
                data-on={avatar === src || undefined}
                onClick={() => setAvatar(src)}
              >
                <img src={src} alt="" />
              </button>
            ))}
          </div>
          <label className="profile-new__kid">
            <input type="checkbox" checked={kid} onChange={event => setKid(event.target.checked)} />
            Kids profile (locks the catalogue to 13+)
          </label>
          <input
            className="profile-new__pin"
            value={pin}
            onChange={(event) => setPinField(event.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="Optional 4-digit PIN"
            inputMode="numeric"
            maxLength={4}
            aria-label="Optional PIN for the new profile"
          />
          <button type="submit" className="btn btn-red btn-sm" disabled={busy || !name.trim()}>Create</button>
        </div>
      </form>
    </section>
  );
}

/* ───────────────────────────── LIVE ───────────────────────────── */
function LiveTab({ openTitle, openDetail, isMobile, settings, t }) {
  const { guide, loading, error } = useEpg();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const channels = guide?.channels || [];
  const onAir = channels.map(ch => liveSlot(ch, now)).filter(Boolean);
  const liveItem = onAir.length ? onAir[0].item : null;
  const airingTitles = new Set(onAir.map(slot => slot.titleId)).size;

  return (
    <section className="live-tab">
      <div className="live-tab__bg">
        {settings.lite ? (
          <div className="live-lite" aria-hidden="true" />
        ) : (
        <FaultyTerminal
          tint="#A7EF9E"
          glyphs="blocks"
          scale={1.7}
          digitSize={1.12}
          timeScale={0.55}
          noiseAmp={1.3}
          brightness={1.08}
          glow={0.8}
          persistence={0.65}
          mouseStrength={0.7}
          mouseGlow={0.8}
          curvature={0.1}
          vignette={0.2}
          clickEffect="glitch"
        />
        )}
      </div>

      <div className="live-tab__body">
        <div className="live-tab__card">
          <p className="eyebrow">{t('live.eyebrow')}</p>
          <h2>{t('live.title')}</h2>
          <p>{loading ? 'Loading today’s schedule…' : error ? 'The schedule could not be loaded.' : t('live.sub')}</p>
          <div className="hero-cta">
            <button
              className="btn btn-red"
              disabled={!liveItem}
              onClick={() => liveItem && openTitle(liveItem)}
            >
              <Icon name="play" size={14} /> Watch Live Now
            </button>
            <button
              className="btn btn-ghost"
              disabled={!liveItem}
              onClick={() => liveItem && openDetail(liveItem)}
            >
              What’s on now
            </button>
          </div>
        </div>

        <div className="live-tab__strip">
          <div className="onair">
            <span className="onair__dot" aria-hidden="true" />
            on air
          </div>
          <div className="live-stat">
            <Counter value={channels.length} fontSize={isMobile ? 19 : 26} fontWeight={800} />
            <span className="live-stat__label">channels</span>
          </div>
          <div className="live-stat">
            <Counter value={onAir.length} fontSize={isMobile ? 19 : 26} fontWeight={800} />
            <span className="live-stat__label">live right now</span>
          </div>
          <div className="live-stat">
            <Counter value={airingTitles} fontSize={isMobile ? 19 : 26} fontWeight={800} />
            <span className="live-stat__label">titles airing</span>
          </div>
        </div>

        <TvGuide onOpen={openDetail} onPlay={openTitle} />
      </div>
    </section>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <CatalogProvider>
          <LibraryProvider>
            <NotificationsProvider>
              <ProfilesProvider>
                <PartyProvider>
                  <Shell />
                </PartyProvider>
              </ProfilesProvider>
            </NotificationsProvider>
          </LibraryProvider>
        </CatalogProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}
