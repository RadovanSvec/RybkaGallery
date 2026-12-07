import React from 'react';
import { Check } from 'lucide-react';

interface AdminToastProps {
  message: string | null;
}

export const AdminToast: React.FC<AdminToastProps> = ({ message }) => {
  if (!message) {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 bg-[#181818] text-white px-4 py-3 text-xs font-medium shadow-xl flex items-center gap-2 border border-zinc-700">
      <Check className="w-4 h-4 text-emerald-400" />
      <span>{message}</span>
    </div>
  );
};
