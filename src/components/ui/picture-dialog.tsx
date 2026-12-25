import { useEffect, useState, type ReactNode } from 'react';
import { Download, Share2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Describes the picture, and goes with it when it is shared. */
  name: string;
  filename: string;
  /** Draws the picture. Keep it stable (useCallback): a new function means a new picture. */
  render: () => Promise<Blob>;
  children?: ReactNode;       // options and remarks, under the picture
}

/** Shows a picture made in the browser, to save or share. Nothing is uploaded. */
export function PictureDialog({ open, onClose, title, name, filename, render, children }: Props) {
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let url: string | null = null;
    setError(false);
    render()
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPicture({ blob, url });
      })
      .catch(() => { if (active) setError(true); });
    return () => {
      active = false;
      setPicture(null);
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, render]);

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined';

  const download = () => {
    if (!picture) return;
    const a = document.createElement('a');
    a.href = picture.url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const share = async () => {
    if (!picture) return;
    const file = new File([picture.blob], filename, { type: 'image/png' });
    if (navigator.canShare && !navigator.canShare({ files: [file] })) { download(); return; }
    try {
      await navigator.share({ files: [file], title: name });
    } catch { /* the share sheet was closed */ }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md" aria-describedby={undefined}>
        <DialogHeader className="pr-12">
          <DialogTitle>{title}</DialogTitle>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Made in your browser. Nothing is uploaded.</p>
        </DialogHeader>

        <div className="mt-4 flex h-[54vh] justify-center px-6">
          {error ? (
            <p role="alert" className="self-center text-sm text-red-400">This browser could not make the picture.</p>
          ) : picture ? (
            <img src={picture.url} alt={name} className="h-full w-auto rounded-xl border object-contain shadow-xl" style={{ borderColor: 'var(--border-subtle)' }} />
          ) : (
            <div role="status" aria-label="Making the picture" className="aspect-[4/5] h-full max-w-full animate-pulse rounded-xl" style={{ background: 'var(--bg-elevated)' }} />
          )}
        </div>

        {children && <div className="px-6 pt-4">{children}</div>}

        <div className="flex justify-end gap-2 p-6 pt-4">
          {canShare && (
            <Button type="button" variant="outline" size="sm" onClick={() => void share()} disabled={!picture} className="gap-1.5">
              <Share2 className="h-3.5 w-3.5" /> Share
            </Button>
          )}
          <Button type="button" size="sm" onClick={download} disabled={!picture} className="gap-1.5">
            <Download className="h-3.5 w-3.5" /> Save picture
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
