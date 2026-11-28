const DEFAULT_DELAYS_MS = Object.freeze([0, 1000, 2000, 3000, 5000, 7000, 9000, 12000, 16000, 20000]);

const delay = (milliseconds) => new Promise((resolve) => {
  setTimeout(resolve, milliseconds);
});

export async function pollForSubscriptionConfirmation({
  fetchStatus,
  delays = DEFAULT_DELAYS_MS,
  wait = delay,
  signal,
}) {
  let successfulChecks = 0;
  let lastError = null;

  for (const waitTime of delays) {
    if (signal?.aborted) return { outcome: "aborted" };
    if (waitTime > 0) {
      await wait(waitTime);
    }

    if (signal?.aborted) return { outcome: "aborted" };
    try {
      const subscription = await fetchStatus();
      if (signal?.aborted) return { outcome: "aborted" };
      successfulChecks += 1;
      if (subscription?.hasPaidAccess === true) {
        return { outcome: "confirmed", subscription };
      }
    } catch (error) {
      if (signal?.aborted) return { outcome: "aborted" };
      lastError = error;
    }
  }

  if (successfulChecks === 0) {
    return { outcome: "failed", error: lastError || new Error("Subscription verification failed") };
  }
  return { outcome: "timeout" };
}