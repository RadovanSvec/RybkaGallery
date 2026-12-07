import React, { useState } from 'react';
import {
  Artwork,
  FRAME_STYLE_OPTIONS,
  MAT_COLOR_OPTIONS,
  MountingType,
  PassepartoutConfig,
} from '../../types/gallery';
import { resolveArtworkImage } from '../../services/artworkStore';
import { generateProceduralArtworkDataUrl } from '../../utils/proceduralFallbackArt';

interface MountedArtworkFrameProps {
  artwork: Artwork;
  resolution?: 'web' | 'hires';
  overrideMountingType?: MountingType;
  overridePassepartout?: PassepartoutConfig;
  className?: string;
  showShadow?: boolean;
}

export const MountedArtworkFrame: React.FC<MountedArtworkFrameProps> = ({
  artwork,
  resolution = 'web',
  overrideMountingType,
  overridePassepartout,
  className = '',
  showShadow = true,
}) => {
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);

  const mounting = overrideMountingType || artwork.mountingType;
  const passConfig: PassepartoutConfig = overridePassepartout ||
    artwork.passepartoutConfig || {
      borderWidthCm: 5,
      matColor: '#FAF9F6',
      frameStyle: 'black-alu',
    };

  const imgSrc = fallbackSrc || resolveArtworkImage(artwork, resolution);
  const { width, height, depth } = artwork.dimensionsCm;
  const aspectRatio = `${width} / ${height}`;

  const handleImgError = () => {
    if (!fallbackSrc) {
      setFallbackSrc(generateProceduralArtworkDataUrl(artwork, resolution));
    }
  };

  if (mounting === 'passepartout') {
    const frameDef =
      FRAME_STYLE_OPTIONS.find((f) => f.value === passConfig.frameStyle) ||
      FRAME_STYLE_OPTIONS[0];
    const matDef =
      MAT_COLOR_OPTIONS.find((m) => m.value === passConfig.matColor) ||
      MAT_COLOR_OPTIONS[0];

    // Calculate proportional mat padding percentage relative to outer dimensions
    const borderCm = Math.max(1.5, Math.min(14, passConfig.borderWidthCm));
    const padXPercent = Math.min(28, (borderCm / Math.max(20, width)) * 100);
    const padYPercent = Math.min(28, (borderCm / Math.max(20, height)) * 100);

    const frameThicknessPx =
      passConfig.frameStyle === 'none'
        ? 1
        : passConfig.frameStyle === 'black-alu'
          ? 7
          : 11;

    return (
      <div
        className={`relative select-none transition-all duration-300 ${className}`}
        style={{
          aspectRatio,
          backgroundColor: passConfig.matColor,
          padding: `${padYPercent}% ${padXPercent}%`,
          border: `${frameThicknessPx}px solid ${
            passConfig.frameStyle === 'none' ? '#DCDAD3' : frameDef.cssColor
          }`,
          boxShadow: showShadow
            ? '0 18px 38px -12px rgba(24, 24, 27, 0.24), 0 4px 12px -2px rgba(24, 24, 27, 0.10), inset 0 0 0 1px rgba(0,0,0,0.06)'
            : undefined,
        }}
      >
        {/* 45-degree bevelled mat cutout */}
        <div
          className="w-full h-full relative overflow-hidden"
          style={{
            boxShadow: `inset 2px 2px 4px rgba(0,0,0,0.22), 0 0 0 2px ${matDef.borderTint}`,
          }}
        >
          <img
            src={imgSrc}
            alt={artwork.title}
            loading="lazy"
            onError={handleImgError}
            className="w-full h-full object-cover block"
            draggable={false}
          />
        </div>
      </div>
    );
  }

  // Default: Stretched gallery-wrapped canvas with 3D side depth effect
  const depthScale = Math.max(3, Math.min(12, Math.round(depth * 1.6)));

  return (
    <div
      className={`relative select-none transition-all duration-300 ${className}`}
      style={{
        aspectRatio,
        boxShadow: showShadow
          ? `${depthScale}px ${depthScale}px 0px #27272A, ${depthScale + 10}px ${
              depthScale + 16
            }px 28px rgba(24, 24, 27, 0.22)`
          : undefined,
      }}
    >
      <img
        src={imgSrc}
        alt={artwork.title}
        loading="lazy"
        onError={handleImgError}
        className="w-full h-full object-cover block"
        draggable={false}
      />
      {/* Subtle canvas edge highlight & wrap fold */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          boxShadow:
            'inset 1px 1px 0px rgba(255,255,255,0.28), inset -1px -1px 0px rgba(0,0,0,0.32)',
        }}
      />
    </div>
  );
};
