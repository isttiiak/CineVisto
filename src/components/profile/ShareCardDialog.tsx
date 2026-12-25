import { useCallback, useMemo } from 'react';
import { PictureDialog } from '@/components/ui/picture-dialog';
import { buildTasteCardData, renderTasteCardPng } from '@/lib/tasteCard';
import type { Period, Stats } from '@/lib/stats';

interface Props {
  open: boolean;
  onClose: () => void;
  stats: Stats;
  period: Period;
  userName?: string;
}

/** CineVisto Wrapped / taste card: the Analytics numbers as a picture. */
export function ShareCardDialog({ open, onClose, stats, period, userName }: Props) {
  const data = useMemo(() => buildTasteCardData(stats, period, userName), [stats, period, userName]);
  const render = useCallback(() => renderTasteCardPng(data), [data]);
  return (
    <PictureDialog
      open={open} onClose={onClose} render={render} name={data.title} filename={data.filename}
      title={period === 'all' ? 'Shareable taste card' : `CineVisto Wrapped · ${period}`}
    />
  );
}
