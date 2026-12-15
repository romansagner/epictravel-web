// Načte data/ET_manager.xlsx a fotky z data/_aaa, vytvoří src/data/site.json
// a zmenšené fotky v public/foto. Spouští se automaticky před každým buildem.
import ExcelJS from 'exceljs';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = path.join(ROOT, 'data');
const XLSX = path.join(DATA, 'ET_manager.xlsx');
const FOTO_SRC = path.join(DATA, '_aaa');
const FOTO_OUT = path.join(ROOT, 'public', 'foto');
const OUT_JSON = path.join(ROOT, 'src', 'data', 'site.json');

const warnings = [];
const warn = (msg) => warnings.push(msg);

export function slugify(s) {
  return String(s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' a ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function cellValue(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result);
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return v.text;
    if ('hyperlink' in v) return v.hyperlink;
  }
  if (typeof v === 'string') {
    const t = v.replace(/\r\n/g, '\n').trim();
    return t === '' ? null : t;
  }
  return v;
}

const isPlaceholder = (v) => v === null || v === 'xxx';
// hotel/hřiště ještě není vybraný (TBD, xxx, ?)
const isTbd = (v) => v !== null && /^(tbd|tba|xxx|\?+|upřesníme)$/i.test(String(v).trim());
const toNum = (v) => (typeof v === 'number' ? v : v ? Number(String(v).replace(/\s/g, '').replace(',', '.')) || 0 : 0);
const toISO = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : null);
const lines = (v) => (v ? String(v).split('\n').map((s) => s.trim()).filter(Boolean) : []);

function sheetRows(ws) {
  const rows = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const vals = [];
    for (let c = 1; c <= ws.columnCount; c++) vals.push(cellValue(row.getCell(c).value));
    rows[n - 1] = vals;
  });
  return rows.map((r) => r || []);
}

// ---------- ČÍSELNÍK ----------
function readCiselnik(ws) {
  const rows = sheetRows(ws);
  const head = rows[0].map((h) => (h ? String(h).trim().toUpperCase() : null));
  const iTyp = head.indexOf('TYP');
  const iDest = head.indexOf('DESTINACE');
  if (iTyp < 0) throw new Error('V listu CISELNIK chybí sloupec TYP');
  // sloupce tabulky míst = od TYP doprava
  const placeCols = {};
  for (let c = iTyp; c < head.length; c++) if (head[c] && !(head[c] in placeCols)) placeCols[head[c]] = c;

  const places = [];
  const destinace = [];
  for (const r of rows.slice(1)) {
    if (iDest >= 0 && !isPlaceholder(r[iDest]) && !isPlaceholder(r[iDest + 1])) {
      destinace.push({ name: String(r[iDest]), country: String(r[iDest + 1]) });
    }
    const typ = r[placeCols.TYP];
    const name = r[placeCols.PLACE];
    if (isPlaceholder(typ) || isPlaceholder(name) || isTbd(name)) continue;
    const get = (k) => (k in placeCols ? r[placeCols[k]] : null);
    if (isTbd(get('COUNTRY'))) continue; // např. hotel „Různé“ se zemí xxx: není to konkrétní místo
    places.push({
      type: String(typ).toLowerCase() === 'hotel' ? 'hotel' : 'golf',
      name: String(name).trim(),
      country: get('COUNTRY') ? String(get('COUNTRY')) : null,
      map: get('H_GMAP') || null,
      stars: toNum(get('H_STAR')) || null,
      folder: get('FOTO_FOLDER') ? String(get('FOTO_FOLDER')) : null,
      popis: get('POPIS') || null,
      jamky: get('JAMKY') || null,
      par: get('PAR') || null,
    });
  }
  return { places, destinace };
}

