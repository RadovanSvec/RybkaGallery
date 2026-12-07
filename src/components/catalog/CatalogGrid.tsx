import React, { useMemo, useState } from 'react';
import {
  Box,
  ExternalLink,
  Instagram,
  Maximize2,
  Play,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { Artwork, Profile, ROOM_DEFINITIONS } from '../../types/gallery';
import { MountedArtworkFrame } from '../common/MountedArtworkFrame';
import {
  getLocalizedProfile,
  getLocalizedRoom,
  getLocalizedStatus,
  useLanguage,
} from '../../i18n/LanguageContext';

interface CatalogGridProps {
  profile: Profile;
  artworks: Artwork[];
  onSelectArtwork: (artwork: Artwork) => void;
  onOpenAR: (artwork: Artwork) => void;
  onEnter3DGallery: (initialRoom?: 0 | 1 | 2, focusArtworkId?: string) => void;
  onEnter3DAutoTour?: () => void;
  onOpenAdmin: () => void;
}

type StatusFilter = 'all' | 'dostupne' | 'predane';
type MountingFilter = 'all' | 'canvas' | 'passepartout';
type SizeFilter = 'all' | 'small' | 'medium' | 'large';

export const CatalogGrid: React.FC<CatalogGridProps> = ({
  profile: rawProfile,
  artworks,
  onSelectArtwork,
  onOpenAR,
  onEnter3DGallery,
  onEnter3DAutoTour,
  onOpenAdmin,
}) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const profile = getLocalizedProfile(rawProfile, lang);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [mountingFilter, setMountingFilter] = useState<MountingFilter>('all');
  const [sizeFilter, setSizeFilter] = useState<SizeFilter>('all');

  const filteredArtworks = useMemo(() => {
    return artworks
      .filter((a) => a.profileId === profile.id)
      .sort((a, b) => a.order - b.order)
      .filter((art) => {
        if (statusFilter === 'dostupne' && art.status !== 'dostupne') return false;
        if (statusFilter === 'predane' && art.status !== 'predane') return false;

        if (mountingFilter !== 'all' && art.mountingType !== mountingFilter) return false;

        const maxDim = Math.max(art.dimensionsCm.width, art.dimensionsCm.height);
        if (sizeFilter === 'small' && maxDim > 60) return false;
        if (sizeFilter === 'medium' && (maxDim <= 60 || maxDim > 100)) return false;
        if (sizeFilter === 'large' && maxDim <= 100) return false;

        return true;
      });
  }, [artworks, profile.id, statusFilter, mountingFilter, sizeFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-8 pb-20">
      {/* Exhibition Curatorial Hero */}
      <section className="border-b border-[#E4E4E0] pb-10 mb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-8 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#71717A]">
              <span>{isEn ? 'Current Exhibition' : 'Aktuálna expozícia'}</span>
              <span>•</span>
              <span>{profile.subtitle}</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-normal tracking-tight text-[#18181B] leading-[1.15]">
              {profile.exhibitionTitle}
            </h1>

            <p className="text-sm sm:text-base text-[#3F3F46] max-w-3xl leading-relaxed">
              {profile.exhibitionCuratorNote}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-[#71717A]">
              <span>
                {isEn ? 'Artist:' : 'Autor:'}{' '}
                <strong className="text-[#18181B] font-medium">{profile.authorName}</strong>
              </span>
              {profile.behanceUrl && (
                <a
                  href={profile.behanceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#18181B] font-medium hover:underline"
                >
                  <span>Behance</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {profile.websiteUrl && (
                <a
                  href={profile.websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#18181B] font-medium hover:underline"
                >
                  <span>{profile.websiteUrl.replace(/^https?:\/\//, '')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {profile.instagramUrl && (
                <a
                  href={profile.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#18181B] font-medium hover:underline"
                >
                  <Instagram className="w-3.5 h-3.5" />
                  <span>Instagram</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-2.5 justify-end">
            <button
              type="button"
              onClick={() => onEnter3DGallery(0)}
              className="py-3.5 px-5 bg-[#18181B] text-white text-xs font-medium uppercase tracking-wider hover:bg-zinc-800 transition flex items-center justify-center gap-2.5 shadow-sm"
            >
              <Box className="w-4 h-4" />
              <span>{isEn ? 'Enter 3-Hall 3D Gallery' : 'Vstúpiť do 3-izbovej 3D Galérie'}</span>
            </button>

            {onEnter3DAutoTour && (
              <button
                type="button"
                onClick={onEnter3DAutoTour}
                className="py-2.5 px-4 bg-white border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-white text-xs font-medium uppercase tracking-wider transition flex items-center justify-center gap-2"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {isEn ? '3D Guided Auto-Tour' : 'Automatická 3D prehliadka'}
                </span>
              </button>
            )}

            <div className="grid grid-cols-3 gap-1.5 text-center">
              {ROOM_DEFINITIONS.map((r) => {
                const locRoom = getLocalizedRoom(r.index, lang);
                return (
                  <button
                    key={r.index}
                    type="button"
                    onClick={() => onEnter3DGallery(r.index)}
                    className="py-2 px-2 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-[11px] font-mono text-[#18181B] transition"
                    title={locRoom.name}
                  >
                    {locRoom.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="bg-white border border-[#E4E4E0] p-4 mb-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#71717A] mr-1 flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" />
              {isEn ? 'Status:' : 'Stav:'}
            </span>
            {(
              [
                { id: 'all', label: isEn ? 'All' : 'Všetky' },
                { id: 'dostupne', label: isEn ? 'Available' : 'Dostupné' },
                { id: 'predane', label: isEn ? 'Sold' : 'Predané' },
              ] as { id: StatusFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1 text-xs border transition ${
                  statusFilter === opt.id
                    ? 'bg-[#18181B] text-white border-[#18181B]'
                    : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Mounting Filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#71717A] mr-1">
              {isEn ? 'Mounting:' : 'Adjustácia:'}
            </span>
            {(
              [
                { id: 'all', label: isEn ? 'All' : 'Všetky' },
                { id: 'canvas', label: isEn ? 'Canvas' : 'Plátno' },
                { id: 'passepartout', label: isEn ? 'Passe-partout & Frame' : 'Pasparta s rámom' },
              ] as { id: MountingFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMountingFilter(opt.id)}
                className={`px-2.5 py-1 text-xs border transition ${
                  mountingFilter === opt.id
                    ? 'bg-[#18181B] text-white border-[#18181B]'
                    : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Size Filter */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#71717A] mr-1">
              {isEn ? 'Format:' : 'Formát:'}
            </span>
            {(
              [
                { id: 'all', label: isEn ? 'All' : 'Všetky' },
                { id: 'small', label: isEn ? 'Small up to 60 cm' : 'Malé do 60 cm' },
                { id: 'medium', label: isEn ? 'Medium 60–100 cm' : 'Stredné 60–100 cm' },
                { id: 'large', label: isEn ? 'Large over 100 cm' : 'Veľkoformátové nad 100 cm' },
              ] as { id: SizeFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSizeFilter(opt.id)}
                className={`px-2.5 py-1 text-xs border transition ${
                  sizeFilter === opt.id
                    ? 'bg-[#18181B] text-white border-[#18181B]'
                    : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs font-mono text-[#71717A]">
          {isEn ? 'Displayed works:' : 'Zobrazené diela:'}{' '}
          <strong className="text-[#18181B]">{filteredArtworks.length}</strong>
        </div>
      </section>

      {/* Gallery Grid — Aspect-Ratio Accurate, Zero Cropping */}
      {filteredArtworks.length === 0 ? (
        <div className="bg-white border border-[#E4E4E0] p-16 text-center space-y-3">
          <p className="font-serif text-xl text-[#18181B]">
            {isEn
              ? 'No artworks match the selected filters.'
              : 'Pre zvolené filtre sa nenašli žiadne diela.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setMountingFilter('all');
              setSizeFilter('all');
            }}
            className="px-4 py-2 text-xs bg-[#18181B] text-white"
          >
            {isEn ? 'Show all profile works' : 'Zobraziť všetky diela profilu'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-16 items-end">
          {filteredArtworks.map((art) => {
            const roomInfo = getLocalizedRoom(art.roomIndex, lang);
            return (
              <article
                key={art.id}
                className="group flex flex-col justify-between bg-transparent"
              >
                {/* White-Cube Wall Pedestal Area */}
                <div
                  onClick={() => onSelectArtwork(art)}
                  className="relative bg-white border border-[#E4E4E0] p-8 sm:p-10 min-h-[340px] flex items-center justify-center cursor-pointer transition-colors group-hover:border-[#18181B]"
                >
                  <div className="w-full max-w-[260px] max-h-[270px] flex items-center justify-center transition-transform duration-500 group-hover:scale-[1.02]">
                    <MountedArtworkFrame
                      artwork={art}
                      className="w-full max-h-[260px]"
                    />
                  </div>

                  {/* Subtle Room & Dimension Badge on Hover */}
                  <div className="absolute top-3 left-3 text-[10px] font-mono text-[#71717A] bg-[#F8F8F6]/90 px-2 py-0.5 border border-[#E4E4E0]">
                    {roomInfo.shortName}
                  </div>

                  <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
                    <span className="px-2.5 py-1 bg-[#18181B] text-white text-[11px] font-medium inline-flex items-center gap-1 shadow-sm">
                      <Maximize2 className="w-3 h-3" />
                      {isEn ? 'Detail & Scale' : 'Detail & Mierka'}
                    </span>
                  </div>
                </div>

                {/* Museum Plaque Metadata Beneath Artwork */}
                <div className="pt-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2
                        onClick={() => onSelectArtwork(art)}
                        className="font-serif text-lg font-medium text-[#18181B] hover:underline cursor-pointer"
                      >
                        {art.title}
                      </h2>
                      <p className="text-xs font-mono text-[#18181B] mt-0.5">
                        {art.dimensionsCm.width} × {art.dimensionsCm.height} cm
                        <span className="text-[#71717A]">
                          {' '}
                          • {isEn ? 'depth' : 'hĺbka'} {art.dimensionsCm.depth} cm •{' '}
                          {art.mountingType === 'passepartout'
                            ? isEn
                              ? `Mat ${art.passepartoutConfig?.borderWidthCm || 5} cm + Frame`
                              : `Pasparta ${art.passepartoutConfig?.borderWidthCm || 5} cm + Rám`
                            : isEn
                              ? 'Canvas'
                              : 'Plátno'}
                        </span>
                      </p>
                    </div>

                    {/* Availability Pill + Instagram Icon */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 border ${
                          art.status === 'dostupne'
                            ? 'bg-emerald-50/90 text-emerald-900 border-emerald-200'
                            : art.status === 'rezervovane'
                              ? 'bg-amber-50/90 text-amber-900 border-amber-200'
                              : 'bg-zinc-100 text-zinc-600 border-zinc-300'
                        }`}
                      >
                        {getLocalizedStatus(art.status, lang)}
                      </span>

                      {art.instagramUrl && (
                        <a
                          href={art.instagramUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 text-[#71717A] hover:text-[#18181B] border border-[#E4E4E0] bg-white transition"
                          title={
                            isEn
                              ? 'View source post'
                              : 'Zobraziť pôvodný príspevok'
                          }
                        >
                          <Instagram className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-[#71717A] line-clamp-1">{art.medium}</p>

                  {/* Action Bar */}
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectArtwork(art)}
                      className="flex-1 py-2 px-3 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-xs font-medium text-[#18181B] transition"
                    >
                      {isEn ? 'Detail & In Interior' : 'Detail & V interiéri'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAR(art)}
                      className="py-2 px-3 bg-[#18181B] text-white hover:bg-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 transition"
                      title={
                        isEn
                          ? 'Preview on your wall in 1:1 scale (AR)'
                          : 'Vyskúšať na vlastnej stene v mierke 1:1 (AR)'
                      }
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>{isEn ? 'AR on Wall' : 'AR na stene'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Minimalist Gallery Footer with Subtle Admin Link */}
      <footer className="mt-24 pt-8 border-t border-[#E4E4E0] flex flex-wrap items-center justify-between gap-4 text-xs text-[#71717A]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-serif text-[#18181B] font-medium">{profile.name}</span>
          <span>•</span>
          <span>
            {isEn
              ? 'Virtual Gallery, 3D Exhibition & WebAR 1:1'
              : 'Virtuálna galéria, 3D expozícia & WebAR 1:1'}
          </span>
          {profile.behanceUrl && (
            <>
              <span>•</span>
              <a
                href={profile.behanceUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#18181B] underline inline-flex items-center gap-1"
              >
                Behance
                <ExternalLink className="w-3 h-3" />
              </a>
            </>
          )}
          {profile.websiteUrl && (
            <>
              <span>•</span>
              <a
                href={profile.websiteUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#18181B] underline inline-flex items-center gap-1"
              >
                {profile.websiteUrl.replace(/^https?:\/\//, '')}
                <ExternalLink className="w-3 h-3" />
              </a>
            </>
          )}
          {profile.instagramUrl && (
            <>
              <span>•</span>
              <a
                href={profile.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#18181B] underline inline-flex items-center gap-1"
              >
                Instagram
                <ExternalLink className="w-3 h-3" />
              </a>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAdmin}
          className="text-xs text-[#71717A] hover:text-[#18181B] underline transition"
        >
          {isEn ? 'Gallery Admin' : 'Správa galérie'}
        </button>
      </footer>
    </div>
  );
};
