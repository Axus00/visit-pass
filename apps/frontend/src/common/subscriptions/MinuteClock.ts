import { Clock, Schedule, Stream } from 'effect';
import { Subscription } from 'effect/ui';

/** Recheck invitation expiry immediately and every minute on mounted screens. */
export const minuteClock = <Msg>(toMessage: (now: number) => Msg) =>
  Subscription.make(
    'clock',
    Stream.fromEffectSchedule(
      Clock.currentTimeMillis,
      Schedule.spaced('1 minute')
    ).pipe(Stream.map(toMessage))
  );