// ---------- ZÁJEZDY ----------
function readZajezdy(ws) {
  const rows = sheetRows(ws);
  const head = rows[0].map((h) => (h ? String(h).trim().toUpperCase().replace(/\s+/g, '_') : null));
  const col = (row, key) => {
    const i = head.indexOf(key);
    return i < 0 ? null : row[i];
  };
  const out = [];
  for (const r of rows.slice(1)) {
    const country = col(r, 'COUNTRY');
    const od = col(r, 'DATUM_OD');
    if (isPlaceholder(country) || !(od instanceof Date)) continue;
    const zobrazit = col(r, 'ZOBRAZIT');
    if (zobrazit && /^(ne|n|no|0)$/i.test(String(zobrazit))) continue;
    const golfy = ['G_RES_1', 'G_RES_2', 'G_RES_3', 'G_RES_4', 'G_RES_5']
      .map((k) => col(r, k)).filter((v) => !isPlaceholder(v)).map((v) => String(v).trim());
    out.push({
      id: col(r, 'ZID'),
      country: String(country),
      destinace: col(r, 'DESTINACE') ? String(col(r, 'DESTINACE')) : null,
      nazev: col(r, 'NÁZEV_ZÁJEZDU') ? String(col(r, 'NÁZEV_ZÁJEZDU')).trim() : null,
      od: toISO(od),
      do: toISO(col(r, 'DATUM_DO')),
      noci: toNum(col(r, 'POČET_NOCÍ')) || null,
      hotel: col(r, 'HOTEL') && !isTbd(col(r, 'HOTEL')) ? (/^různé$/i.test(String(col(r, 'HOTEL')).trim()) ? 'Různé hotely' : String(col(r, 'HOTEL')).trim()) : null,
      hotelTbd: isTbd(col(r, 'HOTEL')),
      hotelStars: toNum(col(r, 'H_STAR')) || null,
      strava: col(r, 'H_CATERING'),
      doprava: col(r, 'DOPRAVA'),
      lety: lines(col(r, 'D_LET_SPOJ')),
      golfPocet: toNum(col(r, 'GOLF_POCET')) || golfy.length,
      golfy,
      golfProgram: lines(col(r, 'G_PROGRAM')),
      minUcastniku: toNum(col(r, 'MIN_UCASTNIKU')) || null,
      uzaverka: toISO(col(r, 'DUE_DATE_REGISTR')),
      turnaj: col(r, 'TURNAJ_DESC') && !/^bez turnaje$/i.test(col(r, 'TURNAJ_DESC')) ? lines(col(r, 'TURNAJ_DESC')) : [],
      ceny: {
        double: toNum(col(r, 'CENA_DOUBLE')),
        singleUpg: toNum(col(r, 'CENA_SINGL_UPG')),
        letenka: toNum(col(r, 'CENA_LETENKA')),
        totDouble: toNum(col(r, 'CENA_TOT_DOUBLE')),
        totSingle: toNum(col(r, 'CENA_TOT_SINGL')),
        negolfista: toNum(col(r, 'CENA_NEGOLFISTA')),
      },
      obsahuje: lines(col(r, 'CENA_OBSAHUJE')),
      neobsahuje: lines(col(r, 'CENA_NEOBSAHUJE')),
      program: lines(col(r, 'PROGRAM_POBYTU')),
      stav: col(r, 'STAV') || null,
      letakPath: col(r, 'LETÁK') ? String(col(r, 'LETÁK')).trim() : null,
    });
  }
  return out;
}

// ---------- FOTKY ----------
const IMG_RE = /\.(jpe?g|png|webp)$/i;

