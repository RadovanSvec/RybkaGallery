import json

with open('scripts/ig_manifest.json', 'r', encoding='utf-8') as f:
    ig_items = json.load(f)

with open('scripts/majot_manifest.json', 'r', encoding='utf-8') as f:
    majot_items = json.load(f)

artworks = []
for idx, item in enumerate(ig_items):
    title = item['title'].replace('"', '').strip()
    room_idx = idx % 3
    artworks.append({
        'id': item['id'],
        'profileId': 'platenko-akryl',
        'category': 'painting',
        'title': title,
        'year': 2024 if idx > 12 else 2025,
        'dimensionsCm': {
            'width': item['widthCm'],
            'height': item['heightCm'],
            'depth': 4
        },
        'mountingType': 'canvas',
        'medium': 'Akryl, pouring a airbrush na plátne (@platenko.akryl)',
        'status': 'dostupne' if idx % 5 != 4 else 'predane',
        'hiresImage': item['hiresImage'],
        'webTextureImage': item['webTextureImage'],
        'originalImage': f"/artworks/ig_raw/{item['shortcode']}.jpg",
        'instagramUrl': item['instagramUrl'],
        'description': item['description'] or 'Originálna akrylová maľba na plátne zo zbierky autora @platenko.akryl.',
        'roomIndex': room_idx,
        'order': idx + 1,
    })

photo_items = []
for idx, item in enumerate(majot_items):
    is_passepartout = item['mountingType'] == 'passepartout'
    entry = {
        'id': item['id'],
        'profileId': 'majot',
        'category': 'photography',
        'title': item['title'],
        'year': 2026 if '2026' in item['albumTitle'] else 2025,
        'dimensionsCm': {
            'width': item['widthCm'],
            'height': item['heightCm'],
            'depth': 3 if is_passepartout else 4
        },
        'mountingType': item['mountingType'],
        'medium': (
            'Archívna pigmentová tlač na bavlnenom papieri, muzeálna pasparta'
            if is_passepartout
            else 'Veľkoformátová autorská fotografia na galerijnom plátne'
        ),
        'status': 'dostupne',
        'hiresImage': item['hiresImage'],
        'webTextureImage': item['webTextureImage'],
        'originalImage': item['hiresImage'],
        'instagramUrl': item['instagramUrl'],
        'description': f"Autorská fotografia z albumu „{item['albumTitle']}“ (trusik.link).",
        'roomIndex': item['roomIndex'],
        'order': idx + 1,
    }
    if is_passepartout:
        entry['passepartoutConfig'] = {
            'borderWidthCm': 5,
            'matColor': '#FAF9F6' if idx % 2 == 0 else '#1C1C1E',
            'frameStyle': 'black-alu' if idx % 3 != 1 else 'oak',
        }
    photo_items.append(entry)

all_works = artworks + photo_items
ts = "import { Artwork } from '../types/gallery';\n\nexport const INITIAL_ARTWORKS: Artwork[] = " + json.dumps(all_works, ensure_ascii=False, indent=2) + ";\n"
with open('src/data/artworks.ts', 'w', encoding='utf-8') as f:
    f.write(ts)
print(f"Wrote src/data/artworks.ts with {len(artworks)} Plátenko Akryl + {len(photo_items)} MajoT = {len(all_works)} works.")
