import { useMemo } from 'react';
import { countryOptions } from '@/lib/countries';
import { parseQuery } from '@/lib/search';
import { filterTitles, groupTitles } from '@/lib/watchlistView';
import type { FilterState, WatchlistState } from '@/types';

/** What the watchlist page shows for the current search, filters, sort and personal list. */
export function useWatchlistView(state: WatchlistState, filters: FilterState, list: string, groupBySection: boolean) {
  const { query, type, status, platform, sort } = filters;
  const countries = useMemo(() => countryOptions(state.entries), [state.entries]);
  // A country that no longer exists in the list (last title deleted) must not leave an empty view.
  const activeCountry = countries.some((c) => c.name === filters.country) ? filters.country : '';

  // Search: typo-tolerant, accent-insensitive, ranked, with filters like year:2024 (src/lib/search.ts).
  const parsedQuery = useMemo(() => parseQuery(query), [query]);
  const hasText = parsedQuery.terms.length > 0 || parsedQuery.phrases.length > 0;
  const { filtered, scoreOf } = useMemo(
    () => filterTitles(state, { query: parsedQuery, filters: { type, status, platform }, list, country: activeCountry }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- not the whole state: it also changes when nothing shown does
    [state.entries, state.meta, parsedQuery, list, type, status, platform, activeCountry],
  );

  const navSections = useMemo(
    () => state.sectionOrder.filter((s) => state.entries.some((e) => e.section === s)),
    [state.sectionOrder, state.entries],
  );
  const sectionCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of filtered) c[e.section] = (c[e.section] ?? 0) + 1;
    return c;
  }, [filtered]);

  const activeSection = navSections.includes(filters.section) ? filters.section : '';
  // Default view is one flat list; section headers only when the user turns grouping on.
  const grouped = groupBySection && !activeSection;
  const groups = useMemo(
    () => groupTitles(filtered, { section: activeSection, sort, scoreOf: !sort && hasText ? scoreOf : null, sections: grouped ? navSections : null }),
    [filtered, activeSection, sort, navSections, grouped, hasText, scoreOf],
  );

  return {
    parsedQuery, countries, activeCountry, navSections, sectionCounts, activeSection, grouped, groups,
    filteredCount: filtered.length,
    shownCount: groups.reduce((n, g) => n + g.entries.length, 0),
    hasFilters: !!(parsedQuery.hasCriteria || type || status || platform || activeCountry || activeSection),
    highlight: hasText ? parsedQuery : null,
  };
}

export type WatchlistView = ReturnType<typeof useWatchlistView>;
