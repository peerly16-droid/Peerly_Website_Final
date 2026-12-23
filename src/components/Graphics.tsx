import React from 'react';

export const CampusHeroGraphic: React.FC = () => (
  <svg
    viewBox="0 0 360 240"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-full max-w-[340px] h-auto select-none"
    aria-hidden="true"
  >
    {/* Background arch & sun */}
    <rect x="20" y="24" width="320" height="196" rx="24" fill="var(--bg-subtle)" stroke="var(--border-hairline)" strokeWidth="1.5" />
    <circle cx="288" cy="68" r="24" fill="#F59E0B" fillOpacity="0.22" />
    <circle cx="288" cy="68" r="14" fill="#F59E0B" />

    {/* Campus building silhouette */}
    <path d="M56 184V104L110 78L164 104V184H56Z" fill="var(--bg-card)" stroke="var(--border-hairline)" strokeWidth="1.5" />
    <rect x="76" y="116" width="18" height="22" rx="4" fill="#D95D39" fillOpacity="0.2" stroke="#D95D39" strokeWidth="1.2" />
    <rect x="104" y="116" width="18" height="22" rx="4" fill="#10B981" fillOpacity="0.2" stroke="#10B981" strokeWidth="1.2" />
    <rect x="132" y="116" width="18" height="22" rx="4" fill="#6366F1" fillOpacity="0.2" stroke="#6366F1" strokeWidth="1.2" />
    <rect x="98" y="152" width="24" height="32" rx="4" fill="var(--bg-subtle)" stroke="var(--border-hairline)" strokeWidth="1.2" />

    {/* Floating connection cards */}
    <g transform="translate(184, 52)">
      <rect width="128" height="44" rx="12" fill="var(--bg-card)" stroke="var(--border-hairline)" strokeWidth="1.5" />
      <circle cx="22" cy="22" r="10" fill="#D95D39" fillOpacity="0.18" />
      <circle cx="22" cy="22" r="4.5" fill="#D95D39" />
      <rect x="40" y="14" width="68" height="6" rx="3" fill="var(--text-main)" fillOpacity="0.85" />
      <rect x="40" y="25" width="44" height="5" rx="2.5" fill="var(--text-muted)" fillOpacity="0.5" />
    </g>

    <g transform="translate(198, 108)">
      <rect width="124" height="44" rx="12" fill="var(--bg-card)" stroke="var(--border-hairline)" strokeWidth="1.5" />
      <circle cx="22" cy="22" r="10" fill="#10B981" fillOpacity="0.18" />
      <rect x="18" y="18" width="8" height="8" rx="2" fill="#10B981" />
      <rect x="40" y="14" width="62" height="6" rx="3" fill="var(--text-main)" fillOpacity="0.85" />
      <rect x="40" y="25" width="50" height="5" rx="2.5" fill="var(--text-muted)" fillOpacity="0.5" />
    </g>

    <g transform="translate(174, 164)">
      <rect width="140" height="44" rx="12" fill="var(--bg-card)" stroke="var(--border-hairline)" strokeWidth="1.5" />
      <circle cx="22" cy="22" r="10" fill="#F59E0B" fillOpacity="0.2" />
      <path d="M22 16L24 20.5H28L24.8 23.2L26 27.5L22 25L18 27.5L19.2 23.2L16 20.5H20L22 16Z" fill="#F59E0B" />
      <rect x="40" y="14" width="76" height="6" rx="3" fill="var(--text-main)" fillOpacity="0.85" />
      <rect x="40" y="25" width="56" height="5" rx="2.5" fill="var(--text-muted)" fillOpacity="0.5" />
    </g>

    {/* Connecting dashed paths */}
    <path d="M164 126C174 126 174 74 184 74" stroke="#D95D39" strokeWidth="1.5" strokeDasharray="4 4" />
    <path d="M164 134C178 134 184 130 198 130" stroke="#10B981" strokeWidth="1.5" strokeDasharray="4 4" />
    <path d="M164 144C170 144 168 186 174 186" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="4 4" />
  </svg>
);

export const ModuleGraphic: React.FC<{
  kind: 'findit' | 'marketplace' | 'sphere' | 'notices';
}> = ({ kind }) => {
  if (kind === 'findit') {
    return (
      <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0" fill="none">
        <rect x="6" y="6" width="52" height="52" rx="14" fill="#D95D39" fillOpacity="0.12" />
        <circle cx="29" cy="29" r="11" stroke="#D95D39" strokeWidth="2.5" />
        <path d="M37 37L46 46" stroke="#D95D39" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="29" cy="29" r="4" fill="#D95D39" fillOpacity="0.4" />
      </svg>
    );
  }
  if (kind === 'marketplace') {
    return (
      <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0" fill="none">
        <rect x="6" y="6" width="52" height="52" rx="14" fill="#4F46E5" fillOpacity="0.12" />
        <path d="M20 26H44L41 45H23L20 26Z" stroke="#4F46E5" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M26 26V22C26 18.7 28.7 16 32 16C35.3 16 38 18.7 38 22V26" stroke="#4F46E5" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="32" cy="35" r="3" fill="#4F46E5" />
      </svg>
    );
  }
  if (kind === 'sphere') {
    return (
      <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0" fill="none">
        <rect x="6" y="6" width="52" height="52" rx="14" fill="#059669" fillOpacity="0.12" />
        <circle cx="25" cy="26" r="5" stroke="#059669" strokeWidth="2.2" />
        <circle cx="39" cy="26" r="5" stroke="#059669" strokeWidth="2.2" />
        <path d="M16 44C16 39 20 36 25 36C30 36 34 39 34 44" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M35 36C39.5 36 44 39 44 44" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0" fill="none">
      <rect x="6" y="6" width="52" height="52" rx="14" fill="#D97706" fillOpacity="0.14" />
      <rect x="20" y="16" width="24" height="32" rx="4" stroke="#D97706" strokeWidth="2.2" />
      <path d="M26 24H38M26 31H38M26 38H33" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="44" cy="18" r="5" fill="#D95D39" />
    </svg>
  );
};
