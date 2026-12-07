import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Box, ExternalLink, Grid, Instagram, Settings } from 'lucide-react';
import { Artwork, Profile } from './types/gallery';
import {
  hydrateIdbImages,
  loadArtworks,
  loadProfiles,
  saveArtworks,
  saveProfiles,
} from './services/artworkStore';
import { CatalogGrid } from './components/catalog/CatalogGrid';
import { ArtworkDetailModal } from './components/catalog/ArtworkDetailModal';
import { WallARViewer } from './components/ar/WallARViewer';
import { ThreeGalleryRoom } from './components/gallery3d/ThreeGalleryRoom';
import { AdminCMS } from './components/admin/AdminCMS';
import { GalleryMusicPlayer } from './components/common/GalleryMusicPlayer';
import { GalleryHub } from './components/common/GalleryHub';
import { PrivatePinModal } from './components/common/PrivatePinModal';
import { LanguageSwitcher, useLanguage } from './i18n/LanguageContext';

const PRIVATE_UNLOCK_SESSION_KEY = 'gallery_private_unlocked_v1';

type ViewMode = 'hub' | 'catalog' | '3d' | 'admin';

export const App: React.FC = () => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [profiles, setProfiles] = useState<Profile[]>(() => loadProfiles());
  const [artworks, setArtworks] = useState<Artwork[]>(() => loadArtworks());
  const [, setIdbReady] = useState(false);
  const [privateUnlocked, setPrivateUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(PRIVATE_UNLOCK_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [pinModalOpen, setPinModalOpen] = useState<boolean>(false);
  const [pendingDeepLink, setPendingDeepLink] = useState<{
    profileId: string;
    view: ViewMode;
    artworkId: string | null;
    arArtworkId: string | null;
  } | null>(null);

  // Parse initial URL state for deep linking
  const initialUrlState = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname;

    let view: ViewMode = 'catalog';
    if (path === '/admin' || params.get('view') === 'admin') {
      view = 'admin';
    } else if (path === '/3d' || params.get('view') === '3d') {
      view = '3d';
    } else if (params.get('view') === 'hub') {
      view = 'hub';
    }

    const profilParam = params.get('profil') || 'silvia-svecova';
    const dieloParam = params.get('dielo');
    const arParam = params.get('ar') === '1';

    return { view, profilParam, dieloParam, arParam };
  }, []);

  const [viewMode, setViewMode] = useState<ViewMode>(initialUrlState.view);
  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    const exists = profiles.some((p) => p.id === initialUrlState.profilParam);
    return exists ? initialUrlState.profilParam : profiles[0].id;
  });

  const [selectedArtworkId, setSelectedArtworkId] = useState<string | null>(() =>
    initialUrlState.arParam || initialUrlState.view === '3d'
      ? null
      : initialUrlState.dieloParam
  );
  const [arArtworkId, setArArtworkId] = useState<string | null>(() =>
    initialUrlState.arParam ? initialUrlState.dieloParam : null
  );
  const [threeInitialRoom, setThreeInitialRoom] = useState<0 | 1 | 2>(() => {
    if (initialUrlState.view === '3d' && initialUrlState.dieloParam) {
      const found = artworks.find((a) => a.id === initialUrlState.dieloParam);
      if (found) return found.roomIndex;
    }
    return 0;
  });
  const [threeFocusArtworkId, setThreeFocusArtworkId] = useState<string | null>(() =>
    initialUrlState.view === '3d' ? initialUrlState.dieloParam : null
  );
  const [threeAutoTour, setThreeAutoTour] = useState<boolean>(false);

  // Hydrate IndexedDB images on mount & when artworks change
  useEffect(() => {
    hydrateIdbImages(artworks).then(() => setIdbReady((v) => !v));
  }, [artworks]);

  // If deep-linked artwork belongs to a specific profile, switch to that profile automatically
  useEffect(() => {
    const targetId = selectedArtworkId || arArtworkId || threeFocusArtworkId;
    if (!targetId) return;
    const found = artworks.find((a) => a.id === targetId);
    if (found && found.profileId !== activeProfileId) {
      setActiveProfileId(found.profileId);
    }
  }, [selectedArtworkId, arArtworkId, threeFocusArtworkId, artworks, activeProfileId]);

  // Sync URL query parameters cleanly
  useEffect(() => {
    const url = new URL(window.location.href);
    if (viewMode === 'hub') {
      url.searchParams.delete('profil');
      url.searchParams.delete('view');
      url.searchParams.delete('dielo');
      url.searchParams.delete('ar');
      window.history.replaceState({}, '', url.toString());
      return;
    }

    url.searchParams.set('profil', activeProfileId);

    if (viewMode === '3d') {
      url.searchParams.set('view', '3d');
    } else if (viewMode === 'admin') {
      url.searchParams.set('view', 'admin');
    } else {
      url.searchParams.delete('view');
    }

    if (arArtworkId) {
      url.searchParams.set('dielo', arArtworkId);
      url.searchParams.set('ar', '1');
    } else if (selectedArtworkId) {
      url.searchParams.set('dielo', selectedArtworkId);
      url.searchParams.delete('ar');
    } else {
      url.searchParams.delete('dielo');
      url.searchParams.delete('ar');
    }

    window.history.replaceState({}, '', url.toString());
  }, [activeProfileId, viewMode, selectedArtworkId, arArtworkId]);

  const hasPrivateGalleries = useMemo(
    () => profiles.some((p) => p.isPrivate),
    [profiles]
  );

  const visibleProfiles = useMemo(
    () => (privateUnlocked ? profiles : profiles.filter((p) => !p.isPrivate)),
    [profiles, privateUnlocked]
  );

  // If URL deep-linked to a private profile/artwork while locked, hold it and prompt for PIN
  useEffect(() => {
    if (privateUnlocked) return;
    const requestedProfile = profiles.find((p) => p.id === activeProfileId);
    if (requestedProfile?.isPrivate && viewMode !== 'hub' && viewMode !== 'admin') {
      setPendingDeepLink({
        profileId: activeProfileId,
        view: viewMode,
        artworkId: viewMode === '3d' ? threeFocusArtworkId : selectedArtworkId,
        arArtworkId,
      });
      const firstPublic = profiles.find((p) => !p.isPrivate) || profiles[0];
      if (firstPublic) setActiveProfileId(firstPublic.id);
      setSelectedArtworkId(null);
      setArArtworkId(null);
      setThreeFocusArtworkId(null);
      setViewMode('hub');
      setPinModalOpen(true);
    }
  }, [
    privateUnlocked,
    profiles,
    activeProfileId,
    viewMode,
    selectedArtworkId,
    arArtworkId,
    threeFocusArtworkId,
  ]);

  const handleUnlockPrivateSuccess = () => {
    try {
      sessionStorage.setItem(PRIVATE_UNLOCK_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setPrivateUnlocked(true);
    setPinModalOpen(false);
    if (pendingDeepLink) {
      setActiveProfileId(pendingDeepLink.profileId);
      if (pendingDeepLink.view === '3d') {
        const art = pendingDeepLink.artworkId
          ? artworks.find((a) => a.id === pendingDeepLink.artworkId)
          : null;
        setThreeInitialRoom(art ? art.roomIndex : 0);
        setThreeFocusArtworkId(pendingDeepLink.artworkId);
      } else {
        setSelectedArtworkId(pendingDeepLink.artworkId);
      }
      setArArtworkId(pendingDeepLink.arArtworkId);
      setViewMode(pendingDeepLink.view);
      setPendingDeepLink(null);
    }
  };

  const handleLockPrivate = () => {
    try {
      sessionStorage.removeItem(PRIVATE_UNLOCK_SESSION_KEY);
    } catch {
      // ignore storage errors
    }
    setPrivateUnlocked(false);
    setPendingDeepLink(null);
    const current = profiles.find((p) => p.id === activeProfileId);
    if (current?.isPrivate) {
      const firstPublic = profiles.find((p) => !p.isPrivate) || profiles[0];
      if (firstPublic) setActiveProfileId(firstPublic.id);
      setSelectedArtworkId(null);
      setArArtworkId(null);
      setThreeFocusArtworkId(null);
      setViewMode('hub');
    }
  };

  const activeProfile =
    visibleProfiles.find((p) => p.id === activeProfileId) ||
    visibleProfiles[0] ||
    profiles[0];

  const selectedArtwork = useMemo(
    () => artworks.find((a) => a.id === selectedArtworkId) || null,
    [artworks, selectedArtworkId]
  );

  const arArtwork = useMemo(
    () => artworks.find((a) => a.id === arArtworkId) || null,
    [artworks, arArtworkId]
  );

  const handleUpdateProfiles = (next: Profile[]) => {
    setProfiles(next);
    saveProfiles(next);
  };

  const handleUpdateArtworks = (next: Artwork[]) => {
    setArtworks(next);
    saveArtworks(next);
  };

  const isSingleArtist = visibleProfiles.length <= 1 && !hasPrivateGalleries;

  if (viewMode === 'admin') {
    const visibleIds = new Set(visibleProfiles.map((p) => p.id));
    return (
      <AdminCMS
        profiles={visibleProfiles}
        artworks={artworks.filter((a) => visibleIds.has(a.profileId))}
        activeProfileId={activeProfile.id}
        onSelectProfile={setActiveProfileId}
        onUpdateProfiles={handleUpdateProfiles}
        onUpdateArtworks={handleUpdateArtworks}
        onExitAdmin={() => setViewMode(isSingleArtist ? 'catalog' : 'hub')}
      />
    );
  }

  if (viewMode === 'hub' && !isSingleArtist) {
    return (
      <>
        <GalleryHub
          profiles={profiles}
          artworks={artworks}
          privateUnlocked={privateUnlocked}
          hasPrivateGalleries={hasPrivateGalleries}
          onRequestUnlockPrivate={() => setPinModalOpen(true)}
          onLockPrivate={handleLockPrivate}
          onEnterCatalog={(profileId) => {
            setActiveProfileId(profileId);
            setSelectedArtworkId(null);
            setThreeAutoTour(false);
            setViewMode('catalog');
          }}
          onEnter3D={(profileId) => {
            setActiveProfileId(profileId);
            setThreeInitialRoom(0);
            setThreeFocusArtworkId(null);
            setThreeAutoTour(false);
            setViewMode('3d');
          }}
          onEnter3DAutoTour={(profileId) => {
            setActiveProfileId(profileId);
            setThreeInitialRoom(0);
            setThreeFocusArtworkId(null);
            setThreeAutoTour(true);
            setViewMode('3d');
          }}
          onOpenAdmin={() => setViewMode('admin')}
        />
        <PrivatePinModal
          isOpen={pinModalOpen}
          onSuccess={handleUnlockPrivateSuccess}
          onClose={() => {
            setPinModalOpen(false);
            setPendingDeepLink(null);
          }}
        />
        {arArtwork && (
          <WallARViewer
            artwork={arArtwork}
            profileArtworks={artworks.filter((a) => a.profileId === activeProfile.id)}
            onClose={() => setArArtworkId(null)}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#18181B]">
      {/* Top White-Cube Exhibition Header */}
      <header className="sticky top-0 z-30 bg-[#F8F8F6]/95 backdrop-blur border-b border-[#E4E4E0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          {/* Left: Optional Hub Back Button + Brand & Profile Switcher */}
          <div className="flex items-center gap-4 overflow-x-auto py-1">
            {!isSingleArtist && (
              <button
                type="button"
                onClick={() => {
                  setSelectedArtworkId(null);
                  setViewMode('hub');
                }}
                className="px-2.5 py-1.5 text-xs font-mono border border-[#E4E4E0] bg-white hover:border-[#18181B] text-[#71717A] hover:text-[#18181B] inline-flex items-center gap-1 shrink-0 transition"
                title={isEn ? 'Back to gallery hub' : 'Späť na rázcestník galérií'}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isEn ? 'Hub' : 'Rázcestník'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setViewMode('catalog');
                setSelectedArtworkId(null);
              }}
              className="text-left shrink-0"
            >
              <span className="font-serif text-lg font-medium tracking-tight text-[#18181B] block leading-none">
                {activeProfile.name}
              </span>
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#71717A]">
                {isEn ? 'Virtual Gallery & WebAR' : 'Virtuálna Galéria & WebAR'}
              </span>
            </button>

            {!isSingleArtist && (
              <>
                <div className="h-5 w-px bg-[#E4E4E0] hidden sm:block" />

                {/* Multi-Profile Switcher Pills */}
                <nav
                  aria-label={isEn ? 'Profile selector' : 'Výber profilu'}
                  className="flex items-center bg-white border border-[#E4E4E0] p-0.5 shrink-0"
                >
                  {visibleProfiles.map((prof) => {
                    const isActive = prof.id === activeProfile.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => {
                          setActiveProfileId(prof.id);
                          setSelectedArtworkId(null);
                        }}
                        className={`px-3 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                          isActive
                            ? 'bg-[#18181B] text-white'
                            : 'text-[#71717A] hover:text-[#18181B]'
                        }`}
                      >
                        {prof.name}
                      </button>
                    );
                  })}
                </nav>
              </>
            )}
          </div>

          {/* Right: 2D Catalog / 3D Gallery / Language / Instagram / Admin */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('catalog')}
              className={`px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 transition ${
                viewMode === 'catalog'
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-white text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{isEn ? '2D Catalog' : 'Katalóg 2D'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setThreeInitialRoom(0);
                setThreeFocusArtworkId(null);
                setViewMode('3d');
              }}
              className={`px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 transition ${
                viewMode === '3d'
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-white text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>{isEn ? '3D Exhibition (3 Halls)' : '3D Expozícia (3 sály)'}</span>
            </button>

            <LanguageSwitcher compact />

            {activeProfile.behanceUrl && (
              <a
                href={activeProfile.behanceUrl}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-xs font-mono text-[#18181B] transition"
                title={`Behance — ${activeProfile.authorName}`}
              >
                <span>Behance</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            {activeProfile.instagramUrl && (
              <a
                href={activeProfile.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="p-2 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-[#18181B] transition"
                title={`Instagram — ${activeProfile.authorName}`}
              >
                <Instagram className="w-4 h-4" />
              </a>
            )}

            <button
              type="button"
              onClick={() => setViewMode('admin')}
              className="p-2 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-[#71717A] hover:text-[#18181B] transition"
              title={
                isEn
                  ? 'Gallery Admin / Mobile Artwork Capture (/admin)'
                  : 'Správa galérie / Mobilné fotenie diel (/admin)'
              }
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main View Content */}
      {viewMode === 'catalog' && (
        <CatalogGrid
          profile={activeProfile}
          artworks={artworks}
          onSelectArtwork={(art) => setSelectedArtworkId(art.id)}
          onOpenAR={(art) => setArArtworkId(art.id)}
          onEnter3DGallery={(roomIdx = 0, focusId) => {
            setThreeInitialRoom(roomIdx);
            setThreeFocusArtworkId(focusId || null);
            setThreeAutoTour(false);
            setViewMode('3d');
          }}
          onEnter3DAutoTour={() => {
            setThreeInitialRoom(0);
            setThreeFocusArtworkId(null);
            setThreeAutoTour(true);
            setViewMode('3d');
          }}
          onOpenAdmin={() => setViewMode('admin')}
        />
      )}

      {viewMode === '3d' && (
        <ThreeGalleryRoom
          profile={activeProfile}
          artworks={artworks}
          initialRoomIndex={threeInitialRoom}
          initialArtworkId={threeFocusArtworkId}
          initialAutoTour={threeAutoTour}
          onSelectArtworkDetail={(art) => setSelectedArtworkId(art.id)}
          onOpenAR={(art) => setArArtworkId(art.id)}
          onExit3D={() => {
            setThreeAutoTour(false);
            setViewMode('catalog');
          }}
          musicPlayerSlot={<GalleryMusicPlayer compact />}
        />
      )}

      {/* Artwork Detail Modal (High-Res Deep Zoom, Raking Light & True-Scale Room Simulator) */}
      {selectedArtwork && (
        <ArtworkDetailModal
          artwork={selectedArtwork}
          profile={activeProfile}
          openedFrom3D={viewMode === '3d'}
          onClose={() => setSelectedArtworkId(null)}
          onOpenAR={(art) => {
            setSelectedArtworkId(null);
            setArArtworkId(art.id);
          }}
          onOpenIn3DRoom={(art) => {
            setSelectedArtworkId(null);
            setThreeInitialRoom(art.roomIndex);
            setThreeFocusArtworkId(art.id);
            setViewMode('3d');
          }}
        />
      )}

      {/* Mobile & Desktop 3-Tier WebAR Wall Viewer */}
      {arArtwork && (
        <WallARViewer
          artwork={arArtwork}
          profileArtworks={artworks.filter((a) => a.profileId === activeProfile.id)}
          onClose={() => setArArtworkId(null)}
        />
      )}
    </div>
  );
};

export default App;
