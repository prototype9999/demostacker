// Stroke icon set for the Content Hub feature — the mock's inline SVGs as
// small components so the JSX stays readable. All inherit currentColor.

import type { ReactNode } from 'react'

function S({ size = 16, sw = 1.8, children }: { size?: number; sw?: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

export const HubIcons = {
  plus: (size = 15) => <S size={size} sw={2.2}><path d="M12 5v14M5 12h14" /></S>,
  search: (size = 16) => <S size={size}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /></S>,
  filter: (size = 17) => <S size={size}><path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" /></S>,
  sort: (size = 17) => <S size={size}><path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" /></S>,
  list: (size = 16) => <S size={size} sw={1.9}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></S>,
  listOrdered: (size = 16) => <S size={size} sw={1.9}><path d="M10 6h11M10 12h11M10 18h11" /><path d="M4 5.5 5.5 4.5V10M4 10h3" /><path d="M4 14.5c0-.8.7-1.4 1.5-1.4s1.5.6 1.5 1.4c0 1.5-3 2.2-3 4h3" /></S>,
  grid: (size = 16) => <S size={size} sw={1.9}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></S>,
  stack: (size = 22) => <S size={size}><rect x="4" y="4" width="16" height="5" rx="1.5" /><rect x="4" y="11" width="16" height="4" rx="1.5" /><rect x="4" y="17" width="16" height="3" rx="1.5" /></S>,
  views: (size = 14) => <S size={size} sw={1.9}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></S>,
  items: (size = 14) => <S size={size} sw={1.9}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18" /></S>,
  link: (size = 14) => <S size={size} sw={1.9}><path d="M9 15 15 9M10.5 6.5 12 5a4 4 0 0 1 6 6l-1.5 1.5M13.5 17.5 12 19a4 4 0 0 1-6-6l1.5-1.5" /></S>,
  link2: (size = 15) => <S size={size}><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5" /></S>,
  share: (size = 16) => <S size={size}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></S>,
  eye: (size = 16) => <S size={size}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></S>,
  kebab: (size = 15) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg>
  ),
  booth: (size = 11) => <S size={size} sw={2}><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></S>,
  monitor: (size = 16) => <S size={size}><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></S>,
  phone: (size = 16) => <S size={size}><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></S>,
  back: (size = 17) => <S size={size} sw={2}><path d="M19 12H5M11 6l-6 6 6 6" /></S>,
  close: (size = 16) => <S size={size} sw={2.2}><path d="M6 6l12 12M18 6 6 18" /></S>,
  trash: (size = 14) => <S size={size} sw={2}><path d="M4 7h16M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M10 11v6M14 11v6" /></S>,
  check: (size = 15, sw = 2.6) => <S size={size} sw={sw}><path d="M20 6 9 17l-5-5" /></S>,
  checkCircle: (size = 15) => <S size={size} sw={2}><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 5-5" /></S>,
  chevronRight: (size = 16) => <S size={size} sw={2}><path d="m9 6 6 6-6 6" /></S>,
  chevronLeft: (size = 16) => <S size={size} sw={2}><path d="m15 18-6-6 6-6" /></S>,
  chevronDown: (size = 13) => <S size={size} sw={2.2}><path d="m6 9 6 6 6-6" /></S>,
  chevronUp: (size = 13) => <S size={size} sw={2.2}><path d="m6 15 6-6 6 6" /></S>,
  arrowRight: (size = 15) => <S size={size} sw={2.2}><path d="M5 12h14M13 6l6 6-6 6" /></S>,
  play: (size = 16) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z" /></svg>
  ),
  video: (size = 12, sw = 2) => <S size={size} sw={sw}><rect x="2" y="5" width="15" height="14" rx="2" /><path d="m17 9 5-3v12l-5-3" /></S>,
  drag: (size = 13) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5" /><circle cx="9" cy="12" r="1.5" /><circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="6" r="1.5" /><circle cx="15" cy="12" r="1.5" /><circle cx="15" cy="18" r="1.5" /></svg>
  ),
  undo: (size = 15) => <S size={size} sw={2}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></S>,
  redo: (size = 15) => <S size={size} sw={2}><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></S>,
  demo: (size = 15, sw = 1.9) => <S size={size} sw={sw}><path d="m4 4 7.5 16 2-6.5L20 11.5 4 4Z" /></S>,
  shield: (size = 15) => <S size={size} sw={1.9}><path d="M12 2 4.5 5v6c0 4.8 3.2 8 7.5 9.5 4.3-1.5 7.5-4.7 7.5-9.5V5L12 2Z" /><path d="m9 11.5 2 2 4-4.5" /></S>,
  folder: (size = 16) => <S size={size} sw={1.9}><path d="M3 7.5V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-8.2L9.5 4.6A1.5 1.5 0 0 0 8.3 4H5a2 2 0 0 0-2 2v1.5Z" /></S>,
  library: (size = 15) => <S size={size} sw={1.9}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15Z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></S>,
  globe: (size = 15) => <S size={size} sw={1.9}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></S>,
  upload: (size = 20) => <S size={size} sw={1.9}><path d="M12 16V4m0 0-4 4m4-4 4 4" /><path d="M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3" /></S>,
  mail: (size = 15) => <S size={size}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></S>,
  calendar: (size = 15) => <S size={size} sw={1.9}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 11h18" /></S>,
  chat: (size = 15) => <S size={size} sw={1.9}><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 9 9 0 0 1-3.6-.7L3 20.5l1.4-5.2a8 8 0 0 1-.9-3.8A8.4 8.4 0 0 1 12 3.2a8.4 8.4 0 0 1 9 8.3Z" /></S>,
  layers: (size = 14, sw = 1.9) => <S size={size} sw={sw}><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /></S>,
  slides: (size = 16) => <S size={size}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></S>,
  usb: (size = 15) => <S size={size} sw={1.9}><path d="M12 2v13" /><circle cx="12" cy="19" r="2.6" /><path d="m12 5 3 3M12 8 8.5 11.5" /><circle cx="16" cy="7" r="1.4" /><rect x="6.6" y="10" width="3.4" height="3.4" rx="0.6" /></S>,
  image: (size = 16) => <S size={size} sw={1.9}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m3 17 5-4.5 4 3.5 4-4 5 5" /></S>,
  file: (size = 16) => <S size={size} sw={1.9}><path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" /><path d="M14 2v5h5" /></S>,
}