// Logo poznáme podle názvu, nebo podle toho, že je z většiny bílé pozadí.
async function isLogo(file) {
  if (/logo/i.test(path.basename(file))) return true;
  const { data, info } = await sharp(file).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let white = 0;
  for (let i = 0; i < data.length; i += info.channels) if (data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235) white++;
  return white / (64 * 64) > 0.45;
}
// Fotky s „golf“ v názvu dáme dopředu (hlavní fotka hřiště má být golfová).
const golfFirst = (type) => (a, b) => {
  if (type === 'golf') {
    const ga = /golf/i.test(a) ? 0 : 1, gb = /golf/i.test(b) ? 0 : 1;
    if (ga !== gb) return ga - gb;
  }
  return a.localeCompare(b, 'cs', { numeric: true });
};
async function processPhotos(place) {
  if (!place.folder) return [];
  const sub = place.type === 'hotel' ? 'hotel' : 'golf';
  const raw = place.folder;
  const folder = raw.trim();
  if (raw !== folder) warn(`Číselník: složka „${raw}“ (${place.name}) má mezeru na začátku nebo konci.`);
  const dir = path.join(FOTO_SRC, sub, folder);
  if (!fs.existsSync(dir)) { warn(`Fotky: chybí fotky pro ${place.name} (složka _aaa/${sub}/${folder} je prázdná nebo neexistuje).`); return []; }
  // soubor logo.jpg (logo.png…) se zpracuje poslední, takže má přednost před jinými rozpoznanými logy
  const files = fs.readdirSync(dir).filter((f) => IMG_RE.test(f)).sort(golfFirst(place.type))
    .sort((a, b) => Number(/^logo\./i.test(a)) - Number(/^logo\./i.test(b)));
  if (!files.length) { warn(`Fotky: chybí fotky pro ${place.name} (složka _aaa/${sub}/${folder} je prázdná nebo neexistuje).`); return []; }
  const outDir = path.join(FOTO_OUT, sub, slugify(folder));
  fs.mkdirSync(outDir, { recursive: true });
  const result = [];
  let n = 0;
  for (const f of files) {
    const src = path.join(dir, f);
    if (await isLogo(src)) {
      const out = path.join(outDir, 'logo.webp');
      await sharp(src).trim({ threshold: 20 }).resize({ width: 360, height: 200, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toFile(out);
      place.logo = `/foto/${sub}/${slugify(folder)}/logo.webp`;
      continue;
    }
    n++;
    const base = `${String(n).padStart(2, '0')}`;
    const big = path.join(outDir, `${base}.webp`);
    const small = path.join(outDir, `${base}-s.webp`);
    const srcTime = fs.statSync(src).mtimeMs;
    if (!fs.existsSync(big) || fs.statSync(big).mtimeMs < srcTime) {
      const img = sharp(src).rotate();
      await img.clone().resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 78 }).toFile(big);
      await img.clone().resize({ width: 720, withoutEnlargement: true }).webp({ quality: 72 }).toFile(small);
    }
    const meta = await sharp(big).metadata();
    const id = crypto.createHash('md5').update(fs.readFileSync(src)).digest('hex').slice(0, 12);
    result.push({
      id,
      src: `/foto/${sub}/${slugify(folder)}/${base}.webp`,
      thumb: `/foto/${sub}/${slugify(folder)}/${base}-s.webp`,
      w: meta.width, h: meta.height,
    });
  }
  return result;
}

async function makeLogo() {
  const src = path.join(FOTO_SRC, 'ET_logo_color.jpg');
  if (!fs.existsSync(src)) return;
  const out = path.join(ROOT, 'public', 'logo.png');
  // logo je kruh na bílém pozadí: ořízneme bílý okraj a pak kruhovou maskou
  const trimmed = await sharp(src).flatten({ background: '#fff' }).trim({ threshold: 30 }).toBuffer();
  const meta = await sharp(trimmed).metadata();
  const size = Math.max(meta.width, meta.height);
  const square = await sharp(trimmed).resize(size, size, { fit: 'contain', background: '#fff' }).png().toBuffer();
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
  const maskPng = await sharp(mask).resize(size, size).png().toBuffer();
  const round = await sharp(square).ensureAlpha().composite([{ input: maskPng, blend: 'dest-in' }]).png().toBuffer();
  await sharp(round).resize(320).png().toFile(out);
  await sharp(out).resize(64).png().toFile(path.join(ROOT, 'public', 'favicon.png'));
  // ikony mobilní aplikace (PWA): kruhové logo na bílém čtverci
  const icons = path.join(ROOT, 'public', 'icons');
  fs.mkdirSync(icons, { recursive: true });
  const big = await sharp(round).resize(1024).png().toBuffer();
  const iconOn = async (size, scale, file) => {
    const inner = Math.round(size * scale);
    const logo = await sharp(big).resize(inner).png().toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: '#ffffff' } })
      .composite([{ input: logo, gravity: 'center' }]).png().toFile(path.join(icons, file));
  };
  await iconOn(192, 0.96, 'icon-192.png');
  await iconOn(512, 0.96, 'icon-512.png');
  await iconOn(512, 0.78, 'icon-maskable-512.png');
  await iconOn(180, 0.92, 'apple-touch-icon.png');
}

