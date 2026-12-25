import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { PersonalLists } from '@/hooks/usePersonalLists';
import type { WatchlistState } from '@/types';
import { CustomListNameDialog, PickForListDialog } from './CustomListModal';

/** Naming, filling and deleting a personal list. */
export function PersonalListDialogs({ lists, state }: { lists: PersonalLists; state: WatchlistState }) {
  const { nameDialog, pendingDelete } = lists;
  return (
    <>
      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete ? `Delete list “${pendingDelete}”?` : 'Delete list?'}
        description="This only removes the personal list. Every title stays in your main watchlist."
        confirmLabel="Delete list"
        onConfirm={lists.confirmDelete}
        onCancel={() => lists.askDelete(null)}
      />

      <CustomListNameDialog
        open={nameDialog !== null}
        mode={nameDialog?.mode ?? 'create'}
        initialName={nameDialog?.current ?? ''}
        existingNames={lists.names}
        onSave={lists.saveName}
        onCancel={lists.cancelName}
      />

      <PickForListDialog
        listName={lists.picking}
        entries={state.entries}
        meta={state.meta}
        onToggle={lists.toggleTitle}
        onClose={() => lists.pick(null)}
      />
    </>
  );
}
