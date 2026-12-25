import { useMemo, useState } from 'react';
import { collectCustomLists, LS_EMPTY_LISTS_KEY } from '@/lib/customLists';
import type { AddToast } from './useToast';
import { useLocalStorage } from './useLocalStorage';
import type { Watchlist } from './useWatchlist';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Personal lists: which one is open, creating, renaming, deleting and filling them. The dialogs are in PersonalListDialogs. */
export function usePersonalLists(
  { state, addToCustomList, removeFromCustomList, toggleCustomList, renameCustomList, deleteCustomList }: Watchlist,
  { addToast, pulse, clearSelection }: { addToast: AddToast; pulse: () => void; clearSelection: () => void },
) {
  const [emptyLists, setEmptyLists] = useLocalStorage<string[]>(LS_EMPTY_LISTS_KEY, []);
  const [activeList, setActiveList] = useState('');
  const [listNameModal, setListNameModal] = useState<{ mode: 'create' | 'rename'; current?: string; addIds?: string[] } | null>(null);
  const [pickListName, setPickListName] = useState<string | null>(null);
  const [pendingDeleteList, setPendingDeleteList] = useState<string | null>(null);

  const lists = useMemo(
    () => collectCustomLists(state.entries, state.meta, emptyLists),
    [state.entries, state.meta, emptyLists],
  );
  const names = useMemo(() => lists.map((l) => l.name), [lists]);
  const effectiveList = activeList && lists.some((l) => same(l.name, activeList)) ? activeList : '';
  /** It holds a title now (or is gone), so it no longer needs remembering as an empty list. */
  const forgetEmpty = (name: string) => setEmptyLists((prev) => prev.filter((x) => !same(x, name)));

  const saveName = (name: string) => {
    const modal = listNameModal;
    setListNameModal(null);
    if (!modal) return;
    if (modal.mode === 'rename' && modal.current) {
      renameCustomList(modal.current, name);
      setEmptyLists((prev) => prev.map((x) => (same(x, modal.current!) ? name : x)));
      if (same(activeList, modal.current)) setActiveList(name);
      addToast(`Renamed list to “${name}”`, 'success');
      return;
    }
    if (modal.addIds && modal.addIds.length > 0) {
      addToCustomList(modal.addIds, name);
      forgetEmpty(name);
      clearSelection();
      addToast(`Added ${modal.addIds.length} ${modal.addIds.length === 1 ? 'title' : 'titles'} to “${name}”`, 'success');
      pulse();
      return;
    }
    setEmptyLists((prev) => (prev.some((x) => same(x, name)) ? prev : [...prev, name]));
    setActiveList(name);
    setPickListName(name);
    addToast(`Created “${name}”`, 'success');
  };

  const confirmDelete = () => {
    if (!pendingDeleteList) return;
    const name = pendingDeleteList;
    deleteCustomList(name);
    forgetEmpty(name);
    if (same(activeList, name)) setActiveList('');
    setPendingDeleteList(null);
    addToast(`Deleted list “${name}” (your titles were kept)`, 'info');
  };

  const addTitles = (ids: string[], listName: string) => {
    addToCustomList(ids, listName);
    forgetEmpty(listName);
    addToast(`Added ${ids.length} ${ids.length === 1 ? 'title' : 'titles'} to “${listName}”`, 'success');
    clearSelection();
    pulse();
  };

  const removeTitles = (ids: string[]) => {
    if (!effectiveList) return;
    removeFromCustomList(ids, effectiveList);
    addToast(`Removed ${ids.length} ${ids.length === 1 ? 'title' : 'titles'} from “${effectiveList}”`, 'info');
    clearSelection();
  };

  const toggleTitle = (id: string, listName: string) => {
    toggleCustomList(id, listName);
    forgetEmpty(listName);
  };

  return {
    lists, names, active: effectiveList, open: setActiveList,
    saveName, addTitles, removeTitles, toggleTitle, confirmDelete,
    nameDialog: listNameModal,
    create: (addIds?: string[]) => setListNameModal({ mode: 'create', addIds }),
    rename: (current: string) => setListNameModal({ mode: 'rename', current }),
    cancelName: () => setListNameModal(null),
    picking: pickListName, pick: setPickListName,
    pendingDelete: pendingDeleteList, askDelete: setPendingDeleteList,
  };
}

export type PersonalLists = ReturnType<typeof usePersonalLists>;
