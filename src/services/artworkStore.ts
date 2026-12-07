import { INITIAL_ARTWORKS } from '../data/artworks';
import { INITIAL_PROFILES } from '../data/profiles';
import { PRIVATE_ARTWORKS, PRIVATE_PROFILES } from '../data/privateGalleries';
import { Artwork, Profile } from '../types/gallery';
import { generateProceduralArtworkDataUrl } from '../utils/proceduralFallbackArt';

const STORAGE_PROFILES_KEY = 'gallery_cms_profiles_v2';
const STORAGE_ARTWORKS_KEY = 'gallery_cms_artworks_v5';
const IDB_NAME = 'GalleryCMSMediaDB';
const IDB_STORE = 'images';
const IDB_VERSION = 1;

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveImageToIndexedDB(key: string, dataUrl: string): Promise<string> {
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return `idb://${key}`;
  } catch (err) {
    console.warn('IndexedDB fallback to inline dataUrl:', err);
    return dataUrl;
  }
}

export async function loadImageFromIndexedDB(key: string): Promise<string | null> {
  try {
    const db = await openMediaDB();
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as string) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

const idbMemoryCache = new Map<string, string>();

export async function hydrateIdbImages(artworks: Artwork[]): Promise<void> {
  for (const art of artworks) {
    for (const field of ['hiresImage', 'webTextureImage', 'originalImage'] as const) {
      const val = art[field];
      if (val && val.startsWith('idb://')) {
        const key = val.slice('idb://'.length);
        if (!idbMemoryCache.has(val)) {
          const loaded = await loadImageFromIndexedDB(key);
          if (loaded) {
            idbMemoryCache.set(val, loaded);
          }
        }
      }
    }
  }
}

/**
 * Resolves the best displayable image URL or Canvas DataURL for an artwork.
 * Priority:
 * 1. User-uploaded/camera-rectified image in IndexedDB or inline data:image
 * 2. Procedural high-craft HTML5 Canvas texture if artwork uses a seeded preset
 * 3. Direct URL or procedural fallback
 */
export function resolveArtworkImage(
  artwork: Artwork,
  resolution: 'web' | 'hires' = 'web'
): string {
  const rawUrl = resolution === 'hires' ? artwork.hiresImage : artwork.webTextureImage;

  if (rawUrl?.startsWith('idb://')) {
    const cached = idbMemoryCache.get(rawUrl);
    if (cached) return cached;
  }

  if (rawUrl?.startsWith('data:image/')) {
    return rawUrl;
  }

  // For seeded artworks with proceduralPreset, render rich multi-layered HTML5 Canvas art
  if (artwork.proceduralPreset && rawUrl?.endsWith('.svg')) {
    const generated = generateProceduralArtworkDataUrl(artwork, resolution);
    if (generated) return generated;
  }

  if (rawUrl) return rawUrl;

  return generateProceduralArtworkDataUrl(artwork, resolution);
}

/**
 * Resolves the original uncropped image if available, falling back to hiresImage.
 */
export function resolveOriginalArtworkImage(artwork: Artwork): string {
  const orig = artwork.originalImage;
  if (orig?.startsWith('idb://')) {
    const cached = idbMemoryCache.get(orig);
    if (cached) return cached;
  }
  if (orig) return orig;
  return resolveArtworkImage(artwork, 'hires');
}

export function loadProfiles(): Profile[] {
  let publicProfiles = INITIAL_PROFILES;
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Profile[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        publicProfiles = parsed.filter((p) => !p.isPrivate);
      }
    }
  } catch {
    publicProfiles = INITIAL_PROFILES;
  }

  const privateIds = new Set(PRIVATE_PROFILES.map((p) => p.id));
  const mergedPublic = publicProfiles.filter((p) => !privateIds.has(p.id));
  return [...mergedPublic, ...PRIVATE_PROFILES];
}

export function saveProfiles(profiles: Profile[]): void {
  try {
    const publicOnly = profiles.filter((p) => !p.isPrivate);
    localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(publicOnly));
  } catch (err) {
    console.error('Failed to save profiles to localStorage:', err);
  }
}