// ---------- VLAJKY ----------
const FLAG_CODES = {
  'turecko': 'tr', 'italie': 'it', 'thajsko': 'th', 'spanelsko': 'es', 'portugalsko': 'pt', 'maroko': 'ma', 'egypt': 'eg',
  'recko': 'gr', 'kypr': 'cy', 'rakousko': 'at', 'nemecko': 'de', 'polsko': 'pl', 'cesko': 'cz', 'ceska-republika': 'cz',
  'slovensko': 'sk', 'bulharsko': 'bg', 'chorvatsko': 'hr', 'francie': 'fr', 'skotsko': 'gb-sct', 'anglie': 'gb-eng',
  'irsko': 'ie', 'velka-britanie': 'gb', 'mauricius': 'mu', 'jar': 'za', 'jihoafricka-republika': 'za',
  'dominikanska-republika': 'do', 'mexiko': 'mx', 'usa': 'us', 'spojene-arabske-emiraty': 'ae', 'sae': 'ae',
  'vietnam': 'vn', 'indonesie': 'id', 'bali': 'id', 'malajsie': 'my', 'kapverdy': 'cv', 'slovinsko': 'si', 'madarsko': 'hu',
  'tunisko': 'tn', 'katar': 'qa', 'omán': 'om', 'oman': 'om', 'japonsko': 'jp', 'kanarske-ostrovy': 'es', 'mallorca': 'es',
};
const FLAG_SRC = path.join(ROOT, 'node_modules', 'flag-icons', 'flags', '4x3');
const FLAG_OUT = path.join(ROOT, 'public', 'flags');
function flagOf(country) {
  if (!country) return null;
  const code = FLAG_CODES[slugify(country)];
  if (!code) { warn(`Vlajka: neznám kód země „${country}“ (doplň do FLAG_CODES ve scripts/build-data.mjs).`); return null; }
  const src = path.join(FLAG_SRC, `${code}.svg`);
  if (!fs.existsSync(src)) return null;
  fs.mkdirSync(FLAG_OUT, { recursive: true });
  fs.copyFileSync(src, path.join(FLAG_OUT, `${code}.svg`));
  return `/flags/${code}.svg`;
}

// ---------- MAIN ----------
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(XLSX);
const { places, destinace } = readCiselnik(wb.getWorksheet('CISELNIK'));
const zajezdyAll = readZajezdy(wb.getWorksheet('ZAJEZD'));

// popisy z data/popisy.md (nadpis „## Název“ = PLACE v číselníku)
const popisy = new Map();
const popisyFile = path.join(DATA, 'popisy.md');
if (fs.existsSync(popisyFile)) {
  let cur = null;
  for (const line of fs.readFileSync(popisyFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) { cur = m[1].toLowerCase(); popisy.set(cur, []); continue; }
    if (cur) popisy.get(cur).push(line);
  }
}
const mistaFile = path.join(DATA, 'mista.json');
const mista = fs.existsSync(mistaFile) ? JSON.parse(fs.readFileSync(mistaFile, 'utf8')) : {};
const byName = new Map();
for (const p of places) {
  const key = `${p.type}:${p.name.toLowerCase()}`;
  p.slug = slugify(p.name);
  if (!p.popis && popisy.has(p.name.toLowerCase())) p.popis = popisy.get(p.name.toLowerCase()).join('\n').trim();
  if (!p.popis) warn(`Popis: chybí popis pro ${p.name} (doplň do data/popisy.md nebo sloupce POPIS).`);
  p.photos = await processPhotos(p);
  p.flag = flagOf(p.country);
  const m = mista[p.name];
  if (m) { p.lat = m.lat; p.lon = m.lon; p.mapQ = m.q; }
  else warn(`Místo: chybí souřadnice pro ${p.name} (doplň do data/mista.json kvůli počasí a mapě).`);
  byName.set(key, p);
}
await makeLogo();
// fotka kontaktní osoby
{
  const src = path.join(FOTO_SRC, 'RSA_500X500.jpg');
  const out = path.join(ROOT, 'public', 'foto', 'kontakt-osoba.webp');
  if (fs.existsSync(src)) { fs.mkdirSync(path.dirname(out), { recursive: true }); await sharp(src).resize(400, 400, { fit: 'cover' }).webp({ quality: 82 }).toFile(out); }
  else warn('Kontakt: chybí fotka kontaktní osoby _aaa/RSA_500X500.jpg.');
}

