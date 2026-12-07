#!/usr/bin/env python3
"""
Automatically scans ./source/<FolderName>/ for image folders and generates:
  - public/artworks/private/<slug>/hires/<n>.jpg  (max 1600px, q=90)
  - public/artworks/private/<slug>/web/<n>.jpg    (max 1024px, q=84)
  - src/data/privateGalleries.ts                  (PRIVATE_PROFILES & PRIVATE_ARTWORKS)

Incremental & fast: caches source file mtime+size per folder so unchanged photos are skipped,
and removes stale folders from public/artworks/private/ when deleted from ./source/.
"""

import json
import os
import re
import shutil
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from pathlib import Path
from PIL import Image, ImageOps, ExifTags

ROOT_DIR = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT_DIR / "source"
OUT_PRIVATE_DIR = ROOT_DIR / "public" / "artworks" / "private"
CACHE_DIR = ROOT_DIR / "scripts" / ".private_sync_cache"
OUT_TS_FILE = ROOT_DIR / "src" / "data" / "privateGalleries.ts"

SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text)
    ascii_str = norm.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_str).strip("-")
    return slug or "gallery"


def natural_sort_key(path: Path):
    parts = re.split(r"(\d+)", path.name.lower())
    return [int(p) if p.isdigit() else p for p in parts]


def extract_year(folder_name: str, fallback_ts: float) -> int:
    m = re.search(r"(19\d{2}|20\d{2})", folder_name)
    if m:
        return int(m.group(1))
    return datetime.fromtimestamp(fallback_ts).year


def compute_print_dimensions(w: int, h: int) -> tuple[int, int]:
    aspect = w / max(1, h)
    if abs(aspect - 1.0) < 0.12:
        return 60, 60
    if aspect > 1.0:
        width_cm = 80
        height_cm = max(40, min(80, round(80 / aspect / 5) * 5))
        return width_cm, height_cm
    height_cm = 80
    width_cm = max(40, min(80, round(80 * aspect / 5) * 5))
    return width_cm, height_cm


def _to_float(val) -> float | None:
    if val is None:
        return None
    try:
        if isinstance(val, tuple) and len(val) == 2:
            num, den = val
            return float(num) / float(den) if float(den) != 0 else None
        return float(val)
    except Exception:
        return None


EXIF_SCHEMA_VERSION = 2


def get_crop_factor(make: str, model: str) -> float:
    """Returns sensor crop factor to convert physical focal length to 35mm equivalent."""
    text = f"{make} {model}".lower()
    # Canon APS-C (1.6x)
    if "canon" in text:
        if re.search(
            r"\b(eos\s*(r7|r10|r50|r100|m\d+|7d|20d|30d|40d|50d|60d|70d|77d|80d|90d|\d{3,4}d)|rebel|kiss)\b",
            text,
        ):
            return 1.6
    # Nikon DX / APS-C (1.5x)
    if "nikon" in text:
        if re.search(r"\b(d[357]\d{3}|d500|d300|d200|d90|d80|d70|d40|z\s*(30|50|fc))\b", text):
            return 1.5
    # Sony APS-C (1.5x)
    if "sony" in text:
        if re.search(r"\b(ilce-6\d{3}|a6\d{3}|nex-|zv-e10|fx30)\b", text):
            return 1.5
    # Fujifilm X APS-C (1.5x)
    if "fuji" in text:
        if re.search(r"\b(x-t|x-s|x-e|x-pro|x-h|x100)\b", text):
            return 1.5
    # Micro Four Thirds (2.0x)
    if any(k in text for k in ("olympus", "om digital", "om-1", "om-5", "dmc-g", "dc-g")):
        return 2.0
    return 1.0


def format_camera_model(make: str, model: str) -> str:
    make_clean = make.strip().split("\x00")[0].strip()
    model_clean = model.strip().split("\x00")[0].strip()
    if not model_clean:
        return make_clean
    if make_clean and not model_clean.lower().startswith(make_clean.lower()):
        return f"{make_clean} {model_clean}"
    return model_clean


