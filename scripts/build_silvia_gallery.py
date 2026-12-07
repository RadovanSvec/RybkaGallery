#!/usr/bin/env python3
"""
Scans public/artworks/hires/ for Silvia Švecová's curated artworks, generates
optimized 768px WebP textures in public/artworks/web/, creates a clean OpenGraph
preview image public/og-gallery.jpg, and writes src/data/artworks.ts.
"""

import json
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT_DIR = Path(__file__).resolve().parent.parent
HIRES_DIR = ROOT_DIR / "public" / "artworks" / "hires"
WEB_DIR = ROOT_DIR / "public" / "artworks" / "web"
OUT_TS = ROOT_DIR / "src" / "data" / "artworks.ts"
OG_IMAGE = ROOT_DIR / "public" / "og-gallery.jpg"

SUPPORTED_EXTS = {".webp", ".jpg", ".jpeg", ".png"}

# Curated series titles & Slovak descriptions/curatorial metadata keyed by normalized series slug
SERIES_META: dict[str, dict] = {
    "avocado-heart": {
        "title": "Avocado Heart",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Symetrická botanická fotokoláž zo série skúmajúcej organickú tvarovú harmóniu a zrkadlenie prírodných štruktúr.",
    },
    "blossoming-cherry": {
        "title": "Blossoming Cherry",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Jarná kvetinová kompozícia premieňajúca rozkvitnutú čerešňu na kaleidoskopický ornament.",
    },
    "branches-roots": {
        "title": "Branches & Roots",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Dialóg medzi korunami stromov a koreňovým systémom v symetrickej fotografickej koláži.",
    },
    "dancing-bean": {
        "title": "Dancing Bean",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Rytmická zrkadlová štúdia pohybu a drobných prírodných foriem.",
    },
    "dancing-black-holes": {
        "title": "Dancing Black Holes",
        "medium": "Autorská fotografia & digitálna animácia",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Kontrastná štúdia tmavých plôch a dynamickej rovnováhy v pohybe.",
    },
    "forest-paths": {
        "title": "Forest Paths",
        "medium": "Kresba na papieri",
        "category": "painting",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Lineárna kresba na papieri inšpirovaná rytmom lesných ciest, štruktúrou listov a geometrickým opakovaním.",
    },
    "heart-in-the-moss": {
        "title": "Heart in the Moss",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Kompozícia z lesného machu a organických detailov poskladaná do meditatívneho stredu.",
    },
    "heart-in-the-tree": {
        "title": "Heart in the Tree",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Kôra a vetvenie stromu pretvorené do symetrického symbolu srdca.",
    },
    "ice-fish": {
        "title": "Ice Fish",
        "medium": "Autorská fotografia, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Zimná fotografická štúdia kryštalických štruktúr ľadu a organických obrysov pod hladinou.",
    },
    "ice-love": {
        "title": "Ice Love",
        "medium": "Autorská fotografia, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Krehká hra svetla, mrazu a priesvitných ľadových vrstiev.",
    },
    "man-in-love-heart": {
        "title": "Man in Love",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Séria symbolických koláží o ľudskom cite, napätí a vnútornej geometrii.",
    },
    "mother-earth": {
        "title": "Mother Earth",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Zemské textúry, pôda a vegetácia v cykle zrkadlových kompozícií venovaných prírode.",
    },
    "new-beginning": {
        "title": "New Beginning",
        "medium": "Kombinovaná technika (30 × 30 cm)",
        "category": "painting",
        "mounting": "canvas",
        "room": 1,
        "desc": "Komorné dielo v kombinovanej technike pracujúce s kontrastom čiernej, bielej, stuhy a symbolického prestrihnutia.",
    },
    "party-lights": {
        "title": "Party Lights",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Svetelné stopy a nočné odlesky pretvorené do pulzujúcich kaleidoskopických obrazcov.",
    },
    "plashes-on-the-pavement": {
        "title": "Plashes on the Pavement",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Kaluže na mestskom chodníku po daždi ako zrkadlo neba a mestskej geometrie.",
    },
    "river-sekcov": {
        "title": "River Sekčov",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Fotokoláž zachytávajúca prúdenie, odrazy a premenlivú hladinu rieky Sekčov.",
    },
    "roots": {
        "title": "Roots",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Štúdia prepletených koreňov a skrytých prírodných sietí pod povrchom zeme.",
    },
    "salt-stream": {
        "title": "Salt Stream",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Kontrastné minerálne štruktúry a soľné kryštály v zrkadlovej kompozícii.",
    },
    "salt-stream-sk-1": {
        "title": "Salt Stream SK I",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Prvá časť cyklu Salt Stream SK inšpirovaného slovenskými soľnými prameňmi a minerálnou kresbou krajiny.",
    },
    "salt-stream-sk-2": {
        "title": "Salt Stream SK II",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Druhá časť cyklu Salt Stream SK rozvíjajúca motív kryštalickej symetrie vody a soli.",
    },
    "salt-stream-sk-3": {
        "title": "Salt Stream SK III",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Tretia časť cyklu Salt Stream SK skúmajúca organicko-minerálne zrkadlenia.",
    },
    "salt-stream-sk-4": {
        "title": "Salt Stream SK IV",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Štvrtá časť cyklu Salt Stream SK uzatvárajúca tematickú sériu svetlom a štruktúrou.",
    },
    "screw-heads-over-heads": {
        "title": "Screw Heads Over Heads",
        "medium": "Akryl na surovom plátne (80 × 80 cm)",
        "category": "painting",
        "mounting": "canvas",
        "room": 1,
        "desc": "Akrylová maľba na plátne pracujúca s rytmickým opakovaním, výraznou pastóznou stopou a kontrastom čiernej a bielej na prírodnom ľane.",
    },
    "shampoo-on-hob-i": {
        "title": "Shampoo on Hob I",
        "medium": "Experimentálna koláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Hravý experiment s každodennými materiálmi, penou a odrazmi na lesklom povrchu.",
    },
    "shampoo-on-hob-ii": {
        "title": "Shampoo on Hob II",
        "medium": "Experimentálna koláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Druhé pokračovanie experimentálnej mikro-štúdie tekutín, svetla a náhodných tvarov.",
    },
    "sky-roads": {
        "title": "Sky Roads",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Línie ciest a oblohy spojené do geometrickej perspektívy.",
    },
    "sky-trees": {
        "title": "Sky Trees",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Rozsiahla séria symetrických korún stromov oproti oblohe tvoriaca prírodné katedrály a mandaly.",
    },
    "spots-of-strangers": {
        "title": "Spots of Strangers",
        "medium": "Autorská fotografia, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Mestské stopy, tiene a prchavé prítomnosti neznámych okoloidúcich.",
    },
    "ssshadowsss": {
        "title": "Ssshadowsss",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Hra dlhých tieňov a grafických siluet premieňajúcich priestor na abstraktnú kresbu.",
    },
    "strange-chains": {
        "title": "Strange Chains",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Kompozícia reťazových väzieb a opakujúcich sa článkov v napätom rytme.",
    },
    "today": {
        "title": "Today",
        "medium": "Autorská fotografia, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Autentický vizuálny záznam prítomného okamihu a každodennej poetiky.",
    },
    "tree-cut-ballet": {
        "title": "Tree Cut Ballet",
        "medium": "Animovaná koláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Tanečný pohyb letokruhov a štruktúry dreva zachytený v dynamickej koláži.",
    },
    "unconventional-radiator-way": {
        "title": "Unconventional Radiator Way",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Priemyselný rytmus radiátorových rebier transformovaný do geometrickej optickej štruktúry.",
    },
    "waiting-on-the-rain": {
        "title": "Waiting on the Rain",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Atmosférická štúdia očakávania dažďa, odrazov a premeny svetla.",
    },
    "water-drops": {
        "title": "Water Drops",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Mikrosvet vodných kvapiek zachytený v čistej symetrii a svetelných odleskoch.",
    },
    "way-of-leaf": {
        "title": "Way of Leaf",
        "medium": "Kombinovaná technika na papieri (A4)",
        "category": "painting",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Komorná práca na papieri sledujúca krehkú líniu a žilnatinu listu.",
    },
    "window-grid": {
        "title": "Window Grid",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 1,
        "desc": "Architektonická mriežka okien a odrazov pretvorená do rytmického rastra.",
    },
    "wonder-i": {
        "title": "Wonder I",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 0,
        "desc": "Zrkadlová zimná kompozícia z konárov a oblohy evokujúca symetriu prírodného zázraku.",
    },
    "wonder-ii": {
        "title": "Wonder II",
        "medium": "Digitálna fotokoláž, archívna tlač",
        "category": "photography",
        "mounting": "passepartout",
        "room": 2,
        "desc": "Druhý cyklus série Wonder rozvíjajúci kontrast svetla, vetiev a hĺbky priestoru.",
    },
}


