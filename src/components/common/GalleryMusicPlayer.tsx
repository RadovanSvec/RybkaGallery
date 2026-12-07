import React, { useEffect, useState } from 'react';
import { Music, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export interface MusicTrack {
  filename: string;
  title: string;
  url: string;
}

const DEFAULT_TRACKS: MusicTrack[] = [
  {
    filename: 'Stillness_in_Concrete.mp3',
    title: 'Stillness in Concrete',
    url: '/music/Stillness_in_Concrete.mp3',
  },
  {
    filename: 'Between_the_Frames.mp3',
    title: 'Between the Frames',
    url: '/music/Between_the_Frames.mp3',
  },
  {
    filename: 'Between_the_Frames  #2.mp3',
    title: 'Between the Frames #2',
    url: `/music/${encodeURIComponent('Between_the_Frames  #2.mp3')}`,
  },
];

// Persistent singleton audio engine so view changes, Tour, Clean Mode (F), Detail or AR
// NEVER interrupt, pause, or restart the currently playing track.
interface MusicEngineState {
  tracks: MusicTrack[];
  currentIndex: number;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
}

const engineState: MusicEngineState = {
  tracks: DEFAULT_TRACKS,
  currentIndex: 0,
  isPlaying: false,
  isMuted: false,
  volume: 0.2,
};

let sharedAudio: HTMLAudioElement | null = null;
let activeTrackUrl = '';
let hasInteracted = false;
let userPaused = false;
let engineInitialized = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function getCurrentTrack(): MusicTrack {
  return engineState.tracks[engineState.currentIndex] || DEFAULT_TRACKS[0];
}

function playTrackAt(index: number) {
  if (!sharedAudio) return;
  const len = engineState.tracks.length;
  const nextIdx = ((index % len) + len) % len;
  engineState.currentIndex = nextIdx;
  const track = getCurrentTrack();

  if (activeTrackUrl !== track.url) {
    activeTrackUrl = track.url;
    sharedAudio.src = track.url;
  }
  sharedAudio.volume = Math.max(0, Math.min(1, engineState.volume));
  sharedAudio.muted = engineState.isMuted;

  if (!userPaused && (engineState.isPlaying || hasInteracted)) {
    sharedAudio
      .play()
      .then(() => {
        engineState.isPlaying = true;
        notifyListeners();
      })
      .catch(() => {});
  } else {
    notifyListeners();
  }
}

function initMusicEngine() {
  if (engineInitialized || typeof window === 'undefined') return;
  engineInitialized = true;

  sharedAudio = new Audio();
  sharedAudio.preload = 'auto';
  const initialTrack = getCurrentTrack();
  activeTrackUrl = initialTrack.url;
  sharedAudio.src = initialTrack.url;
  sharedAudio.volume = engineState.volume;
  sharedAudio.muted = engineState.isMuted;

  sharedAudio.addEventListener('ended', () => {
    userPaused = false;
    hasInteracted = true;
    playTrackAt(engineState.currentIndex + 1);
  });

  sharedAudio.addEventListener('play', () => {
    engineState.isPlaying = true;
    notifyListeners();
  });

  sharedAudio.addEventListener('pause', () => {
    // Only reflect pause when not switching tracks
    if (sharedAudio && !sharedAudio.ended) {
      engineState.isPlaying = false;
      notifyListeners();
    }
  });

  // Attempt initial autoplay; if blocked, unlock on first user gesture
  sharedAudio
    .play()
    .then(() => {
      hasInteracted = true;
      engineState.isPlaying = true;
      notifyListeners();
    })
    .catch(() => {
      const unlockOnGesture = () => {
        if (hasInteracted || !sharedAudio) return;
        hasInteracted = true;
        if (!userPaused && sharedAudio.paused) {
          sharedAudio
            .play()
            .then(() => {
              engineState.isPlaying = true;
              notifyListeners();
            })
            .catch(() => {});
        }
      };
      window.addEventListener('pointerdown', unlockOnGesture, { once: true });
      window.addEventListener('keydown', unlockOnGesture, { once: true });
    });

  // Discover all tracks in ./music without interrupting the active track
  fetch('/api/music')
    .then((r) => (r.ok ? r.json() : null))
    .then((list: MusicTrack[] | null) => {
      if (!Array.isArray(list) || list.length === 0) return;
      const playingFilename = getCurrentTrack().filename;
      engineState.tracks = list;
      const matchingIdx = list.findIndex((t) => t.filename === playingFilename);
      if (matchingIdx !== -1) {
        engineState.currentIndex = matchingIdx;
      }
      notifyListeners();
    })
    .catch(() => {});

  // Global keyboard shortcut 'M' for Mute / Unmute (works in all views, Tour & Clean Mode)
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'm' || e.key === 'M' || e.code === 'KeyM') {
      e.preventDefault();
      hasInteracted = true;
      if (sharedAudio && sharedAudio.paused) {
        userPaused = false;
        engineState.isMuted = false;
        sharedAudio.muted = false;
        sharedAudio
          .play()
          .then(() => {
            engineState.isPlaying = true;
            notifyListeners();
          })
          .catch(() => {});
      } else {
        engineState.isMuted = !engineState.isMuted;
        if (sharedAudio) sharedAudio.muted = engineState.isMuted;
        notifyListeners();
      }
    }
  });
}

