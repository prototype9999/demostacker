'use strict'

/**
 * New Relic agent configuration.
 *
 * The license key is intentionally NOT hardcoded here — set it via the
 * NEW_RELIC_LICENSE_KEY environment variable (e.g. in .env.local, which is
 * gitignored). See .env.example and README.md ("Monitoring") for usage.
 */
exports.config = {
  /**
   * Array of application names. Matches the app name entered in the
   * New Relic install wizard.
   */
  app_name: [process.env.NEW_RELIC_APP_NAME || 'demostacker'],
  /**
   * Your New Relic license key.
   */
  license_key: process.env.NEW_RELIC_LICENSE_KEY,
  /**
   * Only run the agent when a license key is actually configured, so plain
   * `npm run dev` / CI builds never try (and fail) to connect.
   */
  agent_enabled: Boolean(process.env.NEW_RELIC_LICENSE_KEY),
  distributed_tracing: {
    enabled: true,
  },
  logging: {
    level: 'info',
    /**
     * Log to stdout instead of newrelic_agent.log so the repo stays clean.
     */
    filepath: 'stdout',
  },
  allow_all_headers: true,
  attributes: {
    /**
     * Prefix of attributes to exclude from all destinations
     * (never capture auth/cookie headers).
     */
    exclude: [
      'request.headers.cookie',
      'request.headers.authorization',
      'request.headers.proxyAuthorization',
      'request.headers.setCookie*',
      'request.headers.x*',
      'response.headers.cookie',
      'response.headers.authorization',
      'response.headers.proxyAuthorization',
      'response.headers.setCookie*',
      'response.headers.x*',
    ],
  },
}