def parse_filename(filename: str) -> tuple[str, int, str]:
    """
    Extracts (series_slug, year, variant_index) from filenames like:
    behance-silvia-svecova-avocado-heart-photo-collage-2021-silvia-svecova-01.webp
    """
    m = re.match(
        r"^behance-silvia-svecova-(.+?)-silvia-svecova-(\d+)\.[^.]+$",
        filename,
        re.IGNORECASE,
    )
    if not m:
        return Path(filename).stem, 2022, "01"

    body = m.group(1)
    idx_str = m.group(2)

    ym = re.search(r"(201\d|202\d)", body)
    year = int(ym.group(1)) if ym else 2021
    # Handle truncated '20' in 'tree-cut-ballet-short-animation-gif-and-collage-20'
    if body.endswith("-20"):
        year = 2020

    # Match longest series slug prefix
    best_slug = None
    for slug in sorted(SERIES_META.keys(), key=len, reverse=True):
        if body == slug or body.startswith(slug + "-"):
            best_slug = slug
            break

    if not best_slug:
        best_slug = re.sub(r"-(photo|collage|gif|drawing|acrylic|combined|short|animation).*$", "", body)

    return best_slug, year, idx_str


def compute_gallery_dimensions(w_px: int, h_px: int, series_slug: str) -> tuple[int, int, int]:
    """
    Computes exhibition dimensions in cm preserving exact pixel aspect ratio w_px / h_px
    so 2D frames and 3D planes never crop or stretch.
    """
    aspect = w_px / max(1, h_px)

    if series_slug == "new-beginning":
        base_h = 46 if abs(aspect - 1.0) < 0.05 else 54
    elif series_slug == "way-of-leaf":
        base_h = 42
    elif series_slug == "screw-heads-over-heads":
        base_h = 76
    elif abs(aspect - 1.0) < 0.04:
        base_h = 60
    elif aspect < 1.0:
        base_h = 70
    else:
        base_h = 56

    height_cm = base_h
    width_cm = max(24, round(height_cm * aspect))
    if abs(aspect - 1.0) < 0.02:
        width_cm = height_cm

    depth_cm = 4 if SERIES_META.get(series_slug, {}).get("mounting") == "canvas" else 3
    return width_cm, height_cm, depth_cm