def extract_exif_metadata(img: Image.Image) -> dict:
    """Extracts camera model, date/time, shutter speed, aperture, and 35mm-eq focal length from EXIF."""
    meta: dict = {"v": EXIF_SCHEMA_VERSION}
    try:
        exif = img.getexif()
        if not exif:
            return meta
        merged = dict(exif)
        try:
            exif_ifd = exif.get_ifd(0x8769)
            if exif_ifd:
                merged.update(exif_ifd)
        except Exception:
            pass

        by_name = {ExifTags.TAGS.get(k, k): v for k, v in merged.items()}

        make_raw = str(by_name.get("Make") or "")
        model_raw = str(by_name.get("Model") or "")
        cam_model = format_camera_model(make_raw, model_raw)
        if cam_model:
            meta["model"] = cam_model

        # Date & Time
        dt_raw = by_name.get("DateTimeOriginal") or by_name.get("DateTimeDigitized") or by_name.get("DateTime")
        if isinstance(dt_raw, str):
            dt_clean = dt_raw.strip().split("\x00")[0]
            try:
                parsed_dt = datetime.strptime(dt_clean, "%Y:%m:%d %H:%M:%S")
                meta["dateStr"] = parsed_dt.strftime("%d.%m.%Y %H:%M")
                meta["year"] = parsed_dt.year
            except Exception:
                pass

        # ExposureTime (shutter speed / čas)
        exp = _to_float(by_name.get("ExposureTime"))
        if exp and exp > 0:
            if exp >= 1.0:
                exp_str = f"{exp:.1f}".rstrip("0").rstrip(".") + " s"
            else:
                denom = round(1.0 / exp)
                exp_str = f"1/{denom} s" if denom >= 2 else f"{exp:.2f} s"
            meta["shutter"] = exp_str

        # FNumber (aperture / clona)
        fnum = _to_float(by_name.get("FNumber"))
        if fnum and fnum > 0:
            f_str = f"{fnum:.1f}".rstrip("0").rstrip(".")
            meta["aperture"] = f"f/{f_str}"

        # FocalLength converted to 35mm equivalent (EXIF 35mm tag if present, else FocalLength * crop factor)
        fl = _to_float(by_name.get("FocalLength"))
        fl35 = _to_float(by_name.get("FocalLengthIn35mmFilm"))
        if fl35 and fl35 > 0:
            eq_fl = fl35
        elif fl and fl > 0:
            eq_fl = fl * get_crop_factor(make_raw, model_raw)
        else:
            eq_fl = None

        if eq_fl and eq_fl > 0:
            fl_str = f"{round(eq_fl)}"
            meta["focal"] = f"{fl_str} mm"

        parts = [meta[k] for k in ("model", "dateStr", "shutter", "aperture", "focal") if k in meta]
        if parts:
            meta["summary"] = "  •  ".join(parts)
    except Exception:
        pass
    return meta


def process_single_image(
    src_path: Path,
    hires_out: Path,
    web_out: Path,
    cached_entry: dict | None,
) -> dict:
    stat = src_path.stat()
    sig = {"name": src_path.name, "size": stat.st_size, "mtime": round(stat.st_mtime, 2)}

    if (
        cached_entry
        and cached_entry.get("sig") == sig
        and hires_out.exists()
        and web_out.exists()
        and "widthCm" in cached_entry
        and "heightCm" in cached_entry
    ):
        exif_meta = cached_entry.get("exif")
        if not isinstance(exif_meta, dict) or exif_meta.get("v") != EXIF_SCHEMA_VERSION:
            # Fast header-only EXIF refresh without re-encoding JPEGs
            with Image.open(src_path) as raw_img:
                exif_meta = extract_exif_metadata(raw_img)
        return {
            "sig": sig,
            "widthCm": cached_entry["widthCm"],
            "heightCm": cached_entry["heightCm"],
            "exif": exif_meta,
            "skipped": True,
        }

    with Image.open(src_path) as raw_img:
        exif_meta = extract_exif_metadata(raw_img)
        pil_img = ImageOps.exif_transpose(raw_img).convert("RGB")
        w, h = pil_img.size
        width_cm, height_cm = compute_print_dimensions(w, h)

        hires_img = pil_img.copy()
        hires_img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        hires_img.save(hires_out, "JPEG", quality=90, optimize=True)

        web_img = pil_img.copy()
        web_img.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        web_img.save(web_out, "JPEG", quality=84, optimize=True)

    return {
        "sig": sig,
        "widthCm": width_cm,
        "heightCm": height_cm,
        "exif": exif_meta,
        "skipped": False,
    }