export function loadArtworks(): Artwork[] {
  const privateProfileIds = new Set(PRIVATE_PROFILES.map((p) => p.id));
  let publicArtworks = INITIAL_ARTWORKS;
  try {
    const raw = localStorage.getItem(STORAGE_ARTWORKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Artwork[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        publicArtworks = parsed.filter((a) => !privateProfileIds.has(a.profileId));
      }
    }
  } catch {
    publicArtworks = INITIAL_ARTWORKS;
  }

  return [...publicArtworks, ...PRIVATE_ARTWORKS];
}

export function saveArtworks(artworks: Artwork[]): void {
  try {
    const privateProfileIds = new Set(PRIVATE_PROFILES.map((p) => p.id));
    const publicOnly = artworks.filter((a) => !privateProfileIds.has(a.profileId));
    localStorage.setItem(STORAGE_ARTWORKS_KEY, JSON.stringify(publicOnly));
  } catch (err) {
    console.error('Failed to save artworks to localStorage:', err);
  }
}

export function resetGalleryStoreToDefaults(): { profiles: Profile[]; artworks: Artwork[] } {
  localStorage.removeItem(STORAGE_PROFILES_KEY);
  localStorage.removeItem(STORAGE_ARTWORKS_KEY);
  return {
    profiles: [...INITIAL_PROFILES, ...PRIVATE_PROFILES],
    artworks: [...INITIAL_ARTWORKS, ...PRIVATE_ARTWORKS],
  };
}

export async function exportGalleryBackupJSON(
  profiles: Profile[],
  artworks: Artwork[]
): Promise<string> {
  await hydrateIdbImages(artworks);
  const hydratedArtworks = artworks.map((a) => ({
    ...a,
    hiresImage: a.hiresImage.startsWith('idb://')
      ? idbMemoryCache.get(a.hiresImage) || a.hiresImage
      : a.hiresImage,
    webTextureImage: a.webTextureImage.startsWith('idb://')
      ? idbMemoryCache.get(a.webTextureImage) || a.webTextureImage
      : a.webTextureImage,
  }));

  return JSON.stringify(
    {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      profiles,
      artworks: hydratedArtworks,
    },
    null,
    2
  );
}

export function generateArtworksTypeScriptFile(artworks: Artwork[]): string {
  const cleanArtworks = artworks.map((a) => ({
    ...a,
    hiresImage: a.hiresImage.startsWith('data:') || a.hiresImage.startsWith('idb:')
      ? `/artworks/hires/${a.id}.jpg`
      : a.hiresImage,
    webTextureImage: a.webTextureImage.startsWith('data:') || a.webTextureImage.startsWith('idb:')
      ? `/artworks/web/${a.id}.jpg`
      : a.webTextureImage,
  }));

  return `import { Artwork } from '../types/gallery';\n\nexport const INITIAL_ARTWORKS: Artwork[] = ${JSON.stringify(
    cleanArtworks,
    null,
    2
  )};\n`;
}

export async function importGalleryBackupJSON(jsonString: string): Promise<{
  profiles: Profile[];
  artworks: Artwork[];
}> {
  const parsed = JSON.parse(jsonString);
  const profiles: Profile[] = Array.isArray(parsed.profiles) ? parsed.profiles : INITIAL_PROFILES;
  const rawArtworks: Artwork[] = Array.isArray(parsed.artworks) ? parsed.artworks : INITIAL_ARTWORKS;

  const processedArtworks: Artwork[] = [];
  for (const art of rawArtworks) {
    let hires = art.hiresImage;
    let web = art.webTextureImage;
    if (hires && hires.startsWith('data:image/')) {
      hires = await saveImageToIndexedDB(`${art.id}_hires`, hires);
      idbMemoryCache.set(hires, art.hiresImage);
    }
    if (web && web.startsWith('data:image/')) {
      web = await saveImageToIndexedDB(`${art.id}_web`, web);
      idbMemoryCache.set(web, art.webTextureImage);
    }
    processedArtworks.push({
      ...art,
      hiresImage: hires,
      webTextureImage: web,
    });
  }

  saveProfiles(profiles);
  saveArtworks(processedArtworks);
  return { profiles, artworks: processedArtworks };
}