def generate_og_preview(selected_paths: list[Path], out_path: Path) -> None:
    """Creates a crisp 1024x518 gallery preview card from 3 signature Silvia Švecová works."""
    W, H = 1024, 518
    canvas = Image.new("RGB", (W, H), (244, 242, 236))
    draw = ImageDraw.Draw(canvas)
    # Subtle wall baseboard & header band
    draw.rectangle([(0, H - 36), (W, H)], fill=(35, 33, 31))

    slots = [
        (72, 76, 260, 325),
        (382, 56, 260, 325),
        (692, 76, 260, 325),
    ]
    for path, (sx, sy, sw, sh) in zip(selected_paths, slots):
        # Shadow
        draw.rectangle([(sx + 8, sy + 10), (sx + sw + 8, sy + sh + 10)], fill=(212, 208, 200))
        # Black aluminum outer frame + museum white mat
        draw.rectangle([(sx - 6, sy - 6), (sx + sw + 6, sy + sh + 6)], fill=(24, 24, 27))
        draw.rectangle([(sx, sy), (sx + sw, sy + sh)], fill=(250, 249, 246))
        with Image.open(path) as raw:
            img = ImageOps.exif_transpose(raw).convert("RGB")
            inner_w, inner_h = sw - 36, sh - 36
            fitted = ImageOps.fit(img, (inner_w, inner_h), Image.Resampling.LANCZOS)
            canvas.paste(fitted, (sx + 18, sy + 18))

    canvas.save(out_path, "JPEG", quality=90, optimize=True)


