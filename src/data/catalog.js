// Catalogue helpers. All catalogue CONTENT now comes from the real backend
// (GET /api/v1/catalog — see src/context/CatalogContext.jsx). This module only
// keeps the static UI rules (maturity levels) and the row → component mappers.

export const MATURITY_LEVELS = [
  { value: 'all', label: 'All' },
  { value: '13', label: '13+' },
  { value: '16', label: '16+' },
  { value: '18', label: '18+' },
];

const RANK = { '7': 1, '13': 2, '16': 3, '18': 4 };

/** Kids mode locks the ceiling to 13+; otherwise the user's maturity limit applies. */
export const allowsTitle = (item, { maturityLimit = 'all', kidsMode = false } = {}) => {
  const rank = RANK[item.maturity] || 3;
  const ceiling = kidsMode ? RANK['13'] : maturityLimit === 'all' ? 99 : RANK[maturityLimit] || 99;
  return rank <= ceiling;
};

/** Map one /api/v1/catalog featured row to the shape the UI components expect. */
export function toCatalogItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    src: row.poster,
    alt: row.title,
    subtitle: `${row.genre} · ${row.year}`,
    genre: row.genre,
    year: row.year,
    // rating is real-or-NULL — the UI renders nothing when it is null
    rating: row.rating || null,
    duration: `${row.duration_min} min`,
    quality: row.quality || '720p',
    maturity: row.maturity,
    kind: row.kind,
    seasons: row.seasons ?? null,
    synopsis: row.synopsis,
    cast: Array.isArray(row.cast_list) ? row.cast_list : [],
    // the player resolves this key to a presigned R2 URL via /api/v1/stream/<key>
    videoKey: row.video_key,
  };
}

/** Map one /api/v1/catalog coming_soon row to the ComingSoon component's shape. */
export function toComingSoonItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    titleId: row.title_id,
    title: row.title,
    tag: row.tag,
    release: row.date,
    blurb: row.synopsis,
    art: row.art,
  };
}
