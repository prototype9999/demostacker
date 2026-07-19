'use client'

/** Height of the traffic-light title bar, px — DemoPlayer subtracts it from the
 *  stage budget so bar + demo always fit the measured stage. */
export const BROWSER_BAR_H = 34

/**
 * Browser-window chrome around the played demo (Demo settings → Style →
 * Browser frame): rounded window with macOS-style traffic lights. The frame
 * owns the unified radius/shadow — the stage drops its own when framed.
 */
export default function BrowserFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex flex-col rounded-xl overflow-hidden" style={{ boxShadow: '0 12px 40px rgba(0,0,0,0.3)' }}>
      <div
        className="flex items-center gap-1.5 px-3 shrink-0"
        style={{ height: BROWSER_BAR_H, background: '#E9EAEE', borderBottom: '1px solid rgba(0,0,0,0.08)' }}
      >
        {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
          <span key={c} className="w-2.5 h-2.5 rounded-full" style={{ background: c }} />
        ))}
      </div>
      {children}
    </div>
  )
}
