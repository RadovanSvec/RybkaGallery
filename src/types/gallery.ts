export type MountingType = 'canvas' | 'passepartout';

export type MatColorHex = '#FAF9F6' | '#F2EFE9' | '#1C1C1E';

export type FrameStyle = 'black-alu' | 'oak' | 'white-wood' | 'none';

export type ArtworkStatus = 'dostupne' | 'rezervovane' | 'predane';

export type ArtworkCategory = 'painting' | 'photography';

export interface DimensionsCm {
  width: number;
  height: number;
  depth: number;
}

export interface PassepartoutConfig {
  borderWidthCm: number; // default 5 cm museum mat border around inner photo
  matColor: MatColorHex;
  frameStyle: FrameStyle;
}

export interface Artwork {
  id: string;
  profileId: string;
  category: ArtworkCategory;
  title: string;
  year: number;
  dimensionsCm: DimensionsCm;
  mountingType: MountingType;
  passepartoutConfig?: PassepartoutConfig;
  medium: string;
  status: ArtworkStatus;
  priceEur?: number;
  hiresImage: string;
  webTextureImage: string;
  originalImage?: string;
  instagramUrl: string;
  description: string;
  roomIndex: 0 | 1 | 2;
  order: number;
  proceduralPreset?: string;
}

export interface Profile {
  id: string;
  name: string;
  subtitle: string;
  authorName: string;
  bio: string;
  instagramUrl: string;
  behanceUrl?: string;
  websiteUrl?: string;
  contactEmail: string;
  defaultMounting: MountingType;
  defaultCategory: ArtworkCategory;
  defaultDepthCm: number;
  avatarUrl?: string;
  exhibitionTitle: string;
  exhibitionCuratorNote: string;
  isPrivate?: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export const MAT_COLOR_OPTIONS: { value: MatColorHex; label: string; borderTint: string }[] = [
  { value: '#FAF9F6', label: 'Muzeálna biela', borderTint: '#E6E4DD' },
  { value: '#F2EFE9', label: 'Teplá slonovina', borderTint: '#DCD6CA' },
  { value: '#1C1C1E', label: 'Hlboká čierna', borderTint: '#3A3A3D' },
];

export const FRAME_STYLE_OPTIONS: {
  value: FrameStyle;
  label: string;
  cssColor: string;
  accentColor: string;
}[] = [
  { value: 'black-alu', label: 'Čierny hliníkový rám', cssColor: '#18181B', accentColor: '#27272A' },
  { value: 'oak', label: 'Prírodný dub', cssColor: '#A47E53', accentColor: '#8B653B' },
  { value: 'white-wood', label: 'Biely drevený rám', cssColor: '#F3F3F0', accentColor: '#DDDBD5' },
  { value: 'none', label: 'Bez rámu (iba pasparta)', cssColor: 'transparent', accentColor: '#E4E4E0' },
];

export const ROOM_DEFINITIONS: {
  index: 0 | 1 | 2;
  name: string;
  shortName: string;
  subtitle: string;
  dimensionsLabel: string;
}[] = [
  {
    index: 0,
    name: 'Sála 1 — Vstupná sála (Hlavná expozícia)',
    shortName: 'Sála 1',
    subtitle: 'Botanické fotokoláže & prírodné zrkadlenia',
    dimensionsLabel: '20,0 × 9,0 m • strop 4,2 m',
  },
  {
    index: 1,
    name: 'Sála 2 — Komorná sála (Kresby, maľba & štúdie)',
    shortName: 'Sála 2',
    subtitle: 'Kresby na papieri, akryl & kombinované techniky',
    dimensionsLabel: '16,0 × 8,0 m • strop 4,2 m',
  },
  {
    index: 2,
    name: 'Sála 3 — Svetelná galéria (Voda, svetlo & cykly)',
    shortName: 'Sála 3',
    subtitle: 'Svetelné kompozície & cykly so stropným svetlíkom',
    dimensionsLabel: '18,0 × 7,5 m • strop 4,2 m',
  },
];
