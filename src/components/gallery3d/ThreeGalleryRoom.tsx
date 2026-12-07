import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  ExternalLink,
  EyeOff,
  Footprints,
  Instagram,
  Maximize,
  Maximize2,
  Menu,
  Minimize,
  Move,
  Music,
  Play,
  Rotate3d,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Square,
  X,
} from 'lucide-react';
import { Artwork, Profile, ROOM_DEFINITIONS } from '../../types/gallery';
import { resolveArtworkImage } from '../../services/artworkStore';
import { playFootstepSound, unlockFootstepAudio } from '../../utils/footstepAudio';
import { shareOrCopy3DArtworkLink } from '../../utils/shareLink';
import {
  buildEvenRoomSlots,
  distributeArtworksByRoom,
  getGalleryPerimeterProgress,
} from '../../utils/galleryLayout';
import { getLocalizedRoom, LanguageSwitcher, useLanguage } from '../../i18n/LanguageContext';

interface ThreeGalleryRoomProps {
  profile: Profile;
  artworks: Artwork[];
  initialRoomIndex?: 0 | 1 | 2;
  initialArtworkId?: string | null;
  initialAutoTour?: boolean;
  onSelectArtworkDetail: (artwork: Artwork) => void;
  onOpenAR: (artwork: Artwork) => void;
  onExit3D: () => void;
  musicPlayerSlot?: React.ReactNode;
}

interface PlacedArtworkNode {
  artwork: Artwork;
  roomIndex: 0 | 1 | 2;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  rotationY: number;
  viewPosition: THREE.Vector3;
  viewTarget: THREE.Vector3;
}

const ROOM_CENTERS: Record<0 | 1 | 2, { x: number; z: number; yaw: number }> = {
  0: { x: 0, z: 1.5, yaw: 0 }, // Sála 1: Central Hall (20m x 9m)
  1: { x: -18, z: 0.8, yaw: 0 }, // Sála 2: West Intimate Wing (16m x 8m)
  2: { x: 19, z: 0.8, yaw: 0 }, // Sála 3: East Skylight Wing (18m x 7.5m)
};

// Smooth quintic ease-in-out ("rozbeh a dobeh")
function easeInOutQuint(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

// Smooth cubic ease-in-out
function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Generates high-craft procedural floor textures (warm gallery oak parquet + travertine tiles)
 * with both diffuse map and bump map.
 */
function createGalleryFloorTextures(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 1024;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base warm gallery parquet tone
  dCtx.fillStyle = '#C8B496';
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const plankCols = 8;
  const plankRows = 32;
  const pw = size / plankCols;
  const ph = size / plankRows;

  for (let r = 0; r < plankRows; r++) {
    for (let c = 0; c < plankCols; c++) {
      const shiftX = (r % 2) * (pw * 0.5);
      const x = ((c * pw + shiftX) % size) - pw * 0.5;
      const y = r * ph;

      // Subtle tonal variation per oak strip
      const v = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453;
      const rand = v - Math.floor(v);
      const toneShift = Math.round((rand - 0.5) * 18);

      const R = Math.min(255, Math.max(0, 202 + toneShift));
      const G = Math.min(255, Math.max(0, 182 + toneShift));
      const B = Math.min(255, Math.max(0, 152 + toneShift));

      dCtx.fillStyle = `rgb(${R},${G},${B})`;
      dCtx.fillRect(x, y, pw, ph);

      // Wood grain lines inside each plank
      dCtx.strokeStyle = `rgba(95, 72, 46, 0.08)`;
      dCtx.lineWidth = 1;
      for (let g = 2; g < ph - 2; g += 4) {
        dCtx.beginPath();
        dCtx.moveTo(x, y + g);
        dCtx.bezierCurveTo(
          x + pw * 0.33,
          y + g + (rand - 0.5) * 3,
          x + pw * 0.66,
          y + g - (rand - 0.5) * 3,
          x + pw,
          y + g
        );
        dCtx.stroke();
      }

      // Plank bevel seam
      dCtx.strokeStyle = 'rgba(72, 56, 38, 0.28)';
      dCtx.lineWidth = 1.5;
      dCtx.strokeRect(x, y, pw, ph);

      bCtx.strokeStyle = '#303030';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(x, y, pw, ph);
    }
  }

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.wrapS = THREE.RepeatWrapping;
  diffuse.wrapT = THREE.RepeatWrapping;
  diffuse.repeat.set(20, 5);

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(20, 5);

  return { diffuse, bump };
}

/**
 * Generates fine Venetian stucco / mineral gallery plaster wall textures (diffuse + bump).
 */
function createGalleryWallTextures(): {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  dCtx.fillStyle = '#F4F2EC';
  dCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle stucco plaster clouds & linen weave
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 45.12) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 91.34) * 0.5 + 0.5) * size;
    const r = 14 + (i % 38);

    const grad = dCtx.createRadialGradient(x, y, 1, x, y, r);
    const isLight = i % 2 === 0;
    grad.addColorStop(0, isLight ? 'rgba(255,255,253,0.16)' : 'rgba(222,218,208,0.16)');
    grad.addColorStop(1, 'rgba(244,242,236,0)');
    dCtx.fillStyle = grad;
    dCtx.beginPath();
    dCtx.arc(x, y, r, 0, Math.PI * 2);
    dCtx.fill();

    const bGrad = bCtx.createRadialGradient(x, y, 1, x, y, r * 0.7);
    bGrad.addColorStop(0, isLight ? 'rgba(165,165,165,0.22)' : 'rgba(95,95,95,0.22)');
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fine architectural vertical joint lines & micro-grain
  dCtx.strokeStyle = 'rgba(210, 206, 196, 0.24)';
  dCtx.lineWidth = 1;
  for (let x = 0; x < size; x += 128) {
    dCtx.beginPath();
    dCtx.moveTo(x, 0);
    dCtx.lineTo(x, size);
    dCtx.stroke();
  }

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.wrapS = THREE.RepeatWrapping;
  diffuse.wrapT = THREE.RepeatWrapping;
  diffuse.repeat.set(8, 2);

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(8, 2);

  return { diffuse, bump };
}

/**
 * Renders a legible museum description plaque texture to mount directly beneath each painting.
 */
function createArtworkPlaqueTexture(artwork: Artwork, maxAnisotropy = 4): THREE.CanvasTexture {
  const scale = 2;
  const logicalW = 768;
  const logicalH = 300;
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // High-contrast pure white museum card with crisp charcoal frame
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, logicalW, logicalH);

  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, logicalW - 16, logicalH - 16);

  // Accent bar on left
  ctx.fillStyle = '#09090B';
  ctx.fillRect(26, 28, 8, logicalH - 56);

  // Title (auto-wrapped across up to 2 lines so long titles never clip)
  ctx.fillStyle = '#09090B';
  const maxTitleW = logicalW - 96;
  const titleWords = artwork.title.split(/\s+/);
  let titleFontSize = 31;
  ctx.font = `600 ${titleFontSize}px Georgia, serif`;
  if (ctx.measureText(artwork.title).width > maxTitleW) {
    titleFontSize = 25;
    ctx.font = `600 ${titleFontSize}px Georgia, serif`;
  }

  let tLine1 = '';
  let tLine2 = '';
  for (const w of titleWords) {
    if (!tLine2 && ctx.measureText((tLine1 + ' ' + w).trim()).width <= maxTitleW) {
      tLine1 = (tLine1 + ' ' + w).trim();
    } else {
      const cand = (tLine2 + ' ' + w).trim();
      if (ctx.measureText(cand).width <= maxTitleW) {
        tLine2 = cand;
      } else if (!tLine2) {
        tLine2 = w;
      } else {
        tLine2 = tLine2.slice(0, -1) + '…';
        break;
      }
    }
  }

  let metaStartY = 104;
  if (tLine2) {
    ctx.fillText(tLine1, 52, 56);
    ctx.fillText(tLine2, 52, 86);
    metaStartY = 118;
  } else {
    ctx.fillText(tLine1 || artwork.title, 52, 66);
  }

  // Dimensions & Medium
  ctx.fillStyle = '#27272A';
  ctx.font = '600 20px monospace';
  const dimText = `${artwork.dimensionsCm.width} × ${artwork.dimensionsCm.height} × ${artwork.dimensionsCm.depth} cm  •  ${artwork.year}`;
  ctx.fillText(dimText, 52, metaStartY);

  ctx.fillStyle = '#18181B';
  let mediumFontSize = 19;
  const maxMediumW = logicalW - 96;
  ctx.font = `italic ${mediumFontSize}px Georgia, serif`;
  while (mediumFontSize > 13 && ctx.measureText(artwork.medium).width > maxMediumW) {
    mediumFontSize -= 1;
    ctx.font = `italic ${mediumFontSize}px Georgia, serif`;
  }
  ctx.fillText(artwork.medium, 52, metaStartY + 28, maxMediumW);

  // Divider
  const divY = metaStartY + 42;
  ctx.strokeStyle = '#D4D4D8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(52, divY);
  ctx.lineTo(logicalW - 40, divY);
  ctx.stroke();

  // Wrapped curatorial description (up to 3 lines)
  ctx.fillStyle = '#09090B';
  ctx.font = '400 19px system-ui, -apple-system, sans-serif';
  const words = artwork.description.split(/\s+/);
  let line = '';
  let y = divY + 30;
  const maxWidth = logicalW - 96;
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line !== '') {
      ctx.fillText(line.trim(), 52, y);
      line = words[i] + ' ';
      y += 25;
      lineCount++;
      if (lineCount >= 2 && tLine2) break;
      if (lineCount >= 3) break;
    } else {
      line = testLine;
    }
  }
  if (lineCount < (tLine2 ? 2 : 3) && line.trim()) {
    ctx.fillText(line.trim(), 52, y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Creates a soft warm golden light pool texture to project onto the wall around/under each picture light.
 */
function createPictureLightPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 175, 16, 256, 256, 250);
  grad.addColorStop(0, 'rgba(255, 245, 218, 0.36)');
  grad.addColorStop(0.35, 'rgba(255, 240, 204, 0.18)');
  grad.addColorStop(0.7, 'rgba(255, 236, 195, 0.05)');
  grad.addColorStop(1, 'rgba(255, 236, 195, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

// Soft warm LED backlight halo radiating from behind the painting onto the wall
function createBacklightHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 48, 256, 256, 252);
  grad.addColorStop(0, 'rgba(255, 224, 160, 0.95)');
  grad.addColorStop(0.45, 'rgba(255, 214, 140, 0.65)');
  grad.addColorStop(0.75, 'rgba(255, 200, 120, 0.24)');
  grad.addColorStop(1, 'rgba(255, 190, 110, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Builds a sculptural, minimalist 3D silhouette of a standing gallery visitor.
 */
function createStandingVisitorSilhouette(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  silhouetteMat: THREE.Material,
  shadowMat: THREE.Material,
  heightScale = 1.0
): THREE.Group {
  const visitor = new THREE.Group();

  // Floor contact shadow disc
  const shadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.32, 20)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  visitor.add(shadow);

  const bodyGroup = new THREE.Group();
  bodyGroup.scale.setScalar(heightScale);
  visitor.add(bodyGroup);

  // Legs (two sleek tapered cylinders)
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.042, 0.82, 12));
  const leftLeg = new THREE.Mesh(legGeo, silhouetteMat);
  leftLeg.position.set(-0.085, 0.41, 0);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, silhouetteMat);
  rightLeg.position.set(0.085, 0.41, 0.02);
  bodyGroup.add(rightLeg);

  // Sculptural coat / torso (lathe or tapered cylinder + rounded shoulders)
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.185, 0.145, 0.66, 16));
  const torso = new THREE.Mesh(torsoGeo, silhouetteMat);
  torso.position.set(0, 1.11, 0);
  torso.scale.set(1.0, 1.0, 0.62);
  bodyGroup.add(torso);

  // Rounded shoulder cap
  const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.185, 16, 12));
  const shoulders = new THREE.Mesh(shoulderGeo, silhouetteMat);
  shoulders.position.set(0, 1.41, 0);
  shoulders.scale.set(1.05, 0.38, 0.62);
  bodyGroup.add(shoulders);

  // Contemplative folded/resting arms silhouette
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.038, 0.52, 10));
  const leftArm = new THREE.Mesh(armGeo, silhouetteMat);
  leftArm.position.set(-0.19, 1.14, 0.02);
  leftArm.rotation.z = 0.08;
  leftArm.rotation.x = -0.15;
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, silhouetteMat);
  rightArm.position.set(0.19, 1.14, 0.03);
  rightArm.rotation.z = -0.08;
  rightArm.rotation.x = -0.22;
  bodyGroup.add(rightArm);

  // Neck
  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.055, 0.1, 12));
  const neck = new THREE.Mesh(neckGeo, silhouetteMat);
  neck.position.set(0, 1.5, 0);
  bodyGroup.add(neck);

  // Head (slightly tilted upward toward artwork)
  const headGeo = trackGeo(new THREE.SphereGeometry(0.105, 18, 16));
  const head = new THREE.Mesh(headGeo, silhouetteMat);
  head.position.set(0, 1.64, 0.01);
  head.scale.set(0.88, 1.08, 0.95);
  bodyGroup.add(head);

  return visitor;
}

/**
 * Computes a multi-waypoint floor path between two positions in the 3-room gallery
 * so the visitor walks smoothly through the portal doorways rather than clipping walls.
 */
function buildGalleryWalkingWaypoints(
  startPos: THREE.Vector3,
  endPos: THREE.Vector3,
  pullBackPos?: THREE.Vector3 | null
): THREE.Vector3[] {
  const getRoom = (x: number): 0 | 1 | 2 => {
    if (x < -5.05) return 1;
    if (x > 5.05) return 2;
    return 0;
  };

  const y = endPos.y;
  const pts: THREE.Vector3[] = [startPos.clone()];

  const usePullBack =
    pullBackPos &&
    pullBackPos.distanceTo(startPos) > 0.08 &&
    pullBackPos.distanceTo(endPos) > 0.35;

  if (usePullBack && pullBackPos) {
    pts.push(pullBackPos.clone());
  }

  const routeStart = usePullBack && pullBackPos ? pullBackPos : startPos;
  const startRoom = getRoom(routeStart.x);
  const endRoom = getRoom(endPos.x);

  if (startRoom !== endRoom) {
    // Route smoothly through the North or South lane of the 2.6m portal opening (z in [-1.3, 1.3])
    // so perimeter walks stay on the same side without unnecessary detours across the center.
    const portalZ =
      routeStart.z < -0.8 && endPos.z < -0.8
        ? -0.45
        : routeStart.z > 0.8 && endPos.z > 0.8
          ? 0.45
          : 0.0;
    const crossHallZ = routeStart.z < 0 && endPos.z < 0 ? -1.05 : 1.05;

    if (startRoom === 1 && endRoom === 0) {
      pts.push(new THREE.Vector3(-5.8, y, portalZ));
      pts.push(new THREE.Vector3(-4.2, y, portalZ));
    } else if (startRoom === 0 && endRoom === 1) {
      pts.push(new THREE.Vector3(-4.2, y, portalZ));
      pts.push(new THREE.Vector3(-5.8, y, portalZ));
    } else if (startRoom === 2 && endRoom === 0) {
      pts.push(new THREE.Vector3(5.8, y, portalZ));
      pts.push(new THREE.Vector3(4.2, y, portalZ));
    } else if (startRoom === 0 && endRoom === 2) {
      pts.push(new THREE.Vector3(4.2, y, portalZ));
      pts.push(new THREE.Vector3(5.8, y, portalZ));
    } else if (startRoom === 1 && endRoom === 2) {
      pts.push(new THREE.Vector3(-5.8, y, portalZ));
      pts.push(new THREE.Vector3(0.0, y, crossHallZ));
      pts.push(new THREE.Vector3(5.8, y, portalZ));
    } else if (startRoom === 2 && endRoom === 1) {
      pts.push(new THREE.Vector3(5.8, y, portalZ));
      pts.push(new THREE.Vector3(0.0, y, crossHallZ));
      pts.push(new THREE.Vector3(-5.8, y, portalZ));
    }
  } else {
    // Same room: add a gentle curved midpoint away from walls & central bench
    const mid = routeStart.clone().lerp(endPos, 0.5).setY(y);
    const dist = routeStart.distanceTo(endPos);
    if (routeStart.z * endPos.z < -0.5) {
      const benchCenterX = ROOM_CENTERS[startRoom].x;
      mid.x = benchCenterX + (routeStart.x >= benchCenterX ? 1.85 : -1.85);
      mid.z = 0;
      pts.push(mid);
    } else if (dist > 2.5) {
      // Pull slightly toward intermediate corridor so visitor steps back from wall before walking sideways
      mid.z = mid.z * 0.65;
      pts.push(mid);
    }
  }

  pts.push(endPos.clone());

  // Smoothly interpolate height across all waypoints from startPos.y to endPos.y so there is zero vertical snap
  if (pts.length > 2) {
    for (let i = 1; i < pts.length - 1; i++) {
      const frac = i / (pts.length - 1);
      pts[i].y = THREE.MathUtils.lerp(startPos.y, endPos.y, frac);
    }
  }

  return pts;
}

