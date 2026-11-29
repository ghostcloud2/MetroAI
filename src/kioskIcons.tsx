import type { ReactNode } from 'react';

const icons: Record<string, ReactNode> = {
  train: <><rect x="5" y="3" width="14" height="15" rx="4" /><path d="M5 11h14M9 18l-2 3m8-3 2 3M9 14.5h.01m6 0h.01" /></>,
  bus: <><rect x="4" y="4" width="16" height="15" rx="3" /><path d="M4 11h16M7 19v2m10-2v2M8 15h.01m8 0h.01M2 8v4m20-4v4" /></>,
  pin: <><path d="M19 10c0 4.5-7 10-7 10s-7-5.5-7-10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.2" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a16 16 0 0 1 0 18 16 16 0 0 1 0-18Z" /></>,
  mic: <><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  keyboard: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 9h.01m3.3 0h.01m3.3 0h.01m3.3 0h.01M7 12.5h.01m3.3 0h.01m3.3 0h.01m3.3 0h.01M8 16h8" /></>,
  journey: <><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="5.5" r="2.5" /><path d="M8 18.5h7.5a3 3 0 1 0 0-6h-7a3.5 3.5 0 0 1 0-7H16" /></>,
  times: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5l3 2" /></>,
  tickets: <><path d="M4.5 6h15a1 1 0 0 1 1 1v2.5a2.5 2.5 0 0 0 0 5V17a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-2.5a2.5 2.5 0 0 0 0-5V7a1 1 0 0 1 1-1Z" /><path d="M15.5 9v.1m0 2.9v.1m0 2.9v.1" /></>,
  help: <><path d="M4 13v-1a8 8 0 0 1 16 0v1M4 13h2a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2v-1a2 2 0 0 1 1-2Zm16 0h-2a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2v-1a2 2 0 0 0-1-2ZM20 18a4 4 0 0 1-4 3h-3" /></>,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
  chevron: <path d="m7 10 5 5 5-5" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  privacy: <><path d="M12 21s7-3.7 7-9V6l-7-3-7 3v6c0 5.3 7 9 7 9Z" /><path d="m9.5 12 1.5 1.5 3.5-3.5" /></>,
  camera: <><rect x="3" y="6" width="12" height="12" rx="2" /><path d="m15 10 5-3v10l-5-3" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12m0 4h.01" /></>,
};

export function KioskIcon({ name, size = 24 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[name]}
    </svg>
  );
}
