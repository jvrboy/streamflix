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
import { SubscriptionProvider, useSubscription } from './context/SubscriptionContext';
import { SettingsProvider, useSettings } from './context/SettingsContext';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { NotificationsProvider, useNotifications } from './context/NotificationsContext';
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
import { CATALOG, FEATURED, GENRES, PROFILES, allowsTitle } from './data/catalog';

const SEEN_KEY = `streamflix.whatsnew.${APP_VERSION}`;

function Shell() {
  const { tier, setTier, profile, setProfile, showAds, profileHandle, setProfileHandle, kids, setKids } = useSubscription();
  const settings = useSettings();
  const party = useParty();
  const library = useLibrary();
  const notifications = useNotifications();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityTab, setActivityTab] = useState('downloads');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [partyOpen, setPartyOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [credit, setCredit] = useState(() => {
    try {
      return Number(localStorage.getItem('streamflix.credit.v1') || 0) || 0;
    } catch (error) {
      return 0;
    }
  });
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
    () => CATALOG.filter(item => allowsTitle(item, settings)),
    [settings.maturityLimit, settings.kidsMode] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const visibleFeatured = useMemo(
    () => FEATURED.filter(item => allowsTitle(item, settings)),
    [settings.maturityLimit, settings.kidsMode] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const t = useT();
  const tabs = useMemo(() => TABS.map(tab => ({ ...tab, label: t(`tab.${tab.id}`) })), [t]);
  const wheelGenres = useMemo(() => ['All Titles', ...GENRES], []);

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
      name: profile,
      handle: profileHandle,
      avatarUrl: PROFILES.find(p => p.handle === profileHandle)?.miniAvatarUrl || '',
    });
  }, [party, profile, profileHandle]);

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

  const openDetail = useCallback((item) => {
    if (item) setDetail(item);
  }, []);

  const openTitle = useCallback((item) => {
    const found = CATALOG.find(c => c.title === item.title) || CATALOG[0];
    setMini(null);
    setSelected(found);
  }, []);

  // shareable deep links: #/<tab>?title=<id> opens that title's sheet on load
  useEffect(() => {
    const apply = () => {
      const match = window.location.hash.match(/[?&]title=([\w-]+)/);
      if (!match) return;
      const item = CATALOG.find(entry => entry.id === match[1]);
      if (!item) return;
      setMini(null);
      setDetail(item);
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, []);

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

  const topTen = useMemo(() => rankTopTen(CATALOG, 10), []);

  // a finished transfer becomes a toast + a feed entry
  const previousDownloads = useRef({});
  useEffect(() => {
    const next = library.downloads;
    Object.entries(next).forEach(([id, download]) => {
      const was = previousDownloads.current[id];
      if (download.state === 'ready' && was?.state !== 'ready') {
        const item = CATALOG.find(entry => entry.id === id);
        if (item) {
          notify(`${item.title} is ready offline`);
          pushEvent('Download complete', `${item.title} · ${download.quality} — available offline.`, '⤓');
        }
      }
    });
    previousDownloads.current = next;
  }, [library.downloads, notify, pushEvent]);

  const choosePlan = useCallback(
    (plan, { jump = true } = {}) => {
      setTier(plan);
      if (settings.notifyPlan) {
        notify(`Plan switched to ${plan.toUpperCase()} ${plan === 'free' ? '— ads on' : '— ad-free'}`);
        pushEvent('Plan updated', `You are now on ${plan.toUpperCase()}${plan === 'free' ? ' with ads' : ' — ad-free'}.`, '◇');
      }
      if (jump) router.go('plans');
    },
    [notify, pushEvent, router, setTier, settings.notifyPlan]
  );

  const activateProfile = useCallback(
    (p) => {
      setProfile(p.name);
      setProfileHandle(p.handle);
      setTier(p.tier);
      setKids(!!p.kids);
      settings.set('kidsMode', !!p.kids);
      setProfileMenuOpen(false);
      notify(`Profile: ${p.name} · ${p.tier}${p.kids ? ' · kids' : ''}`);
      pushEvent('Profile switched', `Now watching as ${p.name}`, '◎');
    },
    [notify, pushEvent, setKids, setProfile, setProfileHandle, setTier, settings]
  );

  const chooseProfile = useCallback(
    (p) => {
      if (settings.requirePin && p.pin && !unlocked.current.has(p.handle)) {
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
    const pool = visibleCatalog.length ? visibleCatalog : CATALOG;
    let pick = pool[Math.floor(Math.random() * pool.length)];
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
    tier,
    showAds,
    isMobile,
    genre,
    setGenre,
    wheelGenres,
    search,
    filtered,
    openTitle,
    openDetail,
    choosePlan,
    chooseProfile,
    profile,
    go: router.go,
    settings,
    library,
    toggleListItem,
    toggleDownload,
    notifications,
    activeProfileHandle: profileHandle,
    pressFor,
    onQuick: setQuick,
    pushEvent,
    notify,
    credit,
    surpriseMe,
    topTen,
    remind,
    onRedeem: (months) => {
      setCredit(current => {
        const next = current + months * 189;
        try {
          localStorage.setItem('streamflix.credit.v1', String(next));
        } catch (error) {
          /* ignore */
        }
        return next;
      });
      notify(`Gift card redeemed · R${months * 189} credit added`);
      pushEvent('Gift card redeemed', `${months} months of credit`, '🎁');
    },
    onAddToCollection: (item) => {
      setCollectionFocus(item);
      setCollectionsOpen(true);
    },
    catalog: visibleCatalog,
    featured: visibleFeatured,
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
            <span className={`tier-badge tier-${tier}`}>
              {tier.toUpperCase()}
              {showAds ? ' · ADS' : ' · AD-FREE'}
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
                aria-label={`Profile ${profile} — switch profile`}
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen(open => !open)}
              >
                {profile.slice(0, 1)}
                {kids && <i className="avatar-btn__kids" aria-hidden="true">K</i>}
              </button>
              <ProfileMenu
                open={profileMenuOpen}
                onClose={() => setProfileMenuOpen(false)}
                profiles={PROFILES}
                activeHandle={profileHandle}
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

      <main className="stage">
        <TabView id={router.active} direction={router.direction} onSwipe={router.step}>
          {router.active === 'home' && <HomeTab {...tabProps} />}
          {router.active === 'browse' && <BrowseTab {...tabProps} />}
          {router.active === 'plans' && <PlansTab {...tabProps} />}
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
        onPlan={(plan) => choosePlan(plan, { jump: false })}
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
        notify={notify}
      />

      <WhatsNew open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} />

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
        onSuccess={() => {
          unlocked.current.add(pinTarget.handle);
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
              streamUrl={selected.streamUrl}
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
                const nextItem = queued ? CATALOG.find(c => c.id === queued) : null;
                if (nextItem) {
                  library.queueRemove(queued);
                  setSelected(nextItem);
                  return;
                }
                const index = CATALOG.findIndex(c => c.id === selected.id);
                setSelected(CATALOG[(index + 1) % CATALOG.length]);
              }}
              onUpgrade={() => {
                setSelected(null);
                choosePlan('premium');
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
function HomeTab({ isMobile, openTitle, openDetail, go, tier, showAds, settings, library, toggleListItem, t, catalog, featured, notify, surpriseMe, topTen, remind, pressFor }) {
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
            <button className="btn btn-red btn-lg" onClick={() => openTitle(featured[0] || catalog[0])}>▶ {t('hero.play')}</button>
            <button className="btn btn-ghost btn-lg" onClick={() => go('plans')}>{t('hero.plans')}</button>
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

      <section className="stats">
        <div className="stat"><Counter value={15000} fontSize={34} fontWeight={800} /><span className="stat-label">Titles</span></div>
        <div className="stat"><Counter value={190} fontSize={34} fontWeight={800} /><span className="stat-label">Countries</span></div>
        <div className="stat"><Counter value={270} fontSize={34} fontWeight={800} suffix="M" /><span className="stat-label">Members</span></div>
        <div className="stat"><Counter value={98} fontSize={34} fontWeight={800} suffix="%" /><span className="stat-label">Satisfaction</span></div>
      </section>

      <TopTen items={topTen} onOpen={openDetail} />

      {(continuing.length > 0 || listed.length > 0 || forYou.length > 0 || finished.length > 0) && (
        <section className="shelves">
          {forYou.length > 0 && (
            <Shelf
              title="For you"
              hint={`because you liked ${likedGenres.slice(0, 2).join(' · ')}`}
              items={forYou}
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
              hint={`${library.count} saved`}
              items={listed}
              onOpen={openDetail}
              onRemove={toggleListItem}
              pressFor={pressFor}
            />
          )}
        </section>
      )}

      <ComingSoon catalog={catalog} onOpen={openDetail} onRemind={remind} />

      <section className="promo">
        <div className="promo-text">
          <p className="eyebrow">Spotlight</p>
          <h2>Look closer.</h2>
          <p>Our liquid-glass hero bends light in real time. Move your cursor — the glass follows. Click it to morph shapes.</p>
          <div className="hero-cta">
            <button className="btn btn-red" onClick={() => openDetail(catalog[7] || catalog[0])}>Watch Automaton</button>
            <button className="btn btn-ghost" onClick={() => go('browse')}>Browse all →</button>
          </div>
          <p className="tiny-note">
            You are on the <strong>{tier.toUpperCase()}</strong> plan{showAds ? ' with pre-roll ads' : ' with no ads'}.
          </p>
        </div>
        <div className="promo-glass">
          {settings.lite ? (
            <div className="promo-lite">
              <img src={FEATURED[0].src} alt={FEATURED[0].alt} />
              <p>Lite mode — the liquid-glass lens is paused to save GPU time.</p>
            </div>
          ) : (
          <FluidGlass
            text={'Look closer.\nWatch in 4K.'}
            src={FEATURED[0].src}
            shape="lens"
            size={260}
            refraction={1}
            dispersion={0.35}
            interaction="follow"
          />
          )}
        </div>
      </section>
    </>
  );
}

/* ── SHELF ── */
function Shelf({ title, hint, items, progress, onOpen, onRemove, pressFor }) {
  return (
    <div className="shelf">
      <div className="shelf__head">
        <h3>{title}</h3>
        <span>{hint}</span>
      </div>
      <div className="shelf__row">
        {items.map(item => {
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
              {onRemove && (
                <button
                  type="button"
                  className="shelf-card__remove"
                  aria-label={`Remove ${item.title} from My List`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onRemove(item);
                  }}
                >
                  ✕
                </button>
              )}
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

/* ──────────────────────────── BROWSE ──────────────────────────── */
function BrowseTab({ isMobile, genre, setGenre, wheelGenres, search, filtered, openTitle, openDetail, library, toggleListItem, toggleDownload, settings, t, notify, onAddToCollection, pressFor }) {
  const [hovered, setHovered] = React.useState(null);
  const [sort, setSort] = React.useState('match');
  const [length, setLength] = React.useState('any');
  const sorted = React.useMemo(() => {
    const matchOf = item => Number.parseInt(String(item.rating || '').replace(/\D/g, ''), 10) || 0;
    const minsOf = item => Number.parseInt(item.duration, 10) || 0;
    const rows = filtered.filter(item => {
      if (length === 'short') return minsOf(item) < 100;
      if (length === 'mid') return minsOf(item) >= 100 && minsOf(item) <= 130;
      if (length === 'long') return minsOf(item) > 130;
      return true;
    });
    if (sort === 'new') rows.sort((a, b) => (b.year || 0) - (a.year || 0) || matchOf(b) - matchOf(a));
    else if (sort === 'az') rows.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'short') rows.sort((a, b) => minsOf(a) - minsOf(b));
    else rows.sort((a, b) => matchOf(b) - matchOf(a));
    return rows;
  }, [filtered, sort, length]);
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
              <option value="match">Match</option>
              <option value="new">Newest</option>
              <option value="az">A–Z</option>
              <option value="short">Shortest</option>
            </select>
          </div>
        </div>
      </div>
      <div className="browse-layout">
        <div className="wheel-box">
          <div className="wheel-head">
            <span>GENRE</span>
            <strong>{search ? `Search: “${search}”` : genre}</strong>
            <em>
              {sorted.length} {sorted.length === 1 ? 'title' : 'titles'} · {sort}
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
        <div className="grid">
          {sorted.length === 0 && (
            <p className="empty">
              {search ? `No titles match “${search}”.` : 'Nothing in this slice.'} Try another genre, clear the
              length filter, or search again.
            </p>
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
                  <video
                    className="card-preview is-on"
                    src={item.previewUrl}
                    poster={item.src}
                    autoPlay
                    muted
                    loop
                    playsInline
                    aria-hidden="true"
                  />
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
                <p className="card-rating">{item.rating}</p>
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

/* ───────────────────────────── PLANS ──────────────────────────── */
const PLAN_FAQ = [
  {
    q: 'Can I switch plans whenever I want?',
    a: 'Yes. Moving up or down takes effect immediately and the plan badge, the ad gate and the quality cap all follow. There is no cancellation window and nothing to phone in for.',
  },
  {
    q: 'What exactly do the pre-roll ads cost me?',
    a: 'On Free, each title opens with one skippable pre-roll before the film starts — roughly ten seconds. Standard and Premium remove it entirely, including on trailers.',
  },
  {
    q: 'How many people can watch at once?',
    a: 'Free is one device, Standard is two, Premium is four. Profiles keep the recommendations, the queue and Continue Watching separate per person, and Kids Zone stays behind its own PIN.',
  },
  {
    q: 'Do downloads expire?',
    a: 'Downloads stay on the device until you remove them or clear site data. They are stored in the browser as demo clips, so the Downloads panel shows real sizes and real progress.',
  },
];
function PlansTab({ tier, choosePlan, settings, t, onRedeem, credit, notify }) {
  const cardStyle = { width: '100%', maxWidth: 320, height: 420 };
  const [billing, setBilling] = useState('monthly');
  const [currency, setCurrency] = useState('ZAR');
  const [faq, setFaq] = useState(null);
  const annual = billing === 'annual';
  const symbol = currency === 'ZAR' ? 'R' : '$';
  const BASE = { standard: { ZAR: 109, USD: 6 }, premium: { ZAR: 189, USD: 10 } };
  const priceFor = id => {
    const monthly = BASE[id]?.[currency] || 0;
    if (!monthly) return { amount: `${symbol}0`, period: '/mo', badge: '' };
    return annual
      ? { amount: `${symbol}${monthly * 10}`, period: '/yr', badge: `Save ${symbol}${monthly * 2}` }
      : { amount: `${symbol}${monthly}`, period: '/mo', badge: '' };
  };
  return (
    <section className="plans">
      {!settings.lite && (
        <div className="plans-bg">
          <Threads color="#ffffff" accentColor="#e50914" lineCount={70} thickness={0.6} amplitude={1.4} speed={0.5} opacity={0.35} enableMouseInteraction />
        </div>
      )}
      <div className="section-head center">
        <p className="eyebrow">{t('plans.eyebrow')}</p>
        <h2>{t('plans.title')}</h2>
        <p>{t('plans.sub')}</p>
      </div>

      <div className="plans-controls">
        <div className="billing-toggle" role="group" aria-label="Billing period">
          <button type="button" data-on={!annual || undefined} onClick={() => setBilling('monthly')}>Monthly</button>
          <button type="button" data-on={annual || undefined} onClick={() => setBilling('annual')}>
            Annual <em>2 months free</em>
          </button>
        </div>
        <div className="currency-toggle" role="group" aria-label="Currency">
          {['ZAR', 'USD'].map(code => (
            <button
              key={code}
              type="button"
              data-on={currency === code || undefined}
              aria-pressed={currency === code}
              onClick={() => setCurrency(code)}
            >
              {code === 'ZAR' ? 'R' : '$'} <em>{code}</em>
            </button>
          ))}
        </div>
      </div>
      <div className="plans-row">
        <PixelCard variant="default" shape="square" gap={6} pixelSize={2.4} speed={28} spotlight={0.7} trigger="always" opacity={0.85} fade={0.92} radius={24} style={cardStyle}>
          <div className="plan-card">
            <span className="plan-tag">FREE</span>
            <h3>Free</h3>
            <p className="price">{priceFor('free').amount}<span>{priceFor('free').period}</span></p>
            {priceFor('free').badge && <span className="plan-save">{priceFor('free').badge}</span>}
            <ul><li>720p HD</li><li>Ads before &amp; during</li><li>Phone &amp; tablet</li><li>1 device</li></ul>
            <button className={`btn ${tier === 'free' ? 'btn-red' : 'btn-ghost'}`} onClick={() => choosePlan('free', { jump: false })}>
              {tier === 'free' ? 'Current Plan' : 'Choose Free'}
            </button>
          </div>
        </PixelCard>

        <PixelCard variant="blue" shape="circle" gap={7} pixelSize={2.4} speed={22} spotlight={0.7} trigger="always" opacity={0.85} fade={0.92} radius={24} style={cardStyle}>
          <div className="plan-card">
            <span className="plan-tag">STANDARD</span>
            <h3>Standard</h3>
            <p className="price">{priceFor('standard').amount}<span>{priceFor('standard').period}</span></p>
            {priceFor('standard').badge && <span className="plan-save">{priceFor('standard').badge}</span>}
            <ul><li>1080p Full HD</li><li>Ad-free</li><li>Phone, tablet, TV</li><li>2 devices</li></ul>
            <button className={`btn ${tier === 'standard' ? 'btn-red' : 'btn-ghost'}`} onClick={() => choosePlan('standard', { jump: false })}>
              {tier === 'standard' ? 'Current Plan' : 'Choose Standard'}
            </button>
          </div>
        </PixelCard>

        <PixelCard variant="pink" shape="diamond" gap={6} pixelSize={2.4} speed={70} spotlight={0.7} trigger="always" opacity={0.85} fade={0.92} radius={24} style={cardStyle}>
          <div className="plan-card">
            <span className="plan-tag">PREMIUM</span>
            <h3>Premium</h3>
            <p className="price">{priceFor('premium').amount}<span>{priceFor('premium').period}</span></p>
            {priceFor('premium').badge && <span className="plan-save">{priceFor('premium').badge}</span>}
            <ul><li>4K Ultra HD + HDR</li><li>Ad-free</li><li>All devices</li><li>4 devices</li></ul>
            <button className={`btn ${tier === 'premium' ? 'btn-red' : 'btn-ghost'}`} onClick={() => choosePlan('premium', { jump: false })}>
              {tier === 'premium' ? 'Current Plan' : 'Choose Premium'}
            </button>
          </div>
        </PixelCard>
      </div>
      <GiftCard onRedeem={onRedeem} credit={credit} />
      <BillingHistory tier={tier} annual={annual} credit={credit} notify={notify} currency={currency} />

      <section className="faq" aria-label="Plan questions">
        <div className="faq__head">
          <h3>Questions</h3>
          <span>{tier === 'free' ? 'You are on Free' : `${PLAN_LABEL[tier]} · ${annual ? 'annual' : 'monthly'}`}</span>
        </div>
        <ul className="faq__list">
          {PLAN_FAQ.map((entry, index) => {
            const open = faq === index;
            return (
              <li key={entry.q} className="faq__item" data-open={open || undefined}>
                <button
                  type="button"
                  className="faq__q"
                  aria-expanded={open}
                  onClick={() => setFaq(current => (current === index ? null : index))}
                >
                  <span>{entry.q}</span>
                  <Icon name={open ? 'chevronUp' : 'chevronDown'} size={14} />
                </button>
                {open && <p className="faq__a">{entry.a}</p>}
              </li>
            );
          })}
        </ul>
      </section>
      <p className="plans-note">
        Every plan updates <strong>SubscriptionContext</strong> — the nav badge, the player's ad gate and quality cap follow along.
      </p>
    </section>
  );
}

/* ── BILLING HISTORY ── */
const PLAN_LABEL = { free: 'Free', standard: 'Standard', premium: 'Premium' };
const PLAN_PRICE = { standard: { ZAR: 109, USD: 6 }, premium: { ZAR: 189, USD: 10 } };

function BillingHistory({ tier, annual, credit, notify, currency = 'ZAR' }) {
  const rows = useMemo(() => {
    const paid = PLAN_PRICE[tier]?.[currency] || 0;
    const symbol = currency === 'ZAR' ? 'R' : '$';
    const amount = annual ? paid * 10 : paid;
    const now = new Date(2026, 11, 1);
    return [0, 1, 2].map(offset => {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      return {
        id: `SF-${String(2600 + offset * 7).padStart(4, '0')}`,
        date: date.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' }),
        plan: `${PLAN_LABEL[tier] || 'Free'}${annual ? ' · annual' : ' · monthly'}`,
        amount: amount ? `${symbol}${amount}` : `${symbol}0`,
        symbol,
      };
    });
  }, [tier, annual, currency]);

  const download = row => {
    const text = [
      'STREAMFLIX — TAX INVOICE',
      `Invoice ${row.id}`,
      `Date: ${row.date}`,
      `Plan: ${row.plan}`,
      `Amount: ${row.amount}`,
      `Credit on account: ${rows[0]?.symbol || 'R'}${credit || 0}`,
      '',
      'Demo receipt generated locally by the StreamFlix web app.',
    ].join('\n');
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `streamflix-${row.id}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify?.(`Receipt ${row.id} downloaded`);
    } catch (error) {
      notify?.('Could not generate that receipt');
    }
  };

  return (
    <section className="billing">
      <div className="billing__head">
        <h3>Billing history</h3>
        <span>{credit ? `R${credit} credit on account` : 'No credit on account'}</span>
      </div>
      {!tier || tier === 'free' ? (
        <p className="billing__empty">
          You&rsquo;re on Free — nothing has been charged. Pick Standard or Premium above and invoices will land here, one per cycle, each with a downloadable receipt.
        </p>
      ) : (
      <ul className="billing__list">
        {rows.map(row => (
          <li key={row.id} className="billing__row">
            <span className="billing__date">{row.date}</span>
            <span className="billing__plan">{row.plan}</span>
            <span className="billing__amount">{row.amount}</span>
            <button type="button" className="billing__get" onClick={() => download(row)} aria-label={`Download receipt ${row.id}`}>
              <Icon name="download" size={13} /> Receipt
            </button>
          </li>
        ))}
      </ul>
      )}
    </section>
  );
}

/* ── GIFT CARD ── */
const GIFT_PATTERN = /^SF-?[A-Z0-9]{4}-?[A-Z0-9]{4}$/i;

function GiftCard({ onRedeem, credit }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const clean = code.trim();
    if (!GIFT_PATTERN.test(clean)) {
      setState('error');
      setMessage('That code doesn’t look right — try SF-XXXX-XXXX.');
      return;
    }
    const months = 3;
    setState('done');
    setMessage(`R${months * 189} credit added · ${months} months of Premium unlocked`);
    onRedeem?.(months);
    setCode('');
  };

  return (
    <form className="gift" onSubmit={submit}>
      <div className="gift__text">
        <p className="eyebrow"><Icon name="gift" size={13} /> Gift cards</p>
        <h3>Redeem a code</h3>
        <p>Any code in the shape <code>SF-XXXX-XXXX</code> tops up this profile for three months.</p>
        {credit > 0 && <span className="gift__credit">Credit on account: R{credit}</span>}
      </div>
      <div className="gift__form">
        <input
          value={code}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase());
            if (state !== 'idle') {
              setState('idle');
              setMessage('');
            }
          }}
          placeholder="SF-7QK2-M4TZ"
          aria-label="Gift card code"
          spellCheck="false"
          maxLength={12}
        />
        <button type="submit" className="btn btn-red btn-sm">Redeem</button>
      </div>
      {message && (
        <p className="gift__msg" data-state={state}>{state === 'error' ? '✕' : '✓'} {message}</p>
      )}
    </form>
  );
}

/* ─────────────────────────── PROFILES ─────────────────────────── */
function ProfilesTab({ chooseProfile, settings, t, activeProfileHandle }) {
  return (
    <section className="profiles">
      {!settings.lite && (
        <div className="profiles-bg">
          <HoloMosaic color="#0b0b0f" metalColor="#e8ebf1" spectrum="cool" tileSize={1.4} gap={0.06} intensity={0.9} speed={0.3} opacity={0.32} />
        </div>
      )}
      <div className="section-head center">
        <p className="eyebrow">{t('profiles.eyebrow')}</p>
        <h2>{t('profiles.title')}</h2>
        <p>{t('profiles.sub')}</p>
      </div>
      <div className="profiles-row">
        {PROFILES.map(p => (
          <div key={p.handle} className="profile-slot" data-active={activeProfileHandle === p.handle || undefined}>
            <ProfileCard
              name={p.name}
              title={p.title}
              handle={p.handle}
              status={p.pin ? 'PIN protected' : p.kids ? 'Kids profile' : p.status}
              statusColor={p.pin ? '#eab308' : p.kids ? '#22c55e' : p.statusColor}
              contactText={activeProfileHandle === p.handle ? 'Watching' : 'Watch'}
              avatarUrl={p.avatarUrl}
              miniAvatarUrl={p.miniAvatarUrl}
              theme="dark"
              radius={16}
              holo={0.8}
              glare={0.5}
              onContactClick={() => chooseProfile(p)}
            />
            <div className="profile-slot__meta">
              {p.kids && <span className="pill pill--kids">KIDS</span>}
              {p.pin && <span className="pill">🔒 PIN</span>}
              {activeProfileHandle === p.handle && <span className="pill pill--on">ACTIVE</span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ───────────────────────────── LIVE ───────────────────────────── */
function LiveTab({ openTitle, openDetail, isMobile, settings, t }) {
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
          <p>{t('live.sub')}</p>
          <div className="hero-cta">
            <button className="btn btn-red" onClick={() => openTitle(CATALOG[2])}><Icon name="play" size={14} /> Watch Live Now</button>
            <button className="btn btn-ghost" onClick={() => openDetail(CATALOG[8])}>Channel guide</button>
          </div>
        </div>

        <div className="live-tab__strip">
          <div className="onair">
            <span className="onair__dot" aria-hidden="true" />
            on air
          </div>
          <div className="live-stat">
            <Counter value={12840} fontSize={isMobile ? 19 : 26} fontWeight={800} />
            <span className="live-stat__label">viewers</span>
          </div>
          <div className="live-stat">
            <Counter value={99.9} decimals={1} fontSize={isMobile ? 19 : 26} fontWeight={800} suffix="%" />
            <span className="live-stat__label">uptime</span>
          </div>
          <div className="live-stat">
            <Counter value={6} fontSize={isMobile ? 19 : 26} fontWeight={800} />
            <span className="live-stat__label">channels</span>
          </div>
        </div>

        <TvGuide onOpen={openDetail} onPlay={openTitle} />
      </div>
    </section>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <LibraryProvider>
        <NotificationsProvider>
          <SubscriptionProvider>
            <PartyProvider>
              <Shell />
            </PartyProvider>
          </SubscriptionProvider>
        </NotificationsProvider>
      </LibraryProvider>
    </SettingsProvider>
  );
}
