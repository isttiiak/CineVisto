import { motion } from 'framer-motion';
import { Compass, List } from 'lucide-react';
import type { GoTo } from '@/hooks/useAppRoute';
import type { AppRoute } from '@/lib/router';

/** The Watchlist / Discover switch. */
export function AppNav({ route, goTo }: { route: AppRoute; goTo: GoTo }) {
  return (
    <nav aria-label="Primary" className="flex flex-shrink-0 gap-1 rounded-xl border p-1" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
      <NavButton target="/watchlist" icon={<List className="h-3.5 w-3.5" />} label="Watchlist" accent="#ea5fae" route={route} goTo={goTo} />
      <NavButton target="/discover" icon={<Compass className="h-3.5 w-3.5" />} label="Discover" accent="#67e8f9" route={route} goTo={goTo} />
    </nav>
  );
}

function NavButton({ target, icon, label, accent, route, goTo }: { target: '/watchlist' | '/discover'; icon: React.ReactNode; label: string; accent: string; route: AppRoute; goTo: GoTo }) {
  const active = route === target;
  return (
    <button
      onClick={() => goTo(target, target === '/discover' ? { discoverTab: 'trending' } : undefined)}
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className="relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
      style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
    >
      {active && (
        <motion.span
          layoutId="app-nav-pill"
          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
          className="absolute inset-0 rounded-lg"
          style={{
            background: 'var(--bg-surface)',
            border: `1px solid color-mix(in srgb, ${accent} 45%, var(--border-subtle))`,
            boxShadow: `0 2px 10px color-mix(in srgb, ${accent} 22%, rgba(0,0,0,0.35))`,
          }}
        />
      )}
      <span className="relative z-10 flex items-center gap-1.5">
        <span style={{ color: active ? accent : undefined }}>{icon}</span>
        <span>{label}</span>
      </span>
    </button>
  );
}
