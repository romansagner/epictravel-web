# EpicTravel.cz

Statický web golfových zájezdů. Data se berou z `data/ET_manager.xlsx`, fotky z `data/_aaa`.

## Jak přidat nebo upravit zájezd

1. Uprav `data/ET_manager.xlsx` (list **ZAJEZD** = jeden řádek na zájezd, list **CISELNIK** = hotely a hřiště).
2. Fotky dej do `data/_aaa/golf/<FOTO_FOLDER>` nebo `data/_aaa/hotel/<FOTO_FOLDER>` (název složky musí odpovídat sloupci FOTO_FOLDER v číselníku). Pořadí fotek je podle názvu souboru, první fotka je hlavní (u hřišť mají přednost soubory s „golf“ v názvu). Soubor `logo.jpg` (nebo .png) ve složce se použije jako logo hotelu či resortu a do galerie se nedává.
3. Ulož změny do repozitáře. Web se sám sestaví a nasadí.

Při sestavení se vypíšou upozornění (chybějící fotky, hotel/hřiště není v číselníku, prošlá uzávěrka, nesedí počet nocí).

### Volitelné sloupce, které web umí použít
- ZAJEZD: `ZOBRAZIT` (ne = zájezd se skryje), `STAV` (např. „Poslední místa“, „Obsazeno“)
- CISELNIK (vpravo od TYP): `POPIS`, `JAMKY`, `PAR`

Proběhlé zájezdy (DATUM_DO v minulosti) se automaticky přesunou do sekce Archiv na stránce Zájezdy, seřazené podle roku. Jejich detail zůstává dostupný. Pro vyzkoušení k jinému datu: `ET_TODAY=2027-05-01 npm run build`.

## Vývoj

```
npm install
npm run dev     # náhled na http://localhost:4321
npm run build   # výsledný web ve složce dist/
```

Hosting: Cloudflare Workers (statické soubory, `wrangler.jsonc`). Build command `npm run build`, deploy command `npx wrangler deploy`.

## Úvodní slider, vlajky, počasí a mapy

- **Slider na úvodní stránce:** obrázky dej do `_aaa/slider/` (JPG/PNG, ideálně na šířku 2:1, aspoň 2000 px). Řadí se podle názvu souboru. Když je složka prázdná, slider použije hlavní fotky hřišť.
- **Vlajky** se berou automaticky podle názvu země (balíček flag-icons). Novou zemi doplň do `FLAG_CODES` ve `scripts/build-data.mjs`.
- **Počasí a Google mapa** u hřišť a hotelů: souřadnice a hledaný název jsou v `data/mista.json` (klíč = PLACE z číselníku). Počasí se načítá živě z Open-Meteo.
- **Název zájezdu** = DESTINACE – NÁZEV ZÁJEZDU (sloupec v listu ZAJEZD).
- **Program pobytu** na detailu zájezdu spojuje G_PROGRAM a PROGRAM POBYTU.
- **Destinace:** obrázek na kartě je `_aaa/destinace/<země bez diakritiky>.png|jpg`, obrázek na šířku na detailu `_aaa/destinace/slider/<země>.png|jpg`, popis a statistiky země jsou v `data/destinace.md`.

## Blog

- Články jsou v `src/content/blog/<adresa-clanku>.md` (Markdown s hlavičkou: title, date, perex, cover, author, tags, draft). Obrázky v `public/blog/`.
- Správa v prohlížeči: **https://epictravel.cz/admin/** (Sveltia CMS, přihlášení GitHub tokenem s právem zápisu do repa). Uložení článku = commit do GitHubu = za pár minut je na webu.
- Obrázek vpravo/vlevo: do popisku obrázku přidej `|vpravo`, `|vlevo` nebo `|sirka`, např. `![Hřiště Arzaga|vpravo](/blog/arzaga.jpg)`.
- Galerie: několik obrázků těsně pod sebou (bez prázdného řádku).
- Položka Blog se v menu ukáže, až bude zveřejněný aspoň jeden článek.

## Vložení zájezdu na jiný web

- Tlačítko **Vložit na web** na detailu zájezdu zkopíruje HTML kód (`<iframe>` + `embed.js`). Na cizím webu se zobrazí obsah zájezdu ze stránky `/vlozit/<adresa-zajezdu>/`, vždy s aktuálními daty.
- `public/embed.js` přizpůsobí výšku rámečku obsahu. Když cizí web skripty nepovolí, rámeček má pevnou výšku a posuvník.
- Kód odkazuje na adresu zájezdu (země, destinace, měsíc). Když se v Excelu změní, vložený kód je třeba zkopírovat znovu.
