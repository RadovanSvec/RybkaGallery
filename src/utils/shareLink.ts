import { Artwork } from '../types/gallery';

export function build3DArtworkShareUrl(artwork: Pick<Artwork, 'id' | 'profileId'>): string {
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const origin = isLocal
    ? 'https://gallery.trusik.link'
    : typeof window !== 'undefined'
      ? window.location.origin
      : 'https://gallery.trusik.link';

  const url = new URL(`${origin}/`);
  url.searchParams.set('profil', artwork.profileId);
  url.searchParams.set('view', '3d');
  url.searchParams.set('dielo', artwork.id);
  return url.toString();
}

export async function shareOrCopy3DArtworkLink(
  artwork: Pick<Artwork, 'id' | 'profileId' | 'title'>
): Promise<'shared' | 'copied'> {
  const url = build3DArtworkShareUrl(artwork);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${artwork.title} — 3D Galéria`,
        text: `Pozrite si dielo „${artwork.title}“ priamo v 3D virtuálnej galérii:`,
        url,
      });
      return 'shared';
    } catch {
      // User cancelled or share unsupported; fall back to clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(url);
  }
  return 'copied';
}
