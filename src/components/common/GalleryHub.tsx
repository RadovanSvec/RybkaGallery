import React, { useEffect, useRef } from 'react';
import { ArrowRight, Box, ExternalLink, Grid, Instagram, Lock, Play, Settings, Unlock } from 'lucide-react';
import { Artwork, Profile } from '../../types/gallery';
import { resolveArtworkImage } from '../../services/artworkStore';
import { getLocalizedProfile, LanguageSwitcher, useLanguage } from '../../i18n/LanguageContext';

interface GalleryHubProps {
  profiles: Profile[];
  artworks: Artwork[];
  privateUnlocked: boolean;
  hasPrivateGalleries: boolean;
  onRequestUnlockPrivate: () => void;
  onLockPrivate: () => void;
  onEnterCatalog: (profileId: string) => void;
  onEnter3D: (profileId: string) => void;
  onEnter3DAutoTour: (profileId: string) => void;
  onOpenAdmin: () => void;
}

export const GalleryHub: React.FC<GalleryHubProps> = ({
  profiles,
  artworks,
  privateUnlocked,
  hasPrivateGalleries,
  onRequestUnlockPrivate,
  onLockPrivate,
  onEnterCatalog,
  onEnter3D,
  onEnter3DAutoTour,
  onOpenAdmin,
}) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const privateSectionRef = useRef<HTMLElement | null>(null);
  const prevUnlockedRef = useRef<boolean>(privateUnlocked);

  const publicProfiles = profiles.filter((p) => !p.isPrivate);
  const privateProfiles = privateUnlocked ? profiles.filter((p) => p.isPrivate) : [];

  useEffect(() => {
    if (privateUnlocked && !prevUnlockedRef.current) {
      setTimeout(() => {
        privateSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
    prevUnlockedRef.current = privateUnlocked;
  }, [privateUnlocked]);

  const renderProfileCard = (rawProfile: Profile) => {
    const profile = getLocalizedProfile(rawProfile, lang);
    const profWorks = artworks
      .filter((a) => a.profileId === profile.id)
      .sort((a, b) => a.order - b.order);
    const previewWorks = profWorks.slice(0, 3);

    return (
      <article
        key={profile.id}
        className="bg-white border border-[#E4E4E0] hover:border-[#18181B] transition-colors flex flex-col justify-between shadow-xs group"
      >
        {/* Cover Preview Collage (3 Works) */}
        <div
          onClick={() => onEnterCatalog(profile.id)}
          className="bg-[#F1F0EB] p-6 border-b border-[#E4E4E0] grid grid-cols-3 gap-3 items-center h-64 overflow-hidden cursor-pointer"
        >
          {previewWorks.map((w, idx) => (
            <div
              key={w.id}
              className={`bg-white p-1.5 border border-[#E4E4E0] shadow-md transition-transform duration-500 group-hover:scale-[1.03] ${
                idx === 1 ? '-translate-y-2' : 'translate-y-1'
              }`}
            >
              <img
                src={resolveArtworkImage(w, 'web')}
                alt={w.title}
                loading="lazy"
                className="w-full h-36 object-cover block"
              />
            </div>
          ))}
        </div>

        {/* Profile Content */}
        <div className="p-7 flex-1 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {profile.avatarUrl && (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    className="w-11 h-11 rounded-full object-cover border border-[#E4E4E0] shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif text-2xl font-medium text-[#18181B] truncate">
                      {profile.name}
                    </h3>
                    {rawProfile.isPrivate && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono uppercase bg-[#18181B] text-white shrink-0">
                        <Lock className="w-2.5 h-2.5" />
                        {isEn ? 'Private' : 'Privátna'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#71717A]">{profile.subtitle}</p>
                </div>
              </div>

              <span className="px-2.5 py-1 bg-[#F8F8F6] border border-[#E4E4E0] font-mono text-xs text-[#18181B] shrink-0">
                {profWorks.length} {isEn ? 'works' : 'diel'}
              </span>
            </div>

            <p className="text-sm text-[#3F3F46] leading-relaxed line-clamp-3">
              {profile.bio}
            </p>
          </div>

          <div className="pt-4 border-t border-[#E4E4E0] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onEnterCatalog(profile.id)}
                className="py-3 px-4 bg-[#18181B] text-white text-xs font-medium uppercase tracking-wider hover:bg-zinc-800 transition inline-flex items-center justify-center gap-2"
              >
                <Grid className="w-3.5 h-3.5" />
                <span>{isEn ? '2D Catalog & AR' : 'Katalóg 2D & AR'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onEnter3D(profile.id)}
                className="py-3 px-4 bg-white border border-[#18181B] text-[#18181B] text-xs font-medium uppercase tracking-wider hover:bg-[#F8F8F6] transition inline-flex items-center justify-center gap-2"
              >
                <Box className="w-3.5 h-3.5" />
                <span>{isEn ? 'Enter 3D Gallery' : 'Vstúpiť do 3D Galérie'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onEnter3DAutoTour(profile.id)}
              className="w-full py-2.5 px-4 bg-[#F8F8F6] border border-[#E4E4E0] hover:border-[#18181B] hover:bg-[#18181B] hover:text-white text-[#18181B] text-xs font-medium uppercase tracking-wider transition inline-flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? '3D Gallery — Guided Auto-Tour'
                  : '3D Galéria — Automatická prehliadka'}
              </span>
            </button>

            {profile.instagramUrl && (
              <div className="flex items-center justify-between text-xs text-[#71717A] pt-1">
                <span>
                  {isEn ? 'Artist:' : 'Autor:'} {profile.authorName}
                </span>
                <a
                  href={profile.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#18181B] hover:underline"
                >
                  <Instagram className="w-3.5 h-3.5" />
                  <span>Instagram</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#18181B] flex flex-col justify-between">
      {/* Top Minimalist Header */}
      <header className="border-b border-[#E4E4E0] bg-white/80 backdrop-blur px-6 md:px-12 py-5 flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#71717A] block">
            gallery.trusik.link
          </span>
          <h1 className="font-serif text-xl md:text-2xl font-medium tracking-tight text-[#18181B]">
            {isEn
              ? 'Virtual Gallery • Exhibition Hub'
              : 'Virtuálna Galéria • Rázcestník expozícií'}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <LanguageSwitcher />

          {hasPrivateGalleries && (
            <button
              type="button"
              onClick={privateUnlocked ? onLockPrivate : onRequestUnlockPrivate}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border transition ${
                privateUnlocked
                  ? 'bg-[#18181B] text-white border-[#18181B] hover:bg-zinc-800'
                  : 'bg-white text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
              }`}
              title={
                privateUnlocked
                  ? isEn
                    ? 'Lock private galleries'
                    : 'Zamknúť privátne galérie'
                  : isEn
                    ? 'Enter private galleries'
                    : 'Vstup do privátnych galérií'
              }
            >
              {privateUnlocked ? (
                <Unlock className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {privateUnlocked
                  ? isEn
                    ? 'Lock Private'
                    : 'Zamknúť privátne'
                  : isEn
                    ? 'Private Galleries'
                    : 'Privátne galérie'}
              </span>
            </button>
          )}

          <a
            href="https://trusik.link"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono border border-[#E4E4E0] bg-white hover:border-[#18181B] transition"
          >
            <span>trusik.link</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E4E4E0] bg-white text-[#71717A] hover:text-[#18181B] hover:border-[#18181B] transition"
            title={isEn ? 'Gallery Admin (/admin)' : 'Správa galérie (/admin)'}
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isEn ? 'Gallery Admin' : 'Správa galérie'}</span>
          </button>
        </div>
      </header>

      {/* Main Hub Cards */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 md:px-12 py-12 md:py-16 flex flex-col justify-center">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#71717A] mb-2">
            {isEn ? 'Select Exhibition Space' : 'Výber výstavného priestoru'}
          </p>
          <h2 className="font-serif text-3xl md:text-4xl font-normal leading-tight text-[#18181B]">
            {isEn
              ? 'Choose a gallery to explore the 2D catalog, 3-hall 3D exhibition, or AR wall preview'
              : 'Vyberte si galériu pre prehliadku 2D katalógu, 3-izbovej 3D expozície alebo skúšku v AR'}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {publicProfiles.map(renderProfileCard)}
        </div>

        {privateUnlocked && privateProfiles.length > 0 && (
          <section
            ref={privateSectionRef}
            className="mt-14 pt-10 border-t border-[#E4E4E0]"
          >
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#71717A] mb-1.5 inline-flex items-center gap-1.5">
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Unlocked Archive' : 'Odomknutý archív'}</span>
                </p>
                <h3 className="font-serif text-2xl md:text-3xl font-normal text-[#18181B]">
                  {isEn ? 'Private Galleries' : 'Privátne galérie'}
                </h3>
              </div>

              <button
                type="button"
                onClick={onLockPrivate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-[#E4E4E0] bg-white hover:border-[#18181B] text-[#71717A] hover:text-[#18181B] transition"
              >
                <Lock className="w-3 h-3" />
                <span>{isEn ? 'Lock' : 'Zamknúť'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {privateProfiles.map(renderProfileCard)}
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E4E4E0] bg-white/60 px-6 md:px-12 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#71717A]">
        <span>© {new Date().getFullYear()} gallery.trusik.link — Plátenko Akryl & MajoT</span>
        <span>
          {isEn
            ? '3D Architectural Gallery • WebAR 1:1 • White-Cube Catalog'
            : '3D Architektonická galéria • WebAR 1:1 • White-Cube Katalóg'}
        </span>
      </footer>
    </div>
  );
};