// ET_TODAY=2027-05-01 npm run build  -> umožní vyzkoušet archiv k jinému datu
const today = process.env.ET_TODAY || new Date().toISOString().slice(0, 10);
const zajezdy = [];
for (const z of zajezdyAll) {
  const label = `Zájezd ${z.id} (${z.country}, ${z.od})`;
  // zájezd s letákem: detaily jsou jen v letáku (obrázek), hotel a hřiště se neřeší
  z.letak = null;
  if (z.letakPath) {
    const rel = z.letakPath.replace(/\\/g, '/').replace(/^\.?\//, '');
    const src = path.join(DATA, rel);
    if (!fs.existsSync(src)) warn(`${label}: leták ${z.letakPath} neexistuje.`);
    else {
      const name = slugify(`${z.country}-${z.destinace || ''}-${z.od}`);
      const outDir = path.join(FOTO_OUT, 'letak');
      fs.mkdirSync(outDir, { recursive: true });
      await sharp(src).rotate().resize({ width: 1700, withoutEnlargement: true }).webp({ quality: 85 }).toFile(path.join(outDir, `${name}.webp`));
      await sharp(src).rotate().resize({ width: 720 }).webp({ quality: 75 }).toFile(path.join(outDir, `${name}-s.webp`));
      fs.copyFileSync(src, path.join(outDir, `${name}${path.extname(src).toLowerCase()}`));
      const meta = await sharp(path.join(outDir, `${name}.webp`)).metadata();
      z.letak = { id: 'letak-' + name, src: `/foto/letak/${name}.webp`, thumb: `/foto/letak/${name}-s.webp`, file: `/foto/letak/${name}${path.extname(src).toLowerCase()}`, w: meta.width, h: meta.height };
    }
  }
  // proběhlé zájezdy zůstávají na webu v archivu
  z.probehly = !!((z.do || z.od) < today);
  z.status = z.probehly ? 'proběhlý' : 'budoucí';
  z.slug = `${slugify(z.country)}-${slugify(z.destinace || '')}-${z.od.slice(0, 7)}`;
  const hotel = z.hotel ? byName.get(`hotel:${z.hotel.toLowerCase()}`) : null;
  if (z.hotel && !hotel && !z.letakPath) warn(`${label}: hotel „${z.hotel}“ není v číselníku.`);
  z.hotelSlug = hotel?.slug || null;
  if (!z.hotelStars && hotel?.stars) z.hotelStars = hotel.stars;
  z.golfSlugs = [];
  for (const g of z.golfy) {
    const gp = byName.get(`golf:${g.toLowerCase()}`);
    if (!gp && !z.letakPath) warn(`${label}: hřiště „${g}“ není v číselníku.`);
    else if (!z.golfSlugs.includes(gp.slug)) z.golfSlugs.push(gp.slug);
  }
  if (z.od && z.do && z.noci) {
    const n = Math.round((new Date(z.do) - new Date(z.od)) / 864e5);
    if (n !== z.noci) warn(`${label}: počet nocí ${z.noci} nesedí s termínem (${n}).`);
  }
  // „Turnaj na N kol“ musí sedět s počtem kol golfu (GOLF_POCET)
  if (z.golfPocet && z.turnaj.length) {
    z.turnaj = z.turnaj.map((t) => t.replace(/turnaj na (\d+) (kol|kola|kolo)\b/i, (m, n) => {
      if (Number(n) === z.golfPocet) return m;
      warn(`${label}: text turnaje říká ${n} kol, GOLF_POCET je ${z.golfPocet}. Na webu opraveno, oprav i v Excelu.`);
      const k = z.golfPocet === 1 ? 'kolo' : z.golfPocet < 5 ? 'kola' : 'kol';
      return `${m[0] === 'T' ? 'T' : 't'}urnaj na ${z.golfPocet} ${k}`;
    }));
  }
  z.uzaverkaProsla = !!(z.uzaverka && z.uzaverka < today);
  if (z.uzaverkaProsla && !z.probehly) warn(`${label}: uzávěrka přihlášek ${z.uzaverka} už proběhla.`);
  const c = z.ceny;
  if (c.double && c.letenka && c.totDouble && c.double + c.letenka !== c.totDouble) warn(`${label}: CENA_TOT_DOUBLE nesedí se součtem.`);
  zajezdy.push(z);
}
zajezdy.sort((a, b) => a.od.localeCompare(b.od));
// dva zájezdy do stejné destinace ve stejném měsíci -> slug s celým datem odjezdu
const slugCount = {};
for (const z of zajezdy) slugCount[z.slug] = (slugCount[z.slug] || 0) + 1;
for (const z of zajezdy) if (slugCount[z.slug] > 1) z.slug += '-' + z.od.slice(8, 10);

// země
const countries = [...new Set(zajezdy.map((z) => z.country))].map((name) => ({ name, slug: slugify(name), flag: flagOf(name) }));
for (const z of zajezdy) z.flag = flagOf(z.country);

// destinace: ilustrační obrázek _aaa/destinace/<slug>.* a popis + statistiky z data/destinace.md
{
  const texts = new Map();
  const f = path.join(DATA, 'destinace.md');
  if (fs.existsSync(f)) {
    let cur = null;
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^##\s+(.+?)\s*$/);
      if (m) { cur = { para: [], stats: [] }; texts.set(slugify(m[1]), cur); continue; }
      if (!cur) continue;
      const st = line.match(/^-\s+([^:]+):\s*(.+)$/);
      if (st) cur.stats.push({ k: st[1].trim(), v: st[2].trim() });
      else if (line.trim()) { if (cur.lastBlank || !cur.para.length) cur.para.push(line.trim()); else cur.para[cur.para.length - 1] += ' ' + line.trim(); cur.lastBlank = false; }
      else cur.lastBlank = true;
    }
  }
  const dir = path.join(FOTO_SRC, 'destinace');
  const out = path.join(FOTO_OUT, 'destinace');
  for (const c of countries) {
    const t = texts.get(c.slug);
    c.popis = t?.para || [];
    c.stats = t?.stats || [];
    if (!t) warn(`Destinace: chybí popis pro ${c.name} (doplň do data/destinace.md).`);
    const file = fs.existsSync(dir) ? fs.readdirSync(dir).find((x) => IMG_RE.test(x) && slugify(path.parse(x).name) === c.slug) : null;
    c.cover = null;
    c.banner = null;
    if (!file) { warn(`Destinace: chybí obrázek _aaa/destinace/${c.slug}.jpg`); continue; }
    fs.mkdirSync(out, { recursive: true });
    await sharp(path.join(dir, file)).resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(out, `${c.slug}.webp`));
    await sharp(path.join(dir, file)).resize({ width: 720 }).webp({ quality: 74 }).toFile(path.join(out, `${c.slug}-s.webp`));
    c.cover = { id: 'dest-' + c.slug, src: `/foto/destinace/${c.slug}.webp`, thumb: `/foto/destinace/${c.slug}-s.webp`, w: 1800, h: 1200 };
    // obrázek na šířku pro detail destinace: _aaa/destinace/slider/<slug>.*
    const sdir = path.join(dir, 'slider');
    const sfile = fs.existsSync(sdir) ? fs.readdirSync(sdir).find((x) => IMG_RE.test(x) && slugify(path.parse(x).name) === c.slug) : null;
    if (sfile) {
      const o = path.join(out, `${c.slug}-banner.webp`);
      await sharp(path.join(sdir, sfile)).resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 80 }).toFile(o);
      const m = await sharp(o).metadata();
      c.banner = { src: `/foto/destinace/${c.slug}-banner.webp`, w: m.width, h: m.height };
    }
  }
}
for (const p of places) if (!p.flag) p.flag = flagOf(p.country);

