interface PlayerKitAvatarProps {
  name: string;
  shirtNumber?: number | null;
  primaryPos?: string;
  primaryColor?: string;
  secondaryColor?: string;
  ovr?: number; // 1..99 display rating (e.g. CA/2)
  size?: 'sm' | 'md' | 'lg';
}

export function caToOvr(ca: number): number {
  return Math.max(55, Math.min(96, Math.round(45 + ca * 0.27)));
}

function tierRing(ovr: number): string {
  if (ovr >= 85) return 'from-amber-300 via-yellow-500 to-amber-600';
  if (ovr >= 78) return 'from-emerald-300 via-emerald-500 to-teal-700';
  if (ovr >= 72) return 'from-sky-300 via-blue-500 to-indigo-700';
  return 'from-slate-300 via-slate-500 to-slate-700';
}

/**
 * FC26/27-inspired stylized player kit & portrait badge.
 */
export function PlayerKitAvatar({
  name,
  shirtNumber,
  primaryPos,
  primaryColor = '#10b981',
  secondaryColor = '#ffffff',
  ovr = 76,
  size = 'md',
}: PlayerKitAvatarProps) {
  const dim = size === 'sm' ? 'h-10 w-10' : size === 'lg' ? 'h-20 w-20' : 'h-12 w-12';

  return (
    <div className={`relative shrink-0 rounded-2xl bg-gradient-to-br p-[2px] shadow-lg ${tierRing(ovr)} ${dim}`}>
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[14px] bg-[#0b1220]">
        <svg viewBox="0 0 64 64" className="h-full w-full" aria-label={name}>
          <defs>
            <radialGradient id={`bg-${shirtNumber ?? 0}-${primaryColor.replace('#', '')}`} cx="50%" cy="28%" r="70%">
              <stop offset="0%" stopColor={primaryColor} stopOpacity="0.45" />
              <stop offset="100%" stopColor="#070c16" stopOpacity="0.95" />
            </radialGradient>
          </defs>
          <rect width="64" height="64" fill={`url(#bg-${shirtNumber ?? 0}-${primaryColor.replace('#', '')})`} />

          {/* Stylized Player Head Silhouette */}
          <circle cx="32" cy="21" r="10" fill="#cbd5e1" fillOpacity="0.9" />
          {/* Jersey Torso + Collar + Sleeves */}
          <path
            d="M14 64 L18 39 L24 34 H40 L46 39 L50 64 Z"
            fill={primaryColor}
            stroke={secondaryColor}
            strokeOpacity="0.5"
            strokeWidth="1.2"
          />
          <path d="M26 34 Q32 41 38 34" fill="none" stroke={secondaryColor} strokeWidth="2.2" />

          {/* Shirt Number on Jersey */}
          <text
            x="32"
            y="55"
            textAnchor="middle"
            fill={secondaryColor}
            fontSize="13"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {shirtNumber ?? ''}
          </text>
        </svg>

        {primaryPos && size !== 'sm' && (
          <span className="absolute top-1 left-1 rounded bg-slate-950/85 px-1 py-0.2 font-mono text-[9px] font-bold text-emerald-400">
            {primaryPos}
          </span>
        )}
      </div>
    </div>
  );
}
