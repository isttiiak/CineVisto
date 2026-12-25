import type { MovieEntry, WatchMeta } from '../types';
import { roundRect } from './tasteCard';
import { formatWatchDate } from './watchDate';

/**
 * Photocard: a picture of one title (poster, name, your rating) to save or share. Drawn in the browser;
 * nothing is uploaded. Notes, links, lists and the account name are never on it.
 */
export interface PhotocardData {
  title: string;
  details: string;          // "2019 · Film · Thriller, Drama"
  rating: string | null;    // "9"; out of 10
  status: string;           // shown when there is no rating
  watched: string | null;   // "Watched Jan 2, 2024"
  poster: string | null;
  filename: string;
}

export interface PhotocardOptions { rating: boolean; date: boolean }

const STATUS = { plan: 'On my watchlist', watching: 'Watching now', watched: 'Watched' } as const;

/**
 * The poster in a size nothing else in the app asks for. The offline cache keeps the posters on the
 * page as "opaque" copies, which may be shown but not drawn into a picture; this address is never one of them.
 */
export function cardPoster(url: string | undefined): string | null {
  const m = url?.match(/^https:\/\/image\.tmdb\.org\/t\/p\/w\d+(\/[\w.-]+)$/);
  return m ? `https://image.tmdb.org/t/p/w780${m[1]}` : null;
}

export function buildPhotocard(entry: MovieEntry, meta: WatchMeta, posterUrl: string | undefined, show: PhotocardOptions): PhotocardData {
  const genres = entry.genre.split(',').map((g) => g.trim()).filter(Boolean).slice(0, 2).join(', ');
  const name = entry.title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return {
    title: entry.title,
    details: [entry.year, entry.type, genres].filter(Boolean).join(' · '),
    rating: show.rating && meta.personalRating != null ? String(meta.personalRating) : null,
    status: STATUS[meta.status],
    watched: show.date && meta.status === 'watched' && meta.watchedOn ? `Watched ${formatWatchDate(meta.watchedOn)}` : null,
    poster: cardPoster(posterUrl),
    filename: `cinevisto-${name || 'title'}.png`,
  };
}