export const GalleryMusicPlayer: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [, setTick] = useState(0);

  useEffect(() => {
    initMusicEngine();
    const onUpdate = () => setTick((t) => t + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  const currentTrack = getCurrentTrack();
  const { isPlaying, isMuted, volume } = engineState;

  const togglePlayPause = () => {
    initMusicEngine();
    if (!sharedAudio) return;
    hasInteracted = true;
    if (sharedAudio.paused) {
      userPaused = false;
      sharedAudio
        .play()
        .then(() => {
          engineState.isPlaying = true;
          notifyListeners();
        })
        .catch(() => {});
    } else {
      userPaused = true;
      sharedAudio.pause();
      engineState.isPlaying = false;
      notifyListeners();
    }
  };

  const handlePrevTrack = () => {
    initMusicEngine();
    hasInteracted = true;
    userPaused = false;
    playTrackAt(engineState.currentIndex - 1);
  };

  const handleNextTrack = () => {
    initMusicEngine();
    hasInteracted = true;
    userPaused = false;
    playTrackAt(engineState.currentIndex + 1);
  };

  const handleToggleMute = () => {
    initMusicEngine();
    engineState.isMuted = !engineState.isMuted;
    if (sharedAudio) sharedAudio.muted = engineState.isMuted;
    notifyListeners();
  };

  const handleVolumeChange = (v: number) => {
    initMusicEngine();
    engineState.volume = Math.max(0, Math.min(1, v));
    if (v > 0 && engineState.isMuted) {
      engineState.isMuted = false;
    }
    if (sharedAudio) {
      sharedAudio.volume = engineState.volume;
      sharedAudio.muted = engineState.isMuted;
    }
    notifyListeners();
  };

  return (
    <div
      className={`flex items-center gap-2.5 bg-white/95 backdrop-blur border border-[#E4E4E0] px-3 py-1.5 shadow-md text-xs text-[#18181B] select-none ${
        compact ? 'rounded-none' : ''
      }`}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handlePrevTrack}
          className="p-1 text-[#71717A] hover:text-[#18181B] transition"
          title={isEn ? 'Previous track' : 'Predchádzajúca skladba'}
        >
          <SkipBack className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={togglePlayPause}
          className="p-1.5 bg-[#18181B] text-white hover:bg-zinc-800 transition"
          title={
            isPlaying
              ? isEn
                ? 'Pause music'
                : 'Pozastaviť hudbu'
              : isEn
                ? 'Play music'
                : 'Prehrať hudbu'
          }
        >
          {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
        </button>

        <button
          type="button"
          onClick={handleNextTrack}
          className="p-1 text-[#71717A] hover:text-[#18181B] transition"
          title={isEn ? 'Next track' : 'Ďalšia skladba'}
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Track Name */}
      <div className="flex items-center gap-1.5 min-w-[120px] max-w-[180px] border-l border-[#E4E4E0] pl-2.5">
        <Music className="w-3 h-3 text-[#71717A] shrink-0" />
        <span className="font-mono text-[11px] truncate text-[#18181B]" title={currentTrack.title}>
          {currentTrack.title}
        </span>
      </div>

      {/* Mute [M] + Volume Slider */}
      <div className="flex items-center gap-2 border-l border-[#E4E4E0] pl-2.5">
        <button
          type="button"
          onClick={handleToggleMute}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 border text-[10px] font-mono transition ${
            isMuted
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-[#F8F8F6] text-[#18181B] border-[#E4E4E0] hover:border-[#18181B]'
          }`}
          title={isEn ? 'Mute / Unmute (Key M)' : 'Zapnúť / vypnúť zvuk (Klávesa M)'}
        >
          {isMuted || volume === 0 ? (
            <VolumeX className="w-3.5 h-3.5" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" />
          )}
          <span>[M]</span>
        </button>

        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={isMuted ? 0 : volume}
          onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
          className="w-16 sm:w-20 accent-[#18181B] cursor-pointer"
          title={`${isEn ? 'Volume' : 'Hlasitosť'}: ${Math.round((isMuted ? 0 : volume) * 100)} %`}
        />
        <span className="font-mono text-[10px] text-[#71717A] w-8 text-right">
          {Math.round((isMuted ? 0 : volume) * 100)}%
        </span>
      </div>
    </div>
  );
};
