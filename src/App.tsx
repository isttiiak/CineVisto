import { lazy, Suspense, useState, useCallback, useRef, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CommandPalette } from '@/components/ui/command-palette';
import { useAccountActions } from '@/hooks/useAccountActions';
import { useAppRoute } from '@/hooks/useAppRoute';
import { useAiKeySync } from '@/hooks/useAiKeySync';
import { useAuth } from '@/hooks/useAuth';
import { useCursorGlow } from '@/hooks/useCursorGlow';
import { useImportExport } from '@/hooks/useImportExport';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { usePageShortcuts } from '@/hooks/usePageShortcuts';
import { usePersonalLists } from '@/hooks/usePersonalLists';
import { usePreferences } from '@/hooks/usePreferences';
import { useToast } from '@/hooks/useToast';
import { useWatchlist } from '@/hooks/useWatchlist';
import { useWatchlistView } from '@/hooks/useWatchlistView';
import { AppFooter } from '@/components/layout/AppFooter';
import { AppNav } from '@/components/layout/AppNav';
import { Header } from '@/components/layout/Header';
import { PwaStatus } from '@/components/layout/PwaStatus';
import { ConsentBanner } from '@/components/layout/ConsentBanner';
import { AuthBanner } from '@/components/auth/AuthBanner';
import { SearchBox } from '@/components/filters/SearchBox';
import { ImportDialogs } from '@/components/import/ImportDialogs';
import { EntryCard } from '@/components/watchlist/EntryCard';
import { EntryRow } from '@/components/watchlist/EntryRow';
import { EntryDrawer } from '@/components/watchlist/EntryDrawer';
import { AddModal } from '@/components/watchlist/AddModal';
import { PersonalListDialogs } from '@/components/watchlist/PersonalListDialogs';
import { TonightDialog } from '@/components/watchlist/TonightDialog';
import { WatchlistActions } from '@/components/watchlist/WatchlistActions';
import { WatchlistPage } from '@/components/watchlist/WatchlistPage';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ScrollTopButton } from '@/components/ui/scroll-top-button';
import { ToastContainer } from '@/components/ui/toast';
import { LandingPage } from '@/components/pages/LandingPage';
import { PrivacyPage } from '@/components/pages/PrivacyPage';
import { AI_MESSAGES, AiSearchError, aiMode, runAiTask } from '@/lib/ai';
import { track } from '@/lib/analytics';
import { collectionPartToEntry } from '@/lib/collectionEntry';
import { LIST_FULL } from '@/lib/listImport';
import { wipeLocalDataAndReload } from '@/lib/localData';
import { paletteCommands } from '@/lib/paletteCommands';
import { navigate } from '@/lib/router';
import { defaultRegion } from '@/lib/titleData';
import { cn } from '@/lib/utils';
import type { FilterState, MovieEntry, WatchMeta, WatchStatus, ViewMode } from '@/types';

