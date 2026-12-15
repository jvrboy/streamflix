const poster = n => `/posters/p${n}.jpg`;
const avatar = n => `/avatars/a${n}.jpg`;

// Local demo clips (10s Ken-Burns pans over the posters) so the player works offline.
// Swap these for your HLS/DASH manifest or a signed CDN URL.
export const SAMPLE_VIDEOS = [
  '/media/clip-1.mp4',
  '/media/clip-2.mp4',
  '/media/clip-3.mp4',
  '/media/clip-4.mp4',
];

export const AD_VIDEO = '/media/ad.mp4';

export const GENRES = ['Action', 'Drama', 'Sci-Fi', 'Comedy', 'Horror', 'Romance', 'Thriller', 'Animation'];

export const FEATURED = [
  { src: poster(1), alt: 'Iridescence', title: 'Iridescence', subtitle: 'Sci-Fi · 2026 · 4K', genre: 'Sci-Fi', year: 2026, rating: '98% Match' },
  { src: poster(2), alt: 'White Room', title: 'White Room', subtitle: 'Drama · 2025', genre: 'Drama', year: 2025, rating: '96% Match' },
  { src: poster(3), alt: 'Liquid Metal', title: 'Liquid Metal', subtitle: 'Action · 2026', genre: 'Action', year: 2026, rating: '94% Match' },
  { src: poster(4), alt: 'Clay Study', title: 'Clay Study', subtitle: 'Drama · 2024', genre: 'Drama', year: 2024, rating: '92% Match' },
  { src: poster(5), alt: 'Low Tops', title: 'Low Tops', subtitle: 'Comedy · 2025', genre: 'Comedy', year: 2025, rating: '91% Match' },
  { src: poster(6), alt: 'Brim', title: 'Brim', subtitle: 'Thriller · 2026', genre: 'Thriller', year: 2026, rating: '95% Match' },
  { src: poster(7), alt: 'Three Forms', title: 'Three Forms', subtitle: 'Animation · 2025', genre: 'Animation', year: 2025, rating: '93% Match' },
  { src: poster(8), alt: 'Automaton', title: 'Automaton', subtitle: 'Sci-Fi · 2026', genre: 'Sci-Fi', year: 2026, rating: '97% Match' },
  { src: poster(9), alt: 'Obsidian', title: 'Obsidian', subtitle: 'Horror · 2025', genre: 'Horror', year: 2025, rating: '90% Match' },
  { src: poster(10), alt: 'Poise', title: 'Poise', subtitle: 'Romance · 2024', genre: 'Romance', year: 2024, rating: '89% Match' },
  { src: poster(11), alt: 'Fins', title: 'Fins', subtitle: 'Action · 2026', genre: 'Action', year: 2026, rating: '94% Match' },
  { src: poster(12), alt: 'Plaster', title: 'Plaster', subtitle: 'Drama · 2025', genre: 'Drama', year: 2025, rating: '92% Match' },
];

