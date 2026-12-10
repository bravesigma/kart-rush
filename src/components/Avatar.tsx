import type { Racer } from '../game/characters.dll';

/**
 * Hand-drawn SVG portraits. Each driver gets a helmet silhouette plus one
 * recognisable extra (ears, antenna, mohawk, leaf, goggles, horns...).
 */
export function Avatar({ r, size = 64, ring = true }: { r: Racer; size?: number; ring?: boolean }) {
  const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
  const body = hex(r.color);
  const trim = hex(r.accent);
  const helm = hex(r.helmet);
  const id = `av-${r.id}`;

  const extra = (() => {
    switch (r.id) {
      case 'mochi':
        return (
          <>
            <circle cx="30" cy="26" r="9" fill={helm} stroke="#1b1024" strokeWidth="3" />
            <circle cx="70" cy="26" r="9" fill={helm} stroke="#1b1024" strokeWidth="3" />
            <circle cx="30" cy="26" r="4" fill="#ffd7e6" />
            <circle cx="70" cy="26" r="4" fill="#ffd7e6" />
          </>
        );
      case 'sprout':
        return (
          <>
            <path d="M50 14 C 46 4, 36 2, 34 10 C 33 16, 42 18, 50 14 Z" fill="#7dff6a" stroke="#1b1024" strokeWidth="2.5" />
            <path d="M50 14 C 54 5, 63 3, 65 11 C 66 17, 57 19, 50 14 Z" fill="#43a047" stroke="#1b1024" strokeWidth="2.5" />
          </>
        );
      case 'vex':
        return (
          <>
            <rect x="46" y="6" width="8" height="16" rx="3" fill="#cfd6e0" stroke="#1b1024" strokeWidth="2.5" />
            <circle cx="50" cy="6" r="5" fill="#ff3b30" stroke="#1b1024" strokeWidth="2.5" />
          </>
        );
      case 'brisk':
        return (
          <>
            <path d="M28 30 Q 50 -2 72 30" fill="none" stroke="#f2f2f2" strokeWidth="7" strokeLinecap="round" />
            <path d="M28 30 Q 50 -2 72 30" fill="none" stroke="#b9b9c6" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'atlas':
        return (
          <>
            <rect x="18" y="34" width="64" height="9" rx="4" fill="#1f2937" stroke="#1b1024" strokeWidth="2.5" />
            <rect x="42" y="14" width="16" height="12" rx="4" fill="#1f2937" stroke="#1b1024" strokeWidth="2.5" />
          </>
        );
      case 'pepper':
        return (
          <>
            <path d="M50 8 C 56 0, 66 4, 62 12 C 70 8, 74 18, 66 20 C 72 26, 62 32, 56 24 C 54 30, 46 30, 46 22 C 40 28, 32 22, 38 16 C 30 14, 34 4, 44 10 Z" fill="#ff5a1f" stroke="#1b1024" strokeWidth="2.5" />
          </>
        );
      case 'frost':
        return (
          <>
            {[-22, 0, 22].map((d) => (
              <path key={d} d={`M${50 + d} 16 L${50 + d} 2 M${50 + d - 6} 9 L${50 + d + 6} 9 M${50 + d - 5} 14 L${50 + d + 5} 14`} stroke="#e8fbff" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            ))}
          </>
        );
      case 'luna':
        return (
          <>
            <path d="M20 30 Q 50 -6 80 30" fill="none" stroke="#cfd6e0" strokeWidth="5" />
            <path d="M78 26 a 8 8 0 1 0 0.1 0" fill="none" stroke="#facc15" strokeWidth="3" />
          </>
        );
      case 'dash':
        return (
          <>
            <path d="M26 24 Q 50 -8 74 24" fill="none" stroke="#1b1024" strokeWidth="5" strokeLinecap="round" />
            <path d="M30 20 L 70 20" stroke="#fff176" strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case 'pip':
        return (
          <>
            <rect x="44" y="4" width="12" height="14" rx="3" fill="#e53935" stroke="#1b1024" strokeWidth="2.5" />
            <rect x="30" y="12" width="40" height="5" rx="2" fill="#1b1024" />
          </>
        );
      case 'zed':
        return (
          <>
            <path d="M18 34 L 30 14 L 38 30 Z" fill="#d9d9e6" stroke="#1b1024" strokeWidth="2.5" />
            <path d="M82 34 L 70 14 L 62 30 Z" fill="#d9d9e6" stroke="#1b1024" strokeWidth="2.5" />
          </>
        );
      case 'juno':
        return <path d="M50 8 C 62 6, 70 14, 66 24 L 58 16 Z" fill={trim} stroke="#1b1024" strokeWidth="2.5" />;
      case 'bolt':
        return <path d="M52 4 L 42 18 L 50 18 L 44 30 L 60 14 L 51 14 L 58 4 Z" fill="#ffd23f" stroke="#1b1024" strokeWidth="2" />;
      case 'rex':
        return (
          <>
            <rect x="20" y="24" width="60" height="7" rx="3" fill={trim} stroke="#1b1024" strokeWidth="2.5" />
            <rect x="44" y="6" width="12" height="14" rx="3" fill="#ffd23f" stroke="#1b1024" strokeWidth="2.5" />
          </>
        );
      default:
        return null;
    }
  })();

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0" aria-hidden>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={body} />
          <stop offset="1" stopColor="#0b0d16" />
        </linearGradient>
        <linearGradient id={`${id}-h`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.05" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.25" />
        </linearGradient>
        <clipPath id={`${id}-c`}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="46" fill={`url(#${id}-g)`} />
      <g clipPath={`url(#${id}-c)`}>
        {/* shoulders */}
        <path d="M6 100 C 14 74, 34 68, 50 68 C 66 68, 86 74, 94 100 Z" fill={hex(r.suit)} />
        <path d="M40 70 L 50 88 L 60 70 Z" fill={trim} opacity="0.9" />
        {/* helmet */}
        <path d="M50 14 C 71 14, 84 30, 84 48 C 84 62, 76 72, 66 76 L 34 76 C 24 72, 16 62, 16 48 C 16 30, 29 14, 50 14 Z" fill={helm} stroke="#12121a" strokeWidth="3.5" />
        <path d="M50 14 C 71 14, 84 30, 84 48 C 84 62, 76 72, 66 76 L 34 76 C 24 72, 16 62, 16 48 C 16 30, 29 14, 50 14 Z" fill={`url(#${id}-h)`} />
        {/* visor */}
        <path d="M24 46 C 34 38, 66 38, 76 46 C 76 62, 66 70, 50 70 C 34 70, 24 62, 24 46 Z" fill="#0b1220" stroke="#12121a" strokeWidth="3" />
        <path d="M28 48 C 40 42, 58 42, 70 47 C 62 45, 40 45, 28 52 Z" fill="#8fd8ff" opacity="0.75" />
        <rect x="30" y="52" width="14" height="5" rx="2.5" fill="#ffffff" opacity="0.35" />
        {/* chin bar */}
        <path d="M32 74 L 68 74 L 64 84 L 36 84 Z" fill={trim} stroke="#12121a" strokeWidth="3" />
        {/* stripe */}
        <path d="M46 14 L 46 40 M54 14 L 54 40" stroke={trim} strokeWidth="5" opacity="0.9" />
      </g>
      {extra}
      {ring && <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="3" />}
    </svg>
  );
}