// Code-split: these load when first needed, which keeps the first paint small.
const SettingsPage = lazy(() => import('@/components/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ProfilePage = lazy(() => import('@/components/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const DiscoverPage = lazy(() => import('@/components/discover/DiscoverPage').then((m) => ({ default: m.DiscoverPage })));

function PageLoading() {
  return <div className="py-20 text-center text-sm" style={{ color: 'var(--text-muted)' }} role="status">Loading…</div>;
}

const EMPTY_FILTERS: FilterState = { query: '', section: '', country: '', type: '', status: '', platform: '', sort: '' };

/** The page that was opened came as ready-made HTML (scripts/prerender.ts) and is on screen already. */
const PRERENDERED = document.querySelector('[data-prerendered]') !== null;

export default function App() {
  const auth = useAuth();
  const { user, loading } = auth;
  const list = useWatchlist(user?.uid ?? null);
  useAiKeySync(user?.uid ?? null);
  const {
    state, initialised, cloudError, retrySync,
    addEntry, updateEntry, deleteEntries, deleteAllEntries,
    setStatus, setStatuses, moveToSection, setMeta, setProgress, reorderSections, updatePoster,
    forceSync, lastSync, syncStatus,
  } = list;

  const { toasts, addToast, removeToast } = useToast();
  const { glowRef, pulse } = useCursorGlow();
  const [view, setView] = useLocalStorage<ViewMode>('cinevisto_view', 'grid');
  const { prefs, setPref, resetPrefs } = usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'ai' | undefined>();
  const [tonightOpen, setTonightOpen] = useState(false);
  const [aiFilterBusy, setAiFilterBusy] = useState(false);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const region = prefs.region || defaultRegion();
  const [modalOpen, setModalOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<MovieEntry | null>(null);
  const [editMeta, setEditMeta] = useState<WatchMeta | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);
  const exitSelect = useCallback(() => { setSelectMode(false); clearSelection(); }, [clearSelection]);

  const {
    route, goTo, openLink, discoverQuery, setDiscoverQuery, discoverStart, upcomingStart, openFirstResult, onOpenedFirstResult,
  } = useAppRoute({ ready: !loading && initialised, signedIn: !!user, onLeave: exitSelect });
  const account = useAccountActions(auth, list, addToast, () => setDrawerId(null));
  const { handleSignIn } = account;
  const lists = usePersonalLists(list, { addToast, pulse, clearSelection });
  const listView = useWatchlistView(state, filters, lists.active, prefs.groupBySection);
  const { navSections, activeSection, grouped } = listView;
  const io = useImportExport(list, addToast, pulse);

  const { pasteList } = io;
  const openPasteList = useCallback((text = '') => { setModalOpen(false); setSettingsOpen(false); pasteList(text); }, [pasteList]);
  const openAiSettings = useCallback(() => { setSettingsTab('ai'); setSettingsOpen(true); }, []);
  const openSettings = () => { setSettingsTab(undefined); setSettingsOpen(true); };
  const togglePalette = useCallback(() => setPaletteOpen((v) => !v), []);
  usePageShortcuts({ route, searchRef, onTogglePalette: togglePalette, onPasteList: openPasteList, onPasteLink: openLink });

  // ── Entry actions ───────────────────────────────────────────────────────
  const openAdd = () => { setEditEntry(null); setEditMeta(null); setModalOpen(true); };
  const openEdit = useCallback((entry: MovieEntry) => {
    setDrawerId(null);
    setEditEntry(entry);
    setEditMeta(state.meta[entry.id] ?? { id: entry.id, status: 'plan' });
    setModalOpen(true);
  }, [state.meta]);

  const handleSave = (entryData: Omit<MovieEntry, 'id' | 'isCustom'>, metaData: Partial<WatchMeta>): boolean => {
    const before = editMeta ?? undefined;
    if (editEntry) {
      updateEntry(editEntry.id, entryData, metaData);
      addToast('Entry updated', 'success');
      track('watchlist_entry_edited');
    } else {
      if (!addEntry(entryData, metaData)) { addToast(LIST_FULL, 'error'); return false; }
      addToast('Entry added', 'success');
      track('watchlist_entry_added', { source: 'manual', type: entryData.type });
    }
    if (metaData.personalRating != null && metaData.personalRating !== before?.personalRating) track('personal_rating_set', { rating: metaData.personalRating });
    if (metaData.notes && metaData.notes !== before?.notes) track('notes_saved');
    if (metaData.watchPlatform && metaData.watchPlatform !== before?.watchPlatform) track('platform_set', { platform: metaData.watchPlatform });
    pulse();
    return true;
  };

  const handleStatus = (id: string, s: WatchStatus) => {
    track('status_changed', { from: state.meta[id]?.status ?? 'plan', to: s });
    setStatus(id, s);
    pulse();
  };

  /** Says what was deleted and offers to take it back. */
  const offerUndo = (message: string, count: number, undo: () => boolean) => addToast(message, 'info', {
    label: 'Undo',
    onClick: () => {
      if (undo()) addToast(count === 1 ? 'Entry restored' : `${count} entries restored`, 'success');
      else addToast('This can no longer be undone', 'error');
    },
  });

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const undo = deleteEntries(pendingDelete);
    track('watchlist_entry_deleted', { count: pendingDelete.length });
    offerUndo(pendingDelete.length === 1 ? 'Entry deleted' : `${pendingDelete.length} entries deleted`, pendingDelete.length, undo);
    if (drawerId && pendingDelete.includes(drawerId)) setDrawerId(null);
    clearSelection();
    setPendingDelete(null);
    pulse();
  };

  // ── AI: the watchlist search box turns a sentence into the list's own filters ──
  const handleAiFilter = async () => {
    const text = filters.query.trim();
    if (text.length < 3 || aiFilterBusy) return;
    if (aiMode(!!user) === 'none') { addToast('Sign in, or add your own Groq key in Settings → AI, to use AI.', 'info'); openAiSettings(); return; }
    setAiFilterBusy(true);
    try {
      const { result } = await runAiTask('filter', { query: text });
      track('ai_search', { ok: result ? 1 : 0 });
      if (!result) { addToast('AI could not turn that into a filter. Try other words.', 'info'); return; }
      setFilters((f) => ({ ...f, query: result.query }));
      addToast(`Showing: ${result.summary || result.query}`, 'success');
    } catch (err) {
      addToast(AI_MESSAGES[err instanceof AiSearchError ? err.code : 'unavailable'], 'error');
    } finally {
      setAiFilterBusy(false);
    }
  };

  // ── Deleting data (Settings → Delete data) ──────────────────────────────
  const handleSelectToDelete = () => {
    setSettingsOpen(false);
    navigate('/watchlist');
    setSelectMode(true);
    addToast('Tap the titles to delete, then choose Delete', 'info');
  };

  const handleDeleteAll = () => {
    const { count: n, undo } = deleteAllEntries();
    track('watchlist_entry_deleted', { count: n });
    setDrawerId(null);
    exitSelect();
    offerUndo(`${n} ${n === 1 ? 'title' : 'titles'} deleted`, n, undo);
    pulse();
  };

  const handleForceSync = async () => {
    try {
      await forceSync();
      addToast('Synced to cloud!', 'success');
    } catch {
      addToast('Sync failed — check connection', 'error');
    }
  };

  // ── Selection ───────────────────────────────────────────────────────────
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleBulkMove = (section: string) => {
    const n = selectedIds.size;
    moveToSection([...selectedIds], section);
    addToast(`${n} ${n === 1 ? 'title' : 'titles'} moved to ${section}`, 'success');
    clearSelection();
    pulse();
  };

  const handleBulkStatus = (status: WatchStatus) => {
    setStatuses([...selectedIds], status);
    track('status_changed', { to: status, count: selectedIds.size });
    addToast(`${selectedIds.size} entries → ${status}`, 'success');
    clearSelection();
    pulse();
  };

  const handleReorder = (order: string[]) => {
    // Fires on every drag frame, so no analytics event here.
    reorderSections([...order, ...state.sectionOrder.filter((s) => !order.includes(s))]);
  };

  const drawerEntry = drawerId ? state.entries.find((e) => e.id === drawerId) ?? null : null;
  const drawerMeta = drawerEntry ? state.meta[drawerEntry.id] ?? { id: drawerEntry.id, status: 'plan' as WatchStatus } : null;

  const commands = useMemo(() => paletteCommands({
    lists: lists.lists, view, goTo, setView, openAdd, openSettings,
    openList: lists.open, newList: () => lists.create(), openTonight: () => setTonightOpen(true),
    pasteList: () => openPasteList(), exportBackup: () => io.handleExport('json'), openAnalytics: () => setProfileOpen(true),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the rest only call setters and refs
  }), [lists.lists, view, goTo]);

  // The privacy page shows nothing personal, so it needn't wait.
  if ((loading || !initialised) && route !== '/privacy') {
    return (
      <div className="app-bg flex h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading CineVisto…</span>
        </div>
      </div>
    );
  }

  const Item = view === 'grid' ? EntryCard : EntryRow;
  const renderItem = (entry: MovieEntry, animated: boolean) => (
    <Item
      key={entry.id}
      entry={entry}
      meta={state.meta[entry.id] ?? { id: entry.id, status: 'plan' }}
      selectMode={selectMode}
      selected={selectedIds.has(entry.id)}
      onOpen={() => setDrawerId(entry.id)}
      onToggleSelect={() => toggleSelect(entry.id)}
      onStatusChange={(s) => handleStatus(entry.id, s)}
      onPosterLoaded={(url) => updatePoster(entry.id, url)}
      showSection={prefs.showSectionTag && !grouped && !activeSection}
      showDetails={prefs.showCardDetails}
      highlight={listView.highlight}
      active={entry.id === drawerId}
      animated={animated}
    />
  );

  return (
    <div className="app-bg relative min-h-screen">
      {/* Always mounted (the glow hook binds to it once); hidden when the effect is off. */}
      <div ref={glowRef} className={cn('pointer-events-none fixed inset-0 z-0', !prefs.cursorGlow && 'hidden')} />

      <div className="relative z-10">
        {route === '/' && (
          <LandingPage
            user={user}
            started={state.entries.some((e) => e.isCustom) || Object.values(state.meta).some((m) => m.status !== 'plan')}
            still={PRERENDERED}
            onStartGuest={() => goTo('/watchlist')}
            onSignIn={() => void handleSignIn(true)}
            onExploreDiscover={() => goTo('/discover', { discoverTab: 'trending' })}
            onOpenPrivacy={() => goTo('/privacy')}
          />
        )}

        {route === '/privacy' && (
          <PrivacyPage
            still={PRERENDERED}
            onBack={() => goTo(user || state.entries.length > 0 ? '/watchlist' : '/', { explicitHome: !(user || state.entries.length > 0) })}
            onGoWatchlist={() => goTo('/watchlist')}
            onGoDiscover={() => goTo('/discover', { discoverTab: 'trending' })}
          />
        )}

        {(route === '/watchlist' || route === '/discover') && (
          <>
            <Header
              state={state}
              user={user}
              lastSync={lastSync}
              syncStatus={syncStatus}
              cloudError={cloudError}
              onSignIn={() => void handleSignIn(false)}
              onSignOut={account.handleSignOut}
              onSettings={openSettings}
              onProfile={() => setProfileOpen(true)}
              onForceSync={handleForceSync}
              onRetrySync={retrySync}
              onBrandClick={() => goTo('/watchlist')}
            />

            <main className="mx-auto max-w-7xl px-4 py-6">
              {!user && <AuthBanner onSignIn={() => void handleSignIn(false)} />}

              {/* Row 1: primary routes · search (applies to the active route) · actions */}
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <AppNav route={route} goTo={goTo} />

                <SearchBox
                  ref={searchRef}
                  mode={route === '/watchlist' ? 'watchlist' : 'discover'}
                  value={route === '/watchlist' ? filters.query : discoverQuery}
                  onChange={(v) => route === '/watchlist' ? setFilters((f) => ({ ...f, query: v })) : setDiscoverQuery(v)}
                  matchCount={route === '/watchlist' && listView.parsedQuery.hasCriteria ? listView.shownCount : null}
                  onAskAi={prefs.aiFeatures ? handleAiFilter : undefined}
                  aiBusy={aiFilterBusy}
                  className="order-last w-full sm:order-none sm:w-auto sm:flex-1"
                />

                {route === '/watchlist' && (
                  <WatchlistActions
                    selectMode={selectMode}
                    onToggleSelect={() => (selectMode ? exitSelect() : setSelectMode(true))}
                    onTonight={() => setTonightOpen(true)}
                    onAdd={openAdd}
                  />
                )}
              </div>

              {route === '/discover' && (
                <motion.div key="route-discover" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
                  <Suspense fallback={<PageLoading />}>
                    <DiscoverPage
                      existingEntries={state.entries}
                      meta={state.meta}
                      sections={navSections}
                      search={discoverQuery}
                      region={region}
                      myServices={prefs.myServices}
                      openFirstResult={openFirstResult}
                      onOpenedFirstResult={onOpenedFirstResult}
                      onEdit={openEdit}
                      onOpenEntry={(id) => setDrawerId(id)}
                      onResolvedEntry={(id, tmdbId) => {
                        const e = state.entries.find((x) => x.id === id);
                        updateEntry(id, { tmdbId, ratingSource: e?.ratingSource ?? 'imdb' });
                      }}
                      onExportedCalendar={(n) => addToast(`Calendar file with ${n} date${n === 1 ? '' : 's'} downloaded`, 'success')}
                      signedIn={!!user}
                      aiEnabled={prefs.aiFeatures}
                      onSignIn={() => void handleSignIn(false)}
                      onOpenAiSettings={openAiSettings}
                      initialTab={discoverStart}
                      initialUpcomingMode={upcomingStart}
                      hideListed={prefs.hideListedInDiscover}
                      onHideListedChange={(v) => setPref('hideListedInDiscover', v)}
                      movieEra={prefs.discoverMovieEra}
                      tvEra={prefs.discoverTvEra}
                      onMovieEraChange={(e) => setPref('discoverMovieEra', e)}
                      onTvEraChange={(e) => setPref('discoverTvEra', e)}
                      onAdd={(entryData, metaData) => {
                        if (!addEntry(entryData, metaData)) { addToast(LIST_FULL, 'error'); return false; }
                        addToast(`Added to watchlist${metaData.status && metaData.status !== 'plan' ? ` as ${metaData.status}` : ''}`, 'success');
                        track('watchlist_entry_added', { source: 'discover', type: entryData.type, status: metaData.status ?? 'plan' });
                        pulse();
                        return true;
                      }}
                    />
                  </Suspense>
                </motion.div>
              )}

              {route === '/watchlist' && (
                <WatchlistPage
                  key="route-watchlist"
                  state={state}
                  view={listView}
                  lists={lists}
                  filters={filters}
                  setFilters={setFilters}
                  layout={view}
                  onLayoutChange={setView}
                  renderItem={renderItem}
                  onFindOnDiscover={(text) => { setDiscoverQuery(text); goTo('/discover'); }}
                />
              )}

              <AppFooter goTo={goTo} />
            </main>
          </>
        )}
      </div>

      <EntryDrawer
        entry={drawerEntry}
        meta={drawerMeta}
        onClose={() => setDrawerId(null)}
        onStatusChange={(s) => drawerEntry && handleStatus(drawerEntry.id, s)}
        onRatingChange={(r) => { if (!drawerEntry) return; setMeta(drawerEntry.id, { personalRating: r }); if (r != null) track('personal_rating_set', { rating: r }); }}
        onEdit={() => drawerEntry && openEdit(drawerEntry)}
        onDelete={() => { if (drawerEntry) { setDrawerId(null); setPendingDelete([drawerEntry.id]); } }}
        region={region}
        myServices={prefs.myServices}
        onEnrich={(patch) => { if (drawerEntry) updateEntry(drawerEntry.id, patch); }}
        onProgress={(pos, status) => {
          if (!drawerEntry) return;
          const before = state.meta[drawerEntry.id]?.status ?? 'plan';
          setProgress(drawerEntry.id, pos, status);
          if (status !== before) { addToast(status === 'watched' ? 'Finished — marked as watched' : `Marked as ${status}`, 'success'); pulse(); }
        }}
        onPlatformChange={(p) => { if (drawerEntry) { setMeta(drawerEntry.id, { watchPlatform: p }); if (p) track('platform_set', { platform: p }); } }}
        onWatchedOnChange={(d) => { if (drawerEntry) setMeta(drawerEntry.id, { watchedOn: d }); }}
        onNotesChange={(n) => {
          if (!drawerEntry) return;
          setMeta(drawerEntry.id, { notes: n || undefined });
          if (n) track('notes_saved');
        }}
        customLists={lists.names}
        onToggleList={(name) => { if (drawerEntry) lists.toggleTitle(drawerEntry.id, name); }}
        onCreateList={() => { if (drawerEntry) lists.create([drawerEntry.id]); }}
        allEntries={state.entries}
        allMeta={state.meta}
        onOpenEntry={(id) => setDrawerId(id)}
        onAddCollectionPart={async (part, section) => {
          const { entry, meta } = await collectionPartToEntry(part, section);
          if (!addEntry(entry, meta)) { addToast(LIST_FULL, 'error'); return; }
          addToast(`Added “${part.title}” to Plan to Watch`, 'success');
          track('watchlist_entry_added', { source: 'collection', type: 'Film', status: 'plan' });
          pulse();
        }}
        aiEnabled={prefs.aiFeatures}
        signedIn={!!user}
        onSignIn={() => void handleSignIn(false)}
        onOpenAiSettings={openAiSettings}
      />

      <AddModal
        onPasteList={openPasteList}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        onOpenExisting={(dup) => setDrawerId(dup.id)}
        editEntry={editEntry}
        editMeta={editMeta}
        existingEntries={state.entries}
        sections={state.sectionOrder}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={commands}
        entries={state.entries}
        meta={state.meta}
        onOpenEntry={(id) => { goTo('/watchlist'); setDrawerId(id); }}
      />

      <TonightDialog
        open={tonightOpen}
        onClose={() => setTonightOpen(false)}
        state={state}
        signedIn={!!user}
        aiEnabled={prefs.aiFeatures}
        customLists={lists.names}
        activeList={lists.active}
        onOpenEntry={(id) => setDrawerId(id)}
        onSignIn={() => void handleSignIn(false)}
        onOpenAiSettings={openAiSettings}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete?.length === 1
          ? `Delete "${state.entries.find((e) => e.id === pendingDelete[0])?.title ?? 'entry'}"?`
          : `Delete ${pendingDelete?.length ?? 0} entries?`}
        description="This removes them from your watchlist, with your ratings, notes and dates. You can undo it for 10 seconds afterwards."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={account.confirmSignOut}
        title="Sign out and lose unsynced changes?"
        description="Some changes on this device could not be saved to the cloud. Signing out deletes them. To keep them, cancel and try again when you are online, or export a backup first."
        confirmLabel="Sign out"
        onConfirm={() => void account.finishSignOut()}
        onCancel={account.cancelSignOut}
      />

      <AnimatePresence>
        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsPage
              key="settings"
              onClose={() => { setSettingsOpen(false); setSettingsTab(undefined); }}
              initialTab={settingsTab}
              prefs={prefs}
              onPrefChange={setPref}
              onResetPrefs={() => { resetPrefs(); setView('grid'); addToast('Display settings reset', 'info'); }}
              view={view}
              onViewChange={setView}
              sections={navSections}
              onReorderSections={handleReorder}
              entryCount={state.entries.length}
              region={region}
              user={user}
              onExport={io.handleExport}
              onImport={() => { setSettingsOpen(false); io.chooseFile(); }}
              onPasteList={() => openPasteList()}
              onSelectToDelete={handleSelectToDelete}
              onDeleteAllTitles={handleDeleteAll}
              onEraseThisBrowser={() => wipeLocalDataAndReload('keep-empty-list')}
              onDeleteAccount={account.handleDeleteAccount}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <ImportDialogs io={io} entries={state.entries} aiEnabled={prefs.aiFeatures} signedIn={!!user} onOpenAiSettings={openAiSettings} />

      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <PwaStatus />
      <ConsentBanner />

      <AnimatePresence>
        {profileOpen && (
          <Suspense fallback={null}>
            <ProfilePage key="profile" state={state} user={user} aiEnabled={prefs.aiFeatures} onOpenAiSettings={() => { setProfileOpen(false); openAiSettings(); }} onClose={() => setProfileOpen(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      <PersonalListDialogs lists={lists} state={state} />

      <BulkActionBar
        count={selectedIds.size}
        sections={state.sectionOrder}
        customLists={lists.names}
        activeList={lists.active}
        onStatusChange={handleBulkStatus}
        onMove={handleBulkMove}
        onAddToList={(name) => lists.addTitles([...selectedIds], name)}
        onRemoveFromList={lists.active ? () => lists.removeTitles([...selectedIds]) : undefined}
        onCreateList={() => lists.create([...selectedIds])}
        onDelete={() => setPendingDelete([...selectedIds])}
        onClear={exitSelect}
      />

      <ScrollTopButton hidden={selectedIds.size > 0} />
    </div>
  );
}
