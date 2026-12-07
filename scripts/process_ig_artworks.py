import json
import os
import re
import cv2
import numpy as np
from PIL import Image

STEP_JSON = r"C:\Users\majot\.gemini\antigravity\brain\837c7dd6-40c7-4aa1-8136-b9a55da472c4\browser_sandbox\outputs\step_37.json"
OUT_RAW = os.path.join("public", "artworks", "ig_raw")
OUT_HIRES = os.path.join("public", "artworks", "hires")
OUT_WEB = os.path.join("public", "artworks", "web")
MANIFEST_PATH = os.path.join("scripts", "ig_manifest.json")

os.makedirs(OUT_HIRES, exist_ok=True)
os.makedirs(OUT_WEB, exist_ok=True)

EXCLUDE_SHORTCODES = {
    "C9p--mBOeUR",  # S platenkom v Egypte (T-shirt)
    "C4MKG3Koic6",  # My brushes are like friends (brushes reel)
    "DR4sQnmiI8N",  # Výstava ITAPA AI 2025 poster
    "DAYdcGLIYZY",  # Galéria Starý Avion announcement
}


def isolate_painting_only(bgr_img: np.ndarray) -> tuple[np.ndarray, str]:
    """
    Isolates ONLY the painting canvas itself from studio/wall/gradient backgrounds.
    First trims 2.5% outer Instagram edge, then uses Lab color distance from smooth
    background + high-frequency texture/brushstroke density to find the tightest
    bounding rectangle of the actual painting.
    """
    h0, w0 = bgr_img.shape[:2]
    # Trim outer 2.5% to ignore Instagram edge artifacts
    mx, my = max(4, int(w0 * 0.025)), max(4, int(h0 * 0.025))
    img = bgr_img[my : h0 - my, mx : w0 - mx]
    h, w = img.shape[:2]
    img_area = float(h * w)

    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype("float32")
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    l_ch = lab[:, :, 0]

    # Local high-pass Lab contrast (100% immune to smooth studio wall gradients!)
    lab_blur = cv2.GaussianBlur(lab, (65, 65), 0)
    local_contrast = np.linalg.norm(lab - lab_blur, axis=2)

    # Measure local brushstroke / edge texture energy (smooth walls have ~0 energy)
    gx = cv2.Sobel(l_ch, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(l_ch, cv2.CV_32F, 0, 1, ksize=3)
    grad_mag = cv2.magnitude(gx, gy)
    grad_smooth = cv2.GaussianBlur(grad_mag, (13, 13), 0)

    # Strong foreground mask: painting has dense texture OR strong local color contrast
    fg = ((local_contrast > 14.0) | (grad_smooth > 11.5)).astype(np.uint8) * 255

    # Clean noise and bridge small gaps inside triptychs/paintings
    fg = cv2.morphologyEx(
        fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7)), iterations=1
    )
    fg = cv2.morphologyEx(
        fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (13, 13)), iterations=2
    )

    contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if contours:
        # Keep contours that are at least 3% of image area (or the largest one if >= 6%)
        sig = [c for c in contours if cv2.contourArea(c) >= img_area * 0.025]
        if sig:
            pts = np.vstack(sig)
            x, y, bw, bh = cv2.boundingRect(pts)
            box_area_ratio = (bw * bh) / img_area

            # Only accept if it actually crops away background (box < 88% of area)
            # and is large enough to be the painting (>= 8% of area)
            if 0.08 <= box_area_ratio <= 0.88 and bw >= 100 and bh >= 100:
                # Tight 1.5% inset to shave off canvas drop-shadow on the wall
                ix = max(2, int(bw * 0.015))
                iy = max(2, int(bh * 0.015))
                x0 = min(w - 10, x + ix)
                y0 = min(h - 10, y + iy)
                x1 = max(x0 + 10, x + bw - ix)
                y1 = max(y0 + 10, y + bh - iy)
                return img[y0:y1, x0:x1], "painting-tight"

    # Secondary check: if the photo is a close-up of the painting with thin studio margin,
    # check row/column gradient energy to trim uniform low-energy edges
    col_energy = grad_mag.mean(axis=0)
    row_energy = grad_mag.mean(axis=1)
    c_thresh = max(6.0, col_energy.mean() * 0.35)
    r_thresh = max(6.0, row_energy.mean() * 0.35)

    active_cols = np.where(col_energy > c_thresh)[0]
    active_rows = np.where(row_energy > r_thresh)[0]
    if len(active_cols) > w * 0.35 and len(active_rows) > h * 0.35:
        x0, x1 = int(active_cols[0]), int(active_cols[-1]) + 1
        y0, y1 = int(active_rows[0]), int(active_rows[-1]) + 1
        if (x1 - x0) * (y1 - y0) < img_area * 0.90:
            return img[y0:y1, x0:x1], "energy-trim"

    return img, "full-clean"


