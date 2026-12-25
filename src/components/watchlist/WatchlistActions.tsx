import { CheckSquare, Moon, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  selectMode: boolean;
  onToggleSelect: () => void;
  onTonight: () => void;
  onAdd: () => void;
}

/** Select · Tonight · Add, at the end of the search row. */
export function WatchlistActions({ selectMode, onToggleSelect, onTonight, onAdd }: Props) {
  return (
    <div className="ml-auto flex items-center gap-2 sm:ml-0">
      <button
        onClick={onToggleSelect}
        aria-label={selectMode ? 'Done selecting' : 'Select entries'}
        title={selectMode ? 'Done selecting' : 'Select entries'}
        className="flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors"
        style={{
          color: selectMode ? 'var(--accent-text)' : 'var(--text-muted)',
          borderColor: selectMode ? 'var(--accent)' : 'var(--border-subtle)',
          background: selectMode ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
        }}
      >
        <CheckSquare className="h-3.5 w-3.5" /> <span className={selectMode ? '' : 'hidden min-[420px]:inline'}>{selectMode ? 'Done' : 'Select'}</span>
      </button>
      <button
        onClick={onTonight}
        aria-label="What should I watch tonight?" title="What should I watch tonight?"
        className="flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
        style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
      >
        <Moon className="h-3.5 w-3.5" /> <span className="hidden min-[420px]:inline">Tonight</span>
      </button>
      <Button onClick={onAdd} size="sm" className="h-9 gap-1.5">
        <Plus className="h-4 w-4" /> Add
      </Button>
    </div>
  );
}
