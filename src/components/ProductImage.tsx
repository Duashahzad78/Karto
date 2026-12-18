import { useState } from 'react';

interface ProductImageProps {
  src?: string;
  alt: string;
  category?: string;
  title?: string;
  className?: string;
  aspectClass?: string;
}

export function ProductImage({
  src,
  alt,
  category,
  title,
  className = '',
  aspectClass = 'aspect-[4/3]',
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#F1EFEA] ${aspectClass} ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-settle group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Bespoke studio architectural vector visual for custom/fallback product slots
  return (
    <div
      className={`relative overflow-hidden bg-[#EFECE5] flex flex-col items-center justify-center p-6 select-none ${aspectClass} ${className}`}
      role="img"
      aria-label={alt}
    >
      <svg
        viewBox="0 0 220 165"
        className="w-4/5 max-w-[200px] h-auto"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Minimalist travertine plinth shadow */}
        <ellipse cx="110" cy="142" rx="54" ry="8" fill="#DCD8CE" />
        {/* Brushed stainless insulated flask silhouette */}
        <rect x="82" y="34" width="56" height="104" rx="14" fill="#2A2B2E" />
        <rect x="86" y="38" width="14" height="96" rx="7" fill="#3D3F44" opacity="0.55" />
        {/* Brushed steel collar */}
        <rect x="86" y="25" width="48" height="12" rx="4" fill="#C9C5BC" />
        {/* Matte cap */}
        <rect x="91" y="14" width="38" height="13" rx="5" fill="#18181A" />
        {/* Subtle calibration band */}
        <line x1="82" y1="112" x2="138" y2="112" stroke="#52525B" strokeWidth="1.2" />
        <text
          x="110"
          y="128"
          textAnchor="middle"
          fill="#A1A1AA"
          fontSize="7"
          fontFamily="JetBrains Mono, monospace"
          letterSpacing="1.4"
        >
          500 ML
        </text>
      </svg>
      <div className="mt-2 text-center">
        <p className="text-[11px] font-medium text-[#6B6A66] tracking-wide">
          {category || 'Studio Edition'}
        </p>
        {title && (
          <p className="text-xs text-[#3F3E3B] font-medium line-clamp-1 max-w-[180px]">{title}</p>
        )}
      </div>
    </div>
  );
}
