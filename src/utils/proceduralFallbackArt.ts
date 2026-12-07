import { Artwork } from '../types/gallery';

const textureCache = new Map<string, string>();

function seededRandom(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    h += h << 5;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * Generates high-craft procedural HTML5 Canvas artwork or fine-art photography
 * so zero broken images ever appear and 3D/AR/DeepZoom always have crisp textures.
 */
export function generateProceduralArtworkDataUrl(
  artwork: Pick<Artwork, 'id' | 'title' | 'category' | 'dimensionsCm' | 'proceduralPreset'>,
  resolution: 'web' | 'hires' = 'web'
): string {
  const cacheKey = `${artwork.id}_${artwork.proceduralPreset || 'default'}_${artwork.dimensionsCm.width}x${artwork.dimensionsCm.height}_${resolution}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  if (typeof document === 'undefined') {
    return '';
  }

  const maxSide = resolution === 'hires' ? 2048 : 1100;
  const aspect = Math.max(0.25, Math.min(4, artwork.dimensionsCm.width / artwork.dimensionsCm.height));

  let width = maxSide;
  let height = Math.round(maxSide / aspect);
  if (aspect < 1) {
    height = maxSide;
    width = Math.round(maxSide * aspect);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rng = seededRandom(artwork.id + (artwork.proceduralPreset || ''));
  const preset = artwork.proceduralPreset || artwork.id;

  if (artwork.category === 'photography') {
    renderFineArtPhotography(ctx, width, height, preset, rng);
  } else {
    renderPlatenkoAcrylicPainting(ctx, width, height, preset, rng);
  }

  const quality = resolution === 'hires' ? 0.92 : 0.86;
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  textureCache.set(cacheKey, dataUrl);
  return dataUrl;
}

function renderPlatenkoAcrylicPainting(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: string,
  rng: () => number
) {
  // Palettes inspired by @platenko.akryl (Chromodynamics, Electromagic, Súlad, Horizont udalostí)
  let bgColors = ['#0B0F19', '#1E1B4B', '#7F1D1D', '#F97316'];
  let accentGlow = '#FF4D4D';
  let stringColor = '#FFE4E6';
  let cellColors = ['#DC2626', '#FB923C', '#FDE047', '#31102F', '#0F172A'];

  if (preset.includes('chromo-red')) {
    bgColors = ['#090A10', '#2A0815', '#7F1D1D', '#EA580C'];
    accentGlow = '#FF2E4C';
    stringColor = '#FFF1F2';
    cellColors = ['#EF4444', '#F97316', '#FACC15', '#450A0A', '#1E1B4B'];
  } else if (preset.includes('chromo-blue')) {
    bgColors = ['#040814', '#0C1E3E', '#1D4ED8', '#06B6D4'];
    accentGlow = '#38BDF8';
    stringColor = '#E0F2FE';
    cellColors = ['#2563EB', '#06B6D4', '#A855F7', '#082F49', '#F8FAFC'];
  } else if (preset.includes('chromo-green')) {
    bgColors = ['#04100C', '#064E3B', '#059669', '#14B8A6'];
    accentGlow = '#34D399';
    stringColor = '#ECFDF5';
    cellColors = ['#10B981', '#2DD4BF', '#A3E635', '#022C22', '#0F172A'];
  } else if (preset.includes('electro-north')) {
    bgColors = ['#060913', '#1E1B4B', '#3B0764', '#0284C7'];
    accentGlow = '#38BDF8';
    stringColor = '#E0E7FF';
    cellColors = ['#6366F1', '#22D3EE', '#E879F9', '#0F172A', '#F8FAFC'];
  } else if (preset.includes('electro-south')) {
    bgColors = ['#12080C', '#431407', '#9A3412', '#BE123C'];
    accentGlow = '#FB923C';
    stringColor = '#FFEDD5';
    cellColors = ['#F97316', '#F43F5E', '#FBBF24', '#1E1B4B', '#FFF7ED'];
  } else if (preset.includes('sulad')) {
    // Dualism of warm & cold equilibrium
    bgColors = ['#0F172A', '#1E293B', '#9A3412', '#F8FAFC'];
    accentGlow = '#F59E0B';
    stringColor = '#F8FAFC';
    cellColors = ['#0284C7', '#EA580C', '#FDE047', '#F1F5F9', '#0F172A'];
  } else if (preset.includes('horizont')) {
    bgColors = ['#030408', '#090D16', '#431407', '#F59E0B'];
    accentGlow = '#FBBF24';
    stringColor = '#FEF3C7';
    cellColors = ['#D97706', '#7C2D12', '#38BDF8', '#020617', '#FDE68A'];
  } else {
    // Quantum / Entropy study
    bgColors = ['#0D131A', '#164E63', '#7E22CE', '#F43F5E'];
    accentGlow = '#C084FC';
    stringColor = '#F3E8FF';
    cellColors = ['#A855F7', '#EC4899', '#06B6D4', '#0F172A', '#F8FAFC'];
  }

  // 1. Deep base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, bgColors[0]);
  baseGrad.addColorStop(0.45, bgColors[1]);
  baseGrad.addColorStop(0.8, bgColors[2]);
  baseGrad.addColorStop(1, bgColors[0]);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Fluid Acrylic Pouring ribbons & marble veins
  ctx.save();
  for (let band = 0; band < 18; band++) {
    ctx.beginPath();
    const startY = rng() * h;
    const amp = (0.08 + rng() * 0.22) * h;
    const freq = 1.5 + rng() * 3.5;
    const phase = rng() * Math.PI * 2;
    ctx.moveTo(0, startY);

    for (let x = 0; x <= w; x += 12) {
      const t = x / w;
      const y =
        startY +
        Math.sin(t * Math.PI * freq + phase) * amp +
        Math.cos(t * Math.PI * (freq * 1.7) - phase) * (amp * 0.45);
      ctx.lineTo(x, y);
    }

    ctx.strokeStyle = cellColors[band % cellColors.length];
    ctx.globalAlpha = 0.16 + rng() * 0.28;
    ctx.lineWidth = (0.015 + rng() * 0.065) * Math.min(w, h);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();

  // 3. Organic Pouring Cells (characteristic silicone/acrylic density cells)
  ctx.save();
  const cellCount = 85;
  for (let i = 0; i < cellCount; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = (0.006 + rng() * 0.042) * Math.min(w, h);
    const colOuter = cellColors[Math.floor(rng() * cellColors.length)];
    const colInner = cellColors[Math.floor(rng() * cellColors.length)];

    const cellGrad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    cellGrad.addColorStop(0, colInner);
    cellGrad.addColorStop(0.68, colOuter);
    cellGrad.addColorStop(0.92, bgColors[0]);
    cellGrad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = cellGrad;
    ctx.globalAlpha = 0.35 + rng() * 0.45;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      r * (0.8 + rng() * 0.5),
      r * (0.7 + rng() * 0.4),
      rng() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();

  // 4. Airbrush soft atmospheric spheres & cosmic spheres
  ctx.save();
  const sphereX = w * (0.38 + rng() * 0.24);
  const sphereY = h * (0.38 + rng() * 0.24);
  const sphereR = Math.min(w, h) * (0.22 + rng() * 0.12);

  // Outer airbrush halo
  const haloGrad = ctx.createRadialGradient(
    sphereX,
    sphereY,
    sphereR * 0.2,
    sphereX,
    sphereY,
    sphereR * 2.1
  );
  haloGrad.addColorStop(0, accentGlow);
  haloGrad.addColorStop(0.45, bgColors[2] + '88');
  haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(sphereX, sphereY, sphereR * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Crisp airbrushed planetary/quantum sphere or dual equilibrium disc
  const discGrad = ctx.createRadialGradient(
    sphereX - sphereR * 0.3,
    sphereY - sphereR * 0.3,
    sphereR * 0.05,
    sphereX,
    sphereY,
    sphereR
  );
  discGrad.addColorStop(0, stringColor);
  discGrad.addColorStop(0.35, accentGlow);
  discGrad.addColorStop(0.82, bgColors[1]);
  discGrad.addColorStop(1, bgColors[0]);

  ctx.globalAlpha = 0.92;
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(sphereX, sphereY, sphereR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. Geometric Quark Strings / Magnetic Field Lines (Airbrush glow + crisp core)
  ctx.save();
  if (preset.includes('electro')) {
    // Magnetic dipole field lines
    const poleNorthY = h * 0.28;
    const poleSouthY = h * 0.72;
    const centerX = w * 0.5;
    for (let i = -6; i <= 6; i++) {
      if (i === 0) continue;
      const spread = i * (w * 0.085);
      ctx.beginPath();
      ctx.moveTo(centerX, poleNorthY);
      ctx.bezierCurveTo(
        centerX + spread * 1.8,
        poleNorthY - h * 0.12,
        centerX + spread * 1.8,
        poleSouthY + h * 0.12,
        centerX,
        poleSouthY
      );
      ctx.strokeStyle = accentGlow;
      ctx.shadowColor = accentGlow;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.75;
      ctx.stroke();

      ctx.strokeStyle = stringColor;
      ctx.shadowBlur = 4;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.95;
      ctx.stroke();
    }
  } else {
    // Chromodynamics / Súlad geometric intersecting glowing strings
    const lineCount = 9;
    for (let i = 0; i < lineCount; i++) {
      const x1 = rng() * w * 0.25;
      const y1 = rng() * h;
      const x2 = w - rng() * w * 0.25;
      const y2 = rng() * h;
      const cx1 = w * (0.25 + rng() * 0.5);
      const cy1 = h * (0.15 + rng() * 0.7);

      ctx.beginPath();
      if (i % 2 === 0) {
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx1, cy1, x2, y2);
      } else {
        // Crisp geometric ray
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }

      ctx.strokeStyle = accentGlow;
      ctx.shadowColor = accentGlow;
      ctx.shadowBlur = 22;
      ctx.lineWidth = (0.004 + rng() * 0.004) * Math.min(w, h);
      ctx.globalAlpha = 0.85;
      ctx.stroke();

      ctx.strokeStyle = stringColor;
      ctx.shadowBlur = 6;
      ctx.lineWidth = (0.0015 + rng() * 0.0015) * Math.min(w, h);
      ctx.globalAlpha = 0.96;
      ctx.stroke();
    }
  }
  ctx.restore();

  // 6. Subtle canvas weave & impasto relief highlights for raking light realism
  ctx.save();
  ctx.globalAlpha = 0.055;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1;
  const step = Math.max(4, Math.round(Math.min(w, h) / 180));
  for (let x = 0; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

function renderFineArtPhotography(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: string,
  rng: () => number
) {
  if (preset.includes('tatry') || preset.includes('horizont-hmly')) {
    // High-altitude monochrome/warm-platinum alpine ridges in mist
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#D6D5D0');
    sky.addColorStop(0.5, '#EAE9E4');
    sky.addColorStop(1, '#F6F5F0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Soft sun disc through fog
    const sunGrad = ctx.createRadialGradient(w * 0.68, h * 0.26, 4, w * 0.68, h * 0.26, w * 0.24);
    sunGrad.addColorStop(0, '#FFFFFF');
    sunGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    const layers = [
      { yBase: 0.42, amp: 0.09, color: '#8C8E93', mist: 0.55 },
      { yBase: 0.54, amp: 0.11, color: '#5E6168', mist: 0.65 },
      { yBase: 0.67, amp: 0.08, color: '#383A40', mist: 0.78 },
      { yBase: 0.81, amp: 0.06, color: '#1B1C20', mist: 0.95 },
    ];

    layers.forEach((layer, idx) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) {
        const nx = x / w;
        const ridge =
          Math.sin(nx * 5.2 + idx * 1.7) * layer.amp * h +
          Math.cos(nx * 13.5 - idx) * (layer.amp * 0.35 * h) +
          Math.sin(nx * 29.0 + idx * 2.1) * (layer.amp * 0.12 * h);
        ctx.lineTo(x, h * layer.yBase + ridge);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = layer.color;
      ctx.fill();

      // Mist band at base of ridge
      const mistGrad = ctx.createLinearGradient(0, h * layer.yBase, 0, h * (layer.yBase + 0.18));
      mistGrad.addColorStop(0, 'rgba(244,243,238,0)');
      mistGrad.addColorStop(0.6, `rgba(244,243,238,${0.48 - idx * 0.08})`);
      mistGrad.addColorStop(1, 'rgba(244,243,238,0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, h * layer.yBase - 20, w, h * 0.25);
    });
  } else if (preset.includes('beton') || preset.includes('architektura')) {
    // Minimalist architectural concrete shadow & sunlight study
    ctx.fillStyle = '#E4E2DD';
    ctx.fillRect(0, 0, w, h);

    // Deep architectural shadow diagonal
    ctx.fillStyle = '#232326';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.64, 0);
    ctx.lineTo(w * 0.28, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Secondary concrete volume
    ctx.fillStyle = '#9E9C96';
    ctx.beginPath();
    ctx.moveTo(w * 0.56, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(w * 0.41, h * 0.42);
    ctx.closePath();
    ctx.fill();

    // Sharp beam of warm sunlight
    const beamGrad = ctx.createLinearGradient(w * 0.28, h * 0.2, w * 0.85, h * 0.9);
    beamGrad.addColorStop(0, '#FAF8F5');
    beamGrad.addColorStop(1, '#D4D0C8');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.41, h * 0.42);
    ctx.lineTo(w * 0.88, h * 0.66);
    ctx.lineTo(w * 0.72, h);
    ctx.lineTo(w * 0.28, h);
    ctx.closePath();
    ctx.fill();
  } else if (preset.includes('oceans') || preset.includes('monolit')) {
    // Long-exposure silky sea & dark basalt monolith
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    skyGrad.addColorStop(0, '#2B303A');
    skyGrad.addColorStop(1, '#C5C9CE');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h * 0.58);

    const seaGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
    seaGrad.addColorStop(0, '#B8BDC2');
    seaGrad.addColorStop(0.4, '#DFE2E5');
    seaGrad.addColorStop(1, '#6C737A');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, h * 0.58, w, h * 0.42);

    // Basalt sea stack monolith
    ctx.fillStyle = '#181A1F';
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.66);
    ctx.lineTo(w * 0.44, h * 0.31);
    ctx.lineTo(w * 0.53, h * 0.34);
    ctx.lineTo(w * 0.59, h * 0.66);
    ctx.closePath();
    ctx.fill();

    // Reflection in silky water
    const reflGrad = ctx.createLinearGradient(0, h * 0.66, 0, h * 0.86);
    reflGrad.addColorStop(0, 'rgba(24,26,31,0.45)');
    reflGrad.addColorStop(1, 'rgba(24,26,31,0)');
    ctx.fillStyle = reflGrad;
    ctx.fillRect(w * 0.37, h * 0.66, w * 0.21, h * 0.2);
  } else if (preset.includes('duna') || preset.includes('piesok')) {
    // Warm desert dune S-curve chiaroscuro
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.35);
    sky.addColorStop(0, '#8C7A6B');
    sky.addColorStop(1, '#DECBB7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Lit side of dune
    ctx.fillStyle = '#E6C79C';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.32);
    ctx.quadraticCurveTo(w * 0.55, h * 0.24, w, h * 0.44);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Shadow side of dune ridge
    ctx.fillStyle = '#4A3728';
    ctx.beginPath();
    ctx.moveTo(w * 0.48, h * 0.28);
    ctx.bezierCurveTo(w * 0.32, h * 0.52, w * 0.65, h * 0.75, w * 0.42, h);
    ctx.lineTo(w, h);
    ctx.lineTo(w, h * 0.44);
    ctx.closePath();
    ctx.fill();
  } else if (preset.includes('les') || preset.includes('vertikaly')) {
    // Quiet Nordic birch/beech trunks in winter fog
    ctx.fillStyle = '#ECECE8';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 22; i++) {
      const tx = (i / 22) * w + (rng() - 0.5) * (w * 0.04);
      const depth = rng();
      const trunkW = (0.008 + depth * 0.024) * w;
      ctx.fillStyle = depth > 0.6 ? '#27272A' : depth > 0.3 ? '#71717A' : '#BDBDC2';
      ctx.fillRect(tx, 0, trunkW, h);
    }
  } else {
    // Nocturnal minimalist zenith / lake reflection
    const nightGrad = ctx.createLinearGradient(0, 0, 0, h);
    nightGrad.addColorStop(0, '#090D16');
    nightGrad.addColorStop(0.52, '#1E293B');
    nightGrad.addColorStop(0.53, '#0F172A');
    nightGrad.addColorStop(1, '#05070B');
    ctx.fillStyle = nightGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizon glow
    const hGlow = ctx.createRadialGradient(w * 0.5, h * 0.52, 10, w * 0.5, h * 0.52, w * 0.45);
    hGlow.addColorStop(0, 'rgba(226, 232, 240, 0.38)');
    hGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle silver-halide fine-art photographic grain
  ctx.save();
  ctx.globalAlpha = 0.035;
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#000000';
    ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5);
  }
  ctx.restore();
}
