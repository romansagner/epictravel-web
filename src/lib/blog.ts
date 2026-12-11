import { getCollection, type CollectionEntry } from 'astro:content';
import media from '../data/blog-media.json';

type Slide = { src: string; thumb: string };
const M = media as Record<string, { date: string | null; slides: Slide[] }>;

/** Fotky článku: složka _aaa/blog/<RRRR.MM.DD>_<název> (pole folder), jinak obrázky nahrané přes /admin */
export function slidyClanku(a: CollectionEntry<'blog'>): Slide[] {
  const f = a.data.folder && M[a.data.folder];
  if (f && f.slides.length) return f.slides;
  const list = a.data.slider.length ? a.data.slider : a.data.cover ? [a.data.cover] : [];
  return list.map((s) => ({ src: s, thumb: s }));
}
/** Datum vydání: z názvu složky, jinak z pole date */
export function datumVydani(a: CollectionEntry<'blog'>): Date {
  const f = a.data.folder && M[a.data.folder];
  return f && f.date ? new Date(f.date + 'T12:00:00') : a.data.date;
}
export async function clanky() {
  const all = await getCollection('blog', (e) => !e.data.draft);
  return all.sort((a, b) => datumVydani(b).getTime() - datumVydani(a).getTime());
}
export const datumClanku = (d: Date) => d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
export const coverClanku = (a: CollectionEntry<'blog'>) => slidyClanku(a)[0]?.thumb;
/** Komentáře pod články: false = vypnuto (sekce zmizí) */
export const KOMENTARE = true;
