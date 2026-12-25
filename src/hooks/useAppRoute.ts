import { useCallback, useEffect, useRef, useState } from 'react';
import type { DiscoverViewTab, UpcomingSubTab } from '@/components/discover/DiscoverPage';
import { isStandalone } from '@/lib/pwa';
import { navigate, resolveRouteIntent, useRoute, type AppRoute } from '@/lib/router';
import { applyPageMeta } from '@/lib/seo';

export interface GoToOptions { discoverTab?: DiscoverViewTab; upcomingMode?: UpcomingSubTab; explicitHome?: boolean }
export type GoTo = (target: AppRoute, opts?: GoToOptions) => void;

/**
 * Which page is open and what Discover starts with, including the automatic redirects: share links and old `?tab=`
 * addresses → Discover, and `/` → the watchlist for signed-in or installed-app users.
 * If you change those redirects, keep public/boot.js in step.
 */
export function useAppRoute({ ready, signedIn, onLeave }: { ready: boolean; signedIn: boolean; onLeave: () => void }) {
  const { route, pathname, search } = useRoute();
  const explicitHomeRef = useRef(false);
  const autoRoutedRef = useRef(false);
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [shareIntent, setShareIntent] = useState(false);
  const [discoverStart, setDiscoverStart] = useState<DiscoverViewTab>('trending');
  const [upcomingStart, setUpcomingStart] = useState<UpcomingSubTab>('schedule');

  useEffect(() => { applyPageMeta(route); }, [route]);

  const goTo = useCallback<GoTo>((target, opts) => {
    if (opts?.explicitHome) explicitHomeRef.current = true;
    if (opts?.discoverTab) setDiscoverStart(opts.discoverTab);
    if (opts?.upcomingMode) setUpcomingStart(opts.upcomingMode);
    onLeave();
    navigate(target);
  }, [onLeave]);

  // Android "Share → CineVisto" (Web Share Target), bookmarklet ?url= links, and legacy ?tab= links
  // forward cleanly to /discover with the right sub-tab or search query.
  useEffect(() => {
    const intent = resolveRouteIntent(pathname, search);
    if (!intent) return;
    if (intent.discoverTab) setDiscoverStart(intent.discoverTab);
    if (intent.upcomingMode) setUpcomingStart(intent.upcomingMode);
    if (intent.sharedQuery) {
      setDiscoverQuery(intent.sharedQuery);
      setShareIntent(true);
    }
    navigate(intent.target, { replace: true });
  }, [pathname, search]);

  // Auto-route returning signed-in or installed PWA users from `/` → `/watchlist` on initial load,
  // while keeping `/` accessible whenever they click the Home / About link.
  useEffect(() => {
    if (!ready || autoRoutedRef.current) return;
    if (route === '/' && !explicitHomeRef.current && !resolveRouteIntent(pathname, search)) {
      if (signedIn || isStandalone()) {
        autoRoutedRef.current = true;
        navigate('/watchlist', { replace: true });
      }
    }
  }, [ready, route, pathname, search, signedIn]);

  /** Opens a title from a link (pasted or shared) on Discover, ready to add. */
  const openLink = useCallback((link: string) => {
    setDiscoverQuery(link);
    setShareIntent(true);
    navigate('/discover');
  }, []);

  return {
    route, goTo, openLink,
    discoverQuery, setDiscoverQuery, discoverStart, upcomingStart,
    openFirstResult: shareIntent,
    onOpenedFirstResult: () => setShareIntent(false),
  };
}
