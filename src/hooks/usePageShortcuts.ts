import { useEffect } from 'react';
import { parseTitleLink } from '@/lib/links';
import { navigate, type AppRoute } from '@/lib/router';

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

interface Options {
  route: AppRoute;
  searchRef: React.RefObject<HTMLInputElement>;
  onTogglePalette: () => void;
  /** These two must be stable (useCallback). */
  onPasteList: (text: string) => void;
  onPasteLink: (link: string) => void;
}

/** Shortcuts that work anywhere on the page: paste, ⌘K and "/". */
export function usePageShortcuts({ route, searchRef, onTogglePalette, onPasteList, onPasteLink }: Options) {
  // Paste anywhere (outside a text field): an IMDb/TMDB link opens that title ready to add; a list
  // of several lines opens "Add a list of titles" with it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const text = e.clipboardData?.getData('text')?.trim();
      if (!text) return;
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length >= 2) { e.preventDefault(); onPasteList(text); return; }
      if (parseTitleLink(text)) {
        e.preventDefault();
        onPasteLink(text);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [onPasteList, onPasteLink]);

  // ⌘K / Ctrl+K opens the command palette; "/" focuses the search box (unless typing somewhere else).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const cmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      if (cmdK) {
        e.preventDefault();
        onTogglePalette();
        return;
      }
      if (e.key === '/' && !isTyping(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (route !== '/watchlist' && route !== '/discover') navigate('/watchlist');
        requestAnimationFrame(() => { searchRef.current?.focus(); searchRef.current?.select(); });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route, searchRef, onTogglePalette]);
}
