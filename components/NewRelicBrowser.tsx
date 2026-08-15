'use client'

import { useEffect } from 'react'

// NEXT_PUBLIC_* values are inlined at build time, so when monitoring is not
// configured the guard below is statically false and the agent chunk is never
// fetched. Browser license keys / application IDs are designed to be public —
// they appear in the page source of every New Relic Browser install.
const LICENSE_KEY = process.env.NEXT_PUBLIC_NEW_RELIC_BROWSER_LICENSE_KEY
const APPLICATION_ID = process.env.NEXT_PUBLIC_NEW_RELIC_APPLICATION_ID
const ACCOUNT_ID = process.env.NEXT_PUBLIC_NEW_RELIC_ACCOUNT_ID
const TRUST_KEY = process.env.NEXT_PUBLIC_NEW_RELIC_TRUST_KEY
const AGENT_ID = process.env.NEXT_PUBLIC_NEW_RELIC_AGENT_ID
// US default; EU accounts use bam.eu01.nr-data.net.
const BEACON = process.env.NEXT_PUBLIC_NEW_RELIC_BEACON || 'bam.nr-data.net'

// The agent instruments the whole page and must only ever start once per page
// load, however often React remounts this component.
let started = false

export default function NewRelicBrowser() {
  useEffect(() => {
    if (started || !LICENSE_KEY || !APPLICATION_ID) return
    started = true
    import('@newrelic/browser-agent/loaders/browser-agent').then(
      ({ BrowserAgent }) => {
        new BrowserAgent({
          init: {
            // Keep the agent's own beacon traffic out of the AJAX telemetry.
            ajax: { deny_list: [BEACON] },
            distributed_tracing: { enabled: true },
            performance: {
              capture_detail: false,
              capture_marks: false,
              capture_measures: true,
            },
            privacy: { cookies_enabled: true },
          },
          info: {
            beacon: BEACON,
            errorBeacon: BEACON,
            licenseKey: LICENSE_KEY,
            applicationID: APPLICATION_ID,
            sa: 1,
          },
          loader_config: {
            accountID: ACCOUNT_ID,
            trustKey: TRUST_KEY || ACCOUNT_ID,
            agentID: AGENT_ID || APPLICATION_ID,
            licenseKey: LICENSE_KEY,
            applicationID: APPLICATION_ID,
          },
        })
      }
    )
  }, [])

  return null
}
