# SESSION_STATE.md — Virtuálna Galéria, 3-Izbová 3D Expozícia, WebAR 1:1 & Admin CMS

## 1. Prehľad platformy a viacprofilová architektúra
Táto platforma slúži ako univerzálny výstavný priestor pre **fyzickú maľbu na plátne** aj **autorskú výtvarnú fotografiu** (adjustovanú ako fotoobraz na plátne alebo tlač v muzeálnej pasparte s rámom).

### Nakonfigurované profily (`src/data/profiles.ts`)
1. **`Plátenko Akryl`** (`id: "platenko-akryl"`, predvolený profil)
   - **Autor:** Mário Olexičák (`@platenko.akryl`)
   - **Instagram URL:** `https://www.instagram.com/platenko.akryl?obrf=bXBqMXFpdWI4d2lv`
   - **Predvolená adjustácia:** `"canvas"` (napnuté plátno s maľovanými bočnými hranami, hĺbka `4 cm`)
   - **Kolekcia (8 diel):** Autentické série autora inšpirované kvantovou fyzikou, kozmológiou a rovnováhou protikladov (*Chromodynamics: Red*, *Chromodynamics: Blue*, *Chromodynamics: Green*, *Electromagic: North*, *Electromagic: South*, *Súlad (Rovnováha protikladov)*, *Horizont udalostí*, *Kvantová fluktuácia I*).
2. **`majot - photography`** (`id: "majot-photography"`)
   - **Podtitul:** *Autorská fotografia — plátno a pasparta*
   - **Predvolená adjustácia:** `"passepartout"` (muzeálna pasparta `#FAF9F6` / `#F2EFE9` / `#1C1C1E` + rám `black-alu` / `oak` / `white-wood`) a `"canvas"` (veľkoformátový fotoobraz na plátne).
   - **Kolekcia (6 fotografií):** *Tatranské inverzie I*, *Geometria betónu a poludnia*, *Čadičový monolit (180 sekúnd)*, *Chiaroscuro duny*, *Vertikály v novembrovej hmle*, *Nokturno nad hladinou (Zenit)*.

---

## 2. Instagram Seed & Lokálna Cache + Procedurálny Fallback
- Lokálne uložené statické podklady v `/public/artworks/` (vrátane avataru `@platenko.akryl` a SVG podkladov v `/public/artworks/hires/` a `/public/artworks/web/`) sa generujú príkazom:
  ```bash
  node scripts/seed-assets.mjs
  ```
- Súbor `src/utils/proceduralFallbackArt.ts` zabezpečuje viacvrstvový HTML5 Canvas generátor pre akrylový pouring, airbrush, kvarkové siločiary aj autorskú fotografiu, takže v prípade akéhokoľvek zablokovania externého URL (CORS / rate-limit) nevznikne žiadny nefunkčný obrázok.

---

## 3. Smerovanie (Routing & Deep Linking)
- `/` — Minimalistický 2D katalóg v štýle „White Cube“ (`?profil=platenko-akryl` alebo `?profil=majot-photography`)
- `/?profil={id}&dielo={artworkId}` — Priame otvorenie modálneho okna s detailom diela, bočným nasvietením (Raking Light) a simulátorom v interiéri
- `/?view=3d` (alebo `/3d`) — Interaktívna 3-izbová 3D architektonická galéria (`Sála 1`, `Sála 2`, `Sála 3`) s 2D SVG minimapou
- `/?profil={id}&dielo={artworkId}&ar=1` — Priame spustenie mobilného WebAR zavesenia na stenu v mierke 1:1
- `/admin` (alebo `/?view=admin`) — Administrácia (CMS) pre fotenie diel mobilom, 4-bodové vyrovnanie perspektívy a správu rozmerov

---

## 4. Administrácia (`/admin`) a Statický Export (Cloudflare Pages)
- **Predvolený PIN kód:** `1234` (možné zmeniť cez environment premennú `VITE_ADMIN_PIN`).
- **4-bodové vyrovnanie perspektívy (`src/utils/perspectiveHomography.ts`):** Pri odfotení diela kamerou alebo nahratí súboru sa automaticky otvorí interaktívny nástroj so 4 rohovými bodmi, lupou a jemnou rotáciou (`-15°` až `+15°`), ktorý vykoná projektívnu homografiu do presného pomeru strán (`Šírka × Výška cm`) a uloží plné rozlíšenie (`hiresImage`) aj optimalizovanú `1280px` 3D textúru (`webTextureImage`) do `IndexedDB`.
- **Statický export:** V hornej lište `/admin` kliknite na **„Exportovať JSON“** (`gallery-data.json`) pre zálohu alebo **„Exportovať artworks.ts“** pre nahradenie súboru `src/data/artworks.ts` pred nasadením na statický hosting.

---

## 5. Aktuálny stav & posledné úpravy (Mobile 3D, Detail obrazu, Nastavenia)
- **Lokálne spustenie na inom PC:**
  ```bash
  npm install
  npm run dev      # vývojový server (port 5175)
  npm run build    # produkčný build do ./dist
  npm run preview  # náhľad produkčného buildu
  ```
- **3D Galéria (Mobil & Desktop — `src/components/gallery3d/ThreeGalleryRoom.tsx`):**
  - Automatické zrolovanie horného menu do hamburger ikony na mobile (`< 768px`), vždy viditeľné v `z-30` s `safe-area` odsadením.
  - Automatický pokus o spustenie v režime Fullscreen na mobile (pri vstupe aj pri prvom dotyku plátna).
  - 4-smerový mobilný ovládač pohybu (dopredu, dozadu, doľava, doprava) ukotvený vpravo dole nad spodnou lištou s plnou kolíziou stien a priechodov medzi sálami (nie je možné prechádzať cez steny ani za ne).
  - Zjednotené spodné menu: integrovaná ikona Fullscreen a na mobile aj prepínač Gyro + pri zaostrení na obraz sa spodná lišta roztiahne smerom nahor a zobrazí kontextovú ponuku (`Detail`, `AR`, `Zdieľať`, `Instagram`) ako horný riadok bez samostatného popupu.
  - Režim **Prehliadka (`Tour`)**: po spustení automaticky zbalí všetky menu, skryje šípky aj spodné detaily obrazu, vypne gyroskop, začne vždy od najbližšieho obrazu a zobrazuje len tlačidlo **„Ukončiť prehliadku“**.
  - Mobilný tap na obraz: 1. ťuknutie vysvieti obraz a zobrazí nad ním na stene 3D nápis s odpočtom **„Presun k obrazu o 3... 2... 1...“** (zrušiteľný kliknutím mimo; 2. ťuknutie na ten istý obraz presun urýchli okamžite).
  - Nastavenia (`gallery_3d_settings_v1` v `localStorage`): predvolený čas pri obraze počas prehliadky zmenený na **4 sekundy**, pridaný posuvník **Veľkosť popiskov pod obrazom** (`50%–160%`).
- **Detail obrazu (`src/components/catalog/ArtworkDetailModal.tsx`):**
  - Väčší popis diela, akčné tlačidlá zlúčené kompaktne v pravom hornom rohu pre lepšiu čitateľnosť na výšku na mobile.
  - Pri otvorení detailu z 3D galérie sa namiesto `X` zobrazuje tlačidlo **„Späť do 3D“**.
