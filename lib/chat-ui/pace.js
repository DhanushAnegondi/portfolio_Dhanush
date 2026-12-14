// Holds each visible step on screen for at least STEP_HOLD_MS so a fast stream stays readable. It only
// delays display: every event is delivered, in order, and none is invented. The reading step counts as
// shown from the moment the pacer is created (the send). Clock and timers are injectable for tests.
export const STEP_HOLD_MS = 350;

export function createPacer({ deliver, hold = STEP_HOLD_MS, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const queue = [];
  const waiters = [];
  let shownAt = now();
  let timer = null;

  const settle = () => waiters.splice(0).forEach((resolve) => resolve());
  const wake = (ms) => {
    timer = setTimer(() => {
      timer = null;
      pump();
    }, ms);
  };

  function pump() {
    if (timer !== null) return;
    const wait = () => shownAt + hold - now();
    while (queue.length) {
      if (wait() > 0) return wake(wait());
      deliver(queue.shift());
      shownAt = now();
    }
    if (!waiters.length) return;
    if (wait() > 0) wake(wait());
    else settle();
  }

  return {
    push(event) {
      queue.push(event);
      pump();
    },
    // Resolves once the queue is shown and the last step has been visible for the hold.
    idle() {
      return new Promise((resolve) => {
        waiters.push(resolve);
        pump();
      });
    },
    cancel() {
      queue.length = 0;
      if (timer !== null) clearTimer(timer);
      timer = null;
      settle();
    },
  };
}
