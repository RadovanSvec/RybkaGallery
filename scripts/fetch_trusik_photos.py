import json
import os
import urllib.request
from io import BytesIO
from PIL import Image

API_URL = "https://trusik.link/api/albums"
AVATAR_URL = "https://trusik.link/assets/avatar.jpg"
OUT_HIRES = os.path.join("public", "artworks", "hires")
OUT_WEB = os.path.join("public", "artworks", "web")
MANIFEST_PATH = os.path.join("scripts", "majot_manifest.json")

os.makedirs(OUT_HIRES, exist_ok=True)
os.makedirs(OUT_WEB, exist_ok=True)


def main():
    # 1. Download MajoT avatar
    try:
        req = urllib.request.Request(AVATAR_URL, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            with open(os.path.join("public", "artworks", "profile-majot.jpg"), "wb") as f:
                f.write(resp.read())
        print("Saved profile-majot.jpg")
    except Exception as e:
        print("Avatar fallback:", e)

    # 2. Fetch albums from trusik.link/api/albums
    req = urllib.request.Request(API_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    albums = data.get("albums", [])
    print(f"Found {len(albums)} albums on trusik.link:")
    for alb in albums:
        print(f"  - {alb.get('title')} ({len(alb.get('photos', []))} photos)")

    manifest = []
    global_idx = 0

    for alb_idx, alb in enumerate(albums):
        alb_title = alb.get("title") or f"Album {alb_idx + 1}"
        shared_url = alb.get("sharedUrl") or "https://trusik.link/#gallerySection"
        photos = alb.get("photos", [])

        for p_idx, p in enumerate(photos):
            # Cap at 42 total photos so 3D rooms stay spacious & fast
            if len(manifest) >= 42:
                break

            img_url = p.get("url") or p.get("rawUrl") or p.get("thumbnail")
            if not img_url:
                continue

            global_idx += 1
            slug = f"majot-{alb_idx + 1}-{p_idx + 1}"
            filename = f"{slug}.jpg"

            try:
                preq = urllib.request.Request(img_url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(preq, timeout=20) as presp:
                    img_bytes = presp.read()

                pil_img = Image.open(BytesIO(img_bytes)).convert("RGB")
                w, h = pil_img.size
                aspect = w / max(1, h)

                hires_img = pil_img.copy()
                hires_img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                hires_img.save(os.path.join(OUT_HIRES, filename), "JPEG", quality=92)

                web_img = pil_img.copy()
                web_img.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
                web_img.save(os.path.join(OUT_WEB, filename), "JPEG", quality=86)

                # Assign realistic fine-art print outer dimensions matching photo aspect ratio
                if abs(aspect - 1.0) < 0.12:
                    width_cm, height_cm = 60, 60
                elif aspect > 1.0:
                    width_cm = 80
                    height_cm = max(40, min(80, round(80 / aspect / 5) * 5))
                else:
                    height_cm = 80
                    width_cm = max(40, min(80, round(80 * aspect / 5) * 5))

                # Alternate between museum passepartout and gallery-wrapped photo canvas
                mounting_type = "passepartout" if (global_idx % 3 != 0) else "canvas"
                caption = p.get("caption") or f"{alb_title} #{p_idx + 1}"
                if caption.lower().startswith("photo "):
                    title = f"{alb_title} #{p_idx + 1}"
                else:
                    title = caption

                manifest.append(
                    {
                        "id": slug,
                        "albumTitle": alb_title,
                        "title": title,
                        "widthCm": width_cm,
                        "heightCm": height_cm,
                        "mountingType": mounting_type,
                        "instagramUrl": shared_url,
                        "hiresImage": f"/artworks/hires/{filename}",
                        "webTextureImage": f"/artworks/web/{filename}",
                        "roomIndex": (global_idx - 1) % 3,
                    }
                )
                print(f"[{len(manifest):02d}] {filename} ({w}x{h}) -> {width_cm}x{height_cm}cm | {title}")
            except Exception as e:
                print(f"[SKIP] {slug}: {e}")

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"Saved {len(manifest)} MajoT photos to {MANIFEST_PATH}.")


if __name__ == "__main__":
    main()
