interface ClubCrestProps {
  tla: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: number;
  className?: string;
}

const PATTERN_BY_TLA: Record<string, 'stripes' | 'sash' | 'chevron' | 'halves' | 'solid'> = {
  ARS: 'solid',
  LIV: 'solid',
  MCI: 'sash',
  CHE: 'solid',
  AVL: 'halves',
  NEW: 'stripes',
  TOT: 'sash',
  MUN: 'chevron',
  BHA: 'stripes',
  NFO: 'solid',
  BOU: 'stripes',
  FUL: 'halves',
  BRE: 'stripes',
  CRY: 'stripes',
  WHU: 'chevron',
  EVE: 'solid',
  WOL: 'chevron',
  LEE: 'sash',
  BUR: 'halves',
  SUN: 'stripes',
};

/**
 * Original vector heraldic football club crest (non-copyrighted, crisp at all DPIs).
 */
export function ClubCrest({
  tla,
  primaryColor = '#10b981',
  secondaryColor = '#ffffff',
  size = 44,
  className = '',
}: ClubCrestProps) {
  const code = (tla || 'EPL').toUpperCase().slice(0, 3);
  const pattern = PATTERN_BY_TLA[code] ?? 'solid';
  const clipId = `shield-${code}-${size}-${primaryColor.replace('#', '')}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)] ${className}`}
      aria-label={code}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M32 4 L56 12 V30 C56 46 45 55 32 60 C19 55 8 46 8 30 V12 Z" />
        </clipPath>
        <linearGradient id={`${clipId}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="48%" stopColor="#ffffff" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id={`${clipId}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#94a3b8" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      {/* Base Shield */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="64" fill={primaryColor} />

        {pattern === 'stripes' && (
          <>
            <rect x="16" y="0" width="8" height="64" fill={secondaryColor} fillOpacity="0.88" />
            <rect x="32" y="0" width="8" height="64" fill={secondaryColor} fillOpacity="0.88" />
            <rect x="48" y="0" width="8" height="64" fill={secondaryColor} fillOpacity="0.88" />
          </>
        )}

        {pattern === 'halves' && (
          <rect x="32" y="0" width="32" height="64" fill={secondaryColor} fillOpacity="0.32" />
        )}

        {pattern === 'sash' && (
          <polygon points="0,48 48,0 64,0 64,14 14,64 0,64" fill={secondaryColor} fillOpacity="0.28" />
        )}

        {pattern === 'chevron' && (
          <polygon points="8,18 32,34 56,18 56,28 32,44 8,28" fill={secondaryColor} fillOpacity="0.34" />
        )}

        {/* Top Crown / Star Accent */}
        <polygon
          points="32,10 34,15 39,15 35,18 36.5,23 32,20 27.5,23 29,18 25,15 30,15"
          fill={secondaryColor}
          fillOpacity="0.9"
        />

        {/* Center Banner Strip */}
        <rect x="8" y="27" width="48" height="17" fill="#090f1a" fillOpacity="0.62" />
        <text
          x="32"
          y="39.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="13.5"
          fontWeight="800"
          letterSpacing="0.8"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {code}
        </text>

        {/* Glass Sheen Overlay */}
        <rect x="0" y="0" width="64" height="64" fill={`url(#${clipId}-sheen)`} />
      </g>

      {/* Outer Metallic Border */}
      <path
        d="M32 4 L56 12 V30 C56 46 45 55 32 60 C19 55 8 46 8 30 V12 Z"
        fill="none"
        stroke={`url(#${clipId}-rim)`}
        strokeWidth="2.4"
      />
    </svg>
  );
}