def write_ts(profiles: list[dict], artworks: list[dict]) -> None:
    header = (
        "// AUTO-GENERATED by scripts/sync_private_galleries.py from ./source/\n"
        "// Do not edit manually — run sync-private-galleries.bat or `npm run sync:private`.\n"
        "import { Artwork, Profile } from '../types/gallery';\n\n"
    )
    body = (
        f"export const PRIVATE_PROFILES: Profile[] = {json.dumps(profiles, ensure_ascii=False, indent=2)};\n\n"
        f"export const PRIVATE_ARTWORKS: Artwork[] = {json.dumps(artworks, ensure_ascii=False, indent=2)};\n"
    )
    OUT_TS_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_TS_FILE.write_text(header + body, encoding="utf-8")


def main() -> None:
    if not SOURCE_DIR.exists():
        print(f"[sync-private] No source directory found at {SOURCE_DIR}. Writing empty privateGalleries.ts.")
        write_ts([], [])
        return

    folders = sorted(
        [p for p in SOURCE_DIR.iterdir() if p.is_dir() and not p.name.startswith(".")],
        key=lambda p: p.name.lower(),
    )

    OUT_PRIVATE_DIR.mkdir(parents=True, exist_ok=True)

    profiles: list[dict] = []
    artworks: list[dict] = []
    active_slugs: set[str] = set()
    used_slugs: set[str] = set()

    total_encoded = 0
    total_skipped = 0

    for folder in folders:
        image_files = sorted(
            [
                f
                for f in folder.rglob("*")
                if f.is_file() and f.suffix.lower() in SUPPORTED_EXTS and not f.name.startswith(".")
            ],
            key=natural_sort_key,
        )
        if not image_files:
            continue

        base_slug = slugify(folder.name)
        slug = base_slug
        suffix = 2
        while slug in used_slugs:
            slug = f"{base_slug}-{suffix}"
            suffix += 1
        used_slugs.add(slug)
        active_slugs.add(slug)

        profile_id = f"private-{slug}"
        year = extract_year(folder.name, folder.stat().st_mtime)

        folder_out = OUT_PRIVATE_DIR / slug
        hires_dir = folder_out / "hires"
        web_dir = folder_out / "web"
        hires_dir.mkdir(parents=True, exist_ok=True)
        web_dir.mkdir(parents=True, exist_ok=True)

        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_file = CACHE_DIR / f"{slug}.json"
        legacy_cache = folder_out / ".sync_cache.json"
        old_cache: dict = {}
        if cache_file.exists():
            try:
                old_cache = json.loads(cache_file.read_text(encoding="utf-8"))
            except Exception:
                old_cache = {}
        elif legacy_cache.exists():
            try:
                old_cache = json.loads(legacy_cache.read_text(encoding="utf-8"))
            except Exception:
                old_cache = {}
        if legacy_cache.exists():
            legacy_cache.unlink(missing_ok=True)

        new_cache: dict = {}
        expected_filenames: set[str] = set()
        results: dict[int, dict] = {}

        with ThreadPoolExecutor(max_workers=max(2, (os.cpu_count() or 4))) as pool:
            future_map = {}
            for idx, img_path in enumerate(image_files, start=1):
                fname = f"{idx:03d}.jpg"
                expected_filenames.add(fname)
                hires_out = hires_dir / fname
                web_out = web_dir / fname
                fut = pool.submit(
                    process_single_image,
                    img_path,
                    hires_out,
                    web_out,
                    old_cache.get(fname),
                )
                future_map[fut] = (idx, fname, img_path)

            for fut in as_completed(future_map):
                idx, fname, img_path = future_map[fut]
                try:
                    res = fut.result()
                    results[idx] = res
                    new_cache[fname] = {
                        "sig": res["sig"],
                        "widthCm": res["widthCm"],
                        "heightCm": res["heightCm"],
                        "exif": res.get("exif", {}),
                    }
                    if res["skipped"]:
                        total_skipped += 1
                    else:
                        total_encoded += 1
                except Exception as exc:
                    print(f"[sync-private] Warning: failed to process {img_path}: {exc}")

        # Remove leftover numbered files if folder shrank
        for sub in (hires_dir, web_dir):
            for existing in sub.glob("*.jpg"):
                if existing.name not in expected_filenames:
                    existing.unlink(missing_ok=True)

        cache_file.write_text(json.dumps(new_cache, ensure_ascii=False, indent=2), encoding="utf-8")

        ordered_indices = sorted(results.keys())
        if not ordered_indices:
            continue

        first_fname = f"{ordered_indices[0]:03d}.jpg"
        profiles.append(
            {
                "id": profile_id,
                "name": folder.name,
                "subtitle": f"Privátna galéria • {len(ordered_indices)} fotografií ({year})",
                "authorName": "Privátny archív",
                "bio": f"Súkromná fotografická kolekcia „{folder.name}“ ({len(ordered_indices)} fotografií).",
                "instagramUrl": "",
                "contactEmail": "",
                "defaultMounting": "passepartout",
                "defaultCategory": "photography",
                "defaultDepthCm": 3,
                "avatarUrl": f"/artworks/private/{slug}/web/{first_fname}",
                "exhibitionTitle": folder.name,
                "exhibitionCuratorNote": f"Privátna expozícia „{folder.name}“ načítaná z archívu.",
                "isPrivate": True,
            }
        )

        for order_num, idx in enumerate(ordered_indices, start=1):
            res = results[idx]
            fname = f"{idx:03d}.jpg"
            is_passepartout = order_num % 3 != 0
            room_index = (order_num - 1) % 3
            exif_meta = res.get("exif") or {}
            exif_summary = exif_meta.get("summary", "")
            photo_year = exif_meta.get("year") or year
            base_desc = f"Fotografia #{order_num} z privátnej kolekcie „{folder.name}“."
            art: dict = {
                "id": f"priv-{slug}-{idx:03d}",
                "profileId": profile_id,
                "category": "photography",
                "title": f"{folder.name} #{order_num}",
                "year": photo_year,
                "dimensionsCm": {
                    "width": res["widthCm"],
                    "height": res["heightCm"],
                    "depth": 3 if is_passepartout else 4,
                },
                "mountingType": "passepartout" if is_passepartout else "canvas",
                "medium": (
                    exif_summary
                    if exif_summary
                    else (
                        "Archívna pigmentová tlač, muzeálna pasparta"
                        if is_passepartout
                        else "Veľkoformátová fotografia na galerijnom plátne"
                    )
                ),
                "status": "dostupne",
                "hiresImage": f"/artworks/private/{slug}/hires/{fname}",
                "webTextureImage": f"/artworks/private/{slug}/web/{fname}",
                "originalImage": f"/artworks/private/{slug}/hires/{fname}",
                "instagramUrl": "",
                "description": base_desc,
                "roomIndex": room_index,
                "order": order_num,
            }
            if is_passepartout:
                art["passepartoutConfig"] = {
                    "borderWidthCm": 5,
                    "matColor": "#FAF9F6" if order_num % 2 == 0 else "#1C1C1E",
                    "frameStyle": "black-alu" if order_num % 3 != 1 else "oak",
                }
            artworks.append(art)

        print(f"  + {folder.name}: {len(ordered_indices)} photos -> {profile_id}")

    # Clean up deleted private gallery directories
    for existing_dir in OUT_PRIVATE_DIR.iterdir():
        if existing_dir.is_dir() and existing_dir.name not in active_slugs:
            print(f"  - Removing deleted gallery cache: {existing_dir.name}")
            shutil.rmtree(existing_dir, ignore_errors=True)

    write_ts(profiles, artworks)
    print(
        f"[sync-private] Done: {len(profiles)} private galleries, {len(artworks)} photos "
        f"(encoded: {total_encoded}, cached: {total_skipped})."
    )


if __name__ == "__main__":
    main()

try:
    from PIL import Image, ImageOps, ExifTags
    HAS_PIL = True
except ImportError:
    HAS_PIL = False
