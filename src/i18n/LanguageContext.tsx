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
  'silvia-svecova': {
    subtitle: 'Photo Collage, Drawing & Experimental Works',
    bio: 'Slovak visual artist, illustrator, and graphic designer originally from Prešov, creating in her studio in Častá. Her practice bridges original photography, symmetrical botanical and landscape photo collages, linear drawing on paper, acrylic painting, and mixed-media studies exploring the rhythm of nature, light, and inner balance.',
    exhibitionTitle: 'Reflections of Nature, Light & Rhythm',
    exhibitionCuratorNote:
      'A retrospective virtual exhibition of works by Silvia Švecová (2019–2024). The collection brings together symmetrical photo-collage series, intimate drawings on paper, acrylic paintings on canvas, and experimental visual studies inspired by Slovak rivers, forests, and salt streams.',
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
        subtitle: 'Botanické fotokoláže & prírodné zrkadlenia',
        dimensionsLabel: '20,0 × 9,0 m • strop 4,2 m',
      },
      1: {
        name: 'Sála 2 — Komorná sála (Kresby, maľba & štúdie)',
        shortName: 'Sála 2',
        subtitle: 'Kresby na papieri, akryl & kombinované techniky',
        dimensionsLabel: '16,0 × 8,0 m • strop 4,2 m',
      },
      2: {
        name: 'Sála 3 — Svetelná galéria (Voda, svetlo & cykly)',
        shortName: 'Sála 3',
        subtitle: 'Svetelné kompozície & cykly so stropným svetlíkom',
        dimensionsLabel: '18,0 × 7,5 m • strop 4,2 m',
      },
    };
    return sk[roomIndex];
  }
  const en = {
    0: {
      name: 'Hall 1 — Entrance Hall (Main Exhibition)',
      shortName: 'Hall 1',
      subtitle: 'Botanical photo collages & natural reflections',
      dimensionsLabel: '20.0 × 9.0 m • ceiling 4.2 m',
    },
    1: {
      name: 'Hall 2 — Intimate Wing (Drawings, Painting & Studies)',
      shortName: 'Hall 2',
      subtitle: 'Drawings on paper, acrylic & mixed media',
      dimensionsLabel: '16.0 × 8.0 m • ceiling 4.2 m',
    },
    2: {
      name: 'Hall 3 — Skylight Gallery (Water, Light & Series)',
      shortName: 'Hall 3',
      subtitle: 'Luminous series under overhead skylight',
      dimensionsLabel: '18.0 × 7.5 m • ceiling 4.2 m',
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
