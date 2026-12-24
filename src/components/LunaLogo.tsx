import { useState } from 'react';
import { Search } from 'lucide-react';

interface LunaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LunaLogoProps['size']>, string> = {
  sm: 'w-8 h-8 rounded-lg p-0.5',
  md: 'w-11 h-11 rounded-xl p-1',
  lg: 'w-16 h-16 rounded-2xl p-1.5',
};

export function LunaLogo({ size = 'sm', className = '' }: LunaLogoProps) {
  const [failed, setFailed] = useState(false);
  const logoSrc = `${import.meta.env.BASE_URL}luna-lab-logo.png`;

  return (
    <div
      className={`bg-white border border-slate-200/90 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden ${SIZE_CLASSES[size]} ${className}`}
    >
      {failed ? (
        <Search className="w-1/2 h-1/2 text-slate-800" aria-hidden="true" />
      ) : (
        <img
          src={logoSrc}
          alt="Luna Lab Media"
          className="w-full h-full object-contain"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
