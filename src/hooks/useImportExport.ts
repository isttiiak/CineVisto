import { useCallback, useRef, useState } from 'react';
import type { ImportSource } from '@/components/import/ExternalImportDialog';
import { track } from '@/lib/analytics';
import { overflowNote } from '@/lib/listImport';
import type { MovieEntry, WatchlistState, WatchMeta } from '@/types';
import type { AddToast } from './useToast';
import type { ExportFormat, ImportMode, Watchlist } from './useWatchlist';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;          // CineVisto JSON backups
const MAX_EXTERNAL_IMPORT_BYTES = 25 * 1024 * 1024; // Letterboxd .zip / IMDb .csv exports

/** Backups, spreadsheets, Letterboxd / IMDb files and pasted lists, in and out. The dialogs are in ImportDialogs. */
export function useImportExport({ exportData, parseImport, applyImport }: Pick<Watchlist, 'exportData' | 'parseImport' | 'applyImport'>, addToast: AddToast, pulse: () => void) {
  const [pendingImport, setPendingImport] = useState<WatchlistState | null>(null);
  const [importSource, setImportSource] = useState<ImportSource | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const pasteList = useCallback((text = '') => setImportSource({ kind: 'text', text }), []);
  const chooseFile = () => importRef.current?.click();

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // Letterboxd / IMDb exports go through matching + review; JSON is a CineVisto backup.
    if (/\.(csv|zip)$/i.test(file.name)) {
      if (file.size > MAX_EXTERNAL_IMPORT_BYTES) { addToast('File is too large (max 25 MB)', 'error'); return; }
      setImportSource({ kind: 'file', file });
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) { addToast('File is too large (max 5 MB)', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImport(String(reader.result ?? ''));
      if (parsed) setPendingImport(parsed);
      else addToast('Not a valid CineVisto export', 'error');
    };
    reader.onerror = () => addToast('Could not read file', 'error');
    reader.readAsText(file);
  };

  const handleImportChoice = (mode: ImportMode) => {
    if (!pendingImport) return;
    const res = applyImport(pendingImport, mode);
    setPendingImport(null);
    track('import_json', { mode, added: res.added });
    if (mode === 'replace') addToast(`Replaced list with ${res.added} titles.${overflowNote(res.overflow)}`, res.overflow ? 'error' : 'success');
    else if (res.overflow) addToast(`Imported ${res.added} new.${overflowNote(res.overflow)}`, 'error');
    else addToast(res.added ? `Imported ${res.added} new${res.skipped ? `, skipped ${res.skipped} duplicates` : ''}` : 'Nothing new — all titles already in your list', res.added ? 'success' : 'info');
    if (res.added) pulse();
  };

  /** Titles matched and reviewed in the external import dialog. */
  const handleExternalImport = (items: { entry: MovieEntry; meta: WatchMeta }[]) => {
    setImportSource(null);
    const imported: WatchlistState = {
      entries: items.map((i) => i.entry),
      meta: Object.fromEntries(items.map((i) => [i.entry.id, i.meta])),
      sectionOrder: [],
      lastModified: new Date().toISOString(),
    };
    const res = applyImport(imported, 'merge');
    track('import_json', { mode: 'external', added: res.added });
    if (res.overflow) addToast(`Imported ${res.added} titles.${overflowNote(res.overflow)}`, 'error');
    else addToast(res.added ? `Imported ${res.added} titles${res.skipped ? `, skipped ${res.skipped} already in your list` : ''}` : 'Nothing new — all titles already in your list', res.added ? 'success' : 'info');
    if (res.added) pulse();
  };

  const handleExport = (format: ExportFormat = 'json') => {
    const n = exportData(format);
    const what = { json: 'Backup', csv: 'Spreadsheet', 'letterboxd-watched': 'Letterboxd diary', 'letterboxd-watchlist': 'Letterboxd watchlist' }[format];
    if (format.startsWith('letterboxd')) {
      addToast(n ? `${what} saved (${n} films) — import it at letterboxd.com/import` : 'No films to export for Letterboxd (it only tracks films)', n ? 'success' : 'info');
    } else addToast(`${what} saved (${n} titles)`, 'success');
    track('export_json', { format });
  };

  return {
    importRef, pendingImport, importSource, pasteList, chooseFile,
    handleImportFile, handleImportChoice, handleExternalImport, handleExport,
    cancelImport: () => setPendingImport(null), cancelExternalImport: () => setImportSource(null),
  };
}

export type ImportExport = ReturnType<typeof useImportExport>;
