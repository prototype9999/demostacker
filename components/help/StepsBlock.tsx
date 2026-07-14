'use client'

import type { HelpStep } from '@/lib/help/types'
import RoleBadge from './RoleBadge'
import { InlineText } from './HelpBlocks'

export default function StepsBlock({ steps, onNavigate }: { steps: HelpStep[]; onNavigate: (slug: string) => void }) {
  return (
    <ol style={{ listStyle: 'none', margin: '20px 0', padding: 0 }}>
      {steps.map((step, i) => (
        <li key={i} style={{ display: 'flex', gap: 14, position: 'relative', paddingBottom: i < steps.length - 1 ? 22 : 0 }}>
          {/* connector line under the number */}
          {i < steps.length - 1 && (
            <span
              aria-hidden
              style={{ position: 'absolute', left: 13, top: 30, bottom: 2, width: 1.5, background: 'var(--border)' }}
            />
          )}
          <span
            aria-hidden
            style={{
              flexShrink: 0,
              width: 27,
              height: 27,
              borderRadius: 999,
              background: 'var(--primary)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontSize: 12.5,
              fontWeight: 800,
              zIndex: 1,
            }}
          >
            {i + 1}
          </span>
          <div style={{ minWidth: 0, paddingTop: 3 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 15, fontWeight: 700 }}>{step.title}</span>
              {step.role && <RoleBadge role={step.role} />}
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--text-muted)', margin: '5px 0 0' }}>
              <InlineText inlines={step.body} onNavigate={onNavigate} />
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
