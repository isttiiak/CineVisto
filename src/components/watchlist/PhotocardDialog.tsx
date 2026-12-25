import { useCallback, useMemo, useState } from 'react';
import { PictureDialog } from '@/components/ui/picture-dialog';
import { buildPhotocard, renderPhotocard } from '@/lib/photocard';
import type { MovieEntry, WatchMeta } from '@/types';

/** A picture of one title to save or share. The rating is on it unless turned off, the watch date only when asked for. */
export function PhotocardDialog({ entry, meta, posterUrl, onClose }: { entry: MovieEntry; meta: WatchMeta; posterUrl?: string; onClose: () => void }) {
  const [rating, setRating] = useState(true);
  const [date, setDate] = useState(false);
  const [posterMissing, setPosterMissing] = useState(false);
  const data = useMemo(() => buildPhotocard(entry, meta, posterUrl, { rating, date }), [entry, meta, posterUrl, rating, date]);
  const render = useCallback(async () => {
    const card = await renderPhotocard(data);
    setPosterMissing(card.posterMissing);
    return card.blob;
  }, [data]);

  const options = [
    meta.personalRating != null && { label: 'My rating', on: rating, set: setRating },
    meta.status === 'watched' && !!meta.watchedOn && { label: 'Watch date', on: date, set: setDate },
  ].filter((o) => !!o);

  return (
    <PictureDialog open onClose={onClose} title="Photocard" name={entry.title} filename={data.filename} render={render}>
      {(options.length > 0 || posterMissing) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
          {options.map(({ label, on, set }) => (
            <label key={label} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-4 w-4 accent-brand" /> {label}
            </label>
          ))}
          {posterMissing && <p role="alert" className="text-xs text-amber-400">The poster could not be loaded. Check your connection and open this again.</p>}
        </div>
      )}
    </PictureDialog>
  );
}
