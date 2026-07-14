/**
 * Detox E2E scaffolding for NovaChat (Module 14)
 *
# Full Detox needs a native / EAS build — Expo Go alone is not enough for Detox.
#
# Suggested install (when ready):
#   cd client
#   npm i -D detox jest-circus
#   npx detox init
#
# Apps:
#   - Android: assembleDebug / EAS preview
#   - iOS: xcodebuild Debug
#
# Specs in this folder are documentation + stubs for onboarding → message → call.
# Wire them after the first Detox binary build.
 */

describe('NovaChat smoke (Detox scaffold)', () => {
  it('documents required journeys', () => {
    const journeys = [
      'Splash → Phone → OTP → Profile → Chats empty',
      'Open chat → send text → ticks update',
      'Incoming/outgoing call UI mount (signaling)',
    ];
    expect(journeys.length).toBe(3);
  });
});
