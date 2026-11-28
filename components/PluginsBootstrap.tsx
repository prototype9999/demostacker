'use client'

import { useEffect } from 'react'
import { registerCommunityPlugins } from '@/lib/plugins/registry'
import { registerCloudPlugins } from '@/lib/plugins/load-cloud'

/** Boots CE + optional Cloud plugins once on the client. */
export default function PluginsBootstrap() {
  useEffect(() => {
    registerCommunityPlugins()
    void registerCloudPlugins()
  }, [])
  return null
}
