import { renderToStaticMarkup } from 'react-dom/server';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { LandingPage } from '@/components/pages/LandingPage';
import { PrivacyPage } from '@/components/pages/PrivacyPage';

/**
 * Build time only (scripts/prerender.ts): the public pages as plain HTML, as a new visitor sees them.
 * `initial={false}` draws every animated part in its final state; otherwise they would be invisible until the app runs.
 */
const noop = () => {};
const still = (page: React.ReactElement) => renderToStaticMarkup(
  <MotionConfig reducedMotion="user">
    <AnimatePresence initial={false}><div key="page" className="app-bg relative min-h-screen">{page}</div></AnimatePresence>
  </MotionConfig>,
);

export const render = () => ({
  '/': still(<LandingPage user={null} started={false} onStartGuest={noop} onSignIn={noop} onExploreDiscover={noop} onOpenPrivacy={noop} />),
  '/privacy': still(<PrivacyPage onBack={noop} onGoWatchlist={noop} onGoDiscover={noop} />),
});