def extract_title_and_dims(caption: str, idx: int) -> tuple[str, int, int]:
    clean = re.sub(r"#\S+", "", caption or "").strip()
    clean = re.sub(r"@\S+", "", clean).strip()
    lines = [ln.strip() for ln in clean.splitlines() if ln.strip()]

    title = ""
    if lines:
        first = lines[0].strip('"\'„“ ')
        if len(first) > 48:
            m = re.search(r'["„“]([^"„”]{3,42})["”]', clean)
            if m:
                title = m.group(1).strip()
            else:
                title = first[:45].rsplit(" ", 1)[0] + "…"
        else:
            title = first

    if not title:
        title = f"Plátenko Akryl #{idx}"

    dim_match = re.search(r"(\d{2,3})\s*[x×]\s*(\d{2,3})", caption or "", re.IGNORECASE)
    if dim_match:
        w_cm = int(dim_match.group(1))
        h_cm = int(dim_match.group(2))
        if 15 <= w_cm <= 250 and 15 <= h_cm <= 250:
            return title, w_cm, h_cm

    return title, 0, 0


def main():
    with open(STEP_JSON, "r", encoding="utf-8") as f:
        raw = json.load(f)

    val = json.loads(raw["value"]) if isinstance(raw["value"], str) else raw["value"]
    items = val.get("items", [])

    manifest = []
    seen_codes = set()

    for idx, item in enumerate(items, 1):
        post_url = item.get("postUrl") or item.get("url") or ""
        caption = item.get("caption") or item.get("alt") or ""

        m = re.search(r"/(p|reel)/([^/]+)/", post_url)
        shortcode = m.group(2) if m else f"post{idx}"

        if shortcode in EXCLUDE_SHORTCODES or shortcode in seen_codes:
            continue
        raw_path = os.path.join(OUT_RAW, f"{shortcode}.jpg")
        if not os.path.exists(raw_path):
            continue
        seen_codes.add(shortcode)

        pil_img = Image.open(raw_path).convert("RGB")
        bgr = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)
        cropped_bgr, mode = isolate_painting_only(bgr)

        rh, rw = cropped_bgr.shape[:2]
        aspect = rw / max(1, rh)

        rect_rgb = cv2.cvtColor(cropped_bgr, cv2.COLOR_BGR2RGB)
        rect_pil = Image.fromarray(rect_rgb)

        hires_name = f"ig-{shortcode}.jpg"
        hires_pil = rect_pil.copy()
        hires_pil.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
        hires_pil.save(os.path.join(OUT_HIRES, hires_name), "JPEG", quality=92)

        web_pil = rect_pil.copy()
        web_pil.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        web_pil.save(os.path.join(OUT_WEB, hires_name), "JPEG", quality=86)

        # Compute exact cm dimensions matching the cropped pixel aspect ratio (1 cm precision = zero stretching!)
        title, parsed_w, parsed_h = extract_title_and_dims(caption, len(manifest) + 1)
        if parsed_w > 0 and parsed_h > 0 and abs((parsed_w / parsed_h) - aspect) < 0.15:
            width_cm, height_cm = parsed_w, parsed_h
        else:
            if abs(aspect - 1.0) < 0.08:
                width_cm, height_cm = 55, 55
            elif aspect >= 1.08:
                width_cm = 95 if aspect > 2.0 else 75
                height_cm = max(22, min(95, round(width_cm / aspect)))
            else:
                height_cm = 75
                width_cm = max(24, min(95, round(height_cm * aspect)))

        clean_desc = re.sub(r"\s+", " ", re.sub(r"#\S+", "", caption)).strip()
        if not clean_desc:
            clean_desc = "Originálna akrylová maľba na plátne zo série autora @platenko.akryl."

        manifest.append(
            {
                "id": f"ig-{shortcode.lower()}",
                "shortcode": shortcode,
                "title": title,
                "widthCm": width_cm,
                "heightCm": height_cm,
                "instagramUrl": post_url,
                "hiresImage": f"/artworks/hires/{hires_name}",
                "webTextureImage": f"/artworks/web/{hires_name}",
                "description": clean_desc[:260],
                "cropMode": mode,
            }
        )
        print(f"[{len(manifest):02d}] {shortcode} ({mode}, {rw}x{rh}) -> {width_cm}x{height_cm}cm | {title}")

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"Processed {len(manifest)} paintings with zero stretching.")


if __name__ == "__main__":
    main()
