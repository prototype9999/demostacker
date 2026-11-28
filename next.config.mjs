/** @type {import('next').NextConfig} */

// Static USB / CDN export cannot include App Router API routes.
// Use DEMOSTACKER_STATIC=1 (see scripts/prepare-static-build.mjs + build:usb).
// Cloud / Docker / local server builds keep API routes (billing).
const staticExport = process.env.DEMOSTACKER_STATIC === '1'
const serverMode =
  !staticExport &&
  (process.env.DEMOSTACKER_SERVER === '1' ||
    process.env.NEXT_PUBLIC_DEMOSTACKER_EDITION === 'cloud')

const nextConfig = {
  ...(staticExport
    ? { output: 'export' }
    : serverMode
      ? { output: 'standalone' }
      : {}),
  images: { unoptimized: true },
  trailingSlash: true,
}

export default nextConfig