def main():
    WEB_DIR.mkdir(parents=True, exist_ok=True)

    files = sorted(
        [p for p in HIRES_DIR.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS],
        key=lambda p: p.name.lower(),
    )
    if not files:
        raise SystemExit(f"No artwork files found in {HIRES_DIR}")

    # Group files by series slug to number multi-part series cleanly (e.g. "Wonder I (1/8)")
    grouped: dict[str, list[Path]] = {}
    parsed_cache: dict[str, tuple[str, int, str]] = {}
    for f in files:
        slug, year, idx_str = parse_filename(f.name)
        parsed_cache[f.name] = (slug, year, idx_str)
        grouped.setdefault(slug, []).append(f)

    # Sort artworks cleanly by year desc, then series title, then variant index
    artworks_raw = []
    for f in files:
        slug, year, idx_str = parsed_cache[f.name]
        meta = SERIES_META.get(
            slug,
            {
                "title": slug.replace("-", " ").title(),
                "medium": "Digitálna fotokoláž, archívna tlač",
                "category": "photography",
                "mounting": "passepartout",
                "room": 0,
                "desc": "Autorské dielo z portfólia Silvie Švecovej.",
            },
        )
        group_list = grouped[slug]
        part_num = group_list.index(f) + 1
        total_parts = len(group_list)
        title = meta["title"] if total_parts == 1 else f"{meta['title']} #{part_num}"

        # Generate optimized 768px web texture WebP
        web_out = WEB_DIR / f"{f.stem}.webp"
        with Image.open(f) as raw_img:
            img = ImageOps.exif_transpose(raw_img).convert("RGB")
            w_px, h_px = img.size
            web_img = img.copy()
            web_img.thumbnail((768, 768), Image.Resampling.LANCZOS)
            web_img.save(web_out, "WEBP", quality=84, method=4)

        w_cm, h_cm, d_cm = compute_gallery_dimensions(w_px, h_px, slug)
        art_id = f"ss-{slug}-{idx_str}"
        # Ensure unique ID if two files somehow share slug+idx
        if any(a["id"] == art_id for a in artworks_raw):
            art_id = f"ss-{slug}-{idx_str}-{len(artworks_raw)+1}"

        mat_palette = ["#FAF9F6", "#F2EFE9", "#1C1C1E"]
        frame_palette = ["black-alu", "oak", "white-wood"]
        idx_i = len(artworks_raw)

        entry: dict = {
            "id": art_id,
            "profileId": "silvia-svecova",
            "category": meta["category"],
            "title": title,
            "year": year,
            "dimensionsCm": {
                "width": w_cm,
                "height": h_cm,
                "depth": d_cm,
            },
            "mountingType": meta["mounting"],
            "medium": meta["medium"],
            "status": "dostupne",
            "hiresImage": f"/artworks/hires/{f.name}",
            "webTextureImage": f"/artworks/web/{web_out.name}",
            "originalImage": f"/artworks/hires/{f.name}",
            "instagramUrl": "",
            "description": meta["desc"]
            + (f" (Séria {part_num}/{total_parts}.)" if total_parts > 1 else ""),
            "roomIndex": meta["room"],
            "order": idx_i + 1,
        }

        if meta["mounting"] == "passepartout":
            entry["passepartoutConfig"] = {
                "borderWidthCm": 5,
                "matColor": mat_palette[idx_i % 2],  # Museum white & warm ivory alternate cleanly
                "frameStyle": frame_palette[idx_i % 3],
            }

        artworks_raw.append(entry)

    # Rebalance roomIndex evenly while preserving thematic room preference so each hall has ~37-38 works (max 40)
    buckets: dict[int, list[dict]] = {0: [], 1: [], 2: []}
    for art in artworks_raw:
        buckets[art["roomIndex"]].append(art)

    ROOM_CAP = {0: 40, 1: 38, 2: 40}
    target_per_room = len(artworks_raw) // 3 + 1
    overflow = []
    for r in (0, 1, 2):
        cap = min(ROOM_CAP[r], target_per_room)
        if len(buckets[r]) > cap:
            overflow.extend(buckets[r][cap:])
            buckets[r] = buckets[r][:cap]

    for art in overflow:
        r_best = min((0, 1, 2), key=lambda r: len(buckets[r]))
        art["roomIndex"] = r_best
        buckets[r_best].append(art)

    def nat_key(s: str):
        return [int(p) if p.isdigit() else p.lower() for p in re.split(r"(\d+)", s)]

    # Order cleanly: newest year first, then series title naturally (#1, #2, ..., #11)
    artworks_raw.sort(key=lambda a: (-a["year"], nat_key(a["title"]), a["id"]))
    for i, art in enumerate(artworks_raw, 1):
        art["order"] = i

    ts_content = (
        "import { Artwork } from '../types/gallery';\n\n"
        f"export const INITIAL_ARTWORKS: Artwork[] = {json.dumps(artworks_raw, ensure_ascii=False, indent=2)};\n"
    )
    OUT_TS.write_text(ts_content, encoding="utf-8")

    # Generate OG image from 3 diverse works
    og_picks = [
        HIRES_DIR / "behance-silvia-svecova-wonder-i-photo-collage-gif-2020-silvia-svecova-01.webp",
        HIRES_DIR / "behance-silvia-svecova-forest-paths-drawing-on-paper-2022-silvia-svecova-02.webp",
        HIRES_DIR / "behance-silvia-svecova-salt-stream-photo-collage-gif-2023-silvia-svecova-01.webp",
    ]
    og_picks = [p for p in og_picks if p.exists()]
    if len(og_picks) < 3:
        og_picks = files[:3]
    generate_og_preview(og_picks, OG_IMAGE)

    counts = {r: sum(1 for a in artworks_raw if a["roomIndex"] == r) for r in (0, 1, 2)}
    print(f"Generated {len(artworks_raw)} artworks & web textures. Room counts: {counts}")


if __name__ == "__main__":
    main()
