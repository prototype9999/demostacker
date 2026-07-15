# DemoStacker — Privacy Policy

_Last updated: 2026-07-15_

The DemoStacker extension lets you capture web pages as self-contained HTML
screens and upload them to your own DemoStacker account.

## What the extension accesses
- **The DOM content of pages you explicitly capture.** When you trigger a
  capture — clicking "Capture screen" in the side panel, or pressing a capture
  keyboard shortcut (Shift+C, or the remappable browser-wide command) during a
  recording session you started — the extension reads the current page's HTML,
  styles, fonts, and images so it can build a self-contained copy. It does not
  read or capture any page until you take one of those explicit actions.

## What the extension does NOT do
- No background or automatic data collection. Nothing is read or sent unless you
  explicitly trigger a capture.
- No tracking, analytics, or advertising. Your browsing history is never recorded.
- Your data is never sold or shared with third parties.
- No data leaves your browser without an explicit capture action by you.

## Where captured data goes
- Captured screens are uploaded **only to your own DemoStacker account**, using a
  short-lived authentication token you authorize during the connect flow. They are
  stored under your account and protected by DemoStacker's row-level security, so
  only you (and people you choose to share a demo with) can access them.

## Data the extension stores locally
- Your DemoStacker authentication token and the list of screens captured in the
  current session, kept in the browser's extension storage so captures work across
  pages. You can clear this any time with the popup's "Disconnect" button.

## Permissions
The extension requests only `activeTab`, `scripting`, `storage`, and host access
(`<all_urls>`) — the minimum required to capture the page you choose. It does not
request access to tabs, cookies, history, or network interception.

## Contact
Questions about this policy: privacy@demostacker.com
