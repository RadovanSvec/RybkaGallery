import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, Sliders, Sparkles, X, ZoomIn } from 'lucide-react';
import { Point2D } from '../../types/gallery';
import { warpPerspectiveArtwork } from '../../utils/perspectiveHomography';

interface PerspectiveCropperModalProps {
  imageSrc: string;
  widthCm: number;
  heightCm: number;
  onConfirm: (result: { hiresDataUrl: string; webTextureDataUrl: string }) => void;
  onCancel: () => void;
}

const HANDLE_LABELS = ['SZ (Ľavý horný)', 'SV (Pravý horný)', 'JV (Pravý dolný)', 'JZ (Ľavý dolný)'];

export const PerspectiveCropperModal: React.FC<PerspectiveCropperModalProps> = ({
  imageSrc,
  widthCm,
  heightCm,
  onConfirm,
  onCancel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [corners, setCorners] = useState<[Point2D, Point2D, Point2D, Point2D]>([
    { x: 0.08, y: 0.08 },
    { x: 0.92, y: 0.08 },
    { x: 0.92, y: 0.92 },
    { x: 0.08, y: 0.92 },
  ]);
  const [activeCornerIdx, setActiveCornerIdx] = useState<number | null>(null);
  const [fineRotationDeg, setFineRotationDeg] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setLoadedImage(img);
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Draw interactive canvas with quad, 3x3 perspective grid, and corner handles
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImage) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maxDisplayW = 720;
    const maxDisplayH = 520;
    const imgAspect = loadedImage.naturalWidth / Math.max(1, loadedImage.naturalHeight);

    let cw = maxDisplayW;
    let ch = Math.round(cw / imgAspect);
    if (ch > maxDisplayH) {
      ch = maxDisplayH;
      cw = Math.round(ch * imgAspect);
    }

    canvas.width = cw;
    canvas.height = ch;

    ctx.clearRect(0, 0, cw, ch);

    // Draw source image (with fine rotation)
    ctx.save();
    if (Math.abs(fineRotationDeg) > 0.01) {
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate((fineRotationDeg * Math.PI) / 180);
      ctx.drawImage(loadedImage, -cw / 2, -ch / 2, cw, ch);
    } else {
      ctx.drawImage(loadedImage, 0, 0, cw, ch);
    }
    ctx.restore();

    // Darken outside of quad
    ctx.save();
    ctx.fillStyle = 'rgba(12, 12, 14, 0.55)';
    ctx.beginPath();
    ctx.rect(0, 0, cw, ch);
    ctx.moveTo(corners[0].x * cw, corners[0].y * ch);
    ctx.lineTo(corners[1].x * cw, corners[1].y * ch);
    ctx.lineTo(corners[2].x * cw, corners[2].y * ch);
    ctx.lineTo(corners[3].x * cw, corners[3].y * ch);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();

    // Draw perspective subdivision grid (3x3) inside the quad
    const lerpPt = (a: Point2D, b: Point2D, t: number): Point2D => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const top = lerpPt(corners[0], corners[1], t);
      const bottom = lerpPt(corners[3], corners[2], t);
      ctx.beginPath();
      ctx.moveTo(top.x * cw, top.y * ch);
      ctx.lineTo(bottom.x * cw, bottom.y * ch);
      ctx.stroke();

      const left = lerpPt(corners[0], corners[3], t);
      const right = lerpPt(corners[1], corners[2], t);
      ctx.beginPath();
      ctx.moveTo(left.x * cw, left.y * ch);
      ctx.lineTo(right.x * cw, right.y * ch);
      ctx.stroke();
    }
    ctx.restore();

    // Draw outer quad border
    ctx.save();
    ctx.strokeStyle = '#F8F8F6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(corners[0].x * cw, corners[0].y * ch);
    ctx.lineTo(corners[1].x * cw, corners[1].y * ch);
    ctx.lineTo(corners[2].x * cw, corners[2].y * ch);
    ctx.lineTo(corners[3].x * cw, corners[3].y * ch);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Draw 4 draggable corner handles
    corners.forEach((pt, idx) => {
      const px = pt.x * cw;
      const py = pt.y * ch;
      const isSelected = activeCornerIdx === idx;

      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 14 : 11, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#18181B' : '#F8F8F6';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isSelected ? '#F8F8F6' : '#18181B';
      ctx.stroke();

      // Crosshair inside handle
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#F8F8F6' : '#18181B';
      ctx.fill();
      ctx.restore();
    });

    // Update precision loupe if dragging a corner
    if (activeCornerIdx !== null && loupeCanvasRef.current) {
      const loupe = loupeCanvasRef.current;
      const lCtx = loupe.getContext('2d');
      if (lCtx) {
        const lw = loupe.width;
        const lh = loupe.height;
        lCtx.clearRect(0, 0, lw, lh);

        const pt = corners[activeCornerIdx];
        const srcX = pt.x * loadedImage.naturalWidth;
        const srcY = pt.y * loadedImage.naturalHeight;
        const cropRadius = Math.max(24, Math.min(loadedImage.naturalWidth, loadedImage.naturalHeight) * 0.05);

        lCtx.drawImage(
          loadedImage,
          srcX - cropRadius,
          srcY - cropRadius,
          cropRadius * 2,
          cropRadius * 2,
          0,
          0,
          lw,
          lh
        );

        // Crosshair in loupe
        lCtx.strokeStyle = '#EF4444';
        lCtx.lineWidth = 1.5;
        lCtx.beginPath();
        lCtx.moveTo(lw / 2, 0);
        lCtx.lineTo(lw / 2, lh);
        lCtx.moveTo(0, lh / 2);
        lCtx.lineTo(lw, lh / 2);
        lCtx.stroke();
      }
    }
  }, [loadedImage, corners, activeCornerIdx, fineRotationDeg]);

  const getNormalizedPointer = (e: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPointer(e);
    let closestIdx = 0;
    let minDist = Infinity;
    corners.forEach((c, idx) => {
      const d = Math.hypot(c.x - pt.x, c.y - pt.y);
      if (d < minDist) {
        minDist = d;
        closestIdx = idx;
      }
    });
    if (minDist < 0.14) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setActiveCornerIdx(closestIdx);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeCornerIdx === null) return;
    const pt = getNormalizedPointer(e);
    setCorners((prev) => {
      const next = [...prev] as [Point2D, Point2D, Point2D, Point2D];
      next[activeCornerIdx] = pt;
      return next;
    });
  };

  const handlePointerUp = () => {
    setActiveCornerIdx(null);
  };

  const handleGeneratePreview = () => {
    if (!loadedImage) return;
    const res = warpPerspectiveArtwork(loadedImage, corners, widthCm, heightCm, fineRotationDeg);
    setPreviewUrl(res.webTextureDataUrl);
  };

  const handleApply = () => {
    if (!loadedImage) return;
    setIsProcessing(true);
    requestAnimationFrame(() => {
      const res = warpPerspectiveArtwork(loadedImage, corners, widthCm, heightCm, fineRotationDeg);
      setIsProcessing(false);
      onConfirm(res);
    });
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 md:p-6 overflow-y-auto">
      <div className="bg-[#F8F8F6] text-[#18181B] border border-[#E4E4E0] w-full max-w-5xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E4E0] bg-white">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#18181B]" />
              <h3 className="font-serif text-lg font-medium">
                4-bodové vyrovnanie perspektívy & výrez diela
              </h3>
            </div>
            <p className="text-xs text-[#71717A] mt-0.5">
              Potiahnite 4 rohové body na presné rohy plátna alebo rámu. Výsledok sa automaticky vyrovná do pomeru strán{' '}
              <span className="font-mono font-medium text-[#18181B]">
                {widthCm} × {heightCm} cm
              </span>
              .
            </p>
          </div>
          <button
            onClick={onCancel}
            className="p-2 text-[#71717A] hover:text-[#18181B] border border-transparent hover:border-[#E4E4E0] transition"
            aria-label="Zavrieť"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-5">
          {/* Interactive Canvas Column */}
          <div className="lg:col-span-8 flex flex-col items-center justify-center bg-[#18181B] p-4 relative min-h-[360px]">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="max-w-full h-auto cursor-crosshair touch-none select-none shadow-lg"
            />

            {/* Precision Loupe overlay while dragging */}
            {activeCornerIdx !== null && (
              <div className="absolute top-4 right-4 bg-white/95 border border-[#18181B] p-2 shadow-xl flex flex-col items-center pointer-events-none">
                <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#18181B] mb-1">
                  <ZoomIn className="w-3 h-3" />
                  <span>{HANDLE_LABELS[activeCornerIdx]}</span>
                </div>
                <canvas
                  ref={loupeCanvasRef}
                  width={110}
                  height={110}
                  className="border border-[#E4E4E0]"
                />
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between w-full text-xs text-zinc-300 gap-2">
              <span>Tip: Ťahajte biele terčíky na 4 rohy obrazu odfoteného na stene.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCorners([
                      { x: 0.02, y: 0.02 },
                      { x: 0.98, y: 0.02 },
                      { x: 0.98, y: 0.98 },
                      { x: 0.02, y: 0.98 },
                    ])
                  }
                  className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 transition"
                >
                  Celá fotka (96 %)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCorners([
                      { x: 0.08, y: 0.08 },
                      { x: 0.92, y: 0.08 },
                      { x: 0.92, y: 0.92 },
                      { x: 0.08, y: 0.92 },
                    ]);
                    setFineRotationDeg(0);
                  }}
                  className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 inline-flex items-center gap-1 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  Resetovať rohy
                </button>
              </div>
            </div>
          </div>

          {/* Controls & Live Rectified Preview */}
          <div className="lg:col-span-4 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="bg-white p-4 border border-[#E4E4E0]">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium uppercase tracking-wider text-[#71717A] flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    Jemné dorovnanie uhla
                  </label>
                  <span className="font-mono text-xs text-[#18181B]">
                    {fineRotationDeg > 0 ? `+${fineRotationDeg.toFixed(1)}°` : `${fineRotationDeg.toFixed(1)}°`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={fineRotationDeg}
                  onChange={(e) => setFineRotationDeg(parseFloat(e.target.value))}
                  className="w-full accent-[#18181B]"
                />
                <div className="flex justify-between text-[11px] font-mono text-[#71717A] mt-1">
                  <span>-15°</span>
                  <button
                    type="button"
                    onClick={() => setFineRotationDeg(0)}
                    className="underline hover:text-[#18181B]"
                  >
                    0°
                  </button>
                  <span>+15°</span>
                </div>
              </div>

              <div className="bg-white p-4 border border-[#E4E4E0]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
                    Cieľový pomer strán
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#18181B]">
                    {widthCm} × {heightCm} cm ({(widthCm / Math.max(1, heightCm)).toFixed(2)}:1)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleGeneratePreview}
                  className="w-full py-2 px-3 text-xs font-medium border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-white transition"
                >
                  Prepočítať ukážku homografie
                </button>

                {previewUrl && (
                  <div className="mt-3 pt-3 border-t border-[#E4E4E0] flex flex-col items-center">
                    <span className="text-[11px] text-[#71717A] mb-2">
                      Vyrovnaný náhľad (perspektívna transformácia):
                    </span>
                    <img
                      src={previewUrl}
                      alt="Vyrovnaný náhľad"
                      className="max-h-44 w-auto object-contain border border-[#E4E4E0] shadow-sm"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#E4E4E0]">
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleApply}
                className="w-full py-3 px-4 bg-[#18181B] text-white text-sm font-medium hover:bg-zinc-800 transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {isProcessing
                  ? 'Vyrovnávam perspektívu & generujem 3D textúru...'
                  : 'Použiť vyrovnaný obraz (Hi-Res + 3D textúra)'}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="w-full py-2.5 px-4 bg-white border border-[#E4E4E0] text-xs font-medium text-[#71717A] hover:text-[#18181B] transition"
              >
                Zrušiť
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