/** Breaks text into at most `maxLines` lines; a word too long for a line is split, and what doesn't fit ends in "…". */
export function wrapLines(text: string, width: (s: string) => number, max: number, maxLines: number): { lines: string[]; cut: boolean } {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (width(joined) <= max) { line = joined; continue; }
    if (line) { lines.push(line); line = ''; }
    for (const char of splitChars(word)) {
      if (line && width(line + char) > max) { lines.push(line); line = ''; }
      line += char;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return { lines, cut: false };
  const kept = lines.slice(0, maxLines);
  let last = splitChars(kept[maxLines - 1]);
  while (last.length > 1 && width(`${last.join('').trimEnd()}…`) > max) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.join('').trimEnd()}…`;
  return { lines: kept, cut: true };
}

/** What a reader sees as one character: Bengali and Hindi letters keep their vowel signs. */
function splitChars(s: string): string[] {
  if (typeof Intl === 'undefined' || !('Segmenter' in Intl)) return Array.from(s);
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment);
}

const W = 1080, H = 1350;       // 4:5, shown whole in most feeds and chats
const PAD = 80;
const POSTER = { w: 540, h: 810, y: 84 };
const SANS = '"DM Sans", ui-sans-serif, system-ui, sans-serif';
const DISPLAY = `Syne, ${SANS}`;

async function loadPoster(url: string): Promise<HTMLImageElement> {
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`poster ${res.status}`);
  const src = URL.createObjectURL(await res.blob());
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(src); }
}

/** Draws the card. `posterMissing`: the title has a poster but it couldn't be fetched (offline). */
export async function renderPhotocard(data: PhotocardData): Promise<{ blob: Blob; posterMissing: boolean }> {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const [poster] = await Promise.all([
    data.poster ? loadPoster(data.poster).catch(() => null) : null,
    // The page's fonts, if they have not been used in these weights yet. Without them the system font is fine.
    Promise.all([document.fonts.load(`800 60px Syne`), document.fonts.load(`600 30px "DM Sans"`)]).catch(() => null),
  ]);

  ctx.fillStyle = '#09090d';
  ctx.fillRect(0, 0, W, H);
  if (poster) {
    // A soft, dark copy of the poster behind everything. Shrinking and enlarging blurs it in every browser
    // (Safari has no canvas blur filter).
    const small = document.createElement('canvas');
    small.width = 16; small.height = 20;
    const s = small.getContext('2d');
    if (s) {
      s.imageSmoothingQuality = 'high';
      s.drawImage(poster, 0, 0, 16, 20);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(small, 0, 0, W, H);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(9,9,13,0.45)');
    shade.addColorStop(0.55, 'rgba(9,9,13,0.72)');
    shade.addColorStop(1, 'rgba(9,9,13,0.94)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  } else {
    const glow = ctx.createRadialGradient(W / 2, 400, 20, W / 2, 400, 760);
    glow.addColorStop(0, 'rgba(212,55,149,0.35)');
    glow.addColorStop(1, 'rgba(212,55,149,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  // Poster, or an empty frame with the first letter.
  const px = (W - POSTER.w) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  ctx.fillStyle = '#15151f';
  roundRect(ctx, px, POSTER.y, POSTER.w, POSTER.h, 28);
  ctx.fill();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.save();
  roundRect(ctx, px, POSTER.y, POSTER.w, POSTER.h, 28);
  ctx.clip();
  if (poster) {
    const scale = Math.max(POSTER.w / poster.width, POSTER.h / poster.height);
    const w = poster.width * scale, h = poster.height * scale;
    ctx.drawImage(poster, px + (POSTER.w - w) / 2, POSTER.y + (POSTER.h - h) / 2, w, h);
  } else {
    ctx.fillStyle = 'rgba(244,114,182,0.35)';
    ctx.font = `800 300px ${DISPLAY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText((splitChars(data.title)[0] ?? '').toUpperCase(), W / 2, POSTER.y + POSTER.h / 2);
  }
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2;
  roundRect(ctx, px, POSTER.y, POSTER.w, POSTER.h, 28);
  ctx.stroke();

  // Title: as large as fits on two lines.
  let size = 60, fit = { lines: [data.title], cut: true };
  for (size of [60, 50, 42, 36]) {
    ctx.font = `800 ${size}px ${DISPLAY}`;
    fit = wrapLines(data.title, (s) => ctx.measureText(s).width, W - PAD * 2, 2);
    if (!fit.cut && (fit.lines.length === 1 || size < 60)) break;
  }
  ctx.fillStyle = '#ffffff';
  let y = POSTER.y + POSTER.h + (fit.lines.length === 1 ? 98 : 74);
  for (const line of fit.lines) { ctx.fillText(line, W / 2, y); y += size * 1.12; }
  y += 54 - size * 1.12;          // the next line of text, under the last line of the title

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 28px ${SANS}`;
  ctx.fillText(wrapLines(data.details, (s) => ctx.measureText(s).width, W - PAD * 2, 1).lines[0] ?? '', W / 2, y);

  // Rating (or status) pill.
  const pillY = 1122, pillH = 76;
  const label = data.rating ? `★ ${data.rating}` : data.status;
  const outOf = data.rating ? '/10' : '';
  const main = data.rating ? `700 44px ${SANS}` : `600 30px ${SANS}`;
  ctx.font = main;
  const mainW = ctx.measureText(label).width;
  ctx.font = `600 26px ${SANS}`;
  const outW = outOf ? ctx.measureText(outOf).width + 6 : 0;
  const pillW = mainW + outW + 72;
  const pink = ctx.createLinearGradient(W / 2 - pillW / 2, 0, W / 2 + pillW / 2, 0);
  pink.addColorStop(0, '#d43795'); pink.addColorStop(1, '#a92574');
  ctx.fillStyle = pink;
  roundRect(ctx, (W - pillW) / 2, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
  const tx = (W - pillW) / 2 + 36;
  ctx.font = main;
  ctx.fillText(label, tx, pillY + pillH / 2 + 2);
  if (outOf) { ctx.font = `600 26px ${SANS}`; ctx.fillText(outOf, tx + mainW + 6, pillY + pillH / 2 + 6); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';

  if (data.watched) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 25px ${SANS}`;
    ctx.fillText(data.watched, W / 2, pillY + pillH + 46);
  }
  ctx.fillStyle = '#f472b6';
  ctx.font = `800 28px ${DISPLAY}`;
  ctx.fillText('CineVisto', W / 2, H - 44);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
  });
  return { blob, posterMissing: !!data.poster && !poster };
}
