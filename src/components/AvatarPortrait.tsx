import { useEffect, useState } from 'react';
import { Globe2 } from 'lucide-react';

interface AvatarPortraitProps {
  src?: string;
  alt: string;
  initials: string;
  fallbackGradient: string;
  className?: string;
  imgClassName?: string;
  showMonogramSize?: 'sm' | 'md' | 'lg';
  blurred?: boolean;
}

export function AvatarPortrait({
  src,
  alt,
  initials,
  fallbackGradient,
  className = '',
  imgClassName = '',
  showMonogramSize = 'md',
  blurred = false,
}: AvatarPortraitProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const hasValidImage = Boolean(src && src.trim() && !failed);

  const monogramClasses =
    showMonogramSize === 'sm'
      ? 'text-xs font-semibold tracking-wide'
      : showMonogramSize === 'lg'
        ? 'text-5xl font-display font-bold tracking-tight'
        : 'text-xl font-display font-semibold tracking-tight';

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: fallbackGradient }}
    >
      {hasValidImage ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover object-top select-none transition-transform duration-300 ${
            blurred ? 'blur-xl scale-110' : ''
          } ${imgClassName}`}
        />
      ) : (
        <div
          className={`w-full h-full flex flex-col items-center justify-center text-white/85 select-none relative ${
            blurred ? 'blur-lg scale-110' : ''
          }`}
          aria-label={alt}
        >
          <div
            className="absolute inset-0 opacity-30"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.22), transparent 55%)',
            }}
          />
          {showMonogramSize === 'lg' && (
            <Globe2 className="w-8 h-8 text-white/35 mb-3" aria-hidden="true" />
          )}
          <span className={`relative z-10 ${monogramClasses}`}>{initials}</span>
        </div>
      )}
    </div>
  );
}
