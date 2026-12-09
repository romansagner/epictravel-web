import site from '../data/site.json';

export type Place = (typeof site.places)[number];
export type Zajezd = (typeof site.zajezdy)[number];
export type Photo = { src: string; thumb: string; w: number; h: number };

export const vsechnyZajezdy = site.zajezdy as Zajezd[];
/** budoucí zájezdy, od nejbližšího */
export const zajezdy = vsechnyZajezdy.filter((z) => !z.probehly);
/** proběhlé zájezdy, od nejnovějšího */
export const archiv = vsechnyZajezdy.filter((z) => z.probehly).reverse();
export const places = site.places as Place[];
export const hotely = places.filter((p) => p.type === 'hotel');
export const hriste = places.filter((p) => p.type === 'golf');
export const countries = site.countries;

export const CONTACT = {
  email: 'info@epictravel.cz',
  web: 'www.epictravel.cz',
};

const placeBySlug = (type: string, slug: string | null) =>
  slug ? places.find((p) => p.type === type && p.slug === slug) : undefined;
export const hotelOf = (z: Zajezd) => placeBySlug('hotel', z.hotelSlug);
export const golfsOf = (z: Zajezd) => z.golfSlugs.map((s) => placeBySlug('golf', s)!).filter(Boolean);

export function photosOf(z: Zajezd): Photo[] {
  const list: Photo[] = [];
  for (const g of golfsOf(z)) list.push(...(g.photos as Photo[]));
  const h = hotelOf(z);
  if (h) list.push(...(h.photos as Photo[]));
  return list;
}
export const coverOf = (z: Zajezd): Photo | undefined => photosOf(z)[0];

export const tripsWithPlace = (p: Place, list: Zajezd[] = zajezdy) =>
  list.filter((z) => (p.type === 'hotel' ? z.hotelSlug === p.slug : z.golfSlugs.includes(p.slug)));

export const czk = (n: number) =>
  new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', maximumFractionDigits: 0 }).format(n);

const d = (iso: string) => new Date(iso + 'T12:00:00');
export const datum = (iso: string | null) =>
  iso ? d(iso).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' }) : '';
export function termin(z: Zajezd) {
  const a = d(z.od), b = d(z.do!);
  const sameYear = a.getFullYear() === b.getFullYear();
  const left = a.toLocaleDateString('cs-CZ', sameYear ? { day: 'numeric', month: 'numeric' } : { day: 'numeric', month: 'numeric', year: 'numeric' });
  return `${left} – ${datum(z.do)}`;
}
export const mesic = (iso: string) => d(iso).toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' });

export function noci(n: number | null) {
  if (!n) return '';
  if (n === 1) return '1 noc';
  if (n < 5) return `${n} noci`;
  return `${n} nocí`;
}
export function kol(n: number) {
  if (n === 1) return '1 kolo golfu';
  if (n < 5) return `${n} kola golfu`;
  return `${n} kol golfu`;
}
export const titulZajezdu = (z: Zajezd) => `${z.destinace || z.country}${z.destinace ? ', ' + z.country : ''}`;

export function stavZajezdu(z: Zajezd): { text: string; tone: 'ok' | 'warn' | 'off' } {
  if (z.probehly) return { text: 'Proběhlo', tone: 'off' };
  if (z.stav) return { text: String(z.stav), tone: /obsazeno/i.test(String(z.stav)) ? 'off' : 'warn' };
  if (z.uzaverkaProsla) return { text: 'Na dotaz', tone: 'warn' };
  if (z.uzaverka) {
    const days = Math.ceil((d(z.uzaverka).getTime() - Date.now()) / 864e5);
    if (days <= 30) return { text: `Přihlášky do ${datum(z.uzaverka)}`, tone: 'warn' };
  }
  return { text: 'Volná místa', tone: 'ok' };
}
