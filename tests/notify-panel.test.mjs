// The notification settings panel.
//
// Gray could not find where to test email, and when he found it he could not
// tell which of two buttons to press. Both were my fault and both are the kind
// of fault that costs somebody an evening rather than throwing an error.
//
// The panel opened from a phone glyph in WhatsApp green, titled "WhatsApp
// Notifications" — for a panel whose first tab is email and which holds the
// mailbox password the whole system depends on.
//
// Inside it, the mailbox section sat below the alerts section, which is
// backwards: until the server can sign in to the mailbox, every alert setting
// above it is a preference with nothing behind it. It is Step 1 now, and the
// alerts are Step 2.
//
// And the two orange buttons both said "test". One sends an alert to the
// addresses in the box above it; the other proves the server can send email at
// all. They now say which is which, and this test fails if either goes back to
// a name that does not.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const admin = readFileSync(new URL('../app/admin.php', import.meta.url), 'utf8');

/** The email tab's markup, which is where all of this lives. */
const emailTab = (() => {
  const i = admin.indexOf('id="ntab-content-email"');
  const j = admin.indexOf('id="ntab-content-browser"');
  assert.ok(i !== -1 && j > i, 'the email tab is not where it was');
  return admin.slice(i, j);
})();

test('the panel is not opened from something labelled WhatsApp', () => {
  const i = admin.indexOf('onclick="toggleWaPanel()"');
  assert.ok(i !== -1, 'the opener is missing');
  const btn = admin.slice(i, admin.indexOf('</button>', i));
  assert.ok(!/WhatsApp/i.test(btn),
    'the opener says WhatsApp; the panel holds the mailbox password and opens on '
    + 'the email tab, and this is what made it unfindable');
  assert.match(btn, /title="Notification settings"/);
  assert.match(btn, /aria-label="Notification settings"/,
    'a screen reader needs the same name the tooltip gives');
  assert.ok(!/#25D366/.test(btn), 'WhatsApp green on a general notifications button misleads');
});

test('the mailbox comes before the alerts, and says so', () => {
  const step1 = emailTab.indexOf('Step 1');
  const step2 = emailTab.indexOf('Step 2');
  assert.ok(step1 !== -1 && step2 !== -1, 'the steps are not numbered');
  assert.ok(step1 < step2, 'Step 2 appears before Step 1');

  const pass = emailTab.indexOf('mail-pass-input');
  const alerts = emailTab.indexOf('notify-email-input');
  assert.ok(pass < alerts,
    'the alerts section is above the mailbox section again. Until the server can '
    + 'sign in, every setting in the alerts section does nothing.');
  assert.match(emailTab, /Nothing below works until this one does/,
    'the dependency should be stated, not implied by the numbering alone');
});

test('the two test buttons say what each one proves', () => {
  const nameOf = fn => {
    const i = emailTab.indexOf(`onclick="${fn}()"`);
    assert.ok(i !== -1, `${fn} button is missing`);
    return emailTab.slice(emailTab.indexOf('>', i) + 1, emailTab.indexOf('</button>', i)).trim();
  };
  const transport = nameOf('testMailTransport');
  const alerts    = nameOf('testServerNotify');

  assert.notEqual(transport, alerts, 'the two tests must not share a name');
  for (const [label, who] of [[transport, 'the mailbox test'], [alerts, 'the alert test']]) {
    assert.ok(!/^(Test|Send a test now|Test delivery)$/i.test(label),
      `${who} is called "${label}", which does not say what it proves`);
    assert.ok(label.length > 12,
      `${who} is called "${label}"; with two tests on one tab a short label cannot distinguish them`);
  }
  assert.match(alerts, /address/i,
    'the alert test should name the addresses it sends to');
});

test('no half of an HTML comment is left rendering as text', () => {
  // Moving the sections split a two-line comment and left its second line and
  // its --> visible in the panel, in a large font. Scoped to the whole panel
  // rather than one tab, and done by removing complete comments first: a
  // balance count passes trivially when a region happens to have none.
  const i = admin.indexOf('id="wa-panel"');
  const j = admin.indexOf('</header>', i);
  assert.ok(i !== -1 && j > i, 'the panel is not where it was');
  const panel = admin.slice(i, j).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!panel.includes('-->'),
    'an orphaned --> is left in the panel; it renders as text on screen');
  assert.ok(!panel.includes('<!--'),
    'an unclosed <!-- is left in the panel; it swallows the markup after it');
});
