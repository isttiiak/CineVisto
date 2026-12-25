import { fetchTMDBDetails, TMDB_IMG } from '../hooks/useTMDBDiscover';
import type { MovieEntry, WatchMeta } from '../types';
import type { CollectionPart } from './collections';
import { getRatings, TMDB_GENRES } from './titleData';

/** A film of a TMDB collection as a new "Plan to Watch" title, with its details and rating looked up. */
export async function collectionPartToEntry(part: CollectionPart, section: string): Promise<{ entry: Omit<MovieEntry, 'id' | 'isCustom'>; meta: Partial<WatchMeta> }> {
  const [details, ratings] = await Promise.all([fetchTMDBDetails(part.id, 'movie'), getRatings('movie', part.id)]);
  const useImdb = !!ratings?.imdb;
  return {
    entry: {
      title: part.title,
      year: (part.release_date ?? '').slice(0, 4),
      country: details.country,
      genre: (part.genre_ids ?? []).map((id) => TMDB_GENRES[id]).filter(Boolean).join(', '),
      imdbRating: useImdb ? ratings!.imdb!.toFixed(1) : (part.vote_average ?? 0) > 0 ? part.vote_average!.toFixed(1) : '',
      ratingSource: useImdb ? 'imdb' : 'tmdb',
      imdbUrl: details.imdbUrl,
      section: section || 'General',
      type: 'Film',
      posterUrl: part.poster_path ? `${TMDB_IMG}${part.poster_path}` : undefined,
      tmdbId: part.id,
    },
    meta: { status: 'plan', duration: details.duration },
  };
}
