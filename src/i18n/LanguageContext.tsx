import React, { createContext, useContext, useEffect, useState } from 'react';
import { ArtworkStatus, FrameStyle, MatColorHex, Profile } from '../types/gallery';

export type Language = 'sk' | 'en';

const STORAGE_KEY = 'gallery_lang_v1';

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'sk',
  setLang: () => {},
  toggleLang: () => {},
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'sk') return saved;
    } catch {
      // ignore storage errors
    }
    return 'sk';
  });

  const setLang = (next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleLang = () => {
    setLang(lang === 'sk' ? 'en' : 'sk');
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage() {
  return useContext(LanguageContext);
}

export const LanguageSwitcher: React.FC<{
  compact?: boolean;
  className?: string;
}> = ({ compact = false, className = '' }) => {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center bg-[#F8F8F6] border border-[#E4E4E0] p-0.5 font-mono text-[11px] shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('sk')}
        className={`${compact ? 'px-1.5 py-1' : 'px-2 py-1'} transition ${
          lang === 'sk'
            ? 'bg-[#18181B] text-white font-semibold'
            : 'text-[#71717A] hover:text-[#18181B]'
        }`}
        title="Slovenčina"
      >
        SK
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`${compact ? 'px-1.5 py-1' : 'px-2 py-1'} transition ${
          lang === 'en'
            ? 'bg-[#18181B] text-white font-semibold'
            : 'text-[#71717A] hover:text-[#18181B]'
        }`}
        title="English"
      >
        EN
      </button>
    </div>
  );
};

const PROFILE_EN_TRANSLATIONS: Record<
  string,
  Pick<Profile, 'subtitle' | 'bio' | 'exhibitionTitle' | 'exhibitionCuratorNote'>
> = {
  'platenko-akryl': {
    subtitle: 'Abstract Acrylic Painting',
    bio: 'Visual artist working with acrylic on canvas, combining acrylic pouring techniques, subtle airbrush transitions, structural pastes, and precise geometry. A graduate in biophysics and molecular physics from FMFI UK in Bratislava, connecting scientific thought, quantum physics, cosmology, and the balance of opposites.',
    exhibitionTitle: 'Symmetry, Entropy & Color Charge',
    exhibitionCuratorNote:
      'An original collection of acrylic paintings on deep primed canvas by @platenko.akryl. Each work explores the visual dialogue between the hydrodynamics of poured acrylic and the geometry of force lines.',
  },
  majot: {
    subtitle: 'Original Photography & Drone Aerials (trusik.link)',
    bio: 'Original night, landscape, and aerial drone photography from Slovakia and around the world (trusik.link). Prints are mounted either in a deep museum passe-partout with an oak or aluminum frame, or as large-format canvas prints.',
    exhibitionTitle: 'Night Light, Landscape & Perspectives from Above',
    exhibitionCuratorNote:
      'A curated selection of photographs from the trusik.link portfolio presented in two collector finishes: archival pigment print in museum passe-partout and gallery canvas print.',
  },
};

export function getLocalizedProfile(profile: Profile, lang: Language): Profile {
  if (lang === 'sk') return profile;
  const en = PROFILE_EN_TRANSLATIONS[profile.id];
  if (!en) return profile;
  return { ...profile, ...en };
}

export function getLocalizedRoom(
  roomIndex: 0 | 1 | 2,
  lang: Language
): { name: string; shortName: string; subtitle: string; dimensionsLabel: string } {
  if (lang === 'sk') {
    const sk = {
      0: {
        name: 'Sála 1 — Vstupná sála (Hlavná expozícia)',
        shortName: 'Sála 1',
        subtitle: 'Hlavná expozícia & ústredné diela',
        dimensionsLabel: '10,0 × 8,0 m • strop 4,2 m',
      },
      1: {
        name: 'Sála 2 — Komorná sála (Menšie formáty & série)',
        shortName: 'Sála 2',
        subtitle: 'Komorné formáty, štúdie a ucelené série',
        dimensionsLabel: '7,0 × 7,0 m • strop 4,2 m',
      },
      2: {
        name: 'Sála 3 — Svetelná galéria (Veľké formáty)',
        shortName: 'Sála 3',
        subtitle: 'Veľkoformátové diela so stropným svetlíkom',
        dimensionsLabel: '9,0 × 6,5 m • strop 4,2 m',
      },
    };
    return sk[roomIndex];
  }
  const en = {
    0: {
      name: 'Hall 1 — Entrance Hall (Main Exhibition)',
      shortName: 'Hall 1',
      subtitle: 'Main exhibition & centerpiece works',
      dimensionsLabel: '10.0 × 8.0 m • ceiling 4.2 m',
    },
    1: {
      name: 'Hall 2 — Intimate Wing (Small Formats & Series)',
      shortName: 'Hall 2',
      subtitle: 'Intimate formats, studies & cohesive series',
      dimensionsLabel: '7.0 × 7.0 m • ceiling 4.2 m',
    },
    2: {
      name: 'Hall 3 — Skylight Gallery (Large Formats)',
      shortName: 'Hall 3',
      subtitle: 'Large-format works under overhead skylight',
      dimensionsLabel: '9.0 × 6.5 m • ceiling 4.2 m',
    },
  };
  return en[roomIndex];
}

export function getLocalizedStatus(status: ArtworkStatus, lang: Language): string {
  if (lang === 'sk') {
    return status === 'dostupne'
      ? 'Dostupné'
      : status === 'rezervovane'
        ? 'Rezervované'
        : 'Predané';
  }
  return status === 'dostupne'
    ? 'Available'
    : status === 'rezervovane'
      ? 'Reserved'
      : 'Sold';
}

export function getLocalizedMatLabel(value: MatColorHex, lang: Language): string {
  if (lang === 'sk') {
    if (value === '#FAF9F6') return 'Muzeálna biela';
    if (value === '#F2EFE9') return 'Teplá slonovina';
    return 'Hlboká čierna';
  }
  if (value === '#FAF9F6') return 'Museum White';
  if (value === '#F2EFE9') return 'Warm Ivory';
  return 'Deep Black';
}

export function getLocalizedFrameLabel(value: FrameStyle, lang: Language): string {
  if (lang === 'sk') {
    if (value === 'black-alu') return 'Čierny hliníkový rám';
    if (value === 'oak') return 'Prírodný dub';
    if (value === 'white-wood') return 'Biely drevený rám';
    return 'Bez rámu (iba pasparta)';
  }
  if (value === 'black-alu') return 'Black Aluminum Frame';
  if (value === 'oak') return 'Natural Oak';
  if (value === 'white-wood') return 'White Wood Frame';
  return 'Frameless (Mat Only)';
}
