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
