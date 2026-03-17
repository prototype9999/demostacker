import Image from 'next/image'
import Link from 'next/link'

export default function Banner() {
  return (
    <header
      className="flex items-center justify-between px-4 h-12 no-select"
      style={{ backgroundColor: '#5C2D00' }}
    >
      <div className="flex items-center gap-3">
        <Image
          src="/strategy-logo.svg"
          alt="Strategy"
          width={160}
          height={36}
          priority
        />
        <span
          className="text-white/30 font-light text-xl select-none"
          aria-hidden="true"
        >
          |
        </span>
        <span className="text-white font-semibold text-base tracking-wide">
          Demo Hub
        </span>
      </div>
      <Link
        href="/admin"
        className="text-white/40 text-xs hover:text-white/70 transition-colors px-2 py-1"
      >
        Admin
      </Link>
    </header>
  )
}
