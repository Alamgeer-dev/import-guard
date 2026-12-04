/**
 * Angular replays events captured before hydration. Replayed events use the
 * private EventPhase.REPLAY value (101), and calling `preventDefault` on them
 * throws, which would abort the rest of the handler. Real user events keep the
 * normal DOM phases, so only those need their default action cancelled.
 */
const REPLAY_EVENT_PHASE = 101;

export function preventDefaultUnlessReplay(event: Event): void {
  if (event.eventPhase !== REPLAY_EVENT_PHASE) {
    event.preventDefault();
  }
}
