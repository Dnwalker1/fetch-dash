// The Send feedback button in Settings: opens an email to Goodwookie with the
// details we need to look into a problem already filled in. The player sees
// all of it before sending, and nothing is sent unless they send it.
//
// In the phone app, mailto: links open the mail app (mobile/App.tsx), which
// also tells the game its version and the phone's system (window.__fdApp).

import { gameCode } from '../hero/api';

export const FEEDBACK_EMAIL = 'info@goodwookie.com';

interface AppInfo {
  version?: string;
  build?: string;
  os?: string;
}

function appInfo(): AppInfo | undefined {
  const a = (window as { __fdApp?: AppInfo }).__fdApp;
  return a && typeof a === 'object' ? a : undefined;
}

/** "Fetch Dash 1.2.0 (9), Android 15", or "Fetch Dash (web)" in a browser. */
export function versionLine(): string {
  const a = appInfo();
  if (!a?.version) return 'Fetch Dash (web)';
  return `Fetch Dash ${a.version}${a.build ? ` (${a.build})` : ''}${a.os ? `, ${a.os}` : ''}`;
}

/** The mailto: link for the feedback button. */
export function feedbackUrl(): string {
  const lines = [
    '',
    '',
    '(Tell us what happened, what you expected, or your idea. A screenshot helps.)',
    '',
    '--',
    versionLine(),
    `Game code: ${gameCode()}`,
    `Screen: ${window.screen.width} x ${window.screen.height}`,
  ];
  const q = `subject=${encodeURIComponent('Fetch Dash feedback')}&body=${encodeURIComponent(lines.join('\n'))}`;
  return `mailto:${FEEDBACK_EMAIL}?${q}`;
}
