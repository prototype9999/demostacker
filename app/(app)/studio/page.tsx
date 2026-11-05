'use client'

import HomeDashboard from '@/components/studio/home/HomeDashboard'

// Studio landing. Creators and viewers both land here; the rail and the
// header actions hide authoring when the role cannot create.
export default function StudioHomePage() {
  return <HomeDashboard />
}
