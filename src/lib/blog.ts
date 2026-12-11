import { getCollection } from 'astro:content';
export async function clanky() {
  const all = await getCollection('blog', (e) => !e.data.draft);
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
export const datumClanku = (d: Date) => d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
export const coverClanku = (a: { data: { cover?: string; slider: string[] } }) => a.data.cover || a.data.slider[0];
