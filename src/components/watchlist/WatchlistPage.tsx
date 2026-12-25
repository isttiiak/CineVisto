import { motion } from 'framer-motion';
import { LayoutGrid, Plus, Rows3 } from 'lucide-react';
import { FilterBar } from '@/components/filters/FilterBar';
import { Button } from '@/components/ui/button';
import type { PersonalLists } from '@/hooks/usePersonalLists';
import type { WatchlistView } from '@/hooks/useWatchlistView';
import { freeText } from '@/lib/search';
import { cn } from '@/lib/utils';
import type { FilterState, MovieEntry, ViewMode, WatchlistState } from '@/types';
import { CustomListsBar } from './CustomListsBar';
import { EntryList } from './EntryList';

interface Props {
  state: WatchlistState;
  view: WatchlistView;
  lists: PersonalLists;
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  layout: ViewMode;
  onLayoutChange: (layout: ViewMode) => void;
  renderItem: (entry: MovieEntry, animated: boolean) => React.ReactNode;
  onFindOnDiscover: (text: string) => void;
}

/** Everything under the search row on `/watchlist`: personal lists, filters and the titles. */
export function WatchlistPage({ state, view, lists, filters, setFilters, layout, onLayoutChange, renderItem, onFindOnDiscover }: Props) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="pb-14">
      <CustomListsBar
        lists={lists.lists}
        activeList={lists.active}
        totalCount={state.entries.length}
        onSelect={lists.open}
        onCreate={() => lists.create()}
        onPickTitles={lists.pick}
        onRename={lists.rename}
        onDelete={lists.askDelete}
      />

      {/* Row 2: filters + sort + layout */}
      <div className="mb-5">
        <FilterBar filters={{ ...filters, country: view.activeCountry }} onChange={setFilters} sections={view.navSections} sectionCounts={view.sectionCounts} total={view.filteredCount} countries={view.countries}>
          <div className="ml-auto flex flex-shrink-0 rounded-lg border p-0.5" style={{ borderColor: 'var(--border-subtle)' }} role="group" aria-label="Layout">
            {([['grid', LayoutGrid, 'Grid view'], ['list', Rows3, 'List view']] as const).map(([mode, Icon, label]) => (
              <button
                key={mode}
                onClick={() => onLayoutChange(mode)}
                aria-pressed={layout === mode}
                title={label}
                aria-label={label}
                className={cn('rounded-md p-1.5 transition-colors', layout === mode ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </FilterBar>
      </div>

      {view.shownCount === 0 ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-20 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          {view.hasFilters ? (
            // Watchlist search is for finding what you already have: one line, no suggestions,
            // just a shortcut to look the title up on Discover if it isn't in the list yet.
            <p>
              Not in your list{filters.query.trim() ? <>: “<b style={{ color: 'var(--text-primary)' }}>{filters.query.trim()}</b>”</> : ' with these filters'}.
              {freeText(view.parsedQuery) && (
                <>
                  {' '}
                  <button
                    onClick={() => onFindOnDiscover(freeText(view.parsedQuery))}
                    className="font-semibold underline-offset-2 hover:underline"
                    style={{ color: 'var(--accent-text)' }}
                  >
                    Find it on Discover →
                  </button>
                </>
              )}
            </p>
          ) : lists.active ? (
            <div className="space-y-3">
              <p>No titles in “<b style={{ color: 'var(--text-primary)' }}>{lists.active}</b>” yet.</p>
              <Button size="sm" onClick={() => lists.pick(lists.active)} className="gap-1.5">
                <Plus className="h-4 w-4" /> Add titles from your watchlist
              </Button>
            </div>
          ) : 'No entries yet. Click "+ Add" or explore the Discover page.'}
        </motion.div>
      ) : (
        <EntryList groups={view.groups} view={layout} renderItem={renderItem} onPickSection={(section) => setFilters((f) => ({ ...f, section }))} />
      )}
    </motion.div>
  );
}
