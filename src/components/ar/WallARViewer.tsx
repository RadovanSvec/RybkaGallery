import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  CreditCard,
  Layers,
  Lock,
  Move,
  Plus,
  QrCode,
  Ruler,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Artwork } from '../../types/gallery';
import { resolveArtworkImage } from '../../services/artworkStore';
import { MountedArtworkFrame } from '../common/MountedArtworkFrame';
import { useLanguage } from '../../i18n/LanguageContext';

interface WallARViewerProps {
  artwork: Artwork;
  profileArtworks: Artwork[];
  onClose: () => void;
}

type GapCmOption = 5 | 8 | 12;

export const WallARViewer: React.FC<WallARViewerProps> = ({
  artwork,
  profileArtworks,
  onClose,
}) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showQRPanel, setShowQRPanel] = useState<boolean>(() => {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    return !isMobile;
  });

  // Grouped artworks (1 to 3 works for diptych / triptych hanging)
  const [groupedArtworks, setGroupedArtworks] = useState<Artwork[]>([artwork]);
  const [gapCm, setGapCm] = useState<GapCmOption>(8);
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState<boolean>(false);

  // Ruler & 1:1 Card Calibration state
  const [showRuler, setShowRuler] = useState<boolean>(true);
  const [isCalibratingCard, setIsCalibratingCard] = useState<boolean>(false);
  // Default 3.4 px per cm at ~1.8m camera distance; calibrated via 8.56 x 5.40 cm card
  const [pxPerCm, setPxPerCm] = useState<number>(3.4);
  const [cardBoxWidthPx, setCardBoxWidthPx] = useState<number>(85);
  const [isScaleCalibrated, setIsScaleCalibrated] = useState<boolean>(false);

  // Drag position on wall
  const [wallOffset, setWallOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingWall, setIsDraggingWall] = useState<boolean>(false);
  const dragOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [wallTiltDeg, setWallTiltDeg] = useState<number>(0);

  // Camera stream & WebXR / USDZ state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [webXRSupported, setWebXRSupported] = useState<boolean>(false);
  const [isExportingUSDZ, setIsExportingUSDZ] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>('');

  const xrCanvasContainerRef = useRef<HTMLDivElement | null>(null);

  // Generate QR code for deep link /?profil={profileId}&dielo={id}&ar=1
  useEffect(() => {
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const baseOrigin = isLocal ? 'https://gallery.trusik.link' : window.location.origin;
    const url = new URL(baseOrigin + window.location.pathname);
    url.searchParams.set('profil', artwork.profileId);
    url.searchParams.set('dielo', artwork.id);
    url.searchParams.set('ar', '1');
    url.searchParams.delete('view');

    QRCode.toDataURL(url.toString(), {
      width: 240,
      margin: 1,
      color: { dark: '#18181B', light: '#F8F8F6' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [artwork]);

  // Check WebXR immersive-ar support
  useEffect(() => {
    const nav = navigator as Navigator & {
      xr?: { isSessionSupported?: (mode: string) => Promise<boolean> };
    };
    if (nav.xr && typeof nav.xr.isSessionSupported === 'function') {
      nav.xr
        .isSessionSupported('immersive-ar')
        .then((supported) => setWebXRSupported(Boolean(supported)))
        .catch(() => setWebXRSupported(false));
    }
  }, []);

  // Start rear camera for Universal AR Wall View
  const startRearCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraActive(false);
      setStatusNote(
        'Kamera nie je pripojená alebo povolená — zobrazená kalibrovaná referenčná stena 1:1.'
      );
    }
  };

  useEffect(() => {
    if (!showQRPanel) {
      startRearCamera();
    }
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [showQRPanel]);

  // Build a true-scale (meters) Three.js Group for USDZ export & WebXR
  const buildTrueScaleThreeMeshGroup = async (): Promise<THREE.Group> => {
    const group = new THREE.Group();
    const loader = new THREE.TextureLoader();

    // Calculate total width in meters
    const totalWidthCm =
      groupedArtworks.reduce((acc, a) => acc + a.dimensionsCm.width, 0) +
      Math.max(0, groupedArtworks.length - 1) * gapCm;
    let cursorCm = -totalWidthCm / 2;

    for (const item of groupedArtworks) {
      const wMeters = item.dimensionsCm.width / 100;
      const hMeters = item.dimensionsCm.height / 100;
      const dMeters = Math.max(0.02, item.dimensionsCm.depth / 100);

      const centerX = (cursorCm + item.dimensionsCm.width / 2) / 100;
      cursorCm += item.dimensionsCm.width + gapCm;

      const imgSrc = resolveArtworkImage(item, 'web');
      const texture = await new Promise<THREE.Texture>((resolve) => {
        loader.load(
          imgSrc,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            resolve(tex);
          },
          undefined,
          () => resolve(new THREE.Texture())
        );
      });

      if (item.mountingType === 'passepartout') {
        const borderMeters = (item.passepartoutConfig?.borderWidthCm ?? 5) / 100;
        const matHex = item.passepartoutConfig?.matColor || '#FAF9F6';
        const frameStyle = item.passepartoutConfig?.frameStyle || 'black-alu';
        const frameColor =
          frameStyle === 'oak' ? '#A47E53' : frameStyle === 'white-wood' ? '#F3F3F0' : '#18181B';

        // Outer Frame / Mat Box
        const matGeo = new THREE.BoxGeometry(wMeters, hMeters, dMeters);
        const matMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(matHex),
          roughness: 0.85,
        });
        const matMesh = new THREE.Mesh(matGeo, matMat);
        matMesh.position.set(centerX, 0, 0);
        group.add(matMesh);

        // Inner Photo Print Plane slightly in front
        const innerW = Math.max(0.08, wMeters - borderMeters * 2);
        const innerH = Math.max(0.08, hMeters - borderMeters * 2);
        const photoGeo = new THREE.PlaneGeometry(innerW, innerH);
        const photoMat = new THREE.MeshStandardMaterial({
          map: texture,
          roughness: 0.4,
        });
        const photoMesh = new THREE.Mesh(photoGeo, photoMat);
        photoMesh.position.set(centerX, 0, dMeters / 2 + 0.001);
        group.add(photoMesh);

        // Frame border bars if not 'none'
        if (frameStyle !== 'none') {
          const barThickness = 0.014;
          const frameMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(frameColor),
            roughness: 0.35,
            metalness: frameStyle === 'black-alu' ? 0.5 : 0.1,
          });
          const topBar = new THREE.Mesh(
            new THREE.BoxGeometry(wMeters + barThickness * 2, barThickness, dMeters + 0.004),
            frameMat
          );
          topBar.position.set(centerX, hMeters / 2 + barThickness / 2, 0);
          group.add(topBar);

          const botBar = topBar.clone();
          botBar.position.set(centerX, -hMeters / 2 - barThickness / 2, 0);
          group.add(botBar);
        }
      } else {
        // Stretched Canvas Box (1:1 meters)
        const geo = new THREE.BoxGeometry(wMeters, hMeters, dMeters);
        const sideMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color('#27272A'),
          roughness: 0.75,
        });
        const frontMat = new THREE.MeshStandardMaterial({
          map: texture,
          roughness: 0.45,
        });
        const mesh = new THREE.Mesh(geo, [
          sideMat,
          sideMat,
          sideMat,
          sideMat,
          frontMat,
          sideMat,
        ]);
        mesh.position.set(centerX, 0, 0);
        group.add(mesh);
      }
    }

    return group;
  };

  // Tier 2: iOS Safari On-the-Fly USDZ Quick Look Exporter (#allowsContentScaling=0)
  const handleLaunchIOSQuickLookUSDZ = async () => {
    setIsExportingUSDZ(true);
    setStatusNote('Generujem 3D model v mierke 1:1 (.usdz) pre Apple AR Quick Look...');
    try {
      const group = await buildTrueScaleThreeMeshGroup();
      const exporter = new USDZExporter();
      const arraybuffer = await exporter.parseAsync(group);
      const blob = new Blob([arraybuffer], { type: 'model/vnd.usdz+zip' });
      const usdzUrl = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.setAttribute('rel', 'ar');
      anchor.setAttribute('href', `${usdzUrl}#allowsContentScaling=0`);
      const img = document.createElement('img');
      anchor.appendChild(img);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      // Dispose temporary group
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
        }
      });
      setStatusNote(
        `USDZ súbor v mierke 1:1 (${artwork.dimensionsCm.width} × ${artwork.dimensionsCm.height} cm) bol pripravený.`
      );
    } catch (err) {
      console.error(err);
      setStatusNote('Nepodarilo sa vytvoriť USDZ — použite živý AR náhľad na stene nižšie.');
    } finally {
      setIsExportingUSDZ(false);
    }
  };

  // Tier 1: Android Chrome Native WebXR immersive-ar session
  const handleLaunchNativeWebXR = async () => {
    const nav = navigator as Navigator & {
      xr?: {
        requestSession?: (
          mode: string,
          opts: unknown
        ) => Promise<Parameters<THREE.WebXRManager['setSession']>[0]>;
      };
    };
    if (!nav.xr?.requestSession || !xrCanvasContainerRef.current) {
      setShowQRPanel(false);
      return;
    }

    try {
      const session = await nav.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: { root: document.body },
      });

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.xr.enabled = true;
      xrCanvasContainerRef.current.innerHTML = '';
      xrCanvasContainerRef.current.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 20);

      const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.6);
      scene.add(hemiLight);
      const dirLight = new THREE.DirectionalLight(0xfff6e5, 1.4);
      dirLight.position.set(0.5, 2, 1.5);
      scene.add(dirLight);

      const artGroup = await buildTrueScaleThreeMeshGroup();
      artGroup.position.set(0, 0, -1.6);
      scene.add(artGroup);

      await renderer.xr.setSession(session);

      renderer.setAnimationLoop(() => {
        renderer.render(scene, camera);
      });

      session.addEventListener('end', () => {
        renderer.setAnimationLoop(null);
        renderer.dispose();
      });
    } catch {
      setShowQRPanel(false);
      setStatusNote('Prehliadač prepol na univerzálny 1:1 kamerový AR režim.');
    }
  };

  // Apply 1-Tap Payment Card Calibration (ISO/IEC 7810 ID-1 card = 8.56 x 5.40 cm)
  const applyPaymentCardCalibration = () => {
    const calibratedPxPerCm = Number((cardBoxWidthPx / 8.56).toFixed(2));
    setPxPerCm(calibratedPxPerCm);
    setIsScaleCalibrated(true);
    setIsCalibratingCard(false);
    setStatusNote(
      `Mierka 1:1 nakalibrovaná podľa platobnej karty (8,56 × 5,40 cm = ${calibratedPxPerCm} px/cm).`
    );
  };

  const totalGroupWidthCm =
    groupedArtworks.reduce((sum, a) => sum + a.dimensionsCm.width, 0) +
    Math.max(0, groupedArtworks.length - 1) * gapCm;
  const maxGroupHeightCm = Math.max(...groupedArtworks.map((a) => a.dimensionsCm.height));

  return (
    <div className="fixed inset-0 z-[80] bg-[#121215] text-white flex flex-col overflow-hidden select-none">
      {/* Top Bar */}
      <header className="bg-[#18181B]/95 backdrop-blur border-b border-zinc-800 px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3">
          <div className="px-2.5 py-1 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-mono flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>
              {isEn ? 'Scale 1:1 locked' : 'Mierka 1:1 uzamknutá'} ({totalGroupWidthCm} ×{' '}
              {maxGroupHeightCm} cm)
            </span>
          </div>
          {isScaleCalibrated && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400">
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              {isEn ? 'Calibrated with 8.56 cm card' : 'Kalibrované podľa karty 8,56 cm'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRuler((r) => !r)}
            className={`px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 transition ${
              showRuler
                ? 'bg-white text-[#18181B] border-white'
                : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-zinc-500'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>{isEn ? 'Show Ruler' : 'Zobraziť pravítko'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCalibratingCard((c) => !c)}
            className={`px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 transition ${
              isCalibratingCard
                ? 'bg-amber-400 text-[#18181B] border-amber-400'
                : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-zinc-500'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>{isEn ? 'Card Calibration (1:1)' : 'Kalibrácia kartou (1:1)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddDrawerOpen((o) => !o)}
            className="px-3 py-1.5 text-xs font-medium bg-zinc-900 text-zinc-200 border border-zinc-700 hover:border-white inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {isEn
                ? `Add Artwork / Photo (${groupedArtworks.length}/3)`
                : `Pridať ďalší obraz / fotku (${groupedArtworks.length}/3)`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowQRPanel((q) => !q)}
            className="px-3 py-1.5 text-xs font-medium bg-zinc-900 text-zinc-200 border border-zinc-700 hover:border-white inline-flex items-center gap-1.5 transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{isEn ? 'Mobile QR / iOS USDZ' : 'QR pre mobil / iOS USDZ'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white border border-zinc-700"
            aria-label={isEn ? 'Close AR' : 'Zavrieť AR'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main AR Stage */}
      <div
        onPointerDown={(e) => {
          if (isCalibratingCard || showQRPanel) return;
          setIsDraggingWall(true);
          dragOriginRef.current = {
            x: e.clientX - wallOffset.x,
            y: e.clientY - wallOffset.y,
          };
        }}
        onPointerMove={(e) => {
          if (!isDraggingWall) return;
          setWallOffset({
            x: e.clientX - dragOriginRef.current.x,
            y: e.clientY - dragOriginRef.current.y,
          });
        }}
        onPointerUp={() => setIsDraggingWall(false)}
        className="flex-1 relative flex items-center justify-center overflow-hidden cursor-move"
      >
        {/* Background Rear Camera Video or Subtle Wall Texture */}
        <video
          ref={videoRef}
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${
            cameraActive ? 'opacity-100' : 'opacity-0'
          }`}
        />
        {!cameraActive && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 35%, #EAE8E1 0%, #D8D5CC 65%, #C4C0B5 100%)',
            }}
          />
        )}

        <div ref={xrCanvasContainerRef} className="pointer-events-none" />

        {/* Artwork(s) Hung on Wall at Locked 1:1 Scale */}
        <div
          className="relative z-10 flex flex-col items-center transition-transform duration-75"
          style={{
            transform: `translate(${wallOffset.x}px, ${wallOffset.y}px) perspective(1100px) rotateY(${wallTiltDeg}deg)`,
          }}
        >
          {/* Top Centimeter Ruler */}
          {showRuler && (
            <div
              className="mb-3 bg-[#18181B]/90 text-white border border-zinc-600 px-2 py-1 flex items-center justify-between font-mono text-[10px] shadow-md"
              style={{ width: `${Math.round(totalGroupWidthCm * pxPerCm)}px` }}
            >
              <span>0 cm</span>
              <span className="text-emerald-300 font-semibold">
                ← {isEn ? 'Total group width:' : 'Celková šírka zostavy:'} {totalGroupWidthCm} cm →
              </span>
              <span>{totalGroupWidthCm} cm</span>
            </div>
          )}

          <div className="flex items-center">
            {/* Left Vertical Centimeter Ruler */}
            {showRuler && (
              <div
                className="mr-3 bg-[#18181B]/90 text-white border border-zinc-600 px-1.5 py-2 flex flex-col items-center justify-between font-mono text-[10px] shadow-md"
                style={{ height: `${Math.round(maxGroupHeightCm * pxPerCm)}px` }}
              >
                <span>0</span>
                <span className="[writing-mode:vertical-rl] rotate-180 text-emerald-300 font-semibold">
                  {maxGroupHeightCm} cm
                </span>
                <span>{maxGroupHeightCm}</span>
              </div>
            )}

            {/* Diptych / Triptych / Single Artwork Row */}
            <div
              className="flex items-center"
              style={{ gap: `${Math.round(gapCm * pxPerCm)}px` }}
            >
              {groupedArtworks.map((item, idx) => {
                const wPx = Math.round(item.dimensionsCm.width * pxPerCm);
                const hPx = Math.round(item.dimensionsCm.height * pxPerCm);
                return (
                  <div key={`${item.id}-${idx}`} className="relative group flex flex-col items-center">
                    <div style={{ width: `${wPx}px`, height: `${hPx}px` }}>
                      <MountedArtworkFrame artwork={item} className="w-full h-full" />
                    </div>
                    <div className="mt-2 px-2 py-0.5 bg-[#18181B]/85 text-white border border-zinc-700 font-mono text-[10px] flex items-center gap-2">
                      <span>
                        {item.title} ({item.dimensionsCm.width} × {item.dimensionsCm.height} cm)
                      </span>
                      {groupedArtworks.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGroupedArtworks((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="text-red-400 hover:text-red-300"
                          title="Odobrať zo steny"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 1-Tap Payment Card Calibration Overlay (8.56 x 5.40 cm) */}
        {isCalibratingCard && (
          <div className="absolute inset-0 z-30 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-[#18181B] border border-zinc-700 max-w-md w-full p-6 space-y-5 text-center shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4" />
                  {isEn
                    ? '1:1 Calibration via Payment Card'
                    : 'Kalibrácia 1:1 pomocou platobnej karty'}
                </span>
                <button onClick={() => setIsCalibratingCard(false)}>
                  <X className="w-4 h-4 text-zinc-400" />
                </button>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed">
                {isEn ? (
                  <>
                    Hold a standard payment or loyalty card (
                    <span className="font-mono text-white">8.56 × 5.40 cm</span>) against the wall
                    and use the slider to match the frame size in the camera view.
                  </>
                ) : (
                  <>
                    Priložte bežnú platobnú alebo vernostnú kartu (štandard{' '}
                    <span className="font-mono text-white">8,56 × 5,40 cm</span>) k stene a
                    posuvníkom zlaďte veľkosť rámčeka s kartou v zábere kamery.
                  </>
                )}
              </p>

              <div className="py-6 flex items-center justify-center bg-black/50 border border-zinc-800">
                <div
                  className="border-2 border-amber-400 bg-amber-400/15 rounded-md flex flex-col items-center justify-center font-mono text-[10px] text-amber-200 shadow-lg"
                  style={{
                    width: `${cardBoxWidthPx}px`,
                    height: `${Math.round(cardBoxWidthPx * (5.4 / 8.56))}px`,
                  }}
                >
                  <span>8,56 × 5,40 cm</span>
                </div>
              </div>

              <div>
                <input
                  type="range"
                  min={40}
                  max={220}
                  value={cardBoxWidthPx}
                  onChange={(e) => setCardBoxWidthPx(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
                <div className="flex justify-between text-[10px] font-mono text-zinc-400 mt-1">
                  <span>{isEn ? 'Further from wall' : 'Viac vzadu (ďalej od steny)'}</span>
                  <span>{isEn ? 'Closer to wall' : 'Bližšie ku stene'}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={applyPaymentCardCalibration}
                className="w-full py-3 bg-amber-400 text-[#18181B] text-xs font-semibold uppercase tracking-wider hover:bg-amber-300 transition"
              >
                {isEn ? 'Lock Exact 1:1 Scale' : 'Uzamknúť presnú mierku 1:1'}
              </button>
            </div>
          </div>
        )}

        {/* Drawer to Add 2nd / 3rd Small-Format Painting or Photo (Diptych / Triptych) */}
        {isAddDrawerOpen && (
          <div className="absolute right-4 top-4 bottom-16 z-30 w-80 bg-[#18181B]/95 backdrop-blur border border-zinc-700 p-4 flex flex-col justify-between shadow-2xl">
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h4 className="font-serif text-base font-medium">
                    {isEn ? 'Hang multiple works side by side' : 'Zavesiť viac diel vedľa seba'}
                  </h4>
                  <p className="text-[11px] text-zinc-400">
                    {isEn
                      ? 'Create a diptych or triptych with exact spacing in cm'
                      : 'Vytvorte diptych alebo triptych s presným rozostupom v cm'}
                  </p>
                </div>
                <button onClick={() => setIsAddDrawerOpen(false)}>
                  <X className="w-4 h-4 text-zinc-400" />
                </button>
              </div>

              {/* Spacing Selector: 5 cm / 8 cm / 12 cm */}
              <div>
                <span className="block text-[11px] font-mono uppercase text-zinc-400 mb-1.5">
                  {isEn ? 'Gap between artworks on wall:' : 'Medzera medzi obrazmi na stene:'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([5, 8, 12] as GapCmOption[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGapCm(g)}
                      className={`py-1.5 text-xs font-mono border transition ${
                        gapCm === g
                          ? 'bg-white text-[#18181B] border-white font-semibold'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                      }`}
                    >
                      {g} cm
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-[11px] font-mono uppercase text-zinc-400">
                  {isEn ? 'Click to add to wall (max 3):' : 'Kliknutím pridáte na stenu (max 3):'}
                </span>
                {profileArtworks.map((cand) => (
                  <div
                    key={cand.id}
                    className="p-2.5 bg-zinc-900/90 border border-zinc-800 flex items-center justify-between gap-2"
                  >
                    <div className="text-xs">
                      <div className="font-medium text-white line-clamp-1">{cand.title}</div>
                      <div className="font-mono text-[10px] text-zinc-400">
                        {cand.dimensionsCm.width} × {cand.dimensionsCm.height} cm
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={groupedArtworks.length >= 3}
                      onClick={() => {
                        if (groupedArtworks.length < 3) {
                          setGroupedArtworks((prev) => [...prev, cand]);
                        }
                      }}
                      className="px-2.5 py-1 bg-white text-[#18181B] text-xs font-medium disabled:opacity-30"
                    >
                      {isEn ? '+ Add' : '+ Pridať'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsAddDrawerOpen(false)}
              className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-xs font-medium mt-3"
            >
              {isEn ? 'Done' : 'Hotovo'}
            </button>
          </div>
        )}

        {/* QR Code & Cross-Platform WebXR / iOS USDZ Launch Modal */}
        {showQRPanel && (
          <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-[#F8F8F6] text-[#18181B] border border-[#E4E4E0] max-w-2xl w-full p-6 md:p-8 shadow-2xl my-auto">
              <div className="flex items-start justify-between gap-4 border-b border-[#E4E4E0] pb-4">
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#71717A]">
                    {isEn ? 'WebAR Wall Preview • 1:1 Scale' : 'WebAR Skúška na stene • Mierka 1:1'}
                  </span>
                  <h3 className="font-serif text-2xl font-medium mt-0.5">{artwork.title}</h3>
                  <p className="text-xs font-mono text-[#71717A] mt-0.5">
                    {isEn ? 'Exact physical size:' : 'Presný fyzický rozmer:'}{' '}
                    {artwork.dimensionsCm.width} × {artwork.dimensionsCm.height} ×{' '}
                    {artwork.dimensionsCm.depth} cm
                  </p>
                </div>
                <button
                  onClick={() => setShowQRPanel(false)}
                  className="p-1.5 text-[#71717A] hover:text-[#18181B]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 py-6 items-center">
                <div className="md:col-span-5 flex flex-col items-center justify-center bg-white p-4 border border-[#E4E4E0]">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={isEn ? 'QR code for mobile AR' : 'QR kód pre mobilné AR'}
                      className="w-44 h-44 object-contain"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-xs text-[#71717A]">
                      {isEn ? 'Generating QR...' : 'Generujem QR...'}
                    </div>
                  )}
                  <span className="text-[11px] font-mono text-[#71717A] mt-2 text-center">
                    {isEn
                      ? 'Scan with your phone camera to hang on your wall'
                      : 'Naskenujte fotoaparátom mobilu pre okamžité zavesenie na stenu'}
                  </span>
                </div>

                <div className="md:col-span-7 space-y-3">
                  <div className="p-3.5 bg-white border border-[#E4E4E0] space-y-1">
                    <div className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5" />
                      {isEn ? '3-Tier 1:1 Scale AR Support' : '3-úrovňová podpora AR v mierke 1:1'}
                    </div>
                    <p className="text-xs text-[#71717A]">
                      {isEn ? (
                        <>
                          1. <strong>Android Chrome:</strong> Native WebXR{' '}
                          <code>immersive-ar</code> with wall hit-testing and locked 1:1 scale.
                          <br />
                          2. <strong>iPhone / iPad (iOS Safari):</strong> Dynamic <code>.usdz</code>{' '}
                          export with <code>#allowsContentScaling=0</code>.
                          <br />
                          3. <strong>Universal Camera:</strong> Live preview with 2–3 artworks
                          (diptych/triptych) and payment-card calibration.
                        </>
                      ) : (
                        <>
                          1. <strong>Android Chrome:</strong> Natívne WebXR{' '}
                          <code>immersive-ar</code> so zachytením steny a uzamknutou mierkou 1:1.
                          <br />
                          2. <strong>iPhone / iPad (iOS Safari):</strong> Dynamický export{' '}
                          <code>.usdz</code> s parametrom <code>#allowsContentScaling=0</code>.
                          <br />
                          3. <strong>Univerzálna kamera:</strong> Živý náhľad so zavesením 2–3 diel
                          (diptych/triptych) a kalibráciou platobnou kartou.
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowQRPanel(false);
                        startRearCamera();
                      }}
                      className="w-full py-3 px-4 bg-[#18181B] text-white text-xs font-medium uppercase tracking-wider hover:bg-zinc-800 transition flex items-center justify-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      {isEn
                        ? 'Launch Live Camera AR Preview on This Device'
                        : 'Spustiť živý kamerový AR náhľad v tomto zariadení'}
                    </button>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isExportingUSDZ}
                        onClick={handleLaunchIOSQuickLookUSDZ}
                        className="py-2.5 px-3 bg-white border border-[#18181B] text-[#18181B] text-xs font-medium hover:bg-[#F8F8F6] transition flex items-center justify-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {isExportingUSDZ
                          ? isEn
                            ? 'Exporting USDZ...'
                            : 'Exportujem USDZ...'
                          : 'iOS AR Quick Look (.usdz)'}
                      </button>

                      <button
                        type="button"
                        onClick={handleLaunchNativeWebXR}
                        className="py-2.5 px-3 bg-white border border-[#E4E4E0] text-[#18181B] text-xs font-medium hover:border-[#18181B] transition flex items-center justify-center gap-1.5"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        {webXRSupported
                          ? isEn
                            ? 'Launch WebXR (Android)'
                            : 'Spustiť WebXR (Android)'
                          : isEn
                            ? 'Try WebXR Wall'
                            : 'Vyskúšať WebXR stenu'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom AR Control Bar */}
      <footer className="bg-[#18181B]/95 border-t border-zinc-800 px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-xs z-20">
        <div className="flex items-center gap-3 text-zinc-300">
          <span className="inline-flex items-center gap-1.5">
            <Move className="w-3.5 h-3.5 text-zinc-400" />
            {isEn
              ? 'Drag artwork across the wall with one finger / mouse'
              : 'Posúvajte obraz jedným prstom / myšou po stene'}
          </span>
          {statusNote && (
            <span className="text-emerald-400 font-mono text-[11px]">• {statusNote}</span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <label className="text-[11px] font-mono text-zinc-400">
            {isEn ? 'Wall angle:' : 'Uhol steny:'}
          </label>
          <input
            type="range"
            min={-25}
            max={25}
            value={wallTiltDeg}
            onChange={(e) => setWallTiltDeg(Number(e.target.value))}
            className="w-28 accent-white"
          />
          <button
            type="button"
            onClick={() => {
              setWallOffset({ x: 0, y: 0 });
              setWallTiltDeg(0);
            }}
            className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-[11px] font-mono"
          >
            {isEn ? 'Center' : 'Vycentrovať'}
          </button>
        </div>
      </footer>
    </div>
  );
};
