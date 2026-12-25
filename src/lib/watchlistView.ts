import { hasList } from './customLists';
import { hasCountry } from './countries';
import { searchEntries, type ParsedQuery } from './search';
import type { FilterState, MovieEntry, WatchlistState } from '../types';

/** Which titles the watchlist shows, in which order and under which headings. */

export interface EntryGroup { section: string | null; entries: MovieEntry[] }

const num = (v: string, fallback: number) => { const n = parseFloat(v); return Number.isFinite(n) ? n : fallback; };
// '' (default) is "Recently added": newest first, handled separately because it needs insertion order.
const SORTERS: Record<string, (a: MovieEntry, b: MovieEntry) => number> = {
  title_asc:  (a, b) => a.title.localeCompare(b.title),
  title_desc: (a, b) => b.title.localeCompare(a.title),
  year_desc:  (a, b) => num(b.year, 0) - num(a.year, 0),
  year_asc:   (a, b) => num(a.year, 9999) - num(b.year, 9999),
  imdb_desc:  (a, b) => num(b.imdbRating, -1) - num(a.imdbRating, -1),
  imdb_asc:   (a, b) => num(a.imdbRating, 99) - num(b.imdbRating, 99),
};

export interface FilterInput {
  query: ParsedQuery;
  filters: Pick<FilterState, 'type' | 'status' | 'platform'>;
  /** Personal list and country, '' = all. */
  list: string;
  country: string;
}

/** The titles that pass the search and every filter except the section (its counts are shown per section), with search scores. */
export function filterTitles({ entries, meta }: Pick<WatchlistState, 'entries' | 'meta'>, { query, filters, list, country }: FilterInput) {
  const { type, status, platform } = filters;
  const ranked = query.hasCriteria ? searchEntries(entries, meta, query) : entries.map((entry) => ({ entry, score: 0 }));
  const scoreOf = new Map<string, number>();
  const filtered: MovieEntry[] = [];
  for (const { entry: e, score } of ranked) {
    const m = meta[e.id];
    if (list && !hasList(m, list)) continue;
    if (type && e.type !== type) continue;
    if (status && (m?.status ?? 'plan') !== status) continue;
    if (platform && m?.watchPlatform !== platform) continue;
    if (country && !hasCountry(e, country)) continue;
    scoreOf.set(e.id, score);
    filtered.push(e);
  }
  return { filtered, scoreOf };
}

export interface GroupInput {
  section: string;
  sort: string;
  /** Best matches first (while searching, unless a sort was chosen). */
  scoreOf: Map<string, number> | null;
  /** Section headings in this order; null = one flat list. */
  sections: string[] | null;
}

export function groupTitles(filtered: MovieEntry[], { section, sort, scoreOf, sections }: GroupInput): EntryGroup[] {
  let list = section ? filtered.filter((e) => e.section === section) : filtered;
  if (sort && SORTERS[sort]) list = [...list].sort(SORTERS[sort]);
  // Ties keep "recently added".
  else if (scoreOf) list = [...list].reverse().sort((a, b) => (scoreOf.get(b.id) ?? 0) - (scoreOf.get(a.id) ?? 0));
  else list = [...list].reverse();   // default: recently added
  if (!sections) return [{ section: null, entries: list }];
  return sections
    .map((s) => ({ section: s, entries: list.filter((e) => e.section === s) }))
    .filter((g) => g.entries.length > 0);
}
