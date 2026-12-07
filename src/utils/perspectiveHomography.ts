import { Point2D } from '../types/gallery';

/**
 * Solves for the 3x3 homography matrix H that maps destination rectangle
 * coordinates (0..dstW, 0..dstH) to the 4 arbitrary source quad corners
 * [topLeft, topRight, bottomRight, bottomLeft] in the source image.
 */
function solveHomographyDstToSrc(
  dstW: number,
  dstH: number,
  srcCorners: [Point2D, Point2D, Point2D, Point2D]
): number[] {
  const dstPts: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  // Build 8x9 augmented matrix for Ah = b with h33 = 1
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcCorners[i].x;
    const v = srcCorners[i].y;

    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(A[row][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }
    const tmp = A[col];
    A[col] = A[maxRow];
    A[maxRow] = tmp;

    const pivot = A[col][col] || 1e-12;
    for (let j = col; j <= n; j++) {
      A[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row !== col) {
        const factor = A[row][col];
        for (let j = col; j <= n; j++) {
          A[row][j] -= factor * A[col][j];
        }
      }
    }
  }

  const h = A.map((row) => row[n]);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/**
 * Performs a 2D perspective homography warp + optional fine rotation on a source HTMLImageElement
 * and returns both a full-res hiresImage DataURL and a 1280px downscaled webTextureImage DataURL.
 */
export function warpPerspectiveArtwork(
  image: HTMLImageElement,
  normalizedCorners: [Point2D, Point2D, Point2D, Point2D], // 0..1 coordinates in rotated image space
  aspectWidthCm: number,
  aspectHeightCm: number,
  fineRotationDeg: number = 0
): { hiresDataUrl: string; webTextureDataUrl: string } {
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;

  // Prepare rotated source canvas if fineRotationDeg !== 0
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d')!;

  if (Math.abs(fineRotationDeg) > 0.01) {
    srcCtx.save();
    srcCtx.translate(srcW / 2, srcH / 2);
    srcCtx.rotate((fineRotationDeg * Math.PI) / 180);
    srcCtx.drawImage(image, -srcW / 2, -srcH / 2, srcW, srcH);
    srcCtx.restore();
  } else {
    srcCtx.drawImage(image, 0, 0, srcW, srcH);
  }

  const srcData = srcCtx.getImageData(0, 0, srcW, srcH);
  const srcPixels = srcData.data;

  // Compute target dimensions preserving physical aspect ratio
  const aspect = Math.max(0.2, Math.min(5, aspectWidthCm / Math.max(1, aspectHeightCm)));
  const maxHiresSide = Math.min(2048, Math.max(srcW, srcH, 1400));
  let dstW = maxHiresSide;
  let dstH = Math.round(maxHiresSide / aspect);
  if (aspect < 1) {
    dstH = maxHiresSide;
    dstW = Math.round(maxHiresSide * aspect);
  }

  const pixelCorners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: normalizedCorners[0].x * srcW, y: normalizedCorners[0].y * srcH },
    { x: normalizedCorners[1].x * srcW, y: normalizedCorners[1].y * srcH },
    { x: normalizedCorners[2].x * srcW, y: normalizedCorners[2].y * srcH },
    { x: normalizedCorners[3].x * srcW, y: normalizedCorners[3].y * srcH },
  ];

  const H = solveHomographyDstToSrc(dstW, dstH, pixelCorners);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = dstW;
  dstCanvas.height = dstH;
  const dstCtx = dstCanvas.getContext('2d')!;
  const dstImageData = dstCtx.createImageData(dstW, dstH);
  const dstPixels = dstImageData.data;

  const h0 = H[0],
    h1 = H[1],
    h2 = H[2],
    h3 = H[3],
    h4 = H[4],
    h5 = H[5],
    h6 = H[6],
    h7 = H[7];

  for (let y = 0; y < dstH; y++) {
    const yH1 = h1 * y + h2;
    const yH4 = h4 * y + h5;
    const yH7 = h7 * y + 1;

    for (let x = 0; x < dstW; x++) {
      const w = h6 * x + yH7;
      const invW = w !== 0 ? 1 / w : 1;
      const sx = (h0 * x + yH1) * invW;
      const sy = (h3 * x + yH4) * invW;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(srcW - 1, Math.max(0, x0 + 1));
      const y1 = Math.min(srcH - 1, Math.max(0, y0 + 1));
      const cx0 = Math.min(srcW - 1, Math.max(0, x0));
      const cy0 = Math.min(srcH - 1, Math.max(0, y0));

      const dx = Math.max(0, Math.min(1, sx - x0));
      const dy = Math.max(0, Math.min(1, sy - y0));

      const w00 = (1 - dx) * (1 - dy);
      const w10 = dx * (1 - dy);
      const w01 = (1 - dx) * dy;
      const w11 = dx * dy;

      const idx00 = (cy0 * srcW + cx0) * 4;
      const idx10 = (cy0 * srcW + x1) * 4;
      const idx01 = (y1 * srcW + cx0) * 4;
      const idx11 = (y1 * srcW + x1) * 4;

      const dstIdx = (y * dstW + x) * 4;
      dstPixels[dstIdx] =
        srcPixels[idx00] * w00 +
        srcPixels[idx10] * w10 +
        srcPixels[idx01] * w01 +
        srcPixels[idx11] * w11;
      dstPixels[dstIdx + 1] =
        srcPixels[idx00 + 1] * w00 +
        srcPixels[idx10 + 1] * w10 +
        srcPixels[idx01 + 1] * w01 +
        srcPixels[idx11 + 1] * w11;
      dstPixels[dstIdx + 2] =
        srcPixels[idx00 + 2] * w00 +
        srcPixels[idx10 + 2] * w10 +
        srcPixels[idx01 + 2] * w01 +
        srcPixels[idx11 + 2] * w11;
      dstPixels[dstIdx + 3] = 255;
    }
  }

  dstCtx.putImageData(dstImageData, 0, 0);
  const hiresDataUrl = dstCanvas.toDataURL('image/jpeg', 0.92);

  // Create downscaled max 1280px webTextureImage for 60 FPS 3D & WebAR
  const maxWebSide = 1280;
  let webW = dstW;
  let webH = dstH;
  if (Math.max(dstW, dstH) > maxWebSide) {
    if (dstW >= dstH) {
      webW = maxWebSide;
      webH = Math.round(maxWebSide / aspect);
    } else {
      webH = maxWebSide;
      webW = Math.round(maxWebSide * aspect);
    }
  }

  const webCanvas = document.createElement('canvas');
  webCanvas.width = webW;
  webCanvas.height = webH;
  const webCtx = webCanvas.getContext('2d')!;
  webCtx.drawImage(dstCanvas, 0, 0, webW, webH);
  const webTextureDataUrl = webCanvas.toDataURL('image/jpeg', 0.86);

  return { hiresDataUrl, webTextureDataUrl };
}
