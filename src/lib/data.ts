import site from '../data/site.json';

export type Place = (typeof site.places)[number];
export type Zajezd = (typeof site.zajezdy)[number];
export type Photo = { id: string; src: string; thumb: string; w: number; h: number };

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
  telefon: '+420 733 630 874',
  telefonHref: 'tel:+420733630874',
  osoba: 'Roman Ságner',
  funkce: 'jednatel',
  firma: 'Epic Travel s.r.o.',
  adresa: 'Kounice 423, 289 15 Kounice',
  ico: '24913979',
  dic: 'CZ24913979',
  // Web3Forms access key: veřejný alias e-mailu info@epictravel.cz (není tajný)
  web3formsKey: '2795812b-b0be-4714-9123-dc45a61998cc',
  instagram: 'https://www.instagram.com/epictravel.cz/',
  instagramName: '@epictravel.cz',
};

const placeBySlug = (type: string, slug: string | null) =>
  slug ? places.find((p) => p.type === type && p.slug === slug) : undefined;
export const hotelOf = (z: Zajezd) => placeBySlug('hotel', z.hotelSlug);
export const golfsOf = (z: Zajezd) => z.golfSlugs.map((s) => placeBySlug('golf', s)!).filter(Boolean);

export function photosOf(z: Zajezd): Photo[] {
  // pořadí: hlavní foto 1. hřiště, hlavní foto hotelu, hlavní fota dalších hřišť, pak zbytek; bez duplicit
  const golfs = golfsOf(z).map((g) => g.photos as Photo[]);
  const hotel = (hotelOf(z)?.photos || []) as Photo[];
  const ordered: Photo[] = [];
  if (golfs[0]?.[0]) ordered.push(golfs[0][0]);
  if (hotel[0]) ordered.push(hotel[0]);
  for (const g of golfs.slice(1)) if (g[0]) ordered.push(g[0]);
  for (const g of golfs) ordered.push(...g.slice(1));
  ordered.push(...hotel.slice(1));
  const seen = new Set<string>();
  return ordered.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}
export const coverOf = (z: Zajezd): Photo | undefined => (z.letak as Photo | null) || photosOf(z)[0];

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
/** „Destinace – Název zájezdu“ (název ze sloupce NÁZEV ZÁJEZDU) */
export const titulZajezdu = (z: Zajezd) => [z.destinace || z.country, z.nazev].filter(Boolean).join(' – ');
export const slider = (site.slider || []) as { src: string; thumb: string }[];
export const flagOfCountry = (name: string | null | undefined) => countries.find((c) => c.name === name)?.flag
  || places.find((p) => p.country === name)?.flag || null;

/** Program pobytu: řádky s datem dostanou datum zvlášť (tučně) */
export function programPobytu(z: Zajezd) {
  const DATE = /^\s*((?:po|út|ut|st|čt|ct|pá|pa|so|ne)\.?\s+)?(\d{1,2}\.\s?\d{1,2}\.(?:\s?\d{4})?)\s*[-–:]\s*/i;
  const items = [...z.golfProgram, ...z.program].map((l) => {
    const m = l.match(DATE);
    return m ? { date: (m[1] || '') + m[2], text: l.slice(m[0].length) } : { date: null, text: l };
  });
  return items;
}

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
