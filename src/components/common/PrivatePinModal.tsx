import React, { useEffect, useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

const PRIVATE_PIN_HASH = 3742697737;

function hashPin(pin: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < pin.length; i++) {
    h ^= pin.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

interface PrivatePinModalProps {
  isOpen: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export const PrivatePinModal: React.FC<PrivatePinModalProps> = ({
  isOpen,
  onSuccess,
  onClose,
}) => {
  const { lang } = useLanguage();
  const isEn = lang === 'en';
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPin('');
    setError(false);
    const t = setTimeout(() => inputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const verifyPin = (candidate: string) => {
    if (hashPin(candidate) === PRIVATE_PIN_HASH) {
      setError(false);
      setPin('');
      onSuccess();
    } else {
      setError(true);
      setPin('');
      inputRef.current?.focus();
    }
  };

  const handleChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 4);
    setPin(digitsOnly);
    if (error) setError(false);
    if (digitsOnly.length === 4) {
      verifyPin(digitsOnly);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4) {
      setError(true);
      inputRef.current?.focus();
      return;
    }
    verifyPin(pin);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="private-pin-modal-title"
    >
      <div
        className="bg-white border border-[#18181B] shadow-2xl w-full max-w-sm p-6 space-y-5 text-[#18181B]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[#18181B] text-white flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="private-pin-modal-title"
                className="font-serif text-lg font-medium leading-tight"
              >
                {isEn ? 'Private Galleries' : 'Privátne galérie'}
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                {isEn
                  ? 'Enter PIN to unlock private exhibitions'
                  : 'Zadajte PIN pre vstup do privátnych galérií'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#71717A] hover:text-[#18181B] transition"
            aria-label={isEn ? 'Close' : 'Zavrieť'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              maxLength={4}
              value={pin}
              onChange={(e) => handleChange(e.target.value)}
              placeholder="••••"
              aria-label="PIN"
              className={`w-full text-center font-mono text-2xl tracking-[0.55em] py-3 px-4 border bg-[#F8F8F6] focus:outline-none transition ${
                error
                  ? 'border-red-600 bg-red-50/40'
                  : 'border-[#E4E4E0] focus:border-[#18181B]'
              }`}
            />
            {error && (
              <p className="text-xs text-red-600 font-medium mt-2 text-center">
                {isEn ? 'Incorrect PIN. Please try again.' : 'Nesprávny PIN. Skúste znova.'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 bg-white border border-[#E4E4E0] hover:border-[#18181B] text-xs font-medium uppercase tracking-wider text-[#71717A] hover:text-[#18181B] transition"
            >
              {isEn ? 'Cancel' : 'Zrušiť'}
            </button>
            <button
              type="submit"
              className="py-2.5 px-4 bg-[#18181B] text-white text-xs font-medium uppercase tracking-wider hover:bg-zinc-800 transition"
            >
              {isEn ? 'Unlock' : 'Odomknúť'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