export const ThreeGalleryRoom: React.FC<ThreeGalleryRoomProps> = ({
  profile,
  artworks,
  initialRoomIndex = 0,
  initialArtworkId = null,
  initialAutoTour = false,
  onSelectArtworkDetail,
  onOpenAR,
  onExit3D,
  musicPlayerSlot,
}) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [topMenuCollapsed, setTopMenuCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [bottomMenuCollapsed, setBottomMenuCollapsed] = useState<boolean>(false);
  const [cleanMode, setCleanMode] = useState<boolean>(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const fullscreenRootRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const mobileAutoFsAttemptedRef = useRef<boolean>(false);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // Attempt automatic fullscreen on mobile when entering 3D gallery
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      const el = fullscreenRootRef.current as
        | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
        | null;
      if (el?.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (el?.webkitRequestFullscreen) {
        el.webkitRequestFullscreen().catch(() => {});
      }
    }
  }, []);

  const exitFullscreenIfNeeded = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore if browser restricts fullscreen exit
    }
  };

  const toggleFullscreen = async () => {
    const el = fullscreenRootRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
      | null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else if (el) {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
    } catch {
      // Ignore if browser restricts fullscreen
    }
  };

  const profileArtworks = useMemo(
    () => artworks.filter((a) => a.profileId === profile.id).sort((a, b) => a.order - b.order),
    [artworks, profile.id]
  );

  const [activeRoom, setActiveRoom] = useState<0 | 1 | 2>(initialRoomIndex);
  const [selectedArtwork, setSelectedArtwork] = useState<Artwork | null>(null);
  const [hoveredArtwork, setHoveredArtwork] = useState<Artwork | null>(null);
  const hoveredArtworkIdRef = useRef<string | null>(null);
  const cursorDomRef = useRef<HTMLDivElement | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
      /iPad|iPhone|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  });
  const isTouchDeviceRef = useRef<boolean>(isTouchDevice);
  useEffect(() => {
    isTouchDeviceRef.current = isTouchDevice;
  }, [isTouchDevice]);

  const [mobileCountdownInfo, setMobileCountdownInfo] = useState<{
    artworkId: string;
    secondsLeft: number;
  } | null>(null);
  const [realPhotoOverlay, setRealPhotoOverlay] = useState<{
    src: string;
    title: string;
    left: number;
    top: number;
    width: number;
    height: number;
    visible: boolean;
  } | null>(null);
  const realPhotoLoadedSrcRef = useRef<string | null>(null);
  const [realPhotoImgReady, setRealPhotoImgReady] = useState<boolean>(false);
  const countdownBannerRef = useRef<HTMLButtonElement | null>(null);
  const walkToCountdownTargetRef = useRef<(() => void) | null>(null);
  const promoteArtworkToHiresRef = useRef<((artworkId: string) => void) | null>(null);
  const [footstepsEnabled, setFootstepsEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('gallery_3d_settings_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.footstepsEnabled === 'boolean') return parsed.footstepsEnabled;
      }
    } catch {
      // ignore storage errors
    }
    return true;
  });
  const footstepsEnabledRef = useRef<boolean>(footstepsEnabled);
  useEffect(() => {
    footstepsEnabledRef.current = footstepsEnabled;
  }, [footstepsEnabled]);

  // Live Atmosphere & Lighting Sliders + Retractable Panels (settings closed by default!)
  const [savedSettings] = useState<Record<string, unknown>>(() => {
    try {
      const raw = localStorage.getItem('gallery_3d_settings_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [ambientLevel, setAmbientLevel] = useState<number>(() =>
    typeof savedSettings.ambientLevel === 'number' ? savedSettings.ambientLevel : 0.3
  );
  const [pictureLightLevel, setPictureLightLevel] = useState<number>(() =>
    typeof savedSettings.pictureLightLevel === 'number' ? savedSettings.pictureLightLevel : 2.0
  );
  const [floorDarkness, setFloorDarkness] = useState<number>(() =>
    typeof savedSettings.floorDarkness === 'number' ? savedSettings.floorDarkness : 39
  );
  const [autoBrightnessEnabled, setAutoBrightnessEnabled] = useState<boolean>(() =>
    typeof savedSettings.autoBrightnessEnabled === 'boolean'
      ? savedSettings.autoBrightnessEnabled
      : true
  );
  const [autoBrightnessStrength, setAutoBrightnessStrength] = useState<number>(() =>
    typeof savedSettings.autoBrightnessStrength === 'number'
      ? savedSettings.autoBrightnessStrength
      : 65
  );
  const [plaqueBrightness, setPlaqueBrightness] = useState<number>(() =>
    typeof savedSettings.plaqueBrightness === 'number' ? savedSettings.plaqueBrightness : 60
  );
  const [plaqueScale, setPlaqueScale] = useState<number>(() =>
    typeof savedSettings.plaqueScale === 'number' ? savedSettings.plaqueScale : 100
  );

  const autoBrightnessEnabledRef = useRef<boolean>(autoBrightnessEnabled);
  const autoBrightnessStrengthRef = useRef<number>(autoBrightnessStrength);
  const plaqueBrightnessRef = useRef<number>(plaqueBrightness);
  const plaqueScaleRef = useRef<number>(plaqueScale);
  useEffect(() => {
    autoBrightnessEnabledRef.current = autoBrightnessEnabled;
  }, [autoBrightnessEnabled]);
  useEffect(() => {
    autoBrightnessStrengthRef.current = autoBrightnessStrength;
  }, [autoBrightnessStrength]);
  useEffect(() => {
    plaqueBrightnessRef.current = plaqueBrightness;
  }, [plaqueBrightness]);
  useEffect(() => {
    plaqueScaleRef.current = plaqueScale;
  }, [plaqueScale]);

  const [backlightLevel, setBacklightLevel] = useState<number>(() =>
    typeof savedSettings.backlightLevel === 'number' ? savedSettings.backlightLevel : 45
  );
  const backlightLevelRef = useRef<number>(backlightLevel);
  useEffect(() => {
    backlightLevelRef.current = backlightLevel;
  }, [backlightLevel]);

  const [artworkGamma, setArtworkGamma] = useState<number>(() =>
    typeof savedSettings.artworkGamma === 'number' ? savedSettings.artworkGamma : 1.2
  );
  const artworkGammaRef = useRef<number>(artworkGamma);
  useEffect(() => {
    artworkGammaRef.current = artworkGamma;
  }, [artworkGamma]);

  const [visitorHeightCm, setVisitorHeightCm] = useState<number>(() =>
    typeof savedSettings.visitorHeightCm === 'number' ? savedSettings.visitorHeightCm : 165
  );
  const visitorHeightMRef = useRef<number>(visitorHeightCm / 100);
  useEffect(() => {
    visitorHeightMRef.current = visitorHeightCm / 100;
  }, [visitorHeightCm]);

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<boolean>(false);
  const settingsPanelRef = useRef<HTMLDivElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (settingsPanelRef.current?.contains(target)) return;
      if (settingsButtonRef.current?.contains(target)) return;
      setSettingsOpen(false);
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown, true);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    };
  }, [settingsOpen]);
  const [controlsOpen, setControlsOpen] = useState<boolean>(false);
  const [minimapOpen, setMinimapOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [musicOpen, setMusicOpen] = useState<boolean>(false);

  // Mobile Gyroscope & Forward/Backward touch movement + Share toast
  const [gyroEnabled, setGyroEnabled] = useState<boolean>(false);
  const gyroEnabledRef = useRef<boolean>(false);
  useEffect(() => {
    gyroEnabledRef.current = gyroEnabled;
  }, [gyroEnabled]);
  // Guided Auto-Tour State (default 4s dwell per artwork, interrupted by touch/drag)
  const [autoTourActive, setAutoTourActive] = useState<boolean>(false);
  const autoTourActiveRef = useRef<boolean>(false);
  useEffect(() => {
    autoTourActiveRef.current = autoTourActive;
  }, [autoTourActive]);
  const [tourStepNumber, setTourStepNumber] = useState<number>(1);

  const [autoTourDwellSec, setAutoTourDwellSec] = useState<number>(() =>
    typeof savedSettings.autoTourDwellSec === 'number' ? savedSettings.autoTourDwellSec : 4
  );
  const autoTourDwellSecRef = useRef<number>(autoTourDwellSec);
  useEffect(() => {
    autoTourDwellSecRef.current = autoTourDwellSec;
  }, [autoTourDwellSec]);

  const [artworkZoomDurationSec, setArtworkZoomDurationSec] = useState<number>(() => {
    if (typeof savedSettings.artworkZoomDurationSec === 'number') {
      return Math.max(0, Math.min(6, savedSettings.artworkZoomDurationSec));
    }
    if (savedSettings.artworkZoomToFill === false) return 0;
    return 2;
  });
  const artworkZoomDurationSecRef = useRef<number>(artworkZoomDurationSec);
  useEffect(() => {
    artworkZoomDurationSecRef.current = artworkZoomDurationSec;
  }, [artworkZoomDurationSec]);

  // Automatically persist all 3D gallery settings so they are restored on the next visit
  useEffect(() => {
    try {
      localStorage.setItem(
        'gallery_3d_settings_v1',
        JSON.stringify({
          footstepsEnabled,
          ambientLevel,
          pictureLightLevel,
          floorDarkness,
          autoBrightnessEnabled,
          autoBrightnessStrength,
          plaqueBrightness,
          plaqueScale,
          backlightLevel,
          artworkGamma,
          autoTourDwellSec,
          visitorHeightCm,
          artworkZoomDurationSec,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    footstepsEnabled,
    ambientLevel,
    pictureLightLevel,
    floorDarkness,
    autoBrightnessEnabled,
    autoBrightnessStrength,
    plaqueBrightness,
    plaqueScale,
    backlightLevel,
    artworkGamma,
    autoTourDwellSec,
    visitorHeightCm,
    artworkZoomDurationSec,
  ]);

  const handleStepArtworkRef = useRef<(delta: number) => void>(() => {});

  const mobileMoveDirRef = useRef<-1 | 0 | 1>(0);
  const mobileStrafeDirRef = useRef<-1 | 0 | 1>(0);
  const [shareToast, setShareToast] = useState<string | null>(null);

  const handleShare3D = async (art: Artwork) => {
    const res = await shareOrCopy3DArtworkLink(art);
    setShareToast(
      res === 'shared'
        ? isEn
          ? '3D link shared'
          : '3D odkaz zdieľaný'
        : isEn
          ? '3D link copied to clipboard'
          : '3D odkaz skopírovaný do schránky'
    );
    setTimeout(() => setShareToast(null), 3000);
  };

  const toggleGyro = async () => {
    if (gyroEnabled) {
      setGyroEnabled(false);
      return;
    }
    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DevOrient && typeof DevOrient.requestPermission === 'function') {
      try {
        const perm = await DevOrient.requestPermission();
        if (perm === 'granted') {
          setGyroEnabled(true);
        }
      } catch {
        // Permission denied or unavailable
      }
    } else {
      setGyroEnabled(true);
    }
  };

  const ambientLevelRef = useRef<number>(0.3);
  const pictureLightLevelRef = useRef<number>(2.0);
  const floorDarknessRef = useRef<number>(39);

  useEffect(() => {
    ambientLevelRef.current = ambientLevel;
  }, [ambientLevel]);
  useEffect(() => {
    pictureLightLevelRef.current = pictureLightLevel;
  }, [pictureLightLevel]);
  useEffect(() => {
    floorDarknessRef.current = floorDarkness;
  }, [floorDarkness]);

  const [hudCamPose, setHudCamPose] = useState<{ x: number; z: number; yaw: number }>({
    x: ROOM_CENTERS[initialRoomIndex].x,
    z: ROOM_CENTERS[initialRoomIndex].z,
    yaw: 0,
  });
  const camPosRef = useRef<{ x: number; z: number }>({
    x: ROOM_CENTERS[initialRoomIndex].x,
    z: ROOM_CENTERS[initialRoomIndex].z,
  });

  // Compute wall placements across the 3 connected architectural rooms
  const placedNodes = useMemo<PlacedArtworkNode[]>(() => {
    const nodes: PlacedArtworkNode[] = [];
    const eyeHeightY = 1.72;

    // Stand close enough that artwork + description plaque fill ~80% of viewport without clipping the top
    const computeCloseViewMetrics = (art: Artwork) => {
      const hMeters = art.dimensionsCm.height / 100;
      const wMeters = art.dimensionsCm.width / 100;
      const plaqueH = Math.max(0.38, Math.min(0.56, wMeters * 0.72)) * (300 / 768);
      const totalVertical = hMeters + plaqueH + 0.24;
      const dist = Math.max(0.85, totalVertical / 0.88, (wMeters + 0.16) / 0.96);
      const targetY = eyeHeightY - plaqueH * 0.2;
      return { dist, targetY };
    };

    const roomBuckets = distributeArtworksByRoom(profileArtworks);

    for (const roomIndex of [0, 1, 2] as const) {
      const roomArtworks = roomBuckets[roomIndex];
      const slots = buildEvenRoomSlots(roomIndex, roomArtworks.length);

      roomArtworks.slice(0, slots.length).forEach((art, idx) => {
        const slot = slots[idx];
        const pos = new THREE.Vector3(slot.x, eyeHeightY, slot.z);
        const normal = new THREE.Vector3(slot.nx, 0, slot.nz);
        const { dist, targetY } = computeCloseViewMetrics(art);
        nodes.push({
          artwork: art,
          roomIndex,
          position: pos,
          normal,
          rotationY: slot.rotY,
          viewPosition: pos.clone().addScaledVector(normal, dist),
          viewTarget: pos.clone().setY(targetY),
        });
      });
    }

    // Sort globally along the single continuous clockwise gallery perimeter so cross-room transitions
    // always advance in one direction to the nearest adjacent artwork through each portal.
    return nodes.sort(
      (a, b) =>
        getGalleryPerimeterProgress(a.roomIndex, a.position.x, a.position.z, a.normal.x, a.normal.z) -
        getGalleryPerimeterProgress(b.roomIndex, b.position.x, b.position.z, b.normal.x, b.normal.z)
    );
  }, [profileArtworks]);

  // Ref for triggering slow natural walking transitions from UI / keyboard
  const walkToRef = useRef<
    | ((
        targetPos: THREE.Vector3,
        lookTarget: THREE.Vector3,
        artwork?: Artwork | null,
        targetNode?: PlacedArtworkNode | null
      ) => void)
    | null
  >(null);

  const handleWalkToRoom = useCallback((roomIdx: 0 | 1 | 2) => {
    setActiveRoom(roomIdx);
    setSelectedArtwork(null);
    const center = ROOM_CENTERS[roomIdx];
    const pos = new THREE.Vector3(center.x, 1.65, center.z);
    const look = new THREE.Vector3(center.x, 1.66, center.z - 3.5);
    walkToRef.current?.(pos, look, null, null);
  }, []);

  const handleWalkToArtwork = useCallback((node: PlacedArtworkNode) => {
    setActiveRoom(node.roomIndex);
    setSelectedArtwork(node.artwork);
    walkToRef.current?.(node.viewPosition, node.viewTarget, node.artwork, node);
  }, []);

  const selectedArtworkRef = useRef<Artwork | null>(null);
  useEffect(() => {
    selectedArtworkRef.current = selectedArtwork;
    if (selectedArtwork) {
      promoteArtworkToHiresRef.current?.(selectedArtwork.id);
    }
  }, [selectedArtwork]);

  const handleStepArtwork = useCallback(
    (delta: number) => {
      if (placedNodes.length === 0) return;
      if (autoTourActiveRef.current) {
        setTourStepNumber(
          (prev) => ((prev - 1 + delta + placedNodes.length) % placedNodes.length) + 1
        );
      }
      const currentArt = selectedArtworkRef.current;
      const currentIdx = currentArt
        ? placedNodes.findIndex((n) => n.artwork.id === currentArt.id)
        : -1;

      if (currentIdx === -1) {
        // Start from the nearest artwork in the room where the visitor is currently standing
        const { x: camX, z: camZ } = camPosRef.current;
        const currentRoom: 0 | 1 | 2 = camX < -5.05 ? 1 : camX > 5.05 ? 2 : 0;
        const roomNodes = placedNodes.filter((n) => n.roomIndex === currentRoom);
        const candidates = roomNodes.length > 0 ? roomNodes : placedNodes;

        let nearest = candidates[0];
        let minDistSq = Infinity;
        for (const node of candidates) {
          const dx = node.position.x - camX;
          const dz = node.position.z - camZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            nearest = node;
          }
        }
        handleWalkToArtwork(nearest);
        return;
      }

      const nextIdx = (currentIdx + delta + placedNodes.length) % placedNodes.length;
      handleWalkToArtwork(placedNodes[nextIdx]);
    },
    [placedNodes, handleWalkToArtwork]
  );

  useEffect(() => {
    handleStepArtworkRef.current = handleStepArtwork;
  }, [handleStepArtwork]);

  const toggleAutoTour = () => {
    unlockFootstepAudio();
    if (autoTourActive) {
      autoTourActiveRef.current = false;
      setAutoTourActive(false);
    } else {
      // Collapse all menus, disable gyro, reset counter to #1, and start tour from the nearest artwork
      setTopMenuCollapsed(true);
      setSettingsOpen(false);
      setControlsOpen(false);
      setMusicOpen(false);
      setMinimapOpen(false);
      if (gyroEnabledRef.current) {
        gyroEnabledRef.current = false;
        setGyroEnabled(false);
      }
      setTourStepNumber(1);
      autoTourActiveRef.current = true;
      setAutoTourActive(true);

      if (placedNodes.length > 0) {
        const { x: camX, z: camZ } = camPosRef.current;
        const currentRoom: 0 | 1 | 2 = camX < -5.05 ? 1 : camX > 5.05 ? 2 : 0;
        const roomNodes = placedNodes.filter((n) => n.roomIndex === currentRoom);
        const candidates = roomNodes.length > 0 ? roomNodes : placedNodes;
        let nearest = candidates[0];
        let minDistSq = Infinity;
        for (const node of candidates) {
          const dx = node.position.x - camX;
          const dz = node.position.z - camZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            nearest = node;
          }
        }
        handleWalkToArtwork(nearest);
      }
    }
  };

  // Keyboard shortcuts '<' (or ',') for Previous Artwork and '>' (or '.') for Next Artwork
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '>' || e.key === '.' || e.code === 'Period') {
        e.preventDefault();
        handleStepArtwork(1);
      } else if (e.key === '<' || e.key === ',' || e.code === 'Comma') {
        e.preventDefault();
        handleStepArtwork(-1);
      } else if (e.code === 'KeyF' || e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setCleanMode((v) => !v);
      } else if (e.key === 'Escape') {
        setCleanMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStepArtwork]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposableTextures.push(t);
      return t;
    };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EAE6DF');
    scene.fog = new THREE.FogExp2('#EAE6DF', 0.015);

    const camera = new THREE.PerspectiveCamera(
      58,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.25,
      65
    );

    const startCenter = ROOM_CENTERS[initialRoomIndex];
    const baseCamPos = new THREE.Vector3(startCenter.x, visitorHeightMRef.current, startCenter.z);
    camera.position.copy(baseCamPos);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2.0);
    let currentPixelRatio = maxPixelRatio;
    renderer.setPixelRatio(currentPixelRatio);
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = false;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // ========================================================================
    // 1. MUSEUM AMBIENT & FAST ROOM-LEVEL LIGHTING (60 FPS SHADER)
    // ========================================================================
    const ambientLight = new THREE.AmbientLight(0xfffaf0, 1.25);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xfffdf9, 0xb8a996, 0.9);
    hemiLight.position.set(0, 4.2, 0);
    scene.add(hemiLight);

    // Warm ceiling room fill lights (two per hall) + 1 dynamic focus SpotLight
    const hallLights: [number, number][] = [
      [-4.8, 0],
      [4.8, 0],
      [-21.5, 0],
      [-14.5, 0],
      [14.5, 0],
      [23.0, 0],
    ];
    const hallPointLights: THREE.PointLight[] = [];
    hallLights.forEach(([lx, lz]) => {
      const pLight = new THREE.PointLight(0xfff4df, 16, 20, 1.35);
      pLight.position.set(lx, 3.8, lz);
      scene.add(pLight);
      hallPointLights.push(pLight);
    });

    const dynamicFocusSpot = new THREE.SpotLight(0xfff1d0, 0, 8.5, Math.PI / 3.0, 0.96, 1.0);
    dynamicFocusSpot.position.set(0, 4.0, 0);
    scene.add(dynamicFocusSpot);
    scene.add(dynamicFocusSpot.target);

    // ========================================================================
    // 2. RICH PROCEDURAL TEXTURES FOR FLOOR (OAK PARQUET) & WALLS (STUCCO)
    // ========================================================================
    const floorTextures = createGalleryFloorTextures();
    trackTex(floorTextures.diffuse);
    trackTex(floorTextures.bump);

    const wallTextures = createGalleryWallTextures();
    trackTex(wallTextures.diffuse);
    trackTex(wallTextures.bump);

    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: wallTextures.diffuse,
        bumpMap: wallTextures.bump,
        bumpScale: 0.012,
        roughness: 0.84,
        metalness: 0.02,
      })
    );
    const baseboardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#23211F'),
        roughness: 0.45,
        metalness: 0.1,
      })
    );
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTextures.diffuse,
        bumpMap: floorTextures.bump,
        bumpScale: 0.015,
        roughness: 0.46,
        metalness: 0.08,
      })
    );
    const ceilingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#F8F7F3'),
        roughness: 0.9,
      })
    );
    const trackBlackMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#18181B'),
        roughness: 0.32,
        metalness: 0.68,
      })
    );
    const pictureLightBrassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#2A2622'),
        roughness: 0.28,
        metalness: 0.78,
      })
    );
    const oakWoodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#9C7449'),
        roughness: 0.48,
      })
    );
    const concreteBenchMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#CECBC3'),
        roughness: 0.72,
      })
    );
    const emissiveCoveMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FFF8E8'),
      })
    );

    const wallH = 4.2;
    const wallT = 0.24;

    const addWallSegment = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      withBaseboard = true
    ) => {
      const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), wallMat);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      scene.add(mesh);

      if (withBaseboard) {
        const baseH = 0.085;
        const baseMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(w + 0.014, baseH, d + 0.014)),
          baseboardMat
        );
        baseMesh.position.set(x, baseH / 2, z);
        scene.add(baseMesh);

        // Top crown shadow molding
        const crownMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(w + 0.01, 0.04, d + 0.01)),
          baseboardMat
        );
        crownMesh.position.set(x, wallH - 0.02, z);
        scene.add(crownMesh);
      }
    };

    // Continuous Textured Parquet Floor & Ceiling (covers x in [-26..28], z in [-4.5..4.5])
    const floorMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 14)), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(1, 0, 0);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const ceilingMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 14)), ceilingMat);
    ceilingMesh.rotation.x = Math.PI / 2;
    ceilingMesh.position.set(1, wallH, 0);
    scene.add(ceilingMesh);

    // --- SÁLA 1 (Central Hall: x in [-10, 10], z in [-4.5, 4.5]) ---
    addWallSegment(0, wallH / 2, -4.5, 20.2, wallH, wallT);
    addWallSegment(0, wallH / 2, 4.5, 20.2, wallH, wallT);

    // West Portal (x = -10) to Sála 2
    addWallSegment(-10, wallH / 2, -2.9, wallT, wallH, 3.2);
    addWallSegment(-10, wallH / 2, 2.9, wallT, wallH, 3.2);
    addWallSegment(-10, 3.7, 0, wallT, 1.0, 2.6, false);

    // East Portal (x = +10) to Sála 3
    addWallSegment(10, wallH / 2, -2.9, wallT, wallH, 3.2);
    addWallSegment(10, wallH / 2, 2.9, wallT, wallH, 3.2);
    addWallSegment(10, 3.7, 0, wallT, 1.0, 2.6, false);

    // --- SÁLA 2 (Komorná sála — West Wing: x in [-26, -10], z in [-4.0, 4.0]) ---
    addWallSegment(-18, wallH / 2, -4.0, 16.2, wallH, wallT);
    addWallSegment(-18, wallH / 2, 4.0, 16.2, wallH, wallT);
    addWallSegment(-26, wallH / 2, 0, wallT, wallH, 8.2);

    // --- SÁLA 3 (Svetelná galéria — East Wing: x in [10, 28], z in [-3.75, 3.75]) ---
    addWallSegment(19, wallH / 2, -3.75, 18.2, wallH, wallT);
    addWallSegment(19, wallH / 2, 3.75, 18.2, wallH, wallT);
    addWallSegment(28, wallH / 2, 0, wallT, wallH, 7.7);

    // Overhead Skylight Louvers in Sála 3
    const skylightFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12.2, 0.08, 3.1)),
      emissiveCoveMat
    );
    skylightFrame.position.set(19, wallH - 0.03, 0);
    scene.add(skylightFrame);
    for (let lx = 13.4; lx <= 24.6; lx += 0.8) {
      const louver = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.05, 0.16, 3.05)),
        wallMat
      );
      louver.position.set(lx, wallH - 0.08, 0);
      scene.add(louver);
    }

    // Minimalist Gallery Benches
    const addGalleryBench = (bx: number, bz: number, length = 2.2) => {
      const seat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(length, 0.07, 0.58)),
        oakWoodMat
      );
      seat.position.set(bx, 0.44, bz);
      seat.castShadow = true;
      seat.receiveShadow = true;
      scene.add(seat);

      const legL = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.41, 0.5)),
        concreteBenchMat
      );
      legL.position.set(bx - length * 0.36, 0.205, bz);
      scene.add(legL);

      const legR = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.41, 0.5)),
        concreteBenchMat
      );
      legR.position.set(bx + length * 0.36, 0.205, bz);
      scene.add(legR);
    };
    addGalleryBench(-4.2, 0.2, 2.6);
    addGalleryBench(4.2, 0.2, 2.6);
    addGalleryBench(-21.5, 0.0, 2.2);
    addGalleryBench(-14.5, 0.0, 2.2);
    addGalleryBench(15.5, 0.0, 2.4);
    addGalleryBench(22.5, 0.0, 2.4);

    // Ceiling Lighting Tracks
    const addCeilingTrackSystem = (cx: number, rx: number, rz: number) => {
      const trackNorth = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(rx, 0.04, 0.05)),
        trackBlackMat
      );
      trackNorth.position.set(cx, wallH - 0.06, -rz + 1.15);
      scene.add(trackNorth);

      const trackSouth = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(rx, 0.04, 0.05)),
        trackBlackMat
      );
      trackSouth.position.set(cx, wallH - 0.06, rz - 1.15);
      scene.add(trackSouth);
    };
    addCeilingTrackSystem(0, 17.6, 4.5);
    addCeilingTrackSystem(-18, 13.8, 4.0);
    addCeilingTrackSystem(19, 15.6, 3.75);

    // ========================================================================
    // 3. STANDING VISITOR SILHOUETTES (Subtle, Low-Contrast Gallery Silhouettes)
    // ========================================================================
    const visitorMatPrimary = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#9A968E'),
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.24,
      })
    );
    const visitorMatSecondary = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ABA79F'),
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.2,
      })
    );
    const visitorShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#18181B'),
        transparent: true,
        opacity: 0.08,
      })
    );

    const visitorConfigurations = [
      // Sála 1: Visitors admiring works across the main hall
      { x: -4.5, z: -2.0, rotY: 0.08, scale: 1.0, mat: visitorMatPrimary },
      { x: 3.8, z: -1.9, rotY: -0.18, scale: 0.96, mat: visitorMatSecondary },
      { x: 1.8, z: 1.8, rotY: Math.PI + 0.22, scale: 1.02, mat: visitorMatPrimary },
      // Sála 2: Visitors in the intimate wing
      { x: -21.0, z: -1.65, rotY: 0.12, scale: 0.97, mat: visitorMatSecondary },
      { x: -15.2, z: 1.45, rotY: Math.PI - 0.2, scale: 1.01, mat: visitorMatPrimary },
      // Sála 3: Visitors in the skylight wing
      { x: 15.5, z: -1.55, rotY: -0.1, scale: 0.99, mat: visitorMatSecondary },
      { x: 23.5, z: 0.65, rotY: -Math.PI / 2 + 0.1, scale: 1.03, mat: visitorMatPrimary },
    ];

    const animatedVisitors: { group: THREE.Group; phase: number; baseRotY: number }[] = [];
    visitorConfigurations.forEach((vc, idx) => {
      const vGroup = createStandingVisitorSilhouette(
        trackGeo,
        vc.mat,
        visitorShadowMat,
        vc.scale
      );
      vGroup.position.set(vc.x, 0, vc.z);
      vGroup.rotation.y = vc.rotY;
      scene.add(vGroup);
      animatedVisitors.push({ group: vGroup, phase: idx * 1.3, baseRotY: vc.rotY });
    });

    // ========================================================================
    // 4. ARTWORKS, DEDICATED PICTURE LIGHTS ABOVE & DESCRIPTION PLAQUES BELOW
    // ========================================================================
    const interactiveMeshes: {
      mesh: THREE.Object3D;
      node: PlacedArtworkNode;
      holder: THREE.Group;
      artTopY: number;
    }[] = [];
    const artworkBrightnessTargets: {
      mat: THREE.MeshStandardMaterial;
      baseLift: number;
    }[] = [];
    const highlightTargets: {
      artworkId: string;
      artRingMat: THREE.MeshBasicMaterial;
      plaqueRingMat: THREE.MeshBasicMaterial;
      plaqueFrontMat: THREE.MeshStandardMaterial;
      plaqueMesh: THREE.Mesh;
      plaqueRingMesh: THREE.Mesh;
      basePlaqueH: number;
      artBottomY: number;
      fixturePos: THREE.Vector3;
      targetPos: THREE.Vector3;
      factor: number;
    }[] = [];
    const textureLoader = new THREE.TextureLoader();

    // On-demand hires texture promotion for focused/selected artwork (with small LRU cache to protect mobile VRAM)
    const artworkTextureTargets = new Map<
      string,
      {
        artwork: Artwork;
        webUrl: string;
        webTex: THREE.Texture;
        hiresTex: THREE.Texture | null;
        hiresLoading: boolean;
        mat: THREE.MeshStandardMaterial;
      }
    >();
    const hiresLruQueue: string[] = [];
    const MAX_HIRES_CACHE = 3;

    const promoteArtworkToHires = (artworkId: string) => {
      const entry = artworkTextureTargets.get(artworkId);
      if (!entry || entry.hiresLoading) return;
      if (entry.hiresTex) {
        // Refresh LRU position & ensure material uses hiresTex
        const idx = hiresLruQueue.indexOf(artworkId);
        if (idx !== -1) hiresLruQueue.splice(idx, 1);
        hiresLruQueue.push(artworkId);
        if (entry.mat.map !== entry.hiresTex) {
          entry.mat.map = entry.hiresTex;
          entry.mat.emissiveMap = entry.hiresTex;
          entry.mat.needsUpdate = true;
        }
        return;
      }

      const hiresUrl = resolveArtworkImage(entry.artwork, 'hires');
      if (!hiresUrl || hiresUrl === entry.webUrl) return;

      entry.hiresLoading = true;
      textureLoader.load(
        hiresUrl,
        (loadedHires) => {
          entry.hiresLoading = false;
          loadedHires.colorSpace = THREE.SRGBColorSpace;
          loadedHires.anisotropy = maxAnisotropy;
          loadedHires.minFilter = THREE.LinearMipmapLinearFilter;
          loadedHires.magFilter = THREE.LinearFilter;
          entry.hiresTex = loadedHires;
          entry.mat.map = loadedHires;
          entry.mat.emissiveMap = loadedHires;
          entry.mat.needsUpdate = true;

          const idx = hiresLruQueue.indexOf(artworkId);
          if (idx !== -1) hiresLruQueue.splice(idx, 1);
          hiresLruQueue.push(artworkId);

          while (hiresLruQueue.length > MAX_HIRES_CACHE) {
            const evictId = hiresLruQueue.shift()!;
            if (evictId === artworkId) continue;
            const evictEntry = artworkTextureTargets.get(evictId);
            if (evictEntry?.hiresTex) {
              evictEntry.mat.map = evictEntry.webTex;
              evictEntry.mat.emissiveMap = evictEntry.webTex;
              evictEntry.mat.needsUpdate = true;
              evictEntry.hiresTex.dispose();
              evictEntry.hiresTex = null;
            }
          }
        },
        undefined,
        () => {
          entry.hiresLoading = false;
        }
      );
    };
    promoteArtworkToHiresRef.current = promoteArtworkToHires;

    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#18181B'),
        transparent: true,
        opacity: 0.24,
      })
    );

    const lampLensMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FFF5D6'),
      })
    );

    const lightPoolTex = trackTex(createPictureLightPoolTexture());
    const lightPoolMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: lightPoolTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    const lightConeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FFF2CC'),
        transparent: true,
        opacity: 0.065,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    const backlightTex = trackTex(createBacklightHaloTexture());
    const backlightMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: backlightTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    const artworkGammaUniform = { value: artworkGammaRef.current };
    const applyArtworkGammaShader = (mat: THREE.MeshStandardMaterial) => {
      mat.customProgramCacheKey = () => 'artwork-gamma-v1';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uArtworkGamma = artworkGammaUniform;
        shader.fragmentShader =
          'uniform float uArtworkGamma;\n' +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `#include <map_fragment>
               diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / max(uArtworkGamma, 0.1)));`
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#ifdef USE_EMISSIVEMAP
                 vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
                 emissiveColor.rgb = pow(max(emissiveColor.rgb, vec3(0.0)), vec3(1.0 / max(uArtworkGamma, 0.1)));
                 totalEmissiveRadiance *= emissiveColor.rgb;
               #endif`
            );
      };
    };

    placedNodes.forEach((node) => {
      const { artwork, position, normal, rotationY } = node;
      const wMeters = artwork.dimensionsCm.width / 100;
      const hMeters = artwork.dimensionsCm.height / 100;
      const dMeters = Math.max(0.03, artwork.dimensionsCm.depth / 100);

      const holder = new THREE.Group();
      holder.position.copy(position);
      holder.rotation.y = rotationY;
      scene.add(holder);

      // A. Soft Diffused Warm Wall-Wash Glow behind & around the painting
      const poolMesh = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(wMeters * 2.15, hMeters * 2.05)),
        lightPoolMat
      );
      poolMesh.position.set(0, 0.08, 0.002);
      holder.add(poolMesh);

      // A2. Warm LED Backlight Halo directly behind the canvas onto the wall
      const backlightMesh = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(wMeters + 0.34, hMeters + 0.34)),
        backlightMat
      );
      backlightMesh.position.set(0, 0, 0.003);
      holder.add(backlightMesh);

      // B. Soft Contact Shadow directly behind the artwork
      const contactShadow = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(wMeters + 0.09, hMeters + 0.09)),
        shadowMat
      );
      contactShadow.position.set(0.015, -0.025, 0.004);
      holder.add(contactShadow);

      // C. Load Artwork Texture & Analyze Luminance for Automatic Brightness Balancing
      const imgUrl = resolveArtworkImage(artwork, 'web');
      const brightnessEntry = {
        mat: null as unknown as THREE.MeshStandardMaterial,
        baseLift: 0.48,
      };
      const artTex = trackTex(
        textureLoader.load(imgUrl, (loadedTex) => {
          try {
            const img = loadedTex.image as HTMLImageElement | HTMLCanvasElement | undefined;
            if (img) {
              const sampleC = document.createElement('canvas');
              sampleC.width = 16;
              sampleC.height = 16;
              const sCtx = sampleC.getContext('2d');
              if (sCtx) {
                sCtx.drawImage(img, 0, 0, 16, 16);
                const px = sCtx.getImageData(0, 0, 16, 16).data;
                let sumLum = 0;
                for (let i = 0; i < px.length; i += 4) {
                  sumLum += (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
                }
                const avgLum = sumLum / (px.length / 4);
                // Darker artworks automatically get higher lift; bright ones get gentler lift
                brightnessEntry.baseLift = Math.max(
                  0.28,
                  Math.min(0.95, 0.36 + (0.58 - avgLum) * 0.95)
                );
              }
            }
          } catch {
            // Keep default baseLift
          }
        })
      );
      artTex.colorSpace = THREE.SRGBColorSpace;
      artTex.anisotropy = maxAnisotropy;
      artTex.minFilter = THREE.LinearMipmapLinearFilter;
      artTex.magFilter = THREE.LinearFilter;

      if (artwork.mountingType === 'passepartout') {
        const borderMeters = (artwork.passepartoutConfig?.borderWidthCm ?? 5) / 100;
        const matHex = artwork.passepartoutConfig?.matColor || '#FAF9F6';
        const frameStyle = artwork.passepartoutConfig?.frameStyle || 'black-alu';
        const frameHex =
          frameStyle === 'oak'
            ? '#A47E53'
            : frameStyle === 'white-wood'
              ? '#F3F3F0'
              : '#18181B';

        const matBoardMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(matHex),
            roughness: 0.85,
          })
        );
        const matBoardMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(wMeters, hMeters, dMeters)),
          matBoardMat
        );
        matBoardMesh.position.set(0, 0, dMeters / 2 + 0.014);
        holder.add(matBoardMesh);

        const innerW = Math.max(0.1, wMeters - borderMeters * 2);
        const innerH = Math.max(0.1, hMeters - borderMeters * 2);
        const printMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: artTex,
            emissive: new THREE.Color('#FFFFFF'),
            emissiveMap: artTex,
            emissiveIntensity: 0.35,
            roughness: 0.36,
            metalness: 0.04,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          })
        );
        applyArtworkGammaShader(printMat);
        brightnessEntry.mat = printMat;
        artworkBrightnessTargets.push(brightnessEntry);
        artworkTextureTargets.set(artwork.id, {
          artwork,
          webUrl: imgUrl,
          webTex: artTex,
          hiresTex: null,
          hiresLoading: false,
          mat: printMat,
        });
        const printMesh = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(innerW, innerH)),
          printMat
        );
        printMesh.position.set(0, 0, dMeters + 0.022);
        holder.add(printMesh);

        if (frameStyle !== 'none') {
          const fBarT = 0.02;
          const frameMat = trackMat(
            new THREE.MeshStandardMaterial({
              color: new THREE.Color(frameHex),
              roughness: 0.32,
              metalness: frameStyle === 'black-alu' ? 0.55 : 0.08,
            })
          );
          const topBar = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(wMeters + fBarT * 2, fBarT, dMeters + 0.01)),
            frameMat
          );
          topBar.position.set(0, hMeters / 2 + fBarT / 2, dMeters / 2 + 0.005);
          holder.add(topBar);

          const botBar = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(wMeters + fBarT * 2, fBarT, dMeters + 0.01)),
            frameMat
          );
          botBar.position.set(0, -hMeters / 2 - fBarT / 2, dMeters / 2 + 0.005);
          holder.add(botBar);

          const leftBar = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(fBarT, hMeters, dMeters + 0.01)),
            frameMat
          );
          leftBar.position.set(-wMeters / 2 - fBarT / 2, 0, dMeters / 2 + 0.005);
          holder.add(leftBar);

          const rightBar = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(fBarT, hMeters, dMeters + 0.01)),
            frameMat
          );
          rightBar.position.set(wMeters / 2 + fBarT / 2, 0, dMeters / 2 + 0.005);
          holder.add(rightBar);
        }

        interactiveMeshes.push({ mesh: matBoardMesh, node, holder, artTopY: hMeters / 2 });
        interactiveMeshes.push({ mesh: printMesh, node, holder, artTopY: hMeters / 2 });
      } else {
        const edgeMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: new THREE.Color('#232329'),
            roughness: 0.7,
          })
        );
        const frontMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: artTex,
            emissive: new THREE.Color('#FFFFFF'),
            emissiveMap: artTex,
            emissiveIntensity: 0.35,
            roughness: 0.4,
            metalness: 0.05,
          })
        );
        applyArtworkGammaShader(frontMat);
        brightnessEntry.mat = frontMat;
        artworkBrightnessTargets.push(brightnessEntry);
        artworkTextureTargets.set(artwork.id, {
          artwork,
          webUrl: imgUrl,
          webTex: artTex,
          hiresTex: null,
          hiresLoading: false,
          mat: frontMat,
        });
        const canvasMesh = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(wMeters, hMeters, dMeters)),
          [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, edgeMat]
        );
        canvasMesh.position.set(0, 0, dMeters / 2 + 0.014);
        holder.add(canvasMesh);

        interactiveMeshes.push({ mesh: canvasMesh, node, holder, artTopY: hMeters / 2 });
      }

      // D. Dedicated Wall-Mounted Picture Light Sconce Directly Above Each Artwork
      const lampWidth = Math.max(0.28, Math.min(0.68, wMeters * 0.68));
      const lampY = hMeters / 2 + 0.14;
      const lampZ = 0.22;

      // Wall mounting plate
      const backPlate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.14, 0.045, 0.015)),
        pictureLightBrassMat
      );
      backPlate.position.set(0, lampY, 0.008);
      holder.add(backPlate);

      // Two extension arms from wall to lamp hood
      const armGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.007, lampZ, 8));
      const armL = new THREE.Mesh(armGeo, pictureLightBrassMat);
      armL.rotation.x = Math.PI / 2;
      armL.position.set(-0.045, lampY, lampZ / 2);
      holder.add(armL);

      const armR = new THREE.Mesh(armGeo, pictureLightBrassMat);
      armR.rotation.x = Math.PI / 2;
      armR.position.set(0.045, lampY, lampZ / 2);
      holder.add(armR);

      // Horizontal cylindrical picture light hood
      const hoodGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, lampWidth, 14));
      const hoodMesh = new THREE.Mesh(hoodGeo, pictureLightBrassMat);
      hoodMesh.rotation.z = Math.PI / 2;
      hoodMesh.position.set(0, lampY, lampZ);
      holder.add(hoodMesh);

      // Glowing warm LED strip underneath the picture light hood
      const bulbStrip = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(lampWidth * 0.92, 0.01, 0.024)),
        lampLensMat
      );
      bulbStrip.position.set(0, lampY - 0.018, lampZ);
      holder.add(bulbStrip);

      // E. Description Plaque Directly Below the Artwork ("dolu pod obrazom popis obrazu")
      const plaqueTex = trackTex(createArtworkPlaqueTexture(artwork, maxAnisotropy));
      const plaqueW = Math.max(0.38, Math.min(0.56, wMeters * 0.72));
      const plaqueH = plaqueW * (300 / 768);
      const plaqueY = -hMeters / 2 - plaqueH / 2 - 0.075;

      const plaqueBackMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#27272A'),
          roughness: 0.45,
        })
      );
      const plaqueFrontMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: plaqueTex,
          roughness: 0.42,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveMap: plaqueTex,
          emissiveIntensity: 0.6,
        })
      );
      const plaqueMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(plaqueW, plaqueH, 0.008)),
        [
          plaqueBackMat,
          plaqueBackMat,
          plaqueBackMat,
          plaqueBackMat,
          plaqueFrontMat,
          plaqueBackMat,
        ]
      );
      plaqueMesh.position.set(0, plaqueY, 0.008);
      holder.add(plaqueMesh);
      interactiveMeshes.push({ mesh: plaqueMesh, node, holder, artTopY: hMeters / 2 });

      // E2. Hover Highlight Frames for both Artwork & Description Plaque below
      const artRingMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color('#EAB308'),
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const artRingMesh = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(wMeters + 0.085, hMeters + 0.085)),
        artRingMat
      );
      artRingMesh.position.set(0, 0, 0.003);
      holder.add(artRingMesh);

      const plaqueRingMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color('#EAB308'),
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const plaqueRingMesh = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(plaqueW + 0.045, plaqueH + 0.045)),
        plaqueRingMat
      );
      plaqueRingMesh.position.set(0, plaqueY, 0.004);
      holder.add(plaqueRingMesh);

      // F. Ceiling Track Fixture (light pools & cones already illuminate each artwork)
      const fixturePos = position.clone().addScaledVector(normal, 1.25).setY(wallH - 0.14);
      const fixtureGroup = new THREE.Group();
      fixtureGroup.position.copy(fixturePos);
      fixtureGroup.lookAt(position);
      scene.add(fixtureGroup);

      const cylinderBody = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 10)),
        trackBlackMat
      );
      cylinderBody.rotation.x = Math.PI / 2;
      fixtureGroup.add(cylinderBody);

      const lensDisc = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.034, 10)),
        lampLensMat
      );
      lensDisc.position.set(0, 0, 0.082);
      fixtureGroup.add(lensDisc);

      highlightTargets.push({
        artworkId: artwork.id,
        artRingMat,
        plaqueRingMat,
        plaqueFrontMat,
        plaqueMesh,
        plaqueRingMesh,
        basePlaqueH: plaqueH,
        artBottomY: -hMeters / 2,
        fixturePos,
        targetPos: position.clone(),
        factor: 0,
      });
    });

    // ========================================================================
    // 5. SLOW GALLERY WALKING WITH EASE-IN / EASE-OUT ("ROZBEH A DOBEH") & FOOTSTEPS
    // ========================================================================
    let yaw = 0;
    let pitch = 0;
    let targetYaw = 0;
    let targetPitch = 0;

    let isPointerDown = false;
    let pointerDownPos = { x: 0, y: 0 };
    let prevPointerPos = { x: 0, y: 0 };

    // Smooth walking path state
    let walkActive = false;
    let walkCurve: THREE.CatmullRomCurve3 | null = null;
    let walkTotalLength = 1;
    let walkElapsedSec = 0;
    let walkDurationSec = 3.0;
    const walkStartQuat = new THREE.Quaternion();
    const walkGuideQuat = new THREE.Quaternion();
    const walkEndQuat = new THREE.Quaternion();
    let walkFinalTargetLook = new THREE.Vector3();
    let walkTargetRoom: 0 | 1 | 2 = initialRoomIndex;
    let walkIsCrossRoom = false;
    let walkTargetNode: PlacedArtworkNode | null = null;

    // Smooth "Detail obrazu - zoom to fill" state (perpendicular, centered, full viewport over configured seconds)
    let zoomPhase: 'none' | 'in' | 'hold' = 'none';
    let zoomElapsedSec = 0;
    let activeZoomDurationSec = 2.0;
    const zoomStartPos = new THREE.Vector3();
    const zoomEndPos = new THREE.Vector3();
    const zoomStartQuat = new THREE.Quaternion();
    const zoomEndQuat = new THREE.Quaternion();
    let zoomedArtworkNode: PlacedArtworkNode | null = null;
    let realPhotoOverlayActive = false;

    const projectArtworkImageRect = (node: PlacedArtworkNode) => {
      const { artwork, position, normal, rotationY } = node;
      const wMeters = artwork.dimensionsCm.width / 100;
      const hMeters = artwork.dimensionsCm.height / 100;
      const dMeters = Math.max(0.03, artwork.dimensionsCm.depth / 100);
      const isPassepartout = artwork.mountingType === 'passepartout';
      const borderMeters = isPassepartout ? (artwork.passepartoutConfig?.borderWidthCm ?? 5) / 100 : 0;
      const imgW = isPassepartout ? Math.max(0.1, wMeters - borderMeters * 2) : wMeters;
      const imgH = isPassepartout ? Math.max(0.1, hMeters - borderMeters * 2) : hMeters;
      const planeZ = isPassepartout ? dMeters + 0.022 : dMeters + 0.014;

      const planeCenter = position.clone().addScaledVector(normal, planeZ);
      const rightVec = new THREE.Vector3(1, 0, 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        rotationY
      );
      const upVec = new THREE.Vector3(0, 1, 0);

      const corners = [
        planeCenter.clone().addScaledVector(rightVec, -imgW / 2).addScaledVector(upVec, imgH / 2),
        planeCenter.clone().addScaledVector(rightVec, imgW / 2).addScaledVector(upVec, imgH / 2),
        planeCenter.clone().addScaledVector(rightVec, -imgW / 2).addScaledVector(upVec, -imgH / 2),
        planeCenter.clone().addScaledVector(rightVec, imgW / 2).addScaledVector(upVec, -imgH / 2),
      ];

      camera.updateMatrixWorld();
      const rect = container.getBoundingClientRect();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of corners) {
        c.project(camera);
        const sx = rect.left + (c.x * 0.5 + 0.5) * rect.width;
        const sy = rect.top + (-c.y * 0.5 + 0.5) * rect.height;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }

      return {
        left: minX,
        top: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
      };
    };

    const showRealPhotoOverlay = (node: PlacedArtworkNode) => {
      const src = resolveArtworkImage(node.artwork, 'hires');
      const box = projectArtworkImageRect(node);
      realPhotoOverlayActive = true;
      setRealPhotoImgReady(realPhotoLoadedSrcRef.current === src);
      setRealPhotoOverlay({
        src,
        title: node.artwork.title,
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        visible: false,
      });
      requestAnimationFrame(() => {
        if (!realPhotoOverlayActive) return;
        setRealPhotoOverlay((prev) =>
          prev && prev.src === src ? { ...prev, visible: true } : prev
        );
      });
    };

    const hideRealPhotoOverlay = (immediate = false) => {
      if (!realPhotoOverlayActive && !immediate) return;
      realPhotoOverlayActive = false;
      if (immediate) {
        setRealPhotoOverlay(null);
      } else {
        setRealPhotoOverlay((prev) => (prev ? { ...prev, visible: false } : null));
      }
    };

    const computeZoomToFillPose = (node: PlacedArtworkNode) => {
      const { artwork, position, normal } = node;
      const wMeters = artwork.dimensionsCm.width / 100;
      const hMeters = artwork.dimensionsCm.height / 100;
      const dMeters = Math.max(0.03, artwork.dimensionsCm.depth / 100);
      const hasFrame =
        artwork.mountingType === 'passepartout' &&
        (artwork.passepartoutConfig?.frameStyle || 'black-alu') !== 'none';
      const frameExtra = hasFrame ? 0.04 : 0;
      const fullW = wMeters + frameExtra;
      const fullH = hMeters + frameExtra;
      const frontOffset =
        artwork.mountingType === 'passepartout' ? dMeters + 0.022 : dMeters + 0.014;

      // Exact center of the artwork's front plane (height = node.position.y, independent of visitor height)
      const artCenter = position.clone().addScaledVector(normal, frontOffset);

      const vFovRad = THREE.MathUtils.degToRad(58);
      const tanHalfV = Math.tan(vFovRad / 2);
      const aspect = Math.max(0.25, camera.aspect);
      // 5% breathing margin so zero pixels of the artwork/frame are clipped by the browser viewport
      const marginFactor = 1.05;
      const distV = (fullH * marginFactor) / (2 * tanHalfV);
      const distH = (fullW * marginFactor) / (2 * tanHalfV * aspect);
      const zoomDist = Math.max(0.42, distV, distH);

      const camPos = artCenter.clone().addScaledVector(normal, zoomDist);
      // Keep horizontal coordinates safely inside the room while preserving exact artwork center Y
      const savedY = camPos.y;
      const wallMargin = 0.42;
      camPos.x = Math.max(-26 + wallMargin, Math.min(28 - wallMargin, camPos.x));
      const maxZ =
        camPos.x < -10 ? 4.0 - wallMargin : camPos.x > 10 ? 3.75 - wallMargin : 4.5 - wallMargin;
      camPos.z = Math.max(-maxZ, Math.min(maxZ, camPos.z));
      camPos.y = savedY;

      const dummyCam = camera.clone();
      dummyCam.position.copy(camPos);
      dummyCam.lookAt(artCenter);
      const camQuat = dummyCam.quaternion.clone();

      return { camPos, camQuat, artCenter };
    };

    // Footstep & head-bob simulation state (strictly capped <= 95 BPM, never > 100 BPM)
    let stepCyclePhase = 0;
    let lastFootstepTriggerIndex = 0;
    let lastFootstepTimeMs = 0;
    let currentBobOffset = 0;
    let currentSwayOffset = 0;

    // Smooth manual velocity for WASD/Arrows ("rozbeh a dobeh")
    const manualVelocity = new THREE.Vector3(0, 0, 0);

    const triggerSlowGalleryWalk = (
      targetPos: THREE.Vector3,
      lookAtPos: THREE.Vector3,
      art: Artwork | null = null,
      targetNode: PlacedArtworkNode | null = null
    ) => {
      // If already zoomed in on this exact artwork, stay smoothly in place
      if (
        targetNode &&
        zoomPhase === 'hold' &&
        zoomedArtworkNode?.artwork.id === targetNode.artwork.id &&
        artworkZoomDurationSecRef.current > 0
      ) {
        return;
      }

      // If departing from a zoomed-in close-up, smoothly pull back along the previous artwork's normal first
      let pullBackPos: THREE.Vector3 | null = null;
      if (zoomPhase !== 'none' && zoomedArtworkNode) {
        pullBackPos = baseCamPos
          .clone()
          .lerp(
            zoomedArtworkNode.viewPosition.clone().setY(visitorHeightMRef.current),
            0.75
          );
      }

      zoomPhase = 'none';
      zoomedArtworkNode = null;
      hideRealPhotoOverlay(true);
      walkTargetNode = targetNode ?? null;

      const adjustedTarget = targetPos.clone().setY(visitorHeightMRef.current);
      const waypoints = buildGalleryWalkingWaypoints(baseCamPos, adjustedTarget, pullBackPos);
      walkCurve = new THREE.CatmullRomCurve3(waypoints, false, 'centripetal', 0.35);
      walkTotalLength = Math.max(0.2, walkCurve.getLength());

      const getRoomByX = (x: number): 0 | 1 | 2 => (x < -5.05 ? 1 : x > 5.05 ? 2 : 0);
      const startRoom = getRoomByX(baseCamPos.x);
      walkTargetRoom = targetNode ? targetNode.roomIndex : getRoomByX(adjustedTarget.x);
      walkIsCrossRoom = startRoom !== walkTargetRoom;

      // Calm, unhurried museum walking speed (~0.85 m/s, min 3.4s, max 9.0s)
      walkDurationSec = Math.max(3.4, Math.min(9.0, walkTotalLength / 0.85 + 1.4));
      walkElapsedSec = 0;

      walkStartQuat.copy(camera.quaternion);
      walkGuideQuat.copy(camera.quaternion);
      walkFinalTargetLook = lookAtPos.clone();

      const dummyCam = camera.clone();
      dummyCam.position.copy(adjustedTarget);
      dummyCam.lookAt(lookAtPos);
      walkEndQuat.copy(dummyCam.quaternion);

      const euler = new THREE.Euler().setFromQuaternion(walkEndQuat, 'YXZ');
      targetYaw = euler.y;
      targetPitch = euler.x;

      walkActive = true;
      manualVelocity.set(0, 0, 0);
      targetFov = 58;

      if (art !== undefined) {
        setSelectedArtwork(art);
      }
    };

    walkToRef.current = triggerSlowGalleryWalk;

    if (initialAutoTour && placedNodes.length > 0) {
      setTimeout(() => {
        setTopMenuCollapsed(true);
        setSettingsOpen(false);
        setControlsOpen(false);
        setMusicOpen(false);
        setMinimapOpen(false);
        if (gyroEnabledRef.current) {
          gyroEnabledRef.current = false;
          setGyroEnabled(false);
        }
        setTourStepNumber(1);
        autoTourActiveRef.current = true;
        setAutoTourActive(true);

        const { x: camX, z: camZ } = camPosRef.current;
        const currentRoom: 0 | 1 | 2 = camX < -5.05 ? 1 : camX > 5.05 ? 2 : 0;
        const roomNodes = placedNodes.filter((n) => n.roomIndex === currentRoom);
        const candidates = roomNodes.length > 0 ? roomNodes : placedNodes;
        let nearest = candidates[0];
        let minDistSq = Infinity;
        for (const node of candidates) {
          const dx = node.position.x - camX;
          const dz = node.position.z - camZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            nearest = node;
          }
        }
        handleWalkToArtwork(nearest);
      }, 150);
    } else if (initialArtworkId) {
      const foundNode = placedNodes.find((n) => n.artwork.id === initialArtworkId);
      if (foundNode) {
        setTimeout(() => {
          handleWalkToArtwork(foundNode);
        }, 150);
      }
    }

    const keysPressed = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      unlockFootstepAudio();
      keysPressed.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => keysPressed.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Mobile Gyroscope DeviceOrientation listener (gimbal-lock-free 3D Quaternion + finger correction)
    let gyroBaseEuler: { yaw: number; pitch: number } | null = null;
    let gyroStartCamAngles: { yaw: number; pitch: number } | null = null;
    let fingerOffsetYaw = 0;
    let fingerOffsetPitch = 0;

    const zee = new THREE.Vector3(0, 0, 1);
    const devEuler = new THREE.Euler();
    const q0 = new THREE.Quaternion();
    const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -PI/2 around X

    const extractDeviceYawPitch = (alphaDeg: number, betaDeg: number, gammaDeg: number) => {
      const alpha = THREE.MathUtils.degToRad(alphaDeg);
      const beta = THREE.MathUtils.degToRad(betaDeg);
      const gamma = THREE.MathUtils.degToRad(gammaDeg);
      const orientAngle =
        typeof screen !== 'undefined' && screen.orientation?.angle !== undefined
          ? THREE.MathUtils.degToRad(screen.orientation.angle)
          : THREE.MathUtils.degToRad(
              ((window as unknown as { orientation?: number }).orientation as number) || 0
            );

      devEuler.set(beta, alpha, -gamma, 'YXZ');
      const devQuat = new THREE.Quaternion().setFromEuler(devEuler);
      devQuat.multiply(q1);
      devQuat.multiply(q0.setFromAxisAngle(zee, -orientAngle));

      const camEuler = new THREE.Euler().setFromQuaternion(devQuat, 'YXZ');
      return { yaw: camEuler.y, pitch: camEuler.x };
    };

    const onDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (!gyroEnabledRef.current || e.alpha === null || e.beta === null || e.gamma === null) {
        gyroBaseEuler = null;
        gyroStartCamAngles = null;
        return;
      }
      const cur = extractDeviceYawPitch(e.alpha, e.beta, e.gamma);
      if (!gyroBaseEuler || !gyroStartCamAngles) {
        gyroBaseEuler = cur;
        gyroStartCamAngles = { yaw: targetYaw, pitch: targetPitch };
        fingerOffsetYaw = 0;
        fingerOffsetPitch = 0;
        return;
      }
      walkActive = false;
      zoomPhase = 'none';
      zoomedArtworkNode = null;
      hideRealPhotoOverlay(true);
      let dYaw = cur.yaw - gyroBaseEuler.yaw;
      if (dYaw > Math.PI) dYaw -= Math.PI * 2;
      if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = cur.pitch - gyroBaseEuler.pitch;

      targetYaw = gyroStartCamAngles.yaw + dYaw + fingerOffsetYaw;
      targetPitch = Math.max(
        -0.75,
        Math.min(0.75, gyroStartCamAngles.pitch + dPitch + fingerOffsetPitch)
      );
    };
    window.addEventListener('deviceorientation', onDeviceOrientation);

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    // Multi-touch tracking for Pinch-to-Zoom & 1-finger drag without rotation jerk
    const activeTouchMap = new Map<number, { x: number; y: number }>();
    let prevPinchDist: number | null = null;
    let targetFov = 58;
    let wasPinching = false;

    const clampToWalkableGallery = (pos: THREE.Vector3, prevX?: number) => {
      const margin = 0.55;
      const portalHalfClear = 0.88; // doorway half-width (1.3m) minus clearance (0.42m)
      const portalWallHalf = 0.54; // wall half-thickness (0.12m) plus clearance (0.42m)

      pos.x = Math.max(-26 + margin, Math.min(28 - margin, pos.x));

      // Prevent passing through West (-10) and East (+10) partition walls outside doorways
      if (Math.abs(pos.z) > portalHalfClear) {
        if (prevX !== undefined) {
          if (prevX <= -10 && pos.x > -10 - portalWallHalf) pos.x = -10 - portalWallHalf;
          else if (prevX >= -10 && pos.x < -10 + portalWallHalf) pos.x = -10 + portalWallHalf;

          if (prevX <= 10 && pos.x > 10 - portalWallHalf) pos.x = 10 - portalWallHalf;
          else if (prevX >= 10 && pos.x < 10 + portalWallHalf) pos.x = 10 + portalWallHalf;
        } else {
          if (Math.abs(pos.x + 10) < portalWallHalf) {
            pos.x = pos.x < -10 ? -10 - portalWallHalf : -10 + portalWallHalf;
          }
          if (Math.abs(pos.x - 10) < portalWallHalf) {
            pos.x = pos.x < 10 ? 10 - portalWallHalf : 10 + portalWallHalf;
          }
        }
      }

      // If inside a doorway x-band, keep z within the doorway opening so camera doesn't clip doorframe
      if (Math.abs(pos.x + 10) < portalWallHalf || Math.abs(pos.x - 10) < portalWallHalf) {
        pos.z = Math.max(-portalHalfClear, Math.min(portalHalfClear, pos.z));
      }

      // Per-room Z bounds (Sála 2: ±4.0, Sála 1: ±4.5, Sála 3: ±3.75)
      const maxZ = pos.x < -10 ? 4.0 - margin : pos.x > 10 ? 3.75 - margin : 4.5 - margin;
      pos.z = Math.max(-maxZ, Math.min(maxZ, pos.z));
      pos.y = visitorHeightMRef.current;
    };

    const syncAnglesFromCamera = () => {
      const eul = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      yaw = eul.y;
      pitch = eul.x;
      targetYaw = yaw;
      targetPitch = pitch;
    };

    // Mobile Countdown Banner state (projected to crisp native-DPR DOM pill above highlighted artwork)
    const countdownProjVec = new THREE.Vector3();
    let mobileTapCountdown: {
      node: PlacedArtworkNode;
      holder: THREE.Group;
      artTopY: number;
      remainingSec: number;
      lastDigit: number;
    } | null = null;

    const cancelMobileTapCountdown = () => {
      mobileTapCountdown = null;
      setMobileCountdownInfo(null);
    };

    walkToCountdownTargetRef.current = () => {
      if (!mobileTapCountdown) return;
      const targetNode = mobileTapCountdown.node;
      cancelMobileTapCountdown();
      hoveredArtworkIdRef.current = null;
      setHoveredArtwork(null);
      handleWalkToArtwork(targetNode);
    };

    const onPointerDown = (e: PointerEvent) => {
      unlockFootstepAudio();
      if (e.pointerType === 'touch' && !isTouchDeviceRef.current) {
        setIsTouchDevice(true);
      }
      if (e.pointerType === 'touch' && !mobileAutoFsAttemptedRef.current) {
        mobileAutoFsAttemptedRef.current = true;
        const doc = document as Document & { webkitFullscreenElement?: Element | null };
        if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
          const el = fullscreenRootRef.current as
            | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
            | null;
          if (el?.requestFullscreen) {
            el.requestFullscreen().catch(() => {});
          } else if (el?.webkitRequestFullscreen) {
            el.webkitRequestFullscreen().catch(() => {});
          }
        }
      }
      if (autoTourActiveRef.current) {
        autoTourActiveRef.current = false;
        setAutoTourActive(false);
      }
      if (e.pointerType === 'touch') {
        activeTouchMap.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchMap.size === 2) {
          const pts = Array.from(activeTouchMap.values());
          prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          isPointerDown = false;
          wasPinching = true;
          return;
        }
        wasPinching = false;
      }

      if (walkActive) {
        walkActive = false;
        syncAnglesFromCamera();
      }
      isPointerDown = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      prevPointerPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const insideCanvas =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;

      const isTouch = e.pointerType === 'touch';

      // Pinch-to-Zoom with 2 fingers on mobile
      if (isTouch && activeTouchMap.has(e.pointerId)) {
        activeTouchMap.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchMap.size === 2) {
          const pts = Array.from(activeTouchMap.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (prevPinchDist !== null && dist > 10) {
            const deltaPinch = dist - prevPinchDist;
            targetFov = Math.max(28, Math.min(72, targetFov - deltaPinch * 0.14));
          }
          prevPinchDist = dist;
          return;
        }
      }

      if (cursorDomRef.current) {
        if (insideCanvas && !isTouch) {
          cursorDomRef.current.style.opacity = '1';
          cursorDomRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
        } else {
          cursorDomRef.current.style.opacity = '0';
        }
      }

      if (insideCanvas && !isTouch) {
        // Active crosshair raycast to highlight artwork + plaque under cursor
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const candidateObjects = interactiveMeshes.map((m) => m.mesh);
        const hits = raycaster.intersectObjects(candidateObjects, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const match = interactiveMeshes.find((m) => m.mesh === hitObj);
          if (match && hoveredArtworkIdRef.current !== match.node.artwork.id) {
            hoveredArtworkIdRef.current = match.node.artwork.id;
            setHoveredArtwork(match.node.artwork);
          }
        } else if (hoveredArtworkIdRef.current !== null) {
          hoveredArtworkIdRef.current = null;
          setHoveredArtwork(null);
        }
      }

      if (!isPointerDown) return;
      const dx = e.clientX - prevPointerPos.x;
      const dy = e.clientY - prevPointerPos.y;
      prevPointerPos = { x: e.clientX, y: e.clientY };

      if (Math.hypot(dx, dy) < 0.4) return;
      if (Math.hypot(dx, dy) > 2.5 && (walkActive || zoomPhase !== 'none')) {
        walkActive = false;
        zoomPhase = 'none';
        zoomedArtworkNode = null;
        hideRealPhotoOverlay(true);
        syncAnglesFromCamera();
      }
      // Exact 1:1 perspective-matched angular sensitivity scaled by current FOV
      const exactRadPerPx = THREE.MathUtils.degToRad(camera.fov) / Math.max(1, rect.height);
      const sensX = isTouch ? exactRadPerPx * 1.15 : 0.0028;
      const sensY = isTouch ? exactRadPerPx * 1.05 : 0.0022;
      if (gyroEnabledRef.current) {
        // Classic fix: finger drag adjusts persistent offset even while Gyro is active!
        fingerOffsetYaw += dx * sensX;
        fingerOffsetPitch = Math.max(-0.6, Math.min(0.6, fingerOffsetPitch + dy * sensY));
      }
      targetYaw += dx * sensX;
      targetPitch = Math.max(-0.75, Math.min(0.75, targetPitch + dy * sensY));
    };

    const onPointerUp = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch';
      if (isTouch) {
        activeTouchMap.delete(e.pointerId);
        if (activeTouchMap.size < 2) {
          prevPinchDist = null;
        }
        if (wasPinching) {
          if (activeTouchMap.size === 0) wasPinching = false;
          isPointerDown = false;
          return;
        }
      }

      if (!isPointerDown) return;
      isPointerDown = false;
      const tapThreshold = isTouch ? 18 : 6;
      const distMoved = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      if (distMoved < tapThreshold) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);

        const candidateObjects = interactiveMeshes.map((m) => m.mesh);
        const hits = raycaster.intersectObjects(candidateObjects, false);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const match = interactiveMeshes.find((m) => m.mesh === hitObj);
          if (match) {
            if (isTouch) {
              // 1st tap highlights artwork + starts 3..2..1 countdown sign above it; 2nd tap walks immediately
              if (hoveredArtworkIdRef.current === match.node.artwork.id) {
                cancelMobileTapCountdown();
                hoveredArtworkIdRef.current = null;
                setHoveredArtwork(null);
                handleWalkToArtwork(match.node);
              } else {
                hoveredArtworkIdRef.current = match.node.artwork.id;
                setHoveredArtwork(match.node.artwork);
                promoteArtworkToHires(match.node.artwork.id);
                mobileTapCountdown = {
                  node: match.node,
                  holder: match.holder,
                  artTopY: match.artTopY,
                  remainingSec: 3,
                  lastDigit: 3,
                };
                setMobileCountdownInfo({ artworkId: match.node.artwork.id, secondsLeft: 3 });
              }
            } else {
              handleWalkToArtwork(match.node);
            }
            return;
          }
        }

        if (isTouch) {
          cancelMobileTapCountdown();
          hoveredArtworkIdRef.current = null;
          setHoveredArtwork(null);
        }

        // Click on floor to stroll smoothly to that spot
        const floorHits = raycaster.intersectObject(floorMesh, false);
        if (floorHits.length > 0) {
          const pt = floorHits[0].point;
          const dest = new THREE.Vector3(pt.x, visitorHeightMRef.current, pt.z);
          clampToWalkableGallery(dest);
          const dirToDest = dest.clone().sub(baseCamPos);
          dirToDest.y = 0;
          if (dirToDest.lengthSq() < 0.01) {
            dirToDest.set(0, 0, -1).applyQuaternion(camera.quaternion);
          } else {
            dirToDest.normalize();
          }
          const look = dest.clone().addScaledVector(dirToDest, 2.5);
          look.y = 1.65;
          triggerSlowGalleryWalk(dest, look, null, null);
        }
      }
    };

    let wheelWalkAmount = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
      // Scrolling forward (deltaY < 0) moves forward (+); scrolling backward (deltaY > 0) moves backward (-)
      const impulse = Math.max(-0.85, Math.min(0.85, -rawDelta / 110));
      wheelWalkAmount = Math.max(-1.6, Math.min(1.6, wheelWalkAmount + impulse));
      walkActive = false;
      zoomPhase = 'none';
      zoomedArtworkNode = null;
      hideRealPhotoOverlay(true);
      if (autoTourActiveRef.current) {
        autoTourActiveRef.current = false;
        setAutoTourActive(false);
      }
      unlockFootstepAudio();
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    domElem.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);

      // Re-fit zoomed artwork framing smoothly if viewport aspect changes while holding detail view
      if (zoomPhase === 'hold' && zoomedArtworkNode && artworkZoomDurationSecRef.current > 0) {
        const { camPos, camQuat } = computeZoomToFillPose(zoomedArtworkNode);
        zoomEndPos.copy(camPos);
        zoomEndQuat.copy(camQuat);
        baseCamPos.copy(camPos);
        camera.position.copy(camPos);
        camera.quaternion.copy(camQuat);
        syncAnglesFromCamera();
        if (realPhotoOverlayActive) {
          showRealPhotoOverlay(zoomedArtworkNode);
        }
      }
    };
    window.addEventListener('resize', onResize);

    let animFrameId = 0;
    let frameCounter = 0;
    let prevTime = performance.now();
    let autoTourDwellElapsed = 0;
    let emaDt = 0.016;
    let dprCooldown = 0;

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      // Subtle contemplative breathing/posture sway on standing visitor silhouettes
      const elapsedSec = now * 0.001;
      animatedVisitors.forEach((v) => {
        v.group.rotation.y = v.baseRotY + Math.sin(elapsedSec * 0.65 + v.phase) * 0.035;
      });

      // Mobile 3..2..1 countdown above highlighted artwork
      if (mobileTapCountdown) {
        mobileTapCountdown.remainingSec -= dt;
        if (mobileTapCountdown.remainingSec <= 0) {
          const targetNode = mobileTapCountdown.node;
          cancelMobileTapCountdown();
          hoveredArtworkIdRef.current = null;
          setHoveredArtwork(null);
          handleWalkToArtwork(targetNode);
        } else {
          const digit = Math.max(1, Math.ceil(mobileTapCountdown.remainingSec));
          if (digit !== mobileTapCountdown.lastDigit) {
            mobileTapCountdown.lastDigit = digit;
            setMobileCountdownInfo({
              artworkId: mobileTapCountdown.node.artwork.id,
              secondsLeft: digit,
            });
          }
        }
      }

      // Smooth highlight transition for hovered artwork + its description plaque
      const activeHoverId = hoveredArtworkIdRef.current;
      let focusedTarget = null as (typeof highlightTargets)[number] | null;
      const basePlaqueEmissive = plaqueBrightnessRef.current / 100;
      const pScale = plaqueScaleRef.current / 100;
      highlightTargets.forEach((ht) => {
        const isHit = ht.artworkId === activeHoverId;
        if (isHit) focusedTarget = ht;
        const targetFactor = isHit ? 1 : 0;
        ht.factor += (targetFactor - ht.factor) * Math.min(1, 10.0 * dt);
        ht.artRingMat.opacity = ht.factor * 0.72;
        ht.plaqueRingMat.opacity = ht.factor * 0.85;
        ht.plaqueFrontMat.emissiveIntensity = basePlaqueEmissive + ht.factor * 0.35;
        ht.plaqueMesh.scale.set(pScale, pScale, 1);
        ht.plaqueRingMesh.scale.set(pScale, pScale, 1);
        const scaledPlaqueY = ht.artBottomY - (ht.basePlaqueH * pScale) / 2 - 0.075;
        ht.plaqueMesh.position.y = scaledPlaqueY;
        ht.plaqueRingMesh.position.y = scaledPlaqueY;
      });
      // Live Atmosphere & Lighting Sliders Sync
      const amb = ambientLevelRef.current;
      ambientLight.intensity = 1.25 * amb;
      hemiLight.intensity = 0.9 * amb;
      hallPointLights.forEach((pl) => {
        pl.intensity = 18 * amb;
      });

      const picL = pictureLightLevelRef.current;
      lightPoolMat.opacity = Math.min(1, 0.85 * picL);
      lightConeMat.opacity = Math.min(0.22, 0.065 * picL);
      const bulbShade = Math.max(0.25, Math.min(1, 0.35 + picL * 0.65));
      lampLensMat.color.setRGB(bulbShade, bulbShade * 0.96, bulbShade * 0.84);

      const floorBrightness = Math.max(0.18, 1.0 - (floorDarknessRef.current / 100) * 0.82);
      floorMat.color.setRGB(floorBrightness, floorBrightness, floorBrightness);

      backlightMat.opacity = (backlightLevelRef.current / 100) * 0.95;
      artworkGammaUniform.value = artworkGammaRef.current;

      // Automatic Per-Artwork Brightness Balancing (0-100%)
      const autoBEnabled = autoBrightnessEnabledRef.current;
      const autoBStrength = autoBEnabled ? autoBrightnessStrengthRef.current / 100 : 0;
      const roomDarknessComp = Math.max(0.45, 1.25 - amb * 0.65);
      for (let i = 0; i < artworkBrightnessTargets.length; i++) {
        const bt = artworkBrightnessTargets[i];
        bt.mat.emissiveIntensity = bt.baseLift * autoBStrength * roomDarknessComp;
      }

      if (focusedTarget) {
        dynamicFocusSpot.position.copy(focusedTarget.fixturePos);
        dynamicFocusSpot.target.position.copy(focusedTarget.targetPos);
        const targetSpotIntensity = 4.5 * Math.max(0.2, picL);
        dynamicFocusSpot.intensity +=
          (targetSpotIntensity - dynamicFocusSpot.intensity) * Math.min(1, 10 * dt);
      } else {
        dynamicFocusSpot.intensity += (0 - dynamicFocusSpot.intensity) * Math.min(1, 10 * dt);
      }

      // Smart Adaptive GPU quality: smoothed EMA frame time steps DPR down under load and recovers when smooth
      emaDt = emaDt * 0.92 + dt * 0.08;
      if (dprCooldown > 0) dprCooldown -= dt;
      if (dprCooldown <= 0) {
        if (emaDt > 0.028 && currentPixelRatio > 1.0) {
          currentPixelRatio = Math.max(1.0, +(currentPixelRatio - 0.25).toFixed(2));
          renderer.setPixelRatio(currentPixelRatio);
          dprCooldown = 1.5;
        } else if (emaDt < 0.018 && currentPixelRatio < maxPixelRatio) {
          currentPixelRatio = Math.min(maxPixelRatio, +(currentPixelRatio + 0.25).toFixed(2));
          renderer.setPixelRatio(currentPixelRatio);
          dprCooldown = 2.5;
        }
      }

      // Smooth Pinch-to-Zoom FOV interpolation
      if (Math.abs(targetFov - camera.fov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, 12 * dt);
        camera.updateProjectionMatrix();
      }

      const prevPos = baseCamPos.clone();

      // Check if the user initiated manual movement (interrupts active walk or zoom-in immediately)
      const hasManualMoveInput =
        keysPressed.has('KeyW') ||
        keysPressed.has('ArrowUp') ||
        keysPressed.has('KeyS') ||
        keysPressed.has('ArrowDown') ||
        keysPressed.has('KeyD') ||
        keysPressed.has('ArrowRight') ||
        keysPressed.has('KeyA') ||
        keysPressed.has('ArrowLeft') ||
        mobileMoveDirRef.current !== 0 ||
        mobileStrafeDirRef.current !== 0 ||
        Math.abs(wheelWalkAmount) > 0.01;

      if (hasManualMoveInput && (walkActive || zoomPhase !== 'none')) {
        walkActive = false;
        zoomPhase = 'none';
        zoomedArtworkNode = null;
        hideRealPhotoOverlay(true);
        syncAnglesFromCamera();
        if (autoTourActiveRef.current) {
          autoTourActiveRef.current = false;
          setAutoTourActive(false);
        }
      }

      if (walkActive && walkCurve) {
        walkElapsedSec += dt;
        const rawT = Math.min(1, walkElapsedSec / walkDurationSec);
        // Smooth quintic ease-in and ease-out ("rozbeh a dobeh")
        const easedDistT = easeInOutQuint(rawT);

        const nextPos = walkCurve.getPointAt(easedDistT);
        baseCamPos.copy(nextPos);

        // Cross-room camera orientation:
        // If walking to an artwork in another room (behind a wall), turn smoothly in the direction
        // of travel while still outside the destination room; once inside the destination room,
        // smoothly center the camera onto the target artwork.
        const currentRoom: 0 | 1 | 2 = baseCamPos.x < -5.05 ? 1 : baseCamPos.x > 5.05 ? 2 : 0;
        const stillOutsideTargetRoom = walkIsCrossRoom && currentRoom !== walkTargetRoom;

        let desiredQuat: THREE.Quaternion;
        if (stillOutsideTargetRoom) {
          // Look smoothly ahead along the curved walking path for fluid doorway anticipation
          const lookAheadT = Math.min(1, easedDistT + 0.08);
          const lookAheadPt = walkCurve.getPointAt(lookAheadT);
          const moveDir = lookAheadPt.sub(baseCamPos);
          moveDir.y = 0;
          if (moveDir.lengthSq() > 1e-6) {
            moveDir.normalize();
            const moveLookTarget = baseCamPos.clone().addScaledVector(moveDir, 2.5);
            const moveMat = new THREE.Matrix4().lookAt(baseCamPos, moveLookTarget, camera.up);
            desiredQuat = new THREE.Quaternion().setFromRotationMatrix(moveMat);
          } else {
            desiredQuat = camera.quaternion.clone();
          }
        } else {
          const lookMat = new THREE.Matrix4().lookAt(baseCamPos, walkFinalTargetLook, camera.up);
          desiredQuat = new THREE.Quaternion().setFromRotationMatrix(lookMat);
          if (rawT > 0.68) {
            const endBlend = easeInOutCubic((rawT - 0.68) / 0.32);
            desiredQuat.slerp(walkEndQuat, endBlend);
          }
        }

        // Gentle departure blend during first 22% of walk so turning accelerates softly from rest
        if (rawT < 0.22) {
          const startBlend = easeInOutCubic(rawT / 0.22);
          desiredQuat = walkStartQuat.clone().slerp(desiredQuat, startBlend);
        }

        // Second-order cascaded quaternion damping (cinema gimbal): zero initial jerk on every turn
        const guideRate = stillOutsideTargetRoom ? 2.6 : rawT > 0.78 ? 4.4 : 2.9;
        const followRate = stillOutsideTargetRoom ? 2.8 : rawT > 0.78 ? 4.8 : 3.2;
        walkGuideQuat.slerp(desiredQuat, 1 - Math.exp(-guideRate * dt));
        camera.quaternion.slerp(walkGuideQuat, 1 - Math.exp(-followRate * dt));

        const currentEuler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
        yaw = currentEuler.y;
        pitch = currentEuler.x;
        targetYaw = yaw;
        targetPitch = pitch;

        if (rawT >= 1) {
          walkActive = false;
          autoTourDwellElapsed = 0;
          const zoomDur = artworkZoomDurationSecRef.current;
          if (walkTargetNode && zoomDur > 0) {
            const { camPos, camQuat } = computeZoomToFillPose(walkTargetNode);
            zoomStartPos.copy(baseCamPos);
            zoomEndPos.copy(camPos);
            zoomStartQuat.copy(camera.quaternion);
            zoomEndQuat.copy(camQuat);
            zoomElapsedSec = 0;
            activeZoomDurationSec = zoomDur;
            zoomedArtworkNode = walkTargetNode;
            zoomPhase = 'in';
          } else {
            zoomPhase = 'none';
            zoomedArtworkNode = null;
          }
        }
      } else if (zoomPhase === 'in') {
        // Ultra-smooth perpendicular center & zoom-to-fill glide (quintic ease-in-out)
        zoomElapsedSec += dt;
        const zRawT = Math.min(1, zoomElapsedSec / Math.max(0.1, activeZoomDurationSec));
        const zEasedT = easeInOutQuint(zRawT);

        baseCamPos.lerpVectors(zoomStartPos, zoomEndPos, zEasedT);
        camera.quaternion.copy(zoomStartQuat).slerp(zoomEndQuat, zEasedT);

        const currentEuler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
        yaw = currentEuler.y;
        pitch = currentEuler.x;
        targetYaw = yaw;
        targetPitch = pitch;

        if (zRawT >= 1) {
          baseCamPos.copy(zoomEndPos);
          camera.position.copy(zoomEndPos);
          camera.quaternion.copy(zoomEndQuat);
          syncAnglesFromCamera();
          zoomPhase = 'hold';
          autoTourDwellElapsed = 0;
          if (zoomedArtworkNode) {
            showRealPhotoOverlay(zoomedArtworkNode);
          }
        }
      } else {
        if (autoTourActiveRef.current) {
          autoTourDwellElapsed += dt;
          const dwellTotal = autoTourDwellSecRef.current;
          // Smoothly fade out the 2D true-color photo overlay 0.55s before departing in pure 3D
          if (realPhotoOverlayActive && autoTourDwellElapsed >= Math.max(0.5, dwellTotal - 0.55)) {
            hideRealPhotoOverlay(false);
          }
          if (autoTourDwellElapsed >= dwellTotal) {
            autoTourDwellElapsed = 0;
            hideRealPhotoOverlay(true);
            handleStepArtworkRef.current(1);
          }
        } else {
          autoTourDwellElapsed = 0;
        }
        // Smooth shortest-angle interpolation (prevents 2π wrap jerks near walls)
        const dampRate = isPointerDown ? 13.0 : 6.5;
        const rotDamp = 1 - Math.exp(-dampRate * dt);
        const yawDiff = ((targetYaw - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        yaw += yawDiff * rotDamp;
        pitch += (targetPitch - pitch) * rotDamp;

        const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
        camera.quaternion.setFromEuler(euler);

        // Manual WASD / Arrow walking with smooth acceleration ("rozbeh") & deceleration ("dobeh")
        const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          yaw
        );
        const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          yaw
        );

        const wishDir = new THREE.Vector3();
        if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) wishDir.add(forward);
        if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) wishDir.sub(forward);
        if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) wishDir.add(right);
        if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) wishDir.sub(right);
        if (mobileMoveDirRef.current !== 0) {
          wishDir.addScaledVector(forward, mobileMoveDirRef.current);
        }
        if (mobileStrafeDirRef.current !== 0) {
          wishDir.addScaledVector(right, mobileStrafeDirRef.current);
        }

        const hasDiscreteInput = wishDir.lengthSq() > 0;
        if (Math.abs(wheelWalkAmount) > 0.01) {
          wishDir.addScaledVector(forward, wheelWalkAmount);
          wheelWalkAmount *= Math.exp(-5.5 * dt);
          if (Math.abs(wheelWalkAmount) <= 0.01) wheelWalkAmount = 0;
        }

        if (wishDir.lengthSq() > 0) {
          if (hasDiscreteInput) {
            wishDir.normalize();
          } else {
            wishDir.clampLength(0, 1.35);
          }
          walkActive = false;
          zoomPhase = 'none';
          zoomedArtworkNode = null;
          if (autoTourActiveRef.current) {
            autoTourActiveRef.current = false;
            setAutoTourActive(false);
          }
        }

        const maxWalkSpeed = 1.15; // m/s calm unhurried gallery walk
        const targetVel = wishDir.multiplyScalar(maxWalkSpeed);
        const accelFactor = 1 - Math.exp(-(wishDir.lengthSq() > 0 ? 3.2 : 4.2) * dt);
        manualVelocity.lerp(targetVel, accelFactor);

        if (zoomPhase === 'none') {
          const prevWalkX = baseCamPos.x;
          baseCamPos.addScaledVector(manualVelocity, dt);

          // Clamp within connected 3-room architectural bounds & partition walls
          clampToWalkableGallery(baseCamPos, prevWalkX);
        }
      }

      // ======================================================================
      // 6. FOOTSTEP SIMULATION (HEAD-BOB + SWAY + ACOUSTIC STEP SOUND)
      // ======================================================================
      const isZoomingOrHolding = zoomPhase !== 'none';
      const stepDist = isZoomingOrHolding ? 0 : baseCamPos.distanceTo(prevPos);
      const speedMetersPerSec = stepDist / dt;
      const moveWeight = isZoomingOrHolding ? 0 : Math.min(1, speedMetersPerSec / 0.85);

      if (!isZoomingOrHolding && speedMetersPerSec > 0.06) {
        // Advance step cycle capped strictly at max 95 BPM (<= 100 BPM)
        const stepPhaseFromDist = (stepDist / 0.68) * Math.PI;
        const maxPhaseAt95Bpm = (95 / 60) * Math.PI * dt;
        stepCyclePhase += Math.min(stepPhaseFromDist, maxPhaseAt95Bpm);
        const stepCountNow = Math.floor(stepCyclePhase / Math.PI);
        if (stepCountNow > lastFootstepTriggerIndex) {
          lastFootstepTriggerIndex = stepCountNow;
          if (footstepsEnabledRef.current && now - lastFootstepTimeMs >= 630) {
            lastFootstepTimeMs = now;
            playFootstepSound(moveWeight);
          }
        }
      } else {
        lastFootstepTriggerIndex = Math.floor(stepCyclePhase / Math.PI);
      }

      const targetBob = isZoomingOrHolding ? 0 : Math.abs(Math.sin(stepCyclePhase)) * 0.024 * moveWeight;
      const targetSway = isZoomingOrHolding ? 0 : Math.cos(stepCyclePhase) * 0.014 * moveWeight;
      currentBobOffset += (targetBob - currentBobOffset) * Math.min(1, 10 * dt);
      currentSwayOffset += (targetSway - currentSwayOffset) * Math.min(1, 10 * dt);

      if (!walkActive && zoomPhase === 'none') {
        baseCamPos.y += (visitorHeightMRef.current - baseCamPos.y) * Math.min(1, 8 * dt);
      }

      const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      camera.position
        .copy(baseCamPos)
        .addScaledVector(camRight, currentSwayOffset)
        .setY(baseCamPos.y + currentBobOffset);

      // Sync minimap camera cone every 5 frames
      frameCounter++;
      if (frameCounter % 5 === 0) {
        const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const currentYaw = Math.atan2(dir.x, -dir.z);
        camPosRef.current = { x: baseCamPos.x, z: baseCamPos.z };
        setHudCamPose({ x: baseCamPos.x, z: baseCamPos.z, yaw: currentYaw });

        if (baseCamPos.x < -10.1) setActiveRoom(1);
        else if (baseCamPos.x > 10.1) setActiveRoom(2);
        else setActiveRoom(0);
      }

      renderer.render(scene, camera);

      // Project mobile countdown pill above highlighted artwork into crisp 2D DOM coordinates
      if (mobileTapCountdown && countdownBannerRef.current) {
        countdownProjVec.set(0, mobileTapCountdown.artTopY + 0.28, 0.04);
        mobileTapCountdown.holder.localToWorld(countdownProjVec);
        countdownProjVec.project(camera);
        if (countdownProjVec.z > -1 && countdownProjVec.z < 1) {
          const sx = (countdownProjVec.x * 0.5 + 0.5) * container.clientWidth;
          const sy = (-countdownProjVec.y * 0.5 + 0.5) * container.clientHeight;
          countdownBannerRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
          countdownBannerRef.current.style.opacity = '1';
        } else {
          countdownBannerRef.current.style.opacity = '0';
        }
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(animFrameId);
      promoteArtworkToHiresRef.current = null;
      walkToCountdownTargetRef.current = null;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      domElem.removeEventListener('pointerdown', onPointerDown);
      domElem.removeEventListener('wheel', onWheel);

      artworkTextureTargets.forEach((entry) => {
        if (entry.hiresTex) {
          entry.hiresTex.dispose();
          entry.hiresTex = null;
        }
      });
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [placedNodes, initialRoomIndex, initialArtworkId, initialAutoTour, handleWalkToArtwork]);

  // Convert 3D world (x in [-27..29], z in [-5.5..5.5]) to 2D SVG Minimap coordinates (280 x 110)
  const worldToMinimap = (wx: number, wz: number) => {
    const svgX = ((wx + 27) / 56) * 280;
    const svgY = ((wz + 5.5) / 11) * 110;
    return { svgX, svgY };
  };

  const camSvg = worldToMinimap(hudCamPose.x, hudCamPose.z);
  const coneLen = 22;
  const halfFov = 0.52;
  const leftConeX = camSvg.svgX + Math.sin(hudCamPose.yaw - halfFov) * coneLen;
  const leftConeY = camSvg.svgY - Math.cos(hudCamPose.yaw - halfFov) * coneLen;
  const rightConeX = camSvg.svgX + Math.sin(hudCamPose.yaw + halfFov) * coneLen;
  const rightConeY = camSvg.svgY - Math.cos(hudCamPose.yaw + halfFov) * coneLen;

  const activeRoomDef = getLocalizedRoom(activeRoom, lang);

  return (
    <div
      ref={fullscreenRootRef}
      className="fixed top-0 left-0 w-full h-[100dvh] z-40 bg-[#EAE6DF] text-[#18181B] overflow-hidden select-none"
    >
      {/* Three.js Canvas Mount (touch-none ensures 1:1 drag without browser scroll interference) */}
      <div ref={mountRef} className="w-full h-full cursor-none touch-none" />

      {/* Seamless True-Color Real Photo Overlay (fades in pixel-locked over 3D artwork when fully zoomed in) */}
      {realPhotoOverlay && (
        <img
          src={realPhotoOverlay.src}
          alt={realPhotoOverlay.title}
          onLoad={() => {
            realPhotoLoadedSrcRef.current = realPhotoOverlay.src;
            setRealPhotoImgReady(true);
          }}
          className="fixed z-10 pointer-events-none select-none object-fill transition-opacity duration-500 ease-in-out"
          style={{
            left: `${realPhotoOverlay.left}px`,
            top: `${realPhotoOverlay.top}px`,
            width: `${realPhotoOverlay.width}px`,
            height: `${realPhotoOverlay.height}px`,
            opacity: realPhotoOverlay.visible && realPhotoImgReady ? 1 : 0,
          }}
        />
      )}

      {/* Crisp Native-DPR DOM Countdown Pill Above Highlighted Artwork on Touch Devices */}
      {mobileCountdownInfo && (
        <button
          ref={countdownBannerRef}
          type="button"
          onClick={() => walkToCountdownTargetRef.current?.()}
          className="fixed top-0 left-0 z-30 px-3.5 py-1.5 rounded-xl bg-[#18181B]/95 text-white text-xs sm:text-sm font-semibold tracking-tight border-2 border-[#EAB308] shadow-xl backdrop-blur-md whitespace-nowrap pointer-events-auto active:scale-95 transition-opacity duration-75"
          style={{ opacity: 0, willChange: 'transform' }}
        >
          {isEn
            ? `Moving to artwork in ${mobileCountdownInfo.secondsLeft}...`
            : `Presun k obrazu o ${mobileCountdownInfo.secondsLeft}...`}
        </button>
      )}

      {/* Subtle Active Circle + Hairline Crosshair Cursor (Desktop mouse only — hidden on mobile & iPad) */}
      {!isTouchDevice && (
      <div
        ref={cursorDomRef}
        className="hidden md:block fixed top-0 left-0 z-30 pointer-events-none"
        style={{ opacity: 0, willChange: 'transform' }}
      >
        <svg
          width={hoveredArtwork ? 46 : 34}
          height={hoveredArtwork ? 46 : 34}
          viewBox="0 0 40 40"
          className="transition-all duration-150"
        >
          {/* Outer delicate circle */}
          <circle
            cx="20"
            cy="20"
            r={hoveredArtwork ? 16 : 12}
            fill={hoveredArtwork ? 'rgba(234, 179, 8, 0.14)' : 'rgba(255, 255, 255, 0.06)'}
            stroke={hoveredArtwork ? '#D97706' : '#18181B'}
            strokeWidth={hoveredArtwork ? 1.4 : 1}
            strokeOpacity={hoveredArtwork ? 0.95 : 0.65}
          />
          {/* Hairline crosshair ticks */}
          <line x1="20" y1="2" x2="20" y2="11" stroke={hoveredArtwork ? '#D97706' : '#18181B'} strokeWidth="0.9" strokeOpacity="0.8" />
          <line x1="20" y1="29" x2="20" y2="38" stroke={hoveredArtwork ? '#D97706' : '#18181B'} strokeWidth="0.9" strokeOpacity="0.8" />
          <line x1="2" y1="20" x2="11" y2="20" stroke={hoveredArtwork ? '#D97706' : '#18181B'} strokeWidth="0.9" strokeOpacity="0.8" />
          <line x1="29" y1="20" x2="38" y2="20" stroke={hoveredArtwork ? '#D97706' : '#18181B'} strokeWidth="0.9" strokeOpacity="0.8" />
          {/* Center hairline dot */}
          <circle cx="20" cy="20" r="1.5" fill={hoveredArtwork ? '#D97706' : '#18181B'} />
        </svg>

        {hoveredArtwork && (
          <div className="absolute left-7 top-1/2 -translate-y-1/2 bg-[#18181B]/90 text-white px-2.5 py-1 text-[11px] font-mono whitespace-nowrap shadow-md border border-amber-400/50">
            <span className="text-amber-300">
              {isEn ? 'Walk to artwork:' : 'Prejsť k dielu:'}
            </span>{' '}
            {hoveredArtwork.title}
          </div>
        )}
      </div>
      )}

      {/* Top-Left Compact Navigation & Retractable Panels (hidden during guided tour or clean mode) */}
      {!autoTourActive && !cleanMode && (
      <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 sm:top-4 sm:left-4 z-30 flex flex-col gap-2 max-w-[calc(100vw-24px)] pointer-events-auto">
        {topMenuCollapsed && (
          <button
            type="button"
            onClick={() => setTopMenuCollapsed(false)}
            className="bg-white/95 backdrop-blur border border-[#18181B]/35 hover:border-[#18181B] p-2.5 shadow-lg inline-flex items-center gap-1.5 text-xs font-mono text-[#18181B] w-fit transition"
            title={isEn ? 'Expand menu' : 'Rozbaliť menu'}
            aria-label={isEn ? 'Expand menu' : 'Rozbaliť menu'}
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <div
          className={`bg-white/95 backdrop-blur border border-[#E4E4E0] px-2.5 sm:px-3.5 py-2 shadow-md flex-wrap items-center justify-between gap-2 ${
            topMenuCollapsed ? 'hidden' : 'flex'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setTopMenuCollapsed(true);
                setSettingsOpen(false);
                setControlsOpen(false);
                setMusicOpen(false);
              }}
              className="p-1.5 text-[11px] font-mono border bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B] inline-flex items-center transition"
              title={isEn ? 'Collapse menu' : 'Zbaliť menu'}
              aria-label={isEn ? 'Collapse menu' : 'Zbaliť menu'}
            >
              <Menu className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={async () => {
                await exitFullscreenIfNeeded();
                onExit3D();
              }}
              className="px-2.5 py-1.5 bg-[#18181B] text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-zinc-800 transition"
              title={isEn ? 'Close 3D gallery' : 'Zavrieť 3D galériu'}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? '2D Catalog' : 'Katalóg 2D'}</span>
            </button>
            <div className="hidden md:block">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717A]">
                {isEn ? '3D Exhibition' : '3D Expozícia'} • {profile.name}
              </div>
              <div className="font-serif text-sm font-medium text-[#18181B]">
                {activeRoomDef.name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Fullscreen (Always visible on mobile & PC) */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="px-2 py-1.5 text-[11px] font-mono border bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B] inline-flex items-center gap-1 transition"
              title={isEn ? 'Fullscreen mode' : 'Režim celej obrazovky (Fullscreen)'}
            >
              {isFullscreen ? (
                <Minimize className="w-3.5 h-3.5" />
              ) : (
                <Maximize className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? (isEn ? 'Exit' : 'Ukončiť') : 'Fullscreen'}
              </span>
            </button>

            {/* Desktop Gyroscope Toggle Icon (on mobile moved to bottom bar next to Fullscreen) */}
            <button
              type="button"
              onClick={toggleGyro}
              className={`hidden md:inline-flex p-1.5 text-[11px] font-mono border items-center gap-1 transition ${
                gyroEnabled
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
              }`}
              title={isEn ? 'Mobile gyroscope look control' : 'Ovládanie pohľadu gyroskopom mobilu'}
            >
              <Rotate3d className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Gyro</span>
            </button>

            {/* Retractable Settings (Lighting & Floor & Footsteps) — Default CLOSED on PC & Mobile */}
            <button
              ref={settingsButtonRef}
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              className={`p-1.5 text-[11px] font-mono border inline-flex items-center gap-1 transition ${
                settingsOpen
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
              }`}
              title={isEn ? 'Lighting, floor & footsteps settings' : 'Nastavenia svetla, podlahy a krokov'}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{isEn ? 'Settings' : 'Nastavenia'}</span>
            </button>

            {/* Retractable Controls Legend */}
            <button
              type="button"
              onClick={() => setControlsOpen((o) => !o)}
              className={`hidden sm:inline-flex p-1.5 text-[11px] font-mono border items-center gap-1 transition ${
                controlsOpen
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
              }`}
              title={isEn ? 'Show / hide controls help' : 'Zobraziť / skryť nápovedu ovládania'}
            >
              <Move className="w-3.5 h-3.5" />
            </button>

            {/* Music Icon with Hover/Tap Popover (keeps <audio> mounted & playing continuously) */}
            {musicPlayerSlot && (
              <div
                className="relative"
                onMouseEnter={() => setMusicOpen(true)}
                onMouseLeave={() => setMusicOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setMusicOpen((o) => !o)}
                  className={`p-1.5 text-[11px] font-mono border inline-flex items-center gap-1 transition ${
                    musicOpen
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                  }`}
                  title={
                    isEn
                      ? 'Music player (hover or click)'
                      : 'Prehrávač hudby (podržte kurzor alebo kliknite)'
                  }
                >
                  <Music className="w-3.5 h-3.5" />
                </button>

                <div
                  className={`absolute left-0 top-full pt-1.5 z-40 transition-opacity duration-150 ${
                    musicOpen
                      ? 'opacity-100 pointer-events-auto'
                      : 'opacity-0 pointer-events-none'
                  }`}
                >
                  {musicPlayerSlot}
                </div>
              </div>
            )}

            {/* Retractable Minimap Toggle Icon */}
            <button
              type="button"
              onClick={() => setMinimapOpen((o) => !o)}
              className={`p-1.5 text-[11px] font-mono border inline-flex items-center gap-1 transition ${
                minimapOpen
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
              }`}
              title={isEn ? 'Gallery floorplan' : 'Pôdorys galérie'}
            >
              <Compass className="w-3.5 h-3.5" />
            </button>

            {/* Language Switcher */}
            <LanguageSwitcher compact />
          </div>
        </div>

        {/* Retractable Controls Legend */}
        {!topMenuCollapsed && controlsOpen && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-white/95 backdrop-blur border border-[#E4E4E0] px-3 py-1.5 text-[11px] text-[#71717A] shadow-sm">
            <span>
              <kbd className="px-1 py-0.5 bg-[#F8F8F6] border border-[#E4E4E0] font-mono text-[#18181B]">
                &lt;
              </kbd>{' '}
              {isEn ? 'Previous' : 'Predchádzajúci'}
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-[#F8F8F6] border border-[#E4E4E0] font-mono text-[#18181B]">
                &gt;
              </kbd>{' '}
              {isEn ? 'Next' : 'Ďalší'}
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-[#F8F8F6] border border-[#E4E4E0] font-mono text-[#18181B]">
                M
              </kbd>{' '}
              {isEn ? 'Music' : 'Hudba'}
            </span>
            <span>
              <kbd className="px-1 py-0.5 bg-[#F8F8F6] border border-[#E4E4E0] font-mono text-[#18181B]">
                F
              </kbd>{' '}
              {isEn ? 'Clean view' : 'Čistý pohľad'}
            </span>
            <span>
              {isEn ? '• WASD / Arrows / Click artwork' : '• WASD / Šípky / Kliknutie na obraz'}
            </span>
          </div>
        )}

        {/* Retractable Lighting, Floor & Footsteps Settings (Default CLOSED on PC & Mobile) */}
        {!topMenuCollapsed && settingsOpen && (
          <div
            ref={settingsPanelRef}
            className="bg-white/95 backdrop-blur border border-[#E4E4E0] p-3 shadow-md w-64 max-h-[calc(100dvh-5.5rem)] overflow-y-auto space-y-2.5 text-[11px]"
          >
            <div className="flex items-center justify-between border-b border-[#E4E4E0] pb-1.5">
              <span className="font-mono uppercase tracking-wider text-[#18181B] font-semibold flex items-center gap-1.5">
                <SlidersHorizontal className="w-3 h-3" />
                {isEn ? 'Light & Floor' : 'Svetlo & Podlaha'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem(
                        'gallery_3d_settings_v1',
                        JSON.stringify({
                          footstepsEnabled,
                          ambientLevel,
                          pictureLightLevel,
                          floorDarkness,
                          autoBrightnessEnabled,
                          autoBrightnessStrength,
                          plaqueBrightness,
                          plaqueScale,
                          backlightLevel,
                          artworkGamma,
                          autoTourDwellSec,
                          visitorHeightCm,
                          artworkZoomDurationSec,
                        })
                      );
                      setSettingsSavedMsg(true);
                      setTimeout(() => setSettingsSavedMsg(false), 1800);
                    } catch {
                      // ignore storage errors
                    }
                  }}
                  className="text-[10px] font-mono px-1.5 py-0.5 border border-[#E4E4E0] bg-[#F8F8F6] text-[#18181B] hover:border-[#18181B] transition"
                  title={
                    isEn
                      ? 'Save current settings as default'
                      : 'Uložiť aktuálne nastavenia ako predvolené'
                  }
                >
                  {settingsSavedMsg
                    ? isEn
                      ? 'Saved ✓'
                      : 'Uložené ✓'
                    : isEn
                      ? 'Save default'
                      : 'Uložiť ako default'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAmbientLevel(0.3);
                    setPictureLightLevel(2.0);
                    setFloorDarkness(39);
                    setAutoTourDwellSec(4);
                    setPlaqueBrightness(60);
                    setPlaqueScale(100);
                    setBacklightLevel(45);
                    setArtworkGamma(1.2);
                    setAutoBrightnessEnabled(true);
                    setAutoBrightnessStrength(65);
                    setFootstepsEnabled(true);
                    setVisitorHeightCm(165);
                    setArtworkZoomDurationSec(2);
                  }}
                  className="text-[10px] font-mono text-[#71717A] hover:text-[#18181B] underline"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="text-[#71717A] hover:text-[#18181B]"
                  aria-label={isEn ? 'Close settings' : 'Zavrieť nastavenia'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[#3F3F46] mb-0.5">
                <span>{isEn ? 'Ambient lighting' : 'Celkové osvetlenie'}</span>
                <span className="font-mono">{Math.round(ambientLevel * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.25}
                max={1.8}
                step={0.05}
                value={ambientLevel}
                onChange={(e) => setAmbientLevel(parseFloat(e.target.value))}
                className="w-full accent-[#18181B] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[#3F3F46] mb-0.5">
                <span>{isEn ? 'Picture lights' : 'Osvetlenie nad obrazmi'}</span>
                <span className="font-mono">{Math.round(pictureLightLevel * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={2.0}
                step={0.05}
                value={pictureLightLevel}
                onChange={(e) => setPictureLightLevel(parseFloat(e.target.value))}
                className="w-full accent-[#18181B] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[#3F3F46] mb-0.5">
                <span>{isEn ? 'Floor darkness' : 'Tmavosť podlahy'}</span>
                <span className="font-mono">{floorDarkness}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                step={1}
                value={floorDarkness}
                onChange={(e) => setFloorDarkness(parseInt(e.target.value, 10))}
                className="w-full accent-[#18181B] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-[#3F3F46] mb-0.5">
                <span>{isEn ? 'Visitor height' : 'Výška návštevníka'}</span>
                <span className="font-mono">{visitorHeightCm} cm</span>
              </div>
              <input
                type="range"
                min={135}
                max={205}
                step={1}
                value={visitorHeightCm}
                onChange={(e) => setVisitorHeightCm(parseInt(e.target.value, 10))}
                className="w-full accent-[#18181B] cursor-pointer"
              />
            </div>

            <div className="pt-1.5 border-t border-[#E4E4E0] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#3F3F46]">
                  {isEn ? 'Auto artwork brightness' : 'Auto-vyváženie jasu obrazov'}
                </span>
                <button
                  type="button"
                  onClick={() => setAutoBrightnessEnabled((v) => !v)}
                  className={`px-2 py-0.5 text-[10px] font-mono border transition ${
                    autoBrightnessEnabled
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F8F8F6] text-[#71717A] border-[#E4E4E0]'
                  }`}
                >
                  {autoBrightnessEnabled ? (isEn ? 'On' : 'Zapnuté') : isEn ? 'Off' : 'Vypnuté'}
                </button>
              </div>

              {autoBrightnessEnabled && (
                <div>
                  <div className="flex justify-between text-[#3F3F46] mb-0.5">
                    <span>{isEn ? 'Brightness balance' : 'Sila vyváženia jasu'}</span>
                    <span className="font-mono">{autoBrightnessStrength}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={autoBrightnessStrength}
                    onChange={(e) => setAutoBrightnessStrength(parseInt(e.target.value, 10))}
                    className="w-full accent-[#18181B] cursor-pointer"
                  />
                </div>
              )}

              <div>
                <div className="flex justify-between text-[#3F3F46] mb-0.5">
                  <span>{isEn ? 'Plaque lighting' : 'Osvetlenie popiskov'}</span>
                  <span className="font-mono">{plaqueBrightness}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={plaqueBrightness}
                  onChange={(e) => setPlaqueBrightness(parseInt(e.target.value, 10))}
                  className="w-full accent-[#18181B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#3F3F46] mb-0.5">
                  <span>{isEn ? 'Plaque size' : 'Veľkosť popiskov pod obrazom'}</span>
                  <span className="font-mono">{plaqueScale}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={160}
                  step={5}
                  value={plaqueScale}
                  onChange={(e) => setPlaqueScale(parseInt(e.target.value, 10))}
                  className="w-full accent-[#18181B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#3F3F46] mb-0.5">
                  <span>{isEn ? 'Artwork gamma (shadows)' : 'Gamma obrazov (tiene)'}</span>
                  <span className="font-mono">{artworkGamma.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={2.2}
                  step={0.05}
                  value={artworkGamma}
                  onChange={(e) => setArtworkGamma(parseFloat(e.target.value))}
                  className="w-full accent-[#18181B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#3F3F46] mb-0.5">
                  <span>{isEn ? 'Artwork backlight' : 'Podsvietenie spoza obrazu'}</span>
                  <span className="font-mono">{backlightLevel}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={backlightLevel}
                  onChange={(e) => setBacklightLevel(parseInt(e.target.value, 10))}
                  className="w-full accent-[#18181B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#3F3F46] mb-0.5">
                  <span>{isEn ? 'Dwell time (tour)' : 'Čas pri obraze (prehliadka)'}</span>
                  <span className="font-mono">{autoTourDwellSec} s</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={30}
                  step={1}
                  value={autoTourDwellSec}
                  onChange={(e) => setAutoTourDwellSec(parseInt(e.target.value, 10))}
                  className="w-full accent-[#18181B] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#3F3F46] mb-0.5">
                  <span>
                    {isEn ? 'Artwork zoom to fill' : 'Detail obrazu — zoom to fill'}
                  </span>
                  <span className="font-mono">
                    {artworkZoomDurationSec === 0
                      ? isEn
                        ? 'Off'
                        : 'Vypnuté'
                      : `${artworkZoomDurationSec.toFixed(1).replace(/\.0$/, '')} s`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={0.5}
                  value={artworkZoomDurationSec}
                  onChange={(e) => setArtworkZoomDurationSec(parseFloat(e.target.value))}
                  className="w-full accent-[#18181B] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#3F3F46]">
                  {isEn ? 'Footstep sound & motion' : 'Zvuk a simulácia krokov'}
                </span>
                <button
                  type="button"
                  onClick={() => setFootstepsEnabled((f) => !f)}
                  className={`px-2 py-0.5 text-[10px] font-mono border inline-flex items-center gap-1 transition ${
                    footstepsEnabled
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F8F8F6] text-[#71717A] border-[#E4E4E0]'
                  }`}
                >
                  <Footprints className="w-3 h-3" />
                  <span>
                    {footstepsEnabled ? (isEn ? 'On' : 'Zapnuté') : isEn ? 'Off' : 'Vypnuté'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Top-Right Retractable 2D SVG Floorplan Minimap */}
      {!autoTourActive && !cleanMode && minimapOpen && (
        <div className="absolute top-16 sm:top-4 right-3 sm:right-4 z-20 bg-white/95 backdrop-blur border border-[#E4E4E0] p-3 shadow-lg w-64 sm:w-72 pointer-events-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#18181B] font-semibold flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" />
              {isEn ? 'Gallery Floorplan' : 'Pôdorys galérie'}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-[#71717A]">
                {activeRoomDef.shortName}
              </span>
              <button
                type="button"
                onClick={() => setMinimapOpen(false)}
                className="text-[#71717A] hover:text-[#18181B]"
                aria-label={isEn ? 'Close floorplan' : 'Zavrieť pôdorys'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        <svg
          viewBox="0 0 280 110"
          className="w-full h-auto bg-[#F8F8F6] border border-[#E4E4E0]"
        >
          {/* Sála 2 (West Wing) */}
          <rect
            x={5}
            y={15}
            width={80}
            height={80}
            fill={activeRoom === 1 ? '#EAE8E0' : '#FFFFFF'}
            stroke="#18181B"
            strokeWidth={1.5}
            className="cursor-pointer hover:fill-zinc-200 transition"
            onClick={() => handleWalkToRoom(1)}
          />
          <text
            x={45}
            y={58}
            textAnchor="middle"
            className="text-[8px] font-mono fill-[#71717A] pointer-events-none"
          >
            {isEn ? 'Hall 2' : 'Sála 2'}
          </text>

          {/* Sála 1 (Central Hall) */}
          <rect
            x={85}
            y={10}
            width={100}
            height={90}
            fill={activeRoom === 0 ? '#EAE8E0' : '#FFFFFF'}
            stroke="#18181B"
            strokeWidth={1.5}
            className="cursor-pointer hover:fill-zinc-200 transition"
            onClick={() => handleWalkToRoom(0)}
          />
          <text
            x={135}
            y={58}
            textAnchor="middle"
            className="text-[8px] font-mono fill-[#71717A] pointer-events-none"
          >
            {isEn ? 'Hall 1 (Entry)' : 'Sála 1 (Vstup)'}
          </text>

          {/* Sála 3 (East Wing) */}
          <rect
            x={185}
            y={17.5}
            width={90}
            height={75}
            fill={activeRoom === 2 ? '#EAE8E0' : '#FFFFFF'}
            stroke="#18181B"
            strokeWidth={1.5}
            className="cursor-pointer hover:fill-zinc-200 transition"
            onClick={() => handleWalkToRoom(2)}
          />
          <text
            x={230}
            y={58}
            textAnchor="middle"
            className="text-[8px] font-mono fill-[#71717A] pointer-events-none"
          >
            {isEn ? 'Hall 3' : 'Sála 3'}
          </text>

          {/* Portals */}
          <line x1={85} y1={42} x2={85} y2={68} stroke="#F8F8F6" strokeWidth={3} />
          <line x1={185} y1={42} x2={185} y2={68} stroke="#F8F8F6" strokeWidth={3} />

          {/* Artwork Wall Markers */}
          {placedNodes.map((node) => {
            const { svgX, svgY } = worldToMinimap(node.position.x, node.position.z);
            const isSelected = selectedArtwork?.id === node.artwork.id;
            return (
              <g
                key={node.artwork.id}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  handleWalkToArtwork(node);
                }}
              >
                <circle
                  cx={svgX}
                  cy={svgY}
                  r={isSelected ? 4.5 : 3.2}
                  fill={isSelected ? '#EA580C' : '#18181B'}
                  stroke="#FFFFFF"
                  strokeWidth={1}
                />
              </g>
            );
          })}

          {/* Live Camera Field-of-View Cone */}
          <polygon
            points={`${camSvg.svgX},${camSvg.svgY} ${leftConeX},${leftConeY} ${rightConeX},${rightConeY}`}
            fill="rgba(24, 24, 27, 0.22)"
            stroke="rgba(24, 24, 27, 0.45)"
            strokeWidth={0.8}
            className="pointer-events-none"
          />
          <circle
            cx={camSvg.svgX}
            cy={camSvg.svgY}
            r={3.5}
            fill="#2563EB"
            stroke="#FFFFFF"
            strokeWidth={1.2}
            className="pointer-events-none"
          />
        </svg>

        <div className="grid grid-cols-3 gap-1.5 mt-2">
          {ROOM_DEFINITIONS.map((r) => {
            const locRoom = getLocalizedRoom(r.index, lang);
            return (
              <button
                key={r.index}
                type="button"
                onClick={() => handleWalkToRoom(r.index)}
                className={`py-1 text-[11px] font-mono border transition ${
                  activeRoom === r.index
                    ? 'bg-[#18181B] text-white border-[#18181B]'
                    : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                }`}
              >
                {locRoom.shortName}
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Share Toast Notification */}
      {shareToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#18181B] text-white px-4 py-2 text-xs font-mono shadow-xl border border-zinc-700">
          {shareToast}
        </div>
      )}

      {/* Mobile & Tablet (iPad) Directional Walk Controls: Forward / Backward / Left / Right (Bottom-Right, hidden during tour or clean mode) */}
      {!autoTourActive && !cleanMode && (
      <div
        className={`${isTouchDevice ? '' : 'md:hidden '}absolute right-[max(0.75rem,env(safe-area-inset-right))] z-30 flex flex-col items-center gap-1.5 pointer-events-auto transition-all duration-200 ${
          selectedArtwork
            ? 'bottom-[calc(8.75rem+env(safe-area-inset-bottom))]'
            : 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))]'
        }`}
      >
        <button
          type="button"
          onPointerDown={() => {
            unlockFootstepAudio();
            mobileMoveDirRef.current = 1;
          }}
          onPointerUp={() => (mobileMoveDirRef.current = 0)}
          onPointerLeave={() => (mobileMoveDirRef.current = 0)}
          onPointerCancel={() => (mobileMoveDirRef.current = 0)}
          className="w-11 h-11 rounded-full bg-white/85 backdrop-blur-md border border-[#18181B]/45 text-[#18181B] flex items-center justify-center shadow-lg active:bg-white touch-none"
          aria-label={isEn ? 'Walk forward' : 'Kráčať dopredu'}
          title={isEn ? 'Forward' : 'Dopredu'}
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={() => {
              unlockFootstepAudio();
              mobileStrafeDirRef.current = -1;
            }}
            onPointerUp={() => (mobileStrafeDirRef.current = 0)}
            onPointerLeave={() => (mobileStrafeDirRef.current = 0)}
            onPointerCancel={() => (mobileStrafeDirRef.current = 0)}
            className="w-11 h-11 rounded-full bg-white/85 backdrop-blur-md border border-[#18181B]/45 text-[#18181B] flex items-center justify-center shadow-lg active:bg-white touch-none"
            aria-label={isEn ? 'Walk left' : 'Kráčať doľava'}
            title={isEn ? 'Left' : 'Doľava'}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => {
              unlockFootstepAudio();
              mobileMoveDirRef.current = -1;
            }}
            onPointerUp={() => (mobileMoveDirRef.current = 0)}
            onPointerLeave={() => (mobileMoveDirRef.current = 0)}
            onPointerCancel={() => (mobileMoveDirRef.current = 0)}
            className="w-11 h-11 rounded-full bg-white/85 backdrop-blur-md border border-[#18181B]/45 text-[#18181B] flex items-center justify-center shadow-lg active:bg-white touch-none"
            aria-label={isEn ? 'Walk backward' : 'Kráčať dozadu'}
            title={isEn ? 'Backward' : 'Dozadu'}
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => {
              unlockFootstepAudio();
              mobileStrafeDirRef.current = 1;
            }}
            onPointerUp={() => (mobileStrafeDirRef.current = 0)}
            onPointerLeave={() => (mobileStrafeDirRef.current = 0)}
            onPointerCancel={() => (mobileStrafeDirRef.current = 0)}
            className="w-11 h-11 rounded-full bg-white/85 backdrop-blur-md border border-[#18181B]/45 text-[#18181B] flex items-center justify-center shadow-lg active:bg-white touch-none"
            aria-label={isEn ? 'Walk right' : 'Kráčať doprava'}
            title={isEn ? 'Right' : 'Doprava'}
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
      )}

      {/* Unified Bottom Navigation Bar (collapsible + hidden in clean mode via F; glides to bottom-left during tour) */}
      {!cleanMode && (
      <div
        className={`absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 pointer-events-none max-w-[calc(100vw-24px)] transition-all duration-500 ease-out ${
          autoTourActive
            ? 'left-[max(0.75rem,env(safe-area-inset-left))] sm:left-4 translate-x-0'
            : 'left-1/2 -translate-x-1/2'
        }`}
      >
        {bottomMenuCollapsed && !autoTourActive ? (
          <button
            type="button"
            onClick={() => setBottomMenuCollapsed(false)}
            className="bg-white/95 backdrop-blur border border-[#18181B]/35 hover:border-[#18181B] px-3 py-1.5 shadow-lg inline-flex items-center gap-1.5 text-xs font-mono text-[#18181B] pointer-events-auto transition"
            title={isEn ? 'Expand bottom bar' : 'Rozbaliť spodnú lištu'}
            aria-label={isEn ? 'Expand bottom bar' : 'Rozbaliť spodnú lištu'}
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        ) : (
        <div
          className={`bg-white/95 backdrop-blur border ${
            selectedArtwork && !autoTourActive
              ? 'border-[#18181B]'
              : 'border-[#E4E4E0]'
          } w-fit max-w-full px-2 sm:px-2.5 py-1.5 shadow-lg flex flex-col pointer-events-auto transition-all`}
        >
          {/* Integrated Top Contextual Row when an Artwork is Focused (buttons only, hidden during tour) */}
          {selectedArtwork && !autoTourActive && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pb-2 mb-1.5 border-b border-[#E4E4E0]">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await exitFullscreenIfNeeded();
                    onSelectArtworkDetail(selectedArtwork);
                  }}
                  className="py-1.5 px-2.5 bg-[#18181B] text-white text-xs font-medium hover:bg-zinc-800 inline-flex items-center gap-1 transition"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Detail</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await exitFullscreenIfNeeded();
                    onOpenAR(selectedArtwork);
                  }}
                  className="py-1.5 px-2.5 bg-white border border-[#18181B] text-[#18181B] text-xs font-medium hover:bg-[#F8F8F6] inline-flex items-center gap-1 transition"
                >
                  <Smartphone className="w-3 h-3" />
                  <span>AR</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleShare3D(selectedArtwork)}
                  className="py-1.5 px-2 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-xs font-medium inline-flex items-center gap-1 transition"
                  title={
                    isEn
                      ? 'Share direct link to this artwork in 3D gallery'
                      : 'Zdieľať presný odkaz na tento obraz v 3D galérii'
                  }
                >
                  <Share2 className="w-3 h-3" />
                  <span className="hidden sm:inline">{isEn ? 'Share' : 'Zdieľať'}</span>
                </button>

                {selectedArtwork.instagramUrl && (
                  <a
                    href={selectedArtwork.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="py-1.5 px-2 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-xs font-medium inline-flex items-center gap-1 transition"
                    title={isEn ? 'Open post' : 'Otvoriť príspevok'}
                  >
                    <Instagram className="w-3 h-3" />
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedArtwork(null)}
                  className="p-1.5 text-xs text-[#71717A] hover:text-[#18181B]"
                  aria-label={isEn ? 'Close bar' : 'Zavrieť lištu'}
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Bottom Tour Controls Row (during tour: Stop Tour + #counter in bottom-left; otherwise Prev / Tour / Next / Gyro / Fullscreen) */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2">
            {autoTourActive ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleAutoTour}
                  className="px-3 py-1.5 text-xs font-medium border bg-[#18181B] text-white border-[#18181B] hover:bg-zinc-800 inline-flex items-center gap-1.5 transition"
                  title={isEn ? 'Stop guided tour' : 'Ukončiť automatickú prehliadku'}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Stop Tour' : 'Ukončiť prehliadku'}</span>
                </button>
                {placedNodes.length > 0 && (
                  <span
                    className="px-2 py-1.5 text-xs font-mono font-semibold bg-[#F8F8F6] text-[#18181B] border border-[#E4E4E0] tabular-nums select-none"
                    title={isEn ? 'Tour progress' : 'Poradie obrazu v prehliadke'}
                  >
                    #{tourStepNumber}/{placedNodes.length}
                  </span>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setBottomMenuCollapsed(true)}
                  className="p-1.5 text-xs font-medium bg-[#F8F8F6] hover:bg-[#18181B] hover:text-white border border-[#E4E4E0] inline-flex items-center justify-center transition"
                  title={isEn ? 'Collapse bottom bar' : 'Zbaliť spodnú lištu'}
                  aria-label={isEn ? 'Collapse bottom bar' : 'Zbaliť spodnú lištu'}
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await exitFullscreenIfNeeded();
                    onExit3D();
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium bg-[#F8F8F6] hover:bg-[#18181B] hover:text-white border border-[#E4E4E0] inline-flex items-center gap-1 transition"
                  title={isEn ? 'Back to 2D catalog' : 'Späť do 2D katalógu'}
                  aria-label={isEn ? 'Back to 2D catalog' : 'Späť do 2D katalógu'}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>2D</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStepArtwork(-1)}
                  className="px-2.5 sm:px-3 py-1.5 text-xs font-medium bg-[#F8F8F6] hover:bg-[#18181B] hover:text-white border border-[#E4E4E0] inline-flex items-center gap-1.5 transition"
                  title={
                    isEn
                      ? 'Walk to previous artwork (Key <)'
                      : 'Pomalý presun k predchádzajúcemu obrazu (Klávesa <)'
                  }
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isEn ? 'Previous' : 'Predchádzajúci'}</span>
                  <kbd className="px-1 py-0.2 bg-black/10 font-mono text-[10px]">&lt;</kbd>
                </button>

                <button
                  type="button"
                  onClick={toggleAutoTour}
                  className="px-3 py-1.5 text-xs font-medium border bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B] inline-flex items-center gap-1.5 transition"
                  title={
                    isEn
                      ? 'Start guided perimeter tour'
                      : 'Spustiť automatickú prehliadku obrazov'
                  }
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Tour' : 'Prehliadka'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStepArtwork(1)}
                  className="px-2.5 sm:px-3 py-1.5 text-xs font-medium bg-[#18181B] text-white hover:bg-zinc-800 inline-flex items-center gap-1.5 transition"
                  title={
                    isEn
                      ? 'Walk to next artwork (Key >)'
                      : 'Pomalý presun k ďalšiemu obrazu (Klávesa >)'
                  }
                >
                  <span className="hidden sm:inline">{isEn ? 'Next' : 'Ďalší obraz'}</span>
                  <kbd className="px-1 py-0.2 bg-white/20 font-mono text-[10px]">&gt;</kbd>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={toggleGyro}
                  className={`${isTouchDevice ? '' : 'md:hidden '}p-1.5 text-xs font-medium border inline-flex items-center justify-center transition ${
                    gyroEnabled
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
                  }`}
                  title={isEn ? 'Mobile gyroscope look control' : 'Ovládanie pohľadu gyroskopom mobilu'}
                  aria-label={isEn ? 'Gyroscope' : 'Gyroskop'}
                >
                  <Rotate3d className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="p-1.5 text-xs font-medium bg-[#F8F8F6] hover:bg-[#18181B] hover:text-white border border-[#E4E4E0] inline-flex items-center justify-center transition"
                  title={isEn ? 'Fullscreen mode' : 'Režim celej obrazovky (Fullscreen)'}
                  aria-label={isEn ? 'Fullscreen mode' : 'Režim celej obrazovky'}
                >
                  {isFullscreen ? (
                    <Minimize className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize className="w-3.5 h-3.5" />
                  )}
                </button>

                {!isTouchDevice && (
                  <button
                    type="button"
                    onClick={() => setCleanMode(true)}
                    className="hidden md:inline-flex p-1.5 text-xs font-medium bg-[#F8F8F6] hover:bg-[#18181B] hover:text-white border border-[#E4E4E0] items-center justify-center transition"
                    title={isEn ? 'Clean view without UI (Key F)' : 'Čistý pohľad bez UI (Klávesa F)'}
                    aria-label={isEn ? 'Clean view' : 'Čistý pohľad'}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        )}
      </div>
      )}
    </div>
  );
};
