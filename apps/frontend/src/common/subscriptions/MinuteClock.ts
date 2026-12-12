import * as Clock from 'effect/Clock';
import * as Duration from 'effect/Duration';
import * as Schedule from 'effect/Schedule';
import * as Stream from 'effect/Stream';
import { Subscription } from 'effect/ui';

/** How often a screen that shows Invitaciones re-reads the clock. */
export const CLOCK_REFRESH = Duration.minutes(1);

/**
 * Invitaciones caducan by date, so a screen that shows them re-reads the
 * clock at once and then every minute while it stays open, as the React
 * screen did. Declare it in `subscriptions` and keep `now` in the Model.
 */
export const minuteClock = <Msg>(toMessage: (now: number) => Msg) =>
  Subscription.make(
    'clock',
    Stream.fromEffectSchedule(
      Clock.currentTimeMillis,
      Schedule.spaced(CLOCK_REFRESH)
    ).pipe(Stream.map(toMessage))
  );
