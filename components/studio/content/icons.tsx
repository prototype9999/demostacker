/* Stroke icon set for the Content Stack / Account redesign.
   Ported from the design bundle — consistent 1.8px stroke, 24px box. */
import type { SVGProps } from 'react'

type IcProps = SVGProps<SVGSVGElement> & { size?: number; filled?: boolean }

function Ic({ size = 18, filled, children, ...p }: IcProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...p}
    >
      {children}
    </svg>
  )
}

export const Icons = {
  layers: (p: IcProps) => (
    <Ic {...p}><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /><path d="m3 18 9 5 9-5" opacity="0.55" /></Ic>
  ),
  globe: (p: IcProps) => (
    <Ic {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 2.5 15.4 0 18M12 3c-2.5 2.6-2.5 15.4 0 18" /></Ic>
  ),
  external: (p: IcProps) => (
    <Ic size={15} {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Ic>
  ),
  save: (p: IcProps) => (
    <Ic {...p}><path d="M5 4h11l3 3v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" /><path d="M8 4v5h7M8 21v-7h8v7" /></Ic>
  ),
  check: (p: IcProps) => <Ic {...p}><path d="m4 12 5 5L20 6" /></Ic>,
  plus: (p: IcProps) => <Ic {...p}><path d="M12 5v14M5 12h14" /></Ic>,
  x: (p: IcProps) => <Ic size={15} {...p}><path d="M6 6l12 12M18 6 6 18" /></Ic>,
  chevDown: (p: IcProps) => <Ic size={17} {...p}><path d="m6 9 6 6 6-6" /></Ic>,
  caretDown: (p: IcProps) => <Ic size={14} {...p}><path d="m6 15 6-6 6 6" transform="rotate(180 12 12)" /></Ic>,
  caretUp: (p: IcProps) => <Ic size={14} {...p}><path d="m6 15 6-6 6 6" /></Ic>,
  back: (p: IcProps) => <Ic {...p}><path d="M15 6l-6 6 6 6" /></Ic>,
  download: (p: IcProps) => <Ic size={15} {...p}><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" /></Ic>,
  copy: (p: IcProps) => (
    <Ic size={15} {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></Ic>
  ),
  broadcast: (p: IcProps) => (
    <Ic {...p}><circle cx="12" cy="12" r="2" /><path d="M16.24 7.76a6 6 0 0 1 0 8.49M7.76 16.24a6 6 0 0 1 0-8.49M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14" /></Ic>
  ),
  upload: (p: IcProps) => <Ic {...p}><path d="M12 16V4m0 0L8 8m4-4 4 4M5 20h14" /></Ic>,
  link: (p: IcProps) => (
    <Ic {...p}><path d="M9 15l6-6M10.5 6.5l1.8-1.8a4 4 0 0 1 5.7 5.7l-2.2 2.2M13.5 17.5l-1.8 1.8a4 4 0 0 1-5.7-5.7l2.2-2.2" /></Ic>
  ),
  video: (p: IcProps) => <Ic {...p}><rect x="3" y="6" width="13" height="12" rx="2.5" /><path d="m16 10 5-3v10l-5-3" /></Ic>,
  play: (p: IcProps) => <Ic filled {...p}><path d="M8 5.5v13l11-6.5-11-6.5Z" /></Ic>,
  cursor: (p: IcProps) => <Ic {...p}><path d="M5 4l5 16 2.5-6.5L19 11 5 4Z" /></Ic>,
  film: (p: IcProps) => (
    <Ic {...p}><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="M9 4v16M15 4v16M4 9h5M15 9h5M4 15h5M15 15h5" /></Ic>
  ),
  grip: (p: IcProps) => (
    <Ic size={16} {...p}>
      <circle cx="9" cy="6" r="1.3" fill="currentColor" stroke="none" /><circle cx="15" cy="6" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="9" cy="12" r="1.3" fill="currentColor" stroke="none" /><circle cx="15" cy="12" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="9" cy="18" r="1.3" fill="currentColor" stroke="none" /><circle cx="15" cy="18" r="1.3" fill="currentColor" stroke="none" />
    </Ic>
  ),
  trash: (p: IcProps) => (
    <Ic size={16} {...p}><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7" /></Ic>
  ),
  signout: (p: IcProps) => <Ic {...p}><path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9" /></Ic>,
  sparkle: (p: IcProps) => <Ic {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /></Ic>,
  building: (p: IcProps) => (
    <Ic {...p}><rect x="5" y="3" width="14" height="18" rx="1.5" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3" /></Ic>
  ),
  image: (p: IcProps) => (
    <Ic {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m4 17 5-5 4 4 3-3 4 4" /></Ic>
  ),
  file: (p: IcProps) => <Ic {...p}><path d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><path d="M14 3v5h5" /></Ic>,
  camera: (p: IcProps) => (
    <Ic {...p}><path d="M4 8a2 2 0 0 1 2-2h1.5l1-2h7l1 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" /><circle cx="12" cy="13" r="3.4" /></Ic>
  ),
  lock: (p: IcProps) => <Ic size={14} {...p}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Ic>,
  key: (p: IcProps) => <Ic {...p}><circle cx="8" cy="15" r="4" /><path d="m11 12 8-8M16 4l3 3-2.5 2.5L14 7" /></Ic>,
  eye: (p: IcProps) => <Ic {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></Ic>,
  repeat: (p: IcProps) => (
    <Ic size={16} {...p}><path d="M17 2l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></Ic>
  ),
  cloudUpload: (p: IcProps) => (
    <Ic {...p}><path d="M7 18a4 4 0 0 1-.5-7.97 5.5 5.5 0 0 1 10.6-1.2A3.75 3.75 0 0 1 17 18" /><path d="M12 13v7m0-7-2.5 2.5M12 13l2.5 2.5" /></Ic>
  ),
}

export type IconKey = keyof typeof Icons
