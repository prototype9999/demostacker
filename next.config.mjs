/** @type {import('next').NextConfig} */

// Community static hosts can keep `output: 'export'`.
// Cloud / Docker / Stripe billing need a Node server → standalone.
const serverMode =
  process.env.DEMOSTACKER_SERVER === '1' ||
  process.env.NEXT_PUBLIC_DEMOSTACKER_EDITION === 'cloud'

const nextConfig = {
  ...(serverMode ? { output: 'standalone' } : { output: 'export' }),
  images: { unoptimized: true },
  trailingSlash: true,
}

export default nextConfig
