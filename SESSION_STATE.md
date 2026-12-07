# SESSION_STATE.md — Virtuálna Galéria Silvie Švecovej (2D Katalóg, 3D Expozícia, WebAR 1:1 & Admin CMS)

## 1. Prehľad platformy (Jedno-autorská galéria)
Táto platforma slúži ako virtuálny výstavný priestor pre tvorbu slovenskej výtvarníčky **Silvie Švecovej** (`id: "silvia-svecova"`), spájajúcej symetrické botanické a krajinné fotokoláže, lineárnu kresbu na papieri, akrylovú maľbu na plátne a experimentálnu tvorbu (2019–2024).

### Nakonfigurovaný profil (`src/data/profiles.ts`)
- **Silvia Švecová** (`id: "silvia-svecova"`)
  - **Podtitul:** *Fotokoláž, Kresba & Experimentálna Tvorba*
  - **Výstava:** *Zrkadlenia prírody, svetla a rytmu*
  - **Portfólio:** [behance.net/silviasvec1345](https://www.behance.net/silviasvec1345) • [siskart.eu](https://siskart.eu)
  - **Kolekcia (113 diel):** Načítaná z `public/artworks/hires/` s optimalizovanými textúrami v `public/artworks/web/` (vygenerované skriptom `python scripts/build_silvia_gallery.py`).

---

## 2. Rozšírená 3-izbová 3D expozícia (`src/utils/galleryLayout.ts`, `src/components/gallery3d/ThreeGalleryRoom.tsx`)
- **Sála 1 — Vstupná sála (20,0 × 9,0 m):** Botanické fotokoláže a prírodné zrkadlenia (kapacita až 40 diel)
- **Sála 2 — Komorná sála (16,0 × 8,0 m):** Kresby na papieri, akryl na plátne a experimentálne štúdie (kapacita až 38 diel)
- **Sála 3 — Svetelná galéria (18,0 × 7,5 m):** Voda, svetlo, rieka Sekčov a cykly *Salt Stream* pod stropným svetlíkom (kapacita až 40 diel)

---

## 3. Smerovanie (Routing & Deep Linking)
- `/` — Minimalistický 2D katalóg v štýle „White Cube“ (predvolené zobrazenie jedného profilu)
- `/?profil=silvia-svecova&dielo={artworkId}` — Detail diela, bočné nasvietenie (Raking Light) a simulátor v interiéri
- `/?view=3d` (alebo `/3d`) — Interaktívna 3-izbová 3D architektonická galéria s 2D SVG minimapou a automatickou prehliadkou
- `/?profil=silvia-svecova&dielo={artworkId}&ar=1` — Mobilné WebAR zavesenie na stenu v mierke 1:1
- `/admin` (alebo `/?view=admin`) — Administrácia (CMS), predvolený PIN `1234` (alebo `VITE_ADMIN_PIN`)

---

## 4. Spustenie a regenerácia dát
```bash
python scripts/build_silvia_gallery.py   # Vygeneruje web textúry, og-gallery.jpg a src/data/artworks.ts
npm install
npm run dev      # vývojový server
npm run build    # produkčný build do ./dist
```
