import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Check,
  ExternalLink,
  Instagram,
  Layers,
  Mail,
  Maximize2,
  Move,
  Ruler,
  Share2,
  Smartphone,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Artwork,
  FRAME_STYLE_OPTIONS,
  FrameStyle,
  MAT_COLOR_OPTIONS,
  MatColorHex,
  MountingType,
  Profile,
  ROOM_DEFINITIONS,
} from '../../types/gallery';
import { resolveArtworkImage } from '../../services/artworkStore';
import { shareOrCopy3DArtworkLink } from '../../utils/shareLink';
import { MountedArtworkFrame } from '../common/MountedArtworkFrame';
import {
  getLocalizedFrameLabel,
  getLocalizedMatLabel,
  getLocalizedRoom,
  getLocalizedStatus,
  useLanguage,
} from '../../i18n/LanguageContext';

interface ArtworkDetailModalProps {
  artwork: Artwork;
  profile: Profile;
  openedFrom3D?: boolean;
  onClose: () => void;
  onOpenAR: (artwork: Artwork) => void;
  onOpenIn3DRoom: (artwork: Artwork) => void;
}

type DetailTab = 'detail' | 'interior' | 'inquiry';

const WALL_COLORS = [
  { id: 'warm-white', labelSk: 'Teplá biela', labelEn: 'Warm White', bg: '#F4F3EF', wallTone: '#EAE8E1', textDark: true },
  { id: 'raw-concrete', labelSk: 'Surový betón', labelEn: 'Raw Concrete', bg: '#D6D5D0', wallTone: '#C8C6C0', textDark: true },
  { id: 'dark-anthracite', labelSk: 'Tmavý antracit', labelEn: 'Dark Anthracite', bg: '#222327', wallTone: '#1A1B1E', textDark: false },
  { id: 'sage-green', labelSk: 'Šalviová', labelEn: 'Sage Green', bg: '#CFD6CE', wallTone: '#C0C9BF', textDark: true },
];