// slider na úvodní stránce: _aaa/slider/*.jpg (abecedně); když chybí, použijí se hlavní fotky hřišť
const slider = [];
{
  const dir = path.join(FOTO_SRC, 'slider');
  const out = path.join(FOTO_OUT, 'slider');
  if (fs.existsSync(dir)) {
    fs.mkdirSync(out, { recursive: true });
    const files = fs.readdirSync(dir).filter((f) => IMG_RE.test(f)).sort();
    for (const [i, f] of files.entries()) {
      const base = String(i + 1).padStart(2, '0');
      await sharp(path.join(dir, f)).resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(out, `${base}.webp`));
      await sharp(path.join(dir, f)).resize({ width: 900 }).webp({ quality: 72 }).toFile(path.join(out, `${base}-s.webp`));
      slider.push({ src: `/foto/slider/${base}.webp`, thumb: `/foto/slider/${base}-s.webp` });
    }
  }
}
if (!slider.length) {
  // jedna hlavní fotka hřiště z každé destinace, kam se jede, a pak další do počtu 4
  const used = new Set();
  const golfOf = (z) => z.golfSlugs.map((s) => places.find((p) => p.type === 'golf' && p.slug === s)).filter((p) => p?.photos.length);
  for (const z of zajezdy) { const g = golfOf(z).find((p) => !used.has(p.slug)); if (g && slider.length < 4) { used.add(g.slug); slider.push(g.photos[0]); } }
}

