import { lazy, Suspense, useRef } from 'react';
import { ImportDialog } from '@/components/ui/import-dialog';
import type { ImportExport } from '@/hooks/useImportExport';
import type { MovieEntry } from '@/types';

const ExternalImportDialog = lazy(() => import('@/components/import/ExternalImportDialog').then((m) => ({ default: m.ExternalImportDialog })));

interface Props {
  io: ImportExport;
  entries: MovieEntry[];
  aiEnabled: boolean;
  signedIn: boolean;
  onOpenAiSettings: () => void;
}

/** The hidden file picker and the two import dialogs (CineVisto backup; anything that needs matching). */
export function ImportDialogs({ io, entries, aiEnabled, signedIn, onOpenAiSettings }: Props) {
  // The import dialog loads on first use and stays mounted afterwards so its close animation still plays.
  const importSeen = useRef(false);

  return (
    <>
      {(importSeen.current ||= io.importSource !== null) && (
        <Suspense fallback={null}>
          <ExternalImportDialog
            source={io.importSource}
            onCancel={io.cancelExternalImport}
            existing={entries}
            aiEnabled={aiEnabled}
            signedIn={signedIn}
            onOpenAiSettings={onOpenAiSettings}
            onImport={io.handleExternalImport}
          />
        </Suspense>
      )}

      <ImportDialog
        pending={io.pendingImport}
        currentCount={entries.length}
        onChoose={io.handleImportChoice}
        onCancel={io.cancelImport}
      />

      <input ref={io.importRef} type="file" accept=".json,.csv,.zip,application/json,text/csv,application/zip" className="hidden" onChange={io.handleImportFile} />
    </>
  );
}
