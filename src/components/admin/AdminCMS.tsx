import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  Check,
  Crop,
  Download,
  ExternalLink,
  FileCode,
  FolderUp,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Artwork,
  ArtworkCategory,
  ArtworkStatus,
  FRAME_STYLE_OPTIONS,
  FrameStyle,
  MAT_COLOR_OPTIONS,
  MatColorHex,
  MountingType,
  Profile,
  ROOM_DEFINITIONS,
} from '../../types/gallery';
import {
  exportGalleryBackupJSON,
  generateArtworksTypeScriptFile,
  importGalleryBackupJSON,
  resetGalleryStoreToDefaults,
  resolveArtworkImage,
  resolveOriginalArtworkImage,
  saveImageToIndexedDB,
} from '../../services/artworkStore';
import { MountedArtworkFrame } from '../common/MountedArtworkFrame';
import { PerspectiveCropperModal } from './PerspectiveCropperModal';

interface AdminCMSProps {
  profiles: Profile[];
  artworks: Artwork[];
  activeProfileId: string;
  onSelectProfile: (profileId: string) => void;
  onUpdateProfiles: (profiles: Profile[]) => void;
  onUpdateArtworks: (artworks: Artwork[]) => void;
  onExitAdmin: () => void;
}

const DIMENSION_PRESETS = [
  { label: '20×20', w: 20, h: 20 },
  { label: '30×40', w: 30, h: 40 },
  { label: '40×50', w: 40, h: 50 },
  { label: '50×50', w: 50, h: 50 },
  { label: '50×70', w: 50, h: 70 },
  { label: '60×80', w: 60, h: 80 },
  { label: '80×100', w: 80, h: 100 },
  { label: '100×120', w: 100, h: 120 },
];