export const ArtworkDetailModal: React.FC<ArtworkDetailModalProps> = ({
  artwork,
  profile,
  openedFrom3D = false,
  onClose,
  onOpenAR,
  onOpenIn3DRoom,
}) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [activeTab, setActiveTab] = useState<DetailTab>('detail');

  // Tab 1: Deep Zoom & Raking Light State
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rakingLightEnabled, setRakingLightEnabled] = useState<boolean>(false);
  const [lightPos, setLightPos] = useState<{ x: number; y: number }>({ x: 0.35, y: 0.25 });

  // Tab 2: True-Scale In-Situ Simulator State
  const [sofaWidthCm, setSofaWidthCm] = useState<number>(220);
  const [ceilingHeightCm, setCeilingHeightCm] = useState<number>(260);
  const [wallPreset, setWallPreset] = useState(WALL_COLORS[0]);
  const [simMounting, setSimMounting] = useState<MountingType>(artwork.mountingType);
  const [simBorderCm, setSimBorderCm] = useState<number>(
    artwork.passepartoutConfig?.borderWidthCm ?? 5
  );
  const [simMatColor, setSimMatColor] = useState<MatColorHex>(
    artwork.passepartoutConfig?.matColor || '#FAF9F6'
  );
  const [simFrameStyle, setSimFrameStyle] = useState<FrameStyle>(
    artwork.passepartoutConfig?.frameStyle || 'black-alu'
  );

  // Tab 3: Inquiry State
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderMsg, setSenderMsg] = useState(() =>
    isEn
      ? `Hello, I am interested in the artwork "${artwork.title}" (${artwork.dimensionsCm.width} × ${artwork.dimensionsCm.height} cm). Please share details on availability and shipping.`
      : `Dobrý deň, mám záujem o dielo „${artwork.title}“ (${artwork.dimensionsCm.width} × ${artwork.dimensionsCm.height} cm). Prosím o informáciu o dostupnosti a možnostiach doručenia.`
  );
  const [inquirySent, setInquirySent] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  const handleShare3D = async () => {
    const res = await shareOrCopy3DArtworkLink(artwork);
    setShareToast(
      res === 'shared'
        ? isEn
          ? '3D link shared'
          : '3D odkaz zdieľaný'
        : isEn
          ? '3D gallery link copied'
          : 'Odkaz do 3D galérie bol skopírovaný'
    );
    setTimeout(() => setShareToast(null), 3000);
  };

  const hiresSrc = resolveArtworkImage(artwork, 'hires');
  const roomDef = getLocalizedRoom(artwork.roomIndex, lang);

  const handleWheelZoom = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((prev) => {
      const next = Math.max(1, Math.min(4.5, Number((prev + delta).toFixed(2))));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerMoveZoom = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    if (rakingLightEnabled) {
      setLightPos({ x: relX, y: relY });
    }
    if (isDraggingPan && zoom > 1) {
      setPan({
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      });
    }
  };

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = encodeURIComponent(
      `Dopyt na dielo: ${artwork.title} (${artwork.dimensionsCm.width}×${artwork.dimensionsCm.height} cm)`
    );
    const body = encodeURIComponent(
      `Meno: ${senderName}\nE-mail: ${senderEmail}\nDielo: ${artwork.title} (${artwork.dimensionsCm.width} × ${artwork.dimensionsCm.height} × ${artwork.dimensionsCm.depth} cm)\nAdjustácia: ${
        simMounting === 'passepartout' ? 'Pasparta + Rám' : 'Plátno'
      }\n\nSpráva:\n${senderMsg}`
    );
    window.location.href = `mailto:${profile.contactEmail}?subject=${subject}&body=${body}`;
    setInquirySent(true);
  };

  // Mathematical calculation for Tab 2 (True-Scale Room Simulator)
  // Visible room wall width in viewport = max(320cm, sofaWidthCm * 1.45)
  const visibleWallWidthCm = Math.max(300, sofaWidthCm * 1.42);
  const visibleWallHeightCm = Math.max(220, Math.min(340, ceilingHeightCm));

  const artworkWidthPct = (artwork.dimensionsCm.width / visibleWallWidthCm) * 100;
  const sofaWidthPct = (sofaWidthCm / visibleWallWidthCm) * 100;
  // Standard gallery eye-level center = 145 cm from floor
  const eyeLevelFromBottomPct = (145 / visibleWallHeightCm) * 100;

  const innerPhotoWidthCm =
    simMounting === 'passepartout'
      ? Math.max(5, artwork.dimensionsCm.width - simBorderCm * 2)
      : artwork.dimensionsCm.width;
  const innerPhotoHeightCm =
    simMounting === 'passepartout'
      ? Math.max(5, artwork.dimensionsCm.height - simBorderCm * 2)
      : artwork.dimensionsCm.height;

  return (
    <div className="fixed inset-0 z-50 bg-[#F8F8F6] text-[#18181B] flex flex-col overflow-hidden">
      {/* Top Modal Header */}
      <header className="border-b border-[#E4E4E0] bg-white px-3 sm:px-4 md:px-8 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shrink-0">
        <div className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0 flex-1 lg:flex-initial">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <h2 className="font-serif text-base sm:text-lg md:text-xl font-medium text-[#18181B] truncate max-w-[48vw] sm:max-w-none">
                {artwork.title}
              </h2>
              <span
                className={`text-[10px] font-mono uppercase px-1.5 sm:px-2 py-0.5 border shrink-0 ${
                  artwork.status === 'dostupne'
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : artwork.status === 'rezervovane'
                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                      : 'bg-zinc-100 text-zinc-600 border-zinc-300'
                }`}
              >
                {getLocalizedStatus(artwork.status, lang)}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-[#71717A] font-mono truncate">
              {artwork.dimensionsCm.width} × {artwork.dimensionsCm.height} ×{' '}
              {artwork.dimensionsCm.depth} cm • {artwork.medium}
            </p>
          </div>
        </div>

        {/* Persistent Action Buttons — grouped tightly in top-right corner */}
        <div className="flex items-center gap-1 sm:gap-2 ml-auto shrink-0 lg:order-3">
          <button
            type="button"
            onClick={handleShare3D}
            className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-2 text-xs font-medium border border-[#E4E4E0] bg-white hover:border-[#18181B] transition"
            title={
              isEn
                ? 'Share direct link to this artwork in 3D gallery'
                : 'Zdieľať priamy odkaz do 3D galérie na tento obraz'
            }
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {shareToast ? shareToast : isEn ? 'Share 3D View' : 'Zdieľať 3D pohľad'}
            </span>
          </button>

          {artwork.instagramUrl && (
            <a
              href={artwork.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-2 text-xs font-medium border border-[#E4E4E0] bg-white hover:border-[#18181B] transition"
              title={isEn ? 'View on Instagram' : 'Zobraziť na Instagrame'}
            >
              <Instagram className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {isEn ? 'View on Instagram' : 'Zobraziť na Instagrame'}
              </span>
            </a>
          )}

          <button
            type="button"
            onClick={() => onOpenAR(artwork)}
            className="inline-flex items-center gap-1 px-2 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-medium bg-[#18181B] text-white hover:bg-zinc-800 transition"
            title={isEn ? 'Preview on Wall (AR)' : 'Vyskúšať na stene (AR)'}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isEn ? 'Preview on Wall (AR)' : 'Vyskúšať na stene (AR)'}
            </span>
            <span className="sm:hidden">AR</span>
          </button>

          {openedFrom3D ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium text-[#18181B] hover:bg-[#F8F8F6] border border-[#18181B] bg-white transition"
              aria-label={isEn ? 'Back to 3D' : 'Späť do 3D'}
              title={isEn ? 'Back to 3D gallery' : 'Späť do 3D galérie'}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isEn ? 'Back to 3D' : 'Späť do 3D'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 sm:p-2 text-[#71717A] hover:text-[#18181B] border border-[#E4E4E0] bg-white"
              aria-label={isEn ? 'Close detail' : 'Zavrieť detail'}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="w-full lg:w-auto lg:order-2 flex items-center border border-[#E4E4E0] bg-[#F8F8F6] p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('detail')}
            className={`flex-1 lg:flex-initial px-2 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium transition text-center whitespace-nowrap ${
              activeTab === 'detail'
                ? 'bg-[#18181B] text-white'
                : 'text-[#71717A] hover:text-[#18181B]'
            }`}
          >
            {isEn ? '1. Detail & Texture' : '1. Detail & Štruktúra'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('interior')}
            className={`flex-1 lg:flex-initial px-2 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium transition text-center whitespace-nowrap ${
              activeTab === 'interior'
                ? 'bg-[#18181B] text-white'
                : 'text-[#71717A] hover:text-[#18181B]'
            }`}
          >
            {isEn ? '2. In Interior (1:1)' : '2. V interiéri (1:1)'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('inquiry')}
            className={`flex-1 lg:flex-initial px-2 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium transition text-center whitespace-nowrap ${
              activeTab === 'inquiry'
                ? 'bg-[#18181B] text-white'
                : 'text-[#71717A] hover:text-[#18181B]'
            }`}
          >
            {isEn ? '3. Info & Inquiry' : '3. Info & Dopyt'}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto">
        {/* TAB 1: HIGH-RES DEEP ZOOM & RAKING LIGHT */}
        {activeTab === 'detail' && (
          <div className="lg:h-full flex flex-col lg:flex-row">
            <div
              onWheel={handleWheelZoom}
              onPointerDown={(e) => {
                if (zoom > 1) {
                  setIsDraggingPan(true);
                  dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
                }
              }}
              onPointerMove={handlePointerMoveZoom}
              onPointerUp={() => setIsDraggingPan(false)}
              onPointerLeave={() => setIsDraggingPan(false)}
              className="min-h-[40vh] sm:min-h-[48vh] lg:min-h-0 flex-1 relative bg-[#F0EFEA] flex items-center justify-center overflow-hidden p-5 sm:p-8 select-none cursor-grab active:cursor-grabbing"
            >
              <div
                className="relative transition-transform duration-75 ease-out flex items-center justify-center"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  maxWidth: '72vh',
                  maxHeight: '72vh',
                  width: '100%',
                }}
              >
                <MountedArtworkFrame
                  artwork={artwork}
                  resolution="hires"
                  overrideMountingType={simMounting}
                  overridePassepartout={{
                    borderWidthCm: simBorderCm,
                    matColor: simMatColor,
                    frameStyle: simFrameStyle,
                  }}
                  className="w-full h-auto max-h-[70vh]"
                />

                {/* Raking Light Directional Spotlight & Impasto Relief Shader Overlay */}
                {rakingLightEnabled && (
                  <div
                    className="absolute inset-0 pointer-events-none mix-blend-soft-light"
                    style={{
                      background: `radial-gradient(circle at ${lightPos.x * 100}% ${
                        lightPos.y * 100
                      }%, rgba(255, 250, 235, 0.85) 0%, rgba(255, 244, 214, 0.25) 36%, rgba(15, 15, 20, 0.72) 85%)`,
                    }}
                  />
                )}
                {rakingLightEnabled && (
                  <div
                    className="absolute inset-0 pointer-events-none opacity-35"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(0deg, rgba(255,255,255,0.12) 0px, rgba(0,0,0,0.14) 1px, transparent 2px), repeating-linear-gradient(90deg, rgba(255,255,255,0.1) 0px, rgba(0,0,0,0.12) 1px, transparent 2px)',
                      backgroundSize: '4px 4px',
                      boxShadow: `${(0.5 - lightPos.x) * 28}px ${
                        (0.5 - lightPos.y) * 28
                      }px 36px rgba(0,0,0,0.45)`,
                    }}
                  />
                )}
              </div>

              {/* Floating Zoom & Raking Light Toolbar */}
              <div className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-white/95 backdrop-blur border border-[#E4E4E0] px-4 py-2 shadow-lg flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(1, Number((zoom - 0.5).toFixed(2)));
                      setZoom(next);
                      if (next === 1) setPan({ x: 0, y: 0 });
                    }}
                    className="p-1.5 hover:bg-[#F8F8F6] border border-[#E4E4E0]"
                    title={isEn ? 'Zoom out' : 'Oddialiť'}
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono w-12 text-center">{zoom.toFixed(1)}×</span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(4.5, Number((z + 0.5).toFixed(2))))}
                    className="p-1.5 hover:bg-[#F8F8F6] border border-[#E4E4E0]"
                    title={
                      isEn
                        ? 'Zoom in on brushwork / grain detail'
                        : 'Priblížiť detail ťahov štetca / zrna'
                    }
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  {zoom > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(1);
                        setPan({ x: 0, y: 0 });
                      }}
                      className="px-2 py-1 text-[11px] text-[#71717A] hover:text-[#18181B]"
                    >
                      1:1
                    </button>
                  )}
                </div>

                <div className="h-4 w-px bg-[#E4E4E0]" />

                <button
                  type="button"
                  onClick={() => setRakingLightEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 border font-medium transition ${
                    rakingLightEnabled
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Raking Light Texture' : 'Bočné nasvietenie štruktúry (Raking Light)'}
                  </span>
                </button>
              </div>
            </div>

            {/* Side Curatorial Panel */}
            <aside className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-[#E4E4E0] bg-white p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#71717A]">
                  {profile.name} • {artwork.year}
                </div>
                <h3 className="font-serif text-2xl font-medium">{artwork.title}</h3>
                <p className="text-base sm:text-[17px] text-[#27272A] leading-relaxed">{artwork.description}</p>

                <div className="pt-4 border-t border-[#E4E4E0] space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#71717A]">
                      {isEn ? 'Outer dimensions:' : 'Vonkajšie rozmery:'}
                    </span>
                    <span className="font-mono font-medium">
                      {artwork.dimensionsCm.width} × {artwork.dimensionsCm.height} ×{' '}
                      {artwork.dimensionsCm.depth} cm
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#71717A]">{isEn ? 'Medium:' : 'Technika:'}</span>
                    <span className="font-medium text-right max-w-[200px]">{artwork.medium}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#71717A]">{isEn ? 'Mounting:' : 'Adjustácia:'}</span>
                    <span className="font-medium">
                      {simMounting === 'passepartout'
                        ? isEn
                          ? `Mat ${simBorderCm} cm + Frame`
                          : `Pasparta ${simBorderCm} cm + Rám`
                        : isEn
                          ? `Stretched canvas (${artwork.dimensionsCm.depth} cm)`
                          : `Napnuté plátno (${artwork.dimensionsCm.depth} cm)`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#71717A]">
                      {isEn ? '3D exhibition location:' : 'Umiestnenie v 3D expozícii:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenIn3DRoom(artwork)}
                      className="font-medium underline hover:text-zinc-600 inline-flex items-center gap-1"
                    >
                      <Box className="w-3 h-3" />
                      {roomDef.shortName}
                    </button>
                  </div>
                  {artwork.priceEur && (
                    <div className="flex justify-between pt-2 border-t border-[#E4E4E0]">
                      <span className="text-[#71717A]">
                        {isEn ? 'Collector price:' : 'Zberateľská cena:'}
                      </span>
                      <span className="font-mono text-sm font-semibold">
                        {artwork.status === 'predane'
                          ? isEn
                            ? 'Sold'
                            : 'Predané'
                          : `${artwork.priceEur} €`}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 pt-4 border-t border-[#E4E4E0]">
                <button
                  type="button"
                  onClick={() => setActiveTab('interior')}
                  className="w-full py-2.5 px-4 border border-[#18181B] text-xs font-medium hover:bg-[#18181B] hover:text-white transition flex items-center justify-center gap-2"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  {isEn
                    ? 'Simulate scale in interior (custom wall size)'
                    : 'Simulovať mierku v interiéri (vlastné rozmery steny)'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('inquiry')}
                  className="w-full py-2.5 px-4 bg-[#18181B] text-white text-xs font-medium hover:bg-zinc-800 transition flex items-center justify-center gap-2"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {isEn ? 'Inquire about artwork' : 'Mám záujem o dielo / Dopyt'}
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: TRUE-SCALE ROOM & CUSTOM DIMENSION SIMULATOR */}
        {activeTab === 'interior' && (
          <div className="h-full min-h-[560px] flex flex-col lg:flex-row">
            {/* Interactive Room Canvas */}
            <div
              className="flex-1 relative flex flex-col items-center justify-end overflow-hidden p-6 transition-colors duration-300"
              style={{ backgroundColor: wallPreset.bg }}
            >
              {/* Top Scale Badge */}
              <div className="absolute top-4 left-4 bg-white/90 backdrop-blur border border-[#E4E4E0] px-3.5 py-2 text-xs font-mono shadow-xs">
                <div className="font-semibold text-[#18181B]">
                  {isEn ? 'True Mathematical 1:1 Scale' : 'Skutočná matematická mierka 1:1'}
                </div>
                <div className="text-[11px] text-[#71717A]">
                  {isEn ? 'Artwork:' : 'Dielo:'} {artwork.dimensionsCm.width} ×{' '}
                  {artwork.dimensionsCm.height} cm • {isEn ? 'Sofa:' : 'Pohovka:'} {sofaWidthCm} cm
                  • {isEn ? 'Ceiling:' : 'Strop:'} {ceilingHeightCm} cm
                </div>
              </div>

              {/* Proportional Wall Viewport */}
              <div className="relative w-full max-w-4xl h-[440px] flex flex-col items-center justify-end">
                {/* Eye-level 145 cm guide line */}
                <div
                  className="absolute left-4 right-4 border-t border-dashed pointer-events-none flex items-center justify-end pr-2"
                  style={{
                    bottom: `${eyeLevelFromBottomPct}%`,
                    borderColor: wallPreset.textDark
                      ? 'rgba(24,24,27,0.18)'
                      : 'rgba(255,255,255,0.22)',
                  }}
                >
                  <span
                    className="text-[10px] font-mono -mt-4 px-1.5 py-0.5 rounded-xs"
                    style={{
                      color: wallPreset.textDark ? '#52525B' : '#D4D4D8',
                    }}
                  >
                    {isEn ? 'Gallery eye-level 145 cm' : 'Galerijná os 145 cm'}
                  </span>
                </div>

                {/* Artwork positioned at 145 cm center height */}
                <div
                  className="absolute flex flex-col items-center transition-all duration-200"
                  style={{
                    width: `${Math.max(6, Math.min(75, artworkWidthPct))}%`,
                    bottom: `calc(${eyeLevelFromBottomPct}% - ${
                      ((artwork.dimensionsCm.height / visibleWallHeightCm) * 440) / 2
                    }px)`,
                  }}
                >
                  <MountedArtworkFrame
                    artwork={artwork}
                    overrideMountingType={simMounting}
                    overridePassepartout={{
                      borderWidthCm: simBorderCm,
                      matColor: simMatColor,
                      frameStyle: simFrameStyle,
                    }}
                    className="w-full"
                  />
                  {/* Dimension callout label under artwork */}
                  <div className="mt-2 px-2 py-0.5 bg-white/90 text-[#18181B] border border-[#E4E4E0] font-mono text-[10px] shadow-xs whitespace-nowrap">
                    {artwork.dimensionsCm.width} × {artwork.dimensionsCm.height} cm
                  </div>
                </div>

                {/* Minimalist Reference Sofa scaled to sofaWidthCm */}
                <div
                  className="relative z-10 flex flex-col items-center transition-all duration-200"
                  style={{
                    width: `${Math.max(25, Math.min(88, sofaWidthPct))}%`,
                  }}
                >
                  {/* Sofa Backrest & Cushions */}
                  <div className="w-[92%] h-14 bg-[#E5E3DC] border border-[#C7C4B8] rounded-t-sm grid grid-cols-3 gap-1 p-1 shadow-xs">
                    <div className="bg-[#ECEAE4] border border-[#D5D2C8]" />
                    <div className="bg-[#ECEAE4] border border-[#D5D2C8]" />
                    <div className="bg-[#ECEAE4] border border-[#D5D2C8]" />
                  </div>
                  {/* Sofa Seat Base & Armrests */}
                  <div className="w-full h-9 bg-[#D8D5CA] border border-[#B8B4A6] shadow-md flex items-center justify-center">
                    <span className="font-mono text-[10px] text-[#3F3F46] bg-white/80 px-2 py-0.5 border border-[#C7C4B8]">
                      ← {isEn ? 'Reference sofa / furniture width:' : 'Referenčná šírka pohovky / nábytku:'}{' '}
                      {sofaWidthCm} cm →
                    </span>
                  </div>
                  {/* Sofa Legs */}
                  <div className="w-[90%] flex justify-between">
                    <div className="w-1.5 h-3 bg-[#27272A]" />
                    <div className="w-1.5 h-3 bg-[#27272A]" />
                  </div>
                </div>

                {/* Floor baseboard line */}
                <div className="w-full h-3 bg-[#E0DDD5] border-t border-[#C7C4B8]" />
              </div>
            </div>

            {/* Simulator Control Panel */}
            <aside className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-[#E4E4E0] bg-white p-6 space-y-6 overflow-y-auto">
              <div>
                <h3 className="font-serif text-lg font-medium">
                  {isEn ? 'Interior Scale Simulator' : 'Simulátor mierky v interiéri'}
                </h3>
                <p className="text-xs text-[#71717A] mt-0.5">
                  {isEn
                    ? 'Enter your sofa or wall width in cm to compare the true physical size of the artwork.'
                    : 'Zadajte šírku vašej pohovky alebo steny v cm a porovnajte skutočnú veľkosť diela.'}
                </p>
              </div>

              {/* Custom Room Dimension Inputs */}
              <div className="space-y-4 bg-[#F8F8F6] p-4 border border-[#E4E4E0]">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label className="font-medium text-[#18181B]">
                      {isEn
                        ? 'Sofa / reference wall width (cm):'
                        : 'Šírka pohovky / referenčnej steny (cm):'}
                    </label>
                    <input
                      type="number"
                      min={140}
                      max={350}
                      value={sofaWidthCm}
                      onChange={(e) =>
                        setSofaWidthCm(Math.max(120, Math.min(400, Number(e.target.value))))
                      }
                      className="w-20 px-2 py-1 border border-[#E4E4E0] bg-white font-mono text-xs text-right"
                    />
                  </div>
                  <input
                    type="range"
                    min={140}
                    max={350}
                    step={5}
                    value={sofaWidthCm}
                    onChange={(e) => setSofaWidthCm(Number(e.target.value))}
                    className="w-full accent-[#18181B]"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-[#71717A]">
                    <span>{isEn ? '140 cm (Armchair/console)' : '140 cm (Kreslo/komoda)'}</span>
                    <span>220 cm</span>
                    <span>350 cm</span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label className="font-medium text-[#18181B]">
                      {isEn ? 'Ceiling height (cm):' : 'Výška stropu (cm):'}
                    </label>
                    <input
                      type="number"
                      min={220}
                      max={340}
                      value={ceilingHeightCm}
                      onChange={(e) =>
                        setCeilingHeightCm(Math.max(220, Math.min(340, Number(e.target.value))))
                      }
                      className="w-20 px-2 py-1 border border-[#E4E4E0] bg-white font-mono text-xs text-right"
                    />
                  </div>
                  <input
                    type="range"
                    min={220}
                    max={340}
                    step={5}
                    value={ceilingHeightCm}
                    onChange={(e) => setCeilingHeightCm(Number(e.target.value))}
                    className="w-full accent-[#18181B]"
                  />
                </div>
              </div>

              {/* Wall Color Switcher */}
              <div className="space-y-2">
                <label className="block text-xs uppercase tracking-wider text-[#71717A]">
                  {isEn ? 'Interior Wall Color' : 'Farba steny v interiéri'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {WALL_COLORS.map((wc) => (
                    <button
                      key={wc.id}
                      type="button"
                      onClick={() => setWallPreset(wc)}
                      className={`flex items-center gap-2 p-2 text-xs border transition ${
                        wallPreset.id === wc.id
                          ? 'border-[#18181B] font-medium bg-[#F8F8F6]'
                          : 'border-[#E4E4E0] hover:border-[#71717A]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: wc.bg }}
                      />
                      <span>{isEn ? wc.labelEn : wc.labelSk}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Preview Switcher: Plátno vs. Pasparta + Rám */}
              <div className="space-y-3 pt-3 border-t border-[#E4E4E0]">
                <label className="block text-xs uppercase tracking-wider text-[#71717A] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  {isEn
                    ? 'Try mounting: Canvas vs. Passe-partout + Frame'
                    : 'Vyskúšať adjustáciu: Plátno vs. Pasparta + Rám'}
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSimMounting('canvas')}
                    className={`py-2 px-3 text-xs font-medium border transition ${
                      simMounting === 'canvas'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0]'
                    }`}
                  >
                    {isEn ? 'Canvas (frameless)' : 'Plátno (bez rámu)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimMounting('passepartout')}
                    className={`py-2 px-3 text-xs font-medium border transition ${
                      simMounting === 'passepartout'
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0]'
                    }`}
                  >
                    {isEn ? 'Passe-partout + Frame' : 'Pasparta + Rám'}
                  </button>
                </div>

                {simMounting === 'passepartout' && (
                  <div className="space-y-3 bg-[#F8F8F6] p-3.5 border border-[#E4E4E0] text-xs">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span>{isEn ? 'Mat border width:' : 'Šírka pasparty:'}</span>
                        <span className="font-mono font-medium">{simBorderCm} cm</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={10}
                        step={0.5}
                        value={simBorderCm}
                        onChange={(e) => setSimBorderCm(Number(e.target.value))}
                        className="w-full accent-[#18181B]"
                      />
                      <div className="text-[11px] text-[#71717A] font-mono mt-1">
                        {isEn ? 'Inner print cutout:' : 'Vnútorný výrez snímky:'} {innerPhotoWidthCm}{' '}
                        × {innerPhotoHeightCm} cm
                      </div>
                    </div>

                    <div>
                      <span className="block mb-1">{isEn ? 'Mat color:' : 'Odtieň pasparty:'}</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {MAT_COLOR_OPTIONS.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setSimMatColor(m.value)}
                            className={`p-1.5 text-[11px] border text-center ${
                              simMatColor === m.value
                                ? 'border-[#18181B] font-semibold bg-white'
                                : 'border-[#E4E4E0]'
                            }`}
                          >
                            {getLocalizedMatLabel(m.value, lang)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block mb-1">{isEn ? 'Frame:' : 'Rám:'}</span>
                      <select
                        value={simFrameStyle}
                        onChange={(e) => setSimFrameStyle(e.target.value as FrameStyle)}
                        className="w-full px-2.5 py-1.5 border border-[#E4E4E0] bg-white text-xs"
                      >
                        {FRAME_STYLE_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {getLocalizedFrameLabel(f.value, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* TAB 3: INFORMÁCIE & DOPYT */}
        {activeTab === 'inquiry' && (
          <div className="max-w-4xl mx-auto p-6 md:p-10 grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-5">
              <div className="bg-white p-6 border border-[#E4E4E0] flex flex-col items-center">
                <div className="w-48 h-48 flex items-center justify-center">
                  <MountedArtworkFrame
                    artwork={artwork}
                    overrideMountingType={simMounting}
                    overridePassepartout={{
                      borderWidthCm: simBorderCm,
                      matColor: simMatColor,
                      frameStyle: simFrameStyle,
                    }}
                    className="max-w-44 max-h-44"
                  />
                </div>
                <h3 className="font-serif text-lg font-medium mt-4 text-center">{artwork.title}</h3>
                <p className="text-xs font-mono text-[#71717A] mt-1">
                  {isEn ? 'Outer size:' : 'Vonkajší rozmer:'} {artwork.dimensionsCm.width} ×{' '}
                  {artwork.dimensionsCm.height} × {artwork.dimensionsCm.depth} cm
                </p>
                {simMounting === 'passepartout' && (
                  <p className="text-xs font-mono text-[#71717A]">
                    {isEn ? 'Inner print:' : 'Vnútorná tlač:'} {innerPhotoWidthCm} ×{' '}
                    {innerPhotoHeightCm} cm ({isEn ? 'mat' : 'pasparta'} {simBorderCm} cm)
                  </p>
                )}
              </div>

              <div className="bg-white p-5 border border-[#E4E4E0] space-y-2 text-xs">
                <div className="font-semibold uppercase tracking-wider text-[#18181B]">
                  {isEn ? 'Provenance & Contact' : 'Overenie pôvodu & Kontakt'}
                </div>
                <p className="text-[#71717A]">
                  {isEn ? 'Artist:' : 'Autor:'}{' '}
                  <span className="text-[#18181B] font-medium">{profile.authorName}</span>
                </p>
                <p className="text-[#71717A]">
                  {isEn
                    ? 'Each artwork is signed by the artist and delivered with a certificate of authenticity.'
                    : 'Každé dielo je signované autorom a dodávané s certifikátom autenticity.'}
                </p>
                {artwork.instagramUrl && (
                  <a
                    href={artwork.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#18181B] font-medium underline pt-1"
                  >
                    <Instagram className="w-3.5 h-3.5" />
                    {isEn ? 'Open post on Instagram' : 'Otvoriť príspevok na Instagrame'}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="md:col-span-7 bg-white p-6 md:p-8 border border-[#E4E4E0]">
              <h3 className="font-serif text-xl font-medium mb-1">
                {isEn ? 'Artwork Inquiry / Reservation' : 'Nezáväzný dopyt / Rezervácia diela'}
              </h3>
              <p className="text-xs text-[#71717A] mb-6">
                {isEn
                  ? 'Send a message directly to the artist regarding availability, personal pickup, or framing options.'
                  : 'Pošlite správu priamo autorovi ohľadom dostupnosti, osobného odberu alebo úpravy rámom.'}
              </p>

              <form onSubmit={handleInquirySubmit} className="space-y-4">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#71717A] mb-1">
                    {isEn ? 'Your Name *' : 'Vaše meno *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder={isEn ? 'John Doe' : 'Ján Novák'}
                    className="w-full px-3.5 py-2.5 border border-[#E4E4E0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#71717A] mb-1">
                    {isEn ? 'Your Email *' : 'Váš e-mail *'}
                  </label>
                  <input
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder={isEn ? 'john@example.com' : 'jan.novak@email.sk'}
                    className="w-full px-3.5 py-2.5 border border-[#E4E4E0] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider text-[#71717A] mb-1">
                    {isEn ? 'Message to Artist' : 'Správa pre autora'}
                  </label>
                  <textarea
                    rows={4}
                    value={senderMsg}
                    onChange={(e) => setSenderMsg(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#E4E4E0] text-sm"
                  />
                </div>

                {inquirySent && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>
                      {isEn
                        ? `Your email client has been opened with a pre-filled inquiry for ${profile.contactEmail}.`
                        : `Váš e-mailový klient bol otvorený s predvyplneným dopytom pre ${profile.contactEmail}.`}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-3 bg-[#18181B] text-white text-xs font-medium uppercase tracking-wider hover:bg-zinc-800 transition flex items-center justify-center gap-2"
                >
                  <Mail className="w-4 h-4" />
                  {isEn ? 'Send Inquiry to Artist' : 'Odoslať dopyt autorovi'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
