/* Runs before the page is drawn: the ready-made landing page is for new visitors. Anyone who was signed in, opened
   the installed app, or came through a share link is about to be taken elsewhere (src/hooks/useAppRoute.ts), so they don't see it flash by. */
try {
  if (localStorage.getItem('cinevisto_last_uid') || localStorage.getItem('cinetrack_last_uid') || localStorage.getItem('cinevisto_signin_pending')
    || matchMedia('(display-mode: standalone)').matches || /[?&](url|text|title|tab)=/.test(location.search)) {
    document.documentElement.classList.add('skip-landing');
  }
} catch (e) { /* storage blocked: show the page */ }