// Short loglines + cast for the title sheet (hand-written demo copy).
const COPY = {
  Iridescence: {
    synopsis:
      'A colourist discovers that the faces she restores in old films are quietly rewriting her own memories. Shot entirely through liquid-glass optics.',
    cast: ['Naledi Mokoena', 'Tobias Rehn', 'Ayanda Zulu'],
  },
  'White Room': {
    synopsis:
      'Two strangers wake in a gallery with no doors and one instruction: describe what you see. Every answer repaints the room.',
    cast: ['Lerato Dube', 'Johan van Wyk', 'Mia Ferreira'],
  },
  'Liquid Metal': {
    synopsis:
      'A courier in a chrome city has ninety minutes to deliver a package that keeps changing shape — and everyone wants it.',
    cast: ['Sipho Nkosi', 'Karin Blom', 'Diego Salas'],
  },
  'Clay Study': {
    synopsis:
      'A sculptor loses her sight mid-commission and starts working from memory, discovering a face she never meant to make.',
    cast: ['Thandi Mahlangu', 'Pieter Kruger', 'Nia Adams'],
  },
  'Low Tops': {
    synopsis:
      'Four sneaker obsessives share one storage unit, one dream and absolutely no budget. A comedy about getting by with style.',
    cast: ['Kabelo Motaung', 'Zanele Khumalo', 'Ryan Petersen'],
  },
  Brim: {
    synopsis:
      'A night-shift security guard notices the same hat in every camera feed — three seconds before each crime.',
    cast: ['Marius Coetzee', 'Refilwe Sithole', 'Anja Botha'],
  },
  'Three Forms': {
    synopsis:
      'An animated triptych about a shape that keeps trying to become a person, told in three hand-painted movements.',
    cast: ['Voices: Nomsa Radebe', 'Eli Winter'],
  },
  Automaton: {
    synopsis:
      'The last maintenance engineer in a decommissioned factory teaches a broken automation to want something before the power runs out.',
    cast: ['Tshepo Mnguni', 'Ilse Marais', 'Owen Dube'],
  },
  Obsidian: {
    synopsis:
      'A volcanologist drilling into a dormant flow hears something breathing beneath the basalt. It has been waiting for the drill.',
    cast: ['Lindiwe Ndlovu', 'Andre Fourie', 'Kai September'],
  },
  Poise: {
    synopsis:
      'A ballerina and a welder practise for the same role in a film neither of them will ever see.',
    cast: ['Bianca Rossi', 'Sibusiso Mahlaba', 'Tumi Jacobs'],
  },
  Fins: {
    synopsis:
      'A freediver takes one last job mapping a flooded diamond mine — and finds the water is not empty.',
    cast: ['Grant Bezuidenhout', 'Nomvula Khoza', 'Alex Mbeki'],
  },
  Plaster: {
    synopsis:
      'Renovating her late mother\'s house, a nurse peels back wallpaper and finds a decade of letters addressed to her.',
    cast: ['Palesa Sebola', 'Hendrik van der Merwe', 'Cara Naidoo'],
  },
};

const MATURITY_BY_GENRE = {
  Horror: '18',
  Thriller: '18',
  Action: '16',
  'Sci-Fi': '16',
  Drama: '13',
  Romance: '13',
  Comedy: '7',
  Animation: '7',
};

export const MATURITY_LEVELS = [
  { value: 'all', label: 'All' },
  { value: '13', label: '13+' },
  { value: '16', label: '16+' },
  { value: '18', label: '18+' },
];

const RANK = { '7': 1, '13': 2, '16': 3, '18': 4 };

export const CATALOG = FEATURED.map((item, i) => ({
  ...item,
  id: `title-${i + 1}`,
  duration: `${90 + (i * 17) % 80} min`,
  quality: i % 3 === 0 ? '4K' : i % 3 === 1 ? '1080p' : '720p',
  maturity: MATURITY_BY_GENRE[item.genre] || '13',
  streamUrl: SAMPLE_VIDEOS[i % SAMPLE_VIDEOS.length],
  previewUrl: SAMPLE_VIDEOS[i % SAMPLE_VIDEOS.length],
  synopsis: COPY[item.title]?.synopsis || item.subtitle,
  cast: COPY[item.title]?.cast || [],
}));

/** Kids mode locks the ceiling to 13+; otherwise the user's maturity limit applies. */
export const allowsTitle = (item, { maturityLimit = 'all', kidsMode = false } = {}) => {
  const rank = RANK[item.maturity] || 3;
  const ceiling = kidsMode ? RANK['13'] : maturityLimit === 'all' ? 99 : RANK[maturityLimit] || 99;
  return rank <= ceiling;
};

export const PROFILES = [
  {
    name: 'Thandi M.',
    title: 'Premium · 4K Ultra HD',
    handle: 'thandi',
    status: 'Watching now',
    statusColor: '#22c55e',
    avatarUrl: avatar(1),
    miniAvatarUrl: avatar(1),
    tier: 'premium',
    pin: '1234',
    maturity: 'adult',
  },
  {
    name: 'Sipho K.',
    title: 'Standard · 1080p',
    handle: 'sipho',
    status: 'Online',
    statusColor: '#22c55e',
    avatarUrl: avatar(2),
    miniAvatarUrl: avatar(2),
    tier: 'standard',
    pin: null,
    maturity: 'adult',
  },
  {
    name: 'Kids Zone',
    title: 'Free · With Ads · 720p',
    handle: 'kids',
    status: 'Free tier',
    statusColor: '#eab308',
    avatarUrl: avatar(3),
    miniAvatarUrl: avatar(3),
    tier: 'free',
    pin: null,
    kids: true,
    maturity: 'kids',
  },
];