// blog: fotky článků v _aaa/blog/<RRRR.MM.DD>_<název>/ -> src/data/blog-media.json (slider a karta článku)
{
  const dir = path.join(FOTO_SRC, 'blog');
  const media = {};
  if (fs.existsSync(dir)) {
    for (const folder of fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isDirectory())) {
      const files = fs.readdirSync(path.join(dir, folder)).filter((f) => IMG_RE.test(f)).sort((a, b) => a.localeCompare(b, 'cs', { numeric: true }));
      const out = path.join(FOTO_OUT, 'blog', slugify(folder));
      fs.mkdirSync(out, { recursive: true });
      const slides = [];
      for (const [i, f] of files.entries()) {
        const base = String(i + 1).padStart(2, '0');
        await sharp(path.join(dir, folder, f)).rotate().resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(out, `${base}.webp`));
        await sharp(path.join(dir, folder, f)).rotate().resize({ width: 720 }).webp({ quality: 74 }).toFile(path.join(out, `${base}-s.webp`));
        slides.push({ src: `/foto/blog/${slugify(folder)}/${base}.webp`, thumb: `/foto/blog/${slugify(folder)}/${base}-s.webp` });
      }
      const dm = folder.match(/^(\d{4})[.\-_](\d{2})[.\-_](\d{2})/);
      media[folder] = { date: dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : null, slides };
    }
  }
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(OUT_JSON), 'blog-media.json'), JSON.stringify(media, null, 2));
}

const site = { today, slider, generated: new Date().toISOString(), zajezdy, places, destinace, countries, warnings };
fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
fs.writeFileSync(OUT_JSON, JSON.stringify(site, null, 2));

console.log(`Excel načten: ${zajezdy.length} zájezdů, ${places.filter((p) => p.type === 'hotel').length} hotelů, ${places.filter((p) => p.type === 'golf').length} hřišť.`);
if (warnings.length) {
  console.log(`\nUpozornění (${warnings.length}):`);
  for (const w of warnings) console.log('  - ' + w);
}