export const AdminCMS: React.FC<AdminCMSProps> = ({
  profiles,
  artworks,
  activeProfileId,
  onSelectProfile,
  onUpdateProfiles,
  onUpdateArtworks,
  onExitAdmin,
}) => {
  const configuredPin = (import.meta as { env?: Record<string, string> }).env?.VITE_ADMIN_PIN || '4321';
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    return sessionStorage.getItem('gallery_admin_unlocked') === '1';
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Active profile
  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const profileArtworks = artworks
    .filter((a) => a.profileId === activeProfile.id)
    .sort((a, b) => a.order - b.order);

  // Artwork Form State
  const [editingArtwork, setEditingArtwork] = useState<Artwork | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  // Perspective Cropper State
  const [rawImageForCrop, setRawImageForCrop] = useState<string | null>(null);

  // Live Viewfinder Camera State
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // New Profile Modal State
  const [isNewProfileOpen, setIsNewProfileOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileSubtitle, setNewProfileSubtitle] = useState('');
  const [newProfileMounting, setNewProfileMounting] = useState<MountingType>('canvas');
  const [newProfileCategory, setNewProfileCategory] = useState<ArtworkCategory>('painting');

  // Toast status message
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === configuredPin) {
      sessionStorage.setItem('gallery_admin_unlocked', '1');
      setIsUnlocked(true);
      setPinError('');
    } else {
      setPinError('Nesprávny PIN kód.');
    }
  };

  const openCreateArtwork = () => {
    const nextOrder =
      profileArtworks.length > 0 ? Math.max(...profileArtworks.map((a) => a.order)) + 1 : 1;
    const defaultCategory = activeProfile.defaultCategory || 'painting';
    const defaultMounting = activeProfile.defaultMounting || 'canvas';

    const roomCounts: [number, number, number] = [0, 0, 0];
    profileArtworks.forEach((a) => {
      const r = a.roomIndex === 1 || a.roomIndex === 2 ? a.roomIndex : 0;
      roomCounts[r] += 1;
    });
    const leastPopulatedRoom = ([0, 1, 2] as const).reduce(
      (best, r) => (roomCounts[r] < roomCounts[best] ? r : best),
      0 as 0 | 1 | 2
    );

    const draft: Artwork = {
      id: `dielo-${Date.now().toString(36)}`,
      profileId: activeProfile.id,
      category: defaultCategory,
      title: '',
      year: new Date().getFullYear(),
      dimensionsCm: {
        width: 60,
        height: 80,
        depth: activeProfile.defaultDepthCm || 4,
      },
      mountingType: defaultMounting,
      passepartoutConfig: {
        borderWidthCm: 5,
        matColor: '#FAF9F6',
        frameStyle: 'black-alu',
      },
      medium:
        defaultCategory === 'photography'
          ? 'Archívna pigmentová tlač na bavlnenom papieri, muzeálna pasparta'
          : 'Akryl, pouring a airbrush na šepsovanom plátne',
      status: 'dostupne',
      priceEur: 380,
      hiresImage: '',
      webTextureImage: '',
      instagramUrl: activeProfile.instagramUrl,
      description: '',
      roomIndex: leastPopulatedRoom,
      order: nextOrder,
      proceduralPreset: defaultCategory === 'photography' ? 'tatry-horizont-hmly' : 'chromo-red',
    };

    setEditingArtwork(draft);
    setIsFormOpen(true);
  };

  const openEditArtwork = (art: Artwork) => {
    setEditingArtwork({
      ...art,
      passepartoutConfig: art.passepartoutConfig || {
        borderWidthCm: 5,
        matColor: '#FAF9F6',
        frameStyle: 'black-alu',
      },
    });
    setIsFormOpen(true);
  };

  const handleFileSelected = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const rawData = reader.result;
        setEditingArtwork((prev) => (prev ? { ...prev, originalImage: rawData } : prev));
        setRawImageForCrop(rawData);
      }
    };
    reader.readAsDataURL(file);
  };

  const startLiveCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setIsCameraModalOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch {
      showToast('Priamy prístup ku kamere nie je dostupný — použite tlačidlo výberu z fotoaparátu.');
    }
  };

  const stopLiveCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    setIsCameraModalOpen(false);
  };

  const captureFrameFromLiveCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      stopLiveCamera();
      setEditingArtwork((prev) => (prev ? { ...prev, originalImage: dataUrl } : prev));
      setRawImageForCrop(dataUrl);
    }
  };

  const handleSaveArtwork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArtwork) return;

    const finalTitle = editingArtwork.title.trim() || 'Nepomenované dielo';
    const slugBase = finalTitle
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const finalId =
      artworks.some((a) => a.id === editingArtwork.id)
        ? editingArtwork.id
        : `${slugBase || 'dielo'}-${Date.now().toString(36).slice(-4)}`;

    let hiresRef = editingArtwork.hiresImage;
    let webRef = editingArtwork.webTextureImage;
    let origRef = editingArtwork.originalImage;

    if (hiresRef && hiresRef.startsWith('data:image/')) {
      hiresRef = await saveImageToIndexedDB(`${finalId}_hires`, hiresRef);
    }
    if (webRef && webRef.startsWith('data:image/')) {
      webRef = await saveImageToIndexedDB(`${finalId}_web`, webRef);
    }
    if (origRef && origRef.startsWith('data:image/')) {
      origRef = await saveImageToIndexedDB(`${finalId}_orig`, origRef);
    }

    const toSave: Artwork = {
      ...editingArtwork,
      id: finalId,
      title: finalTitle,
      hiresImage: hiresRef || `/artworks/hires/${finalId}.svg`,
      webTextureImage: webRef || `/artworks/web/${finalId}.svg`,
      originalImage: origRef || hiresRef || `/artworks/hires/${finalId}.svg`,
    };

    const exists = artworks.some((a) => a.id === toSave.id);
    const updated = exists
      ? artworks.map((a) => (a.id === toSave.id ? toSave : a))
      : [...artworks, toSave];

    onUpdateArtworks(updated);
    setIsFormOpen(false);
    setEditingArtwork(null);
    showToast(`Dielo „${toSave.title}“ bolo uložené.`);
  };

  const handleDeleteArtwork = (art: Artwork) => {
    if (!window.confirm(`Naozaj chcete odstrániť dielo „${art.title}“?`)) return;
    onUpdateArtworks(artworks.filter((a) => a.id !== art.id));
    showToast(`Dielo „${art.title}“ bolo odstránené.`);
  };

  const handleMoveOrder = (art: Artwork, direction: 'up' | 'down') => {
    const idx = profileArtworks.findIndex((a) => a.id === art.id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= profileArtworks.length) return;

    const currentItem = profileArtworks[idx];
    const swapItem = profileArtworks[targetIdx];

    const updated = artworks.map((a) => {
      if (a.id === currentItem.id) return { ...a, order: swapItem.order };
      if (a.id === swapItem.id) return { ...a, order: currentItem.order };
      return a;
    });
    onUpdateArtworks(updated);
  };

  const handleQuickStatusChange = (artId: string, newStatus: ArtworkStatus) => {
    onUpdateArtworks(artworks.map((a) => (a.id === artId ? { ...a, status: newStatus } : a)));
  };

  const handleQuickRoomChange = (artId: string, newRoom: 0 | 1 | 2) => {
    onUpdateArtworks(artworks.map((a) => (a.id === artId ? { ...a, roomIndex: newRoom } : a)));
  };

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    const slug = newProfileName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const created: Profile = {
      id: `${slug}-${Date.now().toString(36).slice(-3)}`,
      name: newProfileName.trim(),
      subtitle: newProfileSubtitle.trim() || 'Autorská kolekcia diel',
      authorName: newProfileName.trim(),
      bio: 'Kurátorský výber originálnych diel a fotografií.',
      instagramUrl: '',
      contactEmail: 'info@siskart.eu',
      defaultMounting: newProfileMounting,
      defaultCategory: newProfileCategory,
      defaultDepthCm: newProfileMounting === 'canvas' ? 4 : 3,
      exhibitionTitle: newProfileName.trim(),
      exhibitionCuratorNote: newProfileSubtitle.trim() || 'Autorská výstava.',
    };

    const nextProfiles = [...profiles, created];
    onUpdateProfiles(nextProfiles);
    onSelectProfile(created.id);
    setNewProfileName('');
    setNewProfileSubtitle('');
    setIsNewProfileOpen(false);
    showToast(`Profil „${created.name}“ bol vytvorený.`);
  };

  const handleExportJSON = async () => {
    const json = await exportGalleryBackupJSON(profiles, artworks);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gallery-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Konfigurácia gallery-data.json bola stiahnutá.');
  };

  const handleExportTS = () => {
    const tsContent = generateArtworksTypeScriptFile(artworks);
    const blob = new Blob([tsContent], { type: 'text/typescript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'artworks.ts';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Súbor artworks.ts pre statický hosting bol vygenerovaný.');
  };

  const handleImportJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result === 'string') {
          const { profiles: p, artworks: a } = await importGalleryBackupJSON(reader.result);
          onUpdateProfiles(p);
          onUpdateArtworks(a);
          showToast('Záloha galérie bola úspešne importovaná.');
        }
      } catch {
        showToast('Chyba pri čítaní JSON súboru zálohy.');
      }
    };
    reader.readAsText(file);
  };

  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-[#F8F8F6] flex items-center justify-center p-4">
        <div className="bg-white border border-[#E4E4E0] max-w-md w-full p-8 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 bg-[#18181B] text-white flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h1 className="font-serif text-xl font-medium text-[#18181B]">
                  Správa galérie (CMS)
                </h1>
                <p className="text-xs text-[#71717A]">Autorizovaný prístup pre autora a kurátora</p>
              </div>
            </div>
            <button
              onClick={onExitAdmin}
              className="text-xs text-[#71717A] hover:text-[#18181B] underline"
            >
              Späť do galérie
            </button>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-[#71717A] mb-1.5">
                Zadajte PIN kód
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                autoFocus
                className="w-full px-4 py-3 border border-[#E4E4E0] font-mono text-center text-lg tracking-[0.4em] focus:outline-none focus:border-[#18181B]"
              />
              {pinError && <p className="text-xs text-red-600 mt-1.5">{pinError}</p>}
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-[#18181B] text-white text-sm font-medium hover:bg-zinc-800 transition"
            >
              Odomknúť administráciu
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#18181B] pb-20">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E4E4E0] px-4 md:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 border border-[#E4E4E0] hover:border-[#18181B] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Späť do expozície
            </button>
            <div>
              <h1 className="font-serif text-lg md:text-xl font-medium">
                Ateliér & Správa expozície (Admin CMS)
              </h1>
              <p className="text-xs text-[#71717A]">
                Mobilné fotenie diel, 4-bodové vyrovnanie perspektívy, rozmery v cm a pasparty
              </p>
            </div>
          </div>

          {/* Static Export / Import Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJSON}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E4E4E0] bg-[#F8F8F6] hover:border-[#18181B] transition"
              title="Exportovať kompletnú zálohu vrátane fotiek (gallery-data.json)"
            >
              <Download className="w-3.5 h-3.5" />
              Exportovať JSON
            </button>
            <button
              type="button"
              onClick={handleExportTS}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E4E4E0] bg-[#F8F8F6] hover:border-[#18181B] transition"
              title="Stiahnuť src/data/artworks.ts pre statický Cloudflare Pages deploy"
            >
              <FileCode className="w-3.5 h-3.5" />
              Exportovať artworks.ts
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E4E4E0] bg-[#F8F8F6] hover:border-[#18181B] cursor-pointer transition">
              <FolderUp className="w-3.5 h-3.5" />
              Importovať zálohu
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportJSON(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Obnoviť predvolené dáta galérie Silvia Švecová?'
                  )
                ) {
                  const res = resetGalleryStoreToDefaults();
                  onUpdateProfiles(res.profiles);
                  onUpdateArtworks(res.artworks);
                  showToast('Predvolené dáta boli obnovené.');
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#71717A] hover:text-red-600 border border-transparent hover:border-[#E4E4E0] transition"
              title="Obnoviť pôvodné dáta"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#18181B] text-white px-4 py-3 text-xs font-medium shadow-xl flex items-center gap-2 border border-zinc-700">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-6 space-y-6">
        {/* Profile Switcher Bar */}
        <section className="bg-white border border-[#E4E4E0] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase tracking-wider text-[#71717A] mr-2">
              Aktívny profil:
            </span>
            {profiles.map((prof) => {
              const active = prof.id === activeProfile.id;
              return (
                <button
                  key={prof.id}
                  onClick={() => onSelectProfile(prof.id)}
                  className={`px-4 py-2 text-xs font-medium border transition ${
                    active
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                  }`}
                >
                  {prof.name}
                  <span className="ml-2 opacity-70 font-mono">
                    ({artworks.filter((a) => a.profileId === prof.id).length})
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsNewProfileOpen(true)}
              className="px-3 py-2 text-xs font-medium border border-dashed border-[#71717A] text-[#71717A] hover:text-[#18181B] hover:border-[#18181B] inline-flex items-center gap-1.5 transition"
            >
              <UserPlus className="w-3.5 h-3.5" />+ Nový profil
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateArtwork}
            className="px-5 py-2.5 bg-[#18181B] text-white text-xs font-medium uppercase tracking-wider hover:bg-zinc-800 inline-flex items-center gap-2 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Pridať nové dielo / fotografiu
          </button>
        </section>

        {/* Active Profile Summary & Quick Edit */}
        <section className="bg-white border border-[#E4E4E0] p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-[#71717A] uppercase tracking-wider block mb-1">
              Názov & podtitul profilu
            </span>
            <p className="font-serif text-base font-medium text-[#18181B]">{activeProfile.name}</p>
            <p className="text-[#71717A] mt-0.5">{activeProfile.subtitle}</p>
          </div>
          <div>
            <span className="text-[#71717A] uppercase tracking-wider block mb-1">
              Predvolená adjustácia & Odkazy
            </span>
            <p className="font-medium">
              {activeProfile.defaultMounting === 'passepartout'
                ? 'Pasparta + Rám (Archívna tlač / Fotokoláž)'
                : `Plátno (Hĺbka ${activeProfile.defaultDepthCm} cm)`}
            </p>
            {(activeProfile.behanceUrl || activeProfile.instagramUrl) && (
              <a
                href={activeProfile.behanceUrl || activeProfile.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#18181B] underline mt-1"
              >
                {activeProfile.behanceUrl ? 'Behance portfólio autorky' : 'Instagram profil autora'}
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <div>
            <span className="text-[#71717A] uppercase tracking-wider block mb-1">
              Rozloženie v 3D expozícii
            </span>
            <div className="flex items-center gap-3 mt-1 font-mono">
              <span className="px-2 py-1 bg-[#F8F8F6] border border-[#E4E4E0]">
                Sála 1: {profileArtworks.filter((a) => a.roomIndex === 0).length}
              </span>
              <span className="px-2 py-1 bg-[#F8F8F6] border border-[#E4E4E0]">
                Sála 2: {profileArtworks.filter((a) => a.roomIndex === 1).length}
              </span>
              <span className="px-2 py-1 bg-[#F8F8F6] border border-[#E4E4E0]">
                Sála 3: {profileArtworks.filter((a) => a.roomIndex === 2).length}
              </span>
            </div>
          </div>
        </section>

        {/* Inventory Table */}
        <section className="bg-white border border-[#E4E4E0] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E4E0] text-[11px] uppercase tracking-wider text-[#71717A] bg-[#F8F8F6]">
                <th className="py-3.5 px-4">Poradie</th>
                <th className="py-3.5 px-4">Náhľad</th>
                <th className="py-3.5 px-4">Názov diela & Technika</th>
                <th className="py-3.5 px-4">Rozmery (Š × V × H)</th>
                <th className="py-3.5 px-4">Adjustácia</th>
                <th className="py-3.5 px-4">3D Sála</th>
                <th className="py-3.5 px-4">Stav</th>
                <th className="py-3.5 px-4 text-right">Akcie</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E0] text-sm">
              {profileArtworks.map((art, idx) => (
                <tr key={art.id} className="hover:bg-[#F8F8F6]/60 transition">
                  <td className="py-3.5 px-4 font-mono text-xs text-[#71717A]">
                    <div className="flex items-center gap-1">
                      <span className="w-5">{idx + 1}.</span>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveOrder(art, 'up')}
                        className="p-1 hover:text-[#18181B] disabled:opacity-25"
                        title="Posunúť vyššie"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === profileArtworks.length - 1}
                        onClick={() => handleMoveOrder(art, 'down')}
                        className="p-1 hover:text-[#18181B] disabled:opacity-25"
                        title="Posunúť nižšie"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="w-14 h-14 flex items-center justify-center">
                      <MountedArtworkFrame
                        artwork={art}
                        showShadow={false}
                        className="max-w-14 max-h-14"
                      />
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-serif font-medium text-[#18181B]">{art.title}</div>
                    <div className="text-xs text-[#71717A] line-clamp-1">{art.medium}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-[#F8F8F6] border border-[#E4E4E0]">
                        {art.category === 'photography' ? 'Fotografia' : 'Maľba'} • {art.year}
                      </span>
                      {art.instagramUrl && (
                        <a
                          href={art.instagramUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-[#71717A] hover:text-[#18181B] inline-flex items-center gap-0.5 underline"
                        >
                          IG
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs">
                    {art.dimensionsCm.width} × {art.dimensionsCm.height} × {art.dimensionsCm.depth}{' '}
                    cm
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    {art.mountingType === 'passepartout' ? (
                      <div>
                        <span className="font-medium">Pasparta + Rám</span>
                        <span className="block text-[11px] text-[#71717A]">
                          Okraj {art.passepartoutConfig?.borderWidthCm || 5} cm
                        </span>
                      </div>
                    ) : (
                      <div>
                        <span className="font-medium">Plátno (bez rámu)</span>
                        <span className="block text-[11px] text-[#71717A]">
                          Maľované boky {art.dimensionsCm.depth} cm
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <select
                      value={art.roomIndex}
                      onChange={(e) =>
                        handleQuickRoomChange(art.id, Number(e.target.value) as 0 | 1 | 2)
                      }
                      className="px-2.5 py-1.5 border border-[#E4E4E0] bg-white text-xs font-medium focus:outline-none focus:border-[#18181B]"
                    >
                      {ROOM_DEFINITIONS.map((r) => (
                        <option key={r.index} value={r.index}>
                          {r.shortName}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <select
                      value={art.status}
                      onChange={(e) =>
                        handleQuickStatusChange(art.id, e.target.value as ArtworkStatus)
                      }
                      className="px-2.5 py-1.5 border border-[#E4E4E0] bg-white text-xs font-medium focus:outline-none focus:border-[#18181B]"
                    >
                      <option value="dostupne">Dostupné</option>
                      <option value="rezervovane">Rezervované</option>
                      <option value="predane">Predané</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditArtwork(art)}
                        className="p-2 text-[#18181B] hover:bg-[#F8F8F6] border border-[#E4E4E0] transition"
                        title="Upraviť dielo / vyrovnať perspektívu"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteArtwork(art)}
                        className="p-2 text-[#71717A] hover:text-red-600 hover:bg-[#F8F8F6] border border-[#E4E4E0] transition"
                        title="Odstrániť dielo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* Create / Edit Artwork Modal */}
      {isFormOpen && editingArtwork && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 overflow-y-auto">
          <div className="bg-[#F8F8F6] border border-[#E4E4E0] w-full max-w-5xl shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-white border-b border-[#E4E4E0] px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-medium">
                  {artworks.some((a) => a.id === editingArtwork.id)
                    ? `Upraviť dielo: ${editingArtwork.title}`
                    : 'Pridať nové dielo / fotografiu'}
                </h2>
                <p className="text-xs text-[#71717A]">
                  Profil: <span className="font-medium text-[#18181B]">{activeProfile.name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  setEditingArtwork(null);
                }}
                className="p-2 text-[#71717A] hover:text-[#18181B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveArtwork} className="p-6 space-y-6">
              {/* Row 1: Original vs Cropped Previews + Camera Capture & 4-Point Perspective Tool */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white p-5 border border-[#E4E4E0]">
                <div className="lg:col-span-5 grid grid-cols-2 gap-3 bg-[#F8F8F6] p-3 border border-[#E4E4E0]">
                  <div className="flex flex-col items-center justify-between">
                    <div className="w-full h-36 flex items-center justify-center bg-white border border-[#E4E4E0] p-1 overflow-hidden">
                      <img
                        src={resolveOriginalArtworkImage(editingArtwork)}
                        alt="Pôvodný obrázok"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#71717A] mt-2 text-center">
                      Pôvodný (neorezaný)
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-between">
                    <div className="w-full h-36 flex items-center justify-center bg-white border border-[#E4E4E0] p-2 overflow-hidden">
                      <MountedArtworkFrame
                        artwork={editingArtwork}
                        className="max-w-28 max-h-28"
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#18181B] font-medium mt-2 text-center">
                      Orezaný ({editingArtwork.dimensionsCm.width} ×{' '}
                      {editingArtwork.dimensionsCm.height} cm)
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#18181B] mb-1">
                      1. Fotografia diela & 4-bodové vyrovnanie perspektívy
                    </h3>
                    <p className="text-xs text-[#71717A]">
                      Odfoťte obraz zavesený na stene alebo nahrajte súbor. Automaticky sa otvorí
                      nástroj na 4-bodové vyrovnanie perspektívy (homografia) a orezanie do presného
                      pomeru strán.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Mobile camera input */}
                    <label className="flex items-center justify-center gap-2 py-3 px-4 bg-[#18181B] text-white text-xs font-medium cursor-pointer hover:bg-zinc-800 transition">
                      <Camera className="w-4 h-4" />
                      <span>Odfotiť dielo kamerou</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileSelected(f);
                          e.target.value = '';
                        }}
                      />
                    </label>

                    {/* Standard file upload */}
                    <label className="flex items-center justify-center gap-2 py-3 px-4 bg-white border border-[#18181B] text-[#18181B] text-xs font-medium cursor-pointer hover:bg-[#F8F8F6] transition">
                      <Upload className="w-4 h-4" />
                      <span>Nahrať zo súboru (JPG/PNG/WebP)</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileSelected(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={startLiveCamera}
                      className="px-3 py-2 text-xs border border-[#E4E4E0] hover:border-[#18181B] inline-flex items-center gap-1.5 transition"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Živý hľadáčik webkamery s mriežkou
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const origSrc = resolveOriginalArtworkImage(editingArtwork);
                        setRawImageForCrop(origSrc);
                      }}
                      className="px-3 py-2 text-xs border border-[#18181B] bg-[#18181B] text-white hover:bg-zinc-800 inline-flex items-center gap-1.5 font-medium transition"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      Upraviť orez z pôvodného (4 body + náhľad)
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Dimensions in cm + Miniature Scale Preview next to 220 cm Sofa */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white p-5 border border-[#E4E4E0]">
                <div className="lg:col-span-7 space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#18181B]">
                    2. Presné fyzické rozmery v cm (Mierka 1:1 pre 3D & WebAR)
                  </h3>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                        Šírka (cm)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        step={0.5}
                        value={editingArtwork.dimensionsCm.width}
                        onChange={(e) =>
                          setEditingArtwork({
                            ...editingArtwork,
                            dimensionsCm: {
                              ...editingArtwork.dimensionsCm,
                              width: Math.max(5, Number(e.target.value)),
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-[#E4E4E0] font-mono text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                        Výška (cm)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        step={0.5}
                        value={editingArtwork.dimensionsCm.height}
                        onChange={(e) =>
                          setEditingArtwork({
                            ...editingArtwork,
                            dimensionsCm: {
                              ...editingArtwork.dimensionsCm,
                              height: Math.max(5, Number(e.target.value)),
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-[#E4E4E0] font-mono text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                        Hĺbka (cm)
                      </label>
                      <input
                        type="number"
                        min={0.5}
                        max={15}
                        step={0.5}
                        value={editingArtwork.dimensionsCm.depth}
                        onChange={(e) =>
                          setEditingArtwork({
                            ...editingArtwork,
                            dimensionsCm: {
                              ...editingArtwork.dimensionsCm,
                              depth: Math.max(0.5, Number(e.target.value)),
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-[#E4E4E0] font-mono text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] uppercase text-[#71717A] mb-1.5">
                      Rýchle formáty (Š × V cm):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {DIMENSION_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() =>
                            setEditingArtwork({
                              ...editingArtwork,
                              dimensionsCm: {
                                ...editingArtwork.dimensionsCm,
                                width: p.w,
                                height: p.h,
                              },
                            })
                          }
                          className={`px-2.5 py-1 text-xs font-mono border transition ${
                            editingArtwork.dimensionsCm.width === p.w &&
                            editingArtwork.dimensionsCm.height === p.h
                              ? 'bg-[#18181B] text-white border-[#18181B]'
                              : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Miniature Scale Preview next to 220 cm Sofa */}
                <div className="lg:col-span-5 bg-[#F2F1ED] border border-[#E4E4E0] p-4 flex flex-col justify-between items-center relative min-h-[190px]">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#71717A]">
                    Mierka voči pohovke 220 cm (strop 260 cm)
                  </span>

                  <div className="relative w-full h-32 flex flex-col items-center justify-end">
                    {/* Artwork scaled relative to 220cm sofa = 150px wide */}
                    <div
                      className="mb-3 flex items-center justify-center"
                      style={{
                        width: `${Math.max(14, Math.min(140, (editingArtwork.dimensionsCm.width / 220) * 140))}px`,
                        height: `${Math.max(14, Math.min(85, (editingArtwork.dimensionsCm.height / 220) * 140))}px`,
                      }}
                    >
                      <MountedArtworkFrame
                        artwork={editingArtwork}
                        showShadow={false}
                        className="w-full h-full"
                      />
                    </div>

                    {/* 220 cm reference sofa silhouette */}
                    <div className="w-[140px] flex flex-col items-center">
                      <div className="w-[132px] h-4 bg-[#D4D2C8] border border-[#B8B5A8] rounded-t-xs" />
                      <div className="w-[140px] h-3.5 bg-[#C2BFB4] border border-[#A8A496]" />
                      <span className="text-[9px] font-mono text-[#71717A] mt-0.5">
                        ← Pohovka 220 cm →
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 3: Mounting Configurator (Canvas vs Passepartout + Frame) */}
              <div className="bg-white p-5 border border-[#E4E4E0] space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#18181B]">
                  3. Spôsob adjustácie: Plátno vs. Pasparta s rámom
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingArtwork({ ...editingArtwork, mountingType: 'canvas' })
                    }
                    className={`p-3.5 text-left border transition ${
                      editingArtwork.mountingType === 'canvas'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0]'
                    }`}
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider">
                      Plátno (bez rámu — napnuté na blindráme)
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      Maľba na plátne alebo fotoobraz s potlačenými/maľovanými bočnými hranami
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setEditingArtwork({
                        ...editingArtwork,
                        mountingType: 'passepartout',
                        passepartoutConfig: editingArtwork.passepartoutConfig || {
                          borderWidthCm: 5,
                          matColor: '#FAF9F6',
                          frameStyle: 'black-alu',
                        },
                      })
                    }
                    className={`p-3.5 text-left border transition ${
                      editingArtwork.mountingType === 'passepartout'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0]'
                    }`}
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider">
                      Pasparta + Rám (Muzeálna adjustácia)
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      Umelecká tlač v šikmo rezanej pasparte s voliteľným rámom
                    </div>
                  </button>
                </div>

                {editingArtwork.mountingType === 'passepartout' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#E4E4E0]">
                    <div>
                      <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                        Šírka okraja pasparty (cm)
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={12}
                        step={0.5}
                        value={editingArtwork.passepartoutConfig?.borderWidthCm ?? 5}
                        onChange={(e) =>
                          setEditingArtwork({
                            ...editingArtwork,
                            passepartoutConfig: {
                              borderWidthCm: Number(e.target.value),
                              matColor:
                                editingArtwork.passepartoutConfig?.matColor || '#FAF9F6',
                              frameStyle:
                                editingArtwork.passepartoutConfig?.frameStyle || 'black-alu',
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-[#E4E4E0] font-mono text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                        Farba muzeálnej pasparty
                      </label>
                      <select
                        value={editingArtwork.passepartoutConfig?.matColor || '#FAF9F6'}
                        onChange={(e) =>
                          setEditingArtwork({
                            ...editingArtwork,
                            passepartoutConfig: {
                              borderWidthCm:
                                editingArtwork.passepartoutConfig?.borderWidthCm ?? 5,
                              matColor: e.target.value as MatColorHex,
                              frameStyle:
                                editingArtwork.passepartoutConfig?.frameStyle || 'black-alu',
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
                      >
                        {MAT_COLOR_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label} ({m.value})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                        Typ rámu
                      </label>
                      <select
                        value={editingArtwork.passepartoutConfig?.frameStyle || 'black-alu'}
                        onChange={(e) =>
                          setEditingArtwork({
                            ...editingArtwork,
                            passepartoutConfig: {
                              borderWidthCm:
                                editingArtwork.passepartoutConfig?.borderWidthCm ?? 5,
                              matColor:
                                editingArtwork.passepartoutConfig?.matColor || '#FAF9F6',
                              frameStyle: e.target.value as FrameStyle,
                            },
                          })
                        }
                        className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
                      >
                        {FRAME_STYLE_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Row 4: Metadata Fields */}
              <div className="bg-white p-5 border border-[#E4E4E0] grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                    Názov diela *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingArtwork.title}
                    onChange={(e) =>
                      setEditingArtwork({ ...editingArtwork, title: e.target.value })
                    }
                    placeholder="napr. Chromodynamics: Red"
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                      Kategória
                    </label>
                    <select
                      value={editingArtwork.category}
                      onChange={(e) =>
                        setEditingArtwork({
                          ...editingArtwork,
                          category: e.target.value as ArtworkCategory,
                        })
                      }
                      className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
                    >
                      <option value="painting">Maľba</option>
                      <option value="photography">Fotografia</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                      Rok vzniku
                    </label>
                    <input
                      type="number"
                      value={editingArtwork.year}
                      onChange={(e) =>
                        setEditingArtwork({ ...editingArtwork, year: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-[#E4E4E0] font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                    Technika / Médium
                  </label>
                  <input
                    type="text"
                    value={editingArtwork.medium}
                    onChange={(e) =>
                      setEditingArtwork({ ...editingArtwork, medium: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                      Stav dostupnosti
                    </label>
                    <select
                      value={editingArtwork.status}
                      onChange={(e) =>
                        setEditingArtwork({
                          ...editingArtwork,
                          status: e.target.value as ArtworkStatus,
                        })
                      }
                      className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
                    >
                      <option value="dostupne">Dostupné</option>
                      <option value="rezervovane">Rezervované</option>
                      <option value="predane">Predané</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                      Umiestnenie v 3D sále
                    </label>
                    <select
                      value={editingArtwork.roomIndex}
                      onChange={(e) =>
                        setEditingArtwork({
                          ...editingArtwork,
                          roomIndex: Number(e.target.value) as 0 | 1 | 2,
                        })
                      }
                      className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
                    >
                      {ROOM_DEFINITIONS.map((r) => (
                        <option key={r.index} value={r.index}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                    Odkaz na príspevok na Instagrame (URL)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={editingArtwork.instagramUrl}
                      onChange={(e) =>
                        setEditingArtwork({ ...editingArtwork, instagramUrl: e.target.value })
                      }
                      placeholder="https://www.behance.net/silviasvec1345"
                      className="flex-1 px-3 py-2 border border-[#E4E4E0] text-sm font-mono"
                    />
                    {editingArtwork.instagramUrl && (
                      <a
                        href={editingArtwork.instagramUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2 border border-[#E4E4E0] bg-[#F8F8F6] hover:border-[#18181B] text-xs inline-flex items-center gap-1"
                      >
                        Otestovať
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] uppercase text-[#71717A] mb-1">
                    Kurátorský popis / príbeh diela
                  </label>
                  <textarea
                    rows={3}
                    value={editingArtwork.description}
                    onChange={(e) =>
                      setEditingArtwork({ ...editingArtwork, description: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingArtwork(null);
                  }}
                  className="px-5 py-2.5 border border-[#E4E4E0] bg-white text-xs font-medium text-[#71717A] hover:text-[#18181B]"
                >
                  Zrušiť
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#18181B] text-white text-xs font-medium uppercase tracking-wider hover:bg-zinc-800 inline-flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  Uložiť dielo do expozície
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4-Point Perspective Homography Modal */}
      {rawImageForCrop && editingArtwork && (
        <PerspectiveCropperModal
          imageSrc={rawImageForCrop}
          widthCm={editingArtwork.dimensionsCm.width}
          heightCm={editingArtwork.dimensionsCm.height}
          onConfirm={({ hiresDataUrl, webTextureDataUrl }) => {
            setEditingArtwork({
              ...editingArtwork,
              hiresImage: hiresDataUrl,
              webTextureImage: webTextureDataUrl,
              proceduralPreset: undefined,
            });
            setRawImageForCrop(null);
            showToast('Perspektíva bola vyrovnaná a 3D textúra bola vygenerovaná.');
          }}
          onCancel={() => setRawImageForCrop(null)}
        />
      )}

      {/* Live Camera Viewfinder Modal */}
      {isCameraModalOpen && (
        <div className="fixed inset-0 z-[95] bg-black/90 flex flex-col items-center justify-center p-4">
          <div className="max-w-2xl w-full bg-[#18181B] border border-zinc-700 p-4 text-white">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono uppercase tracking-wider">
                Hľadáčik kamery — zarovnajte obraz do mriežky
              </span>
              <button onClick={stopLiveCamera} className="p-1 text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative bg-black aspect-4/3 overflow-hidden flex items-center justify-center">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-8 border-2 border-dashed border-white/60 pointer-events-none" />
            </div>
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={captureFrameFromLiveCamera}
                className="px-6 py-3 bg-white text-[#18181B] text-xs font-semibold uppercase tracking-wider hover:bg-zinc-200 inline-flex items-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Zhotoviť snímku a vyrovnať perspektívu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Profile Modal */}
      {isNewProfileOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E4E4E0] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-medium">Vytvoriť nový umelecký profil</h3>
              <button onClick={() => setIsNewProfileOpen(false)}>
                <X className="w-4 h-4 text-[#71717A]" />
              </button>
            </div>
            <form onSubmit={handleCreateProfile} className="space-y-4">
              <div>
                <label className="block text-xs uppercase text-[#71717A] mb-1">
                  Názov profilu / Meno autora *
                </label>
                <input
                  type="text"
                  required
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="napr. Ateliér Svetlo"
                  className="w-full px-3 py-2 border border-[#E4E4E0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase text-[#71717A] mb-1">Podtitul</label>
                <input
                  type="text"
                  value={newProfileSubtitle}
                  onChange={(e) => setNewProfileSubtitle(e.target.value)}
                  placeholder="napr. Autorská maľba a grafika"
                  className="w-full px-3 py-2 border border-[#E4E4E0] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase text-[#71717A] mb-1">
                    Predvolená kategória
                  </label>
                  <select
                    value={newProfileCategory}
                    onChange={(e) => setNewProfileCategory(e.target.value as ArtworkCategory)}
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
                  >
                    <option value="painting">Maľba</option>
                    <option value="photography">Fotografia</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs uppercase text-[#71717A] mb-1">
                    Predvolená adjustácia
                  </label>
                  <select
                    value={newProfileMounting}
                    onChange={(e) => setNewProfileMounting(e.target.value as MountingType)}
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
                  >
                    <option value="canvas">Plátno</option>
                    <option value="passepartout">Pasparta + Rám</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewProfileOpen(false)}
                  className="px-4 py-2 text-xs border border-[#E4E4E0]"
                >
                  Zrušiť
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs bg-[#18181B] text-white font-medium"
                >
                  Vytvoriť profil
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
