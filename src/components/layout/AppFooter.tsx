import type { GoTo } from '@/hooks/useAppRoute';

export function AppFooter({ goTo }: { goTo: GoTo }) {
  return (
    <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pb-10 pt-5 text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
      <span>CineVisto · Personal movie &amp; TV tracker</span>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => goTo('/', { explicitHome: true })} className="transition-colors hover:text-[var(--text-primary)]">
          About / Home
        </button>
        <span>·</span>
        <button onClick={() => goTo('/privacy')} className="transition-colors hover:text-[var(--text-primary)]">
          Privacy &amp; Terms
        </button>
        <span>·</span>
        <a href="https://github.com/isttiiak/CineVisto" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-[var(--text-primary)]">
          GitHub
        </a>
      </div>
    </footer>
  );
}
