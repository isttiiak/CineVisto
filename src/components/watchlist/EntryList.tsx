import { useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { VirtualRows } from '@/components/ui/VirtualRows';
import { useColumns } from '@/hooks/useColumns';
import { groupRows } from '@/lib/virtualRows';
import { SECTION_COLORS, SECTION_EMOJIS } from '@/lib/utils';
import type { MovieEntry } from '@/types';

/** Up to this many titles the whole list is in the page, with animations when titles come, go or move. */
const WINDOW_ABOVE = 120;
const LIST_ROW = 78, HEADING_ROW = 44;      // px, until a row has been measured

export interface EntryGroup { section: string | null; entries: MovieEntry[] }

interface Props {
  groups: EntryGroup[];
  view: 'grid' | 'list';
  /** `animated` is off in long lists: items there appear and disappear as you scroll. */
  renderItem: (entry: MovieEntry, animated: boolean) => React.ReactNode;
  onPickSection: (section: string) => void;
}

/** The watchlist itself, as cards or rows, optionally under section headings. Long lists render only what is near the screen. */
export function EntryList({ groups, view, renderItem, onPickSection }: Props) {
  const gridColumns = useColumns();
  const columns = view === 'grid' ? gridColumns : 1;
  const long = groups.reduce((n, g) => n + g.entries.length, 0) > WINDOW_ABOVE;
  const rows = useMemo(() => (long ? groupRows(groups, columns) : []), [long, groups, columns]);
  const heading = (section: string, count: number) => <SectionHeading section={section} count={count} onClick={() => onPickSection(section)} />;

  if (long) {
    return (
      <VirtualRows
        key={`${view}-${columns}`}           // other heights: measure again
        count={rows.length}
        rowKey={(i) => rows[i].key}
        gap={view === 'grid' ? 12 : 2}
        estimate={(i, average) => (rows[i].kind === 'heading' ? HEADING_ROW : view === 'list' ? LIST_ROW : average)}
        renderRow={(i) => {
          const row = rows[i];
          if (row.kind === 'heading') return <div className={i > 0 ? 'pb-1 pt-5' : 'pb-1'}>{heading(row.section, row.count)}</div>;
          if (view === 'list') return renderItem(row.items[0], false);
          return (
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
              {row.items.map((entry) => renderItem(entry, false))}
            </div>
          );
        }}
      />
    );
  }

  return (
    <div className="space-y-8">
      {groups.map(({ section, entries }) => (
        <section key={section ?? '_flat'}>
          {section && <div className="mb-3">{heading(section, entries.length)}</div>}
          <div className={view === 'grid' ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6' : 'flex flex-col gap-0.5'}>
            <AnimatePresence initial={false}>
              {entries.map((entry) => renderItem(entry, true))}
            </AnimatePresence>
          </div>
        </section>
      ))}
    </div>
  );
}

function SectionHeading({ section, count, onClick }: { section: string; count: number; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2 text-left" title={`Show only ${section}`}>
      <span className="text-base">{SECTION_EMOJIS[section] ?? '🎬'}</span>
      <h2 className="text-sm font-semibold tracking-wide" style={{ color: SECTION_COLORS[section] ?? '#ea5fae' }}>{section}</h2>
      <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>{count}</span>
      <span className="h-px flex-1" style={{ background: 'var(--border-subtle)' }} />
    </button>
  );
}
