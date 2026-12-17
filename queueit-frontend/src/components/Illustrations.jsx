// Small original SVG illustrations, on-brand with the ticket/departure-board
// motif used throughout the app. Kept as inline components (not external image
// files) so the app never depends on a network fetch or licensing to render.

export function TicketStackIllustration({ size = 220 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 220 220" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="110" cy="110" r="100" fill="rgba(192,244,113,0.10)" />
      <g transform="translate(38,58) rotate(-8)">
        <rect x="0" y="0" width="150" height="60" rx="10" fill="#0e7c86" opacity="0.9" />
        <circle cx="0" cy="30" r="7" fill="var(--bg,#f3f1eb)" />
        <circle cx="150" cy="30" r="7" fill="var(--bg,#f3f1eb)" />
      </g>
      <g transform="translate(30,80) rotate(-3)">
        <rect x="0" y="0" width="160" height="64" rx="10" fill="#072d27" />
        <circle cx="0" cy="32" r="7" fill="var(--bg,#f3f1eb)" />
        <circle cx="160" cy="32" r="7" fill="var(--bg,#f3f1eb)" />
        <line x1="18" y1="0" x2="18" y2="64" stroke="rgba(255,255,255,0.15)" strokeWidth="1.5" strokeDasharray="3 4" />
        <text x="42" y="38" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fontSize="20" fill="#c0f471">#042</text>
      </g>
      <g transform="translate(46,108) rotate(4)">
        <rect x="0" y="0" width="140" height="56" rx="10" fill="#fff" stroke="#e3e5ea" strokeWidth="1.5" />
        <circle cx="0" cy="28" r="6" fill="var(--bg,#f3f1eb)" />
        <circle cx="140" cy="28" r="6" fill="var(--bg,#f3f1eb)" />
      </g>
    </svg>
  );
}

export function EmptyQueueIllustration({ size = 140 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="70" cy="70" r="64" fill="rgba(14,124,134,0.08)" />
      <rect x="35" y="52" width="70" height="42" rx="8" fill="#fff" stroke="#e3e5ea" strokeWidth="1.5" />
      <circle cx="35" cy="73" r="5" fill="var(--bg,#f3f1eb)" />
      <circle cx="105" cy="73" r="5" fill="var(--bg,#f3f1eb)" />
      <line x1="55" y1="52" x2="55" y2="94" stroke="#e3e5ea" strokeWidth="1.5" strokeDasharray="3 4" />
      <path d="M68 68 L78 78 M78 68 L68 78" stroke="#9aa1ad" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M45 30 Q70 15 95 30" stroke="#c0f471" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function SuccessCheckIllustration({ size = 100 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="46" fill="rgba(14,124,134,0.12)" />
      <circle cx="50" cy="50" r="32" fill="#0e7c86" />
      <path d="M35 51 L45 61 L67 39" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"
        pathLength="1" strokeDasharray="1" strokeDashoffset="1">
        <animate attributeName="stroke-dashoffset" from="1" to="0" dur="0.5s" fill="freeze" begin="0.1s" />
      </path>
    </svg>
  );
}

export function LocationPinIllustration({ size = 100 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="46" fill="rgba(192,244,113,0.10)" />
      <path d="M50 20c-11 0-20 9-20 20 0 15 20 38 20 38s20-23 20-38c0-11-9-20-20-20z" fill="#072d27" />
      <circle cx="50" cy="40" r="8" fill="#c0f471" />
    </svg>
  );
}
