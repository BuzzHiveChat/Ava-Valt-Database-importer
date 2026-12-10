import {PLATFORM_CHECK_BATCH_SIZE, PLATFORM_CHECK_INTERVAL_SECONDS} from './platformBatchConfig.mjs';
export {PLATFORM_CHECK_BATCH_SIZE};

export function platformCheckBatches(avatars, size = PLATFORM_CHECK_BATCH_SIZE) {
  const requested = Math.trunc(Number(size));
  const batchSize = Number.isFinite(requested) && requested > 0 ? Math.min(PLATFORM_CHECK_BATCH_SIZE, requested) : PLATFORM_CHECK_BATCH_SIZE;
  const seen = new Set();
  const unique = [];
  for (const avatar of avatars || []) {
    if (!avatar?.id || seen.has(String(avatar.id).toLowerCase())) continue;
    seen.add(String(avatar.id).toLowerCase());
    unique.push(avatar);
  }
  const groups = [];
  for (let index = 0; index < unique.length; index += batchSize) {
    groups.push(unique.slice(index, index + batchSize));
  }
  return groups;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function runSelectedPlatformChecks({
  avatars,
  requestBatch,
  onBatch = () => {},
  shouldStop = () => false,
  delayMs = PLATFORM_CHECK_INTERVAL_SECONDS * 1000,
  batchSize = PLATFORM_CHECK_BATCH_SIZE,
  wait = sleep
}) {
  const batches = platformCheckBatches(avatars, batchSize);
  const summary = {
    total: batches.reduce((total, batch) => total + batch.length, 0),
    processed: 0,
    batchesFinished: 0,
    batchCount: batches.length,
    attempted: 0,
    resolved: 0,
    unresolved: 0,
    deferred: 0,
    stopped: false,
    error: null
  };
  for (let i = 0; i < batches.length; i++) {
    if (shouldStop()) { summary.stopped = true; break; }
    let didLookup = true;
    try {
      const response = await requestBatch(batches[i], i);
      if (!Array.isArray(response?.avatars)) throw new Error('Platform lookup returned an invalid response.');
      const stats = response.stats || {};
      didLookup = stats.attempted !== 0;
      summary.processed += batches[i].length;
      summary.batchesFinished++;
      summary.attempted += Number(stats.attempted) || 0;
      summary.resolved += Number(stats.resolvedByLookup) || 0;
      summary.deferred += Number(stats.deferred) || 0;
      summary.unresolved += Math.max(0, (Number(stats.unresolved) || 0) - (Number(stats.deferred) || 0));
      await onBatch(response, { ...summary });
    } catch (error) {
      summary.error = error?.message || 'Platform verification failed.';
      break; // Retain earlier successful batches; do not hammer a failing API.
    }
    if (i < batches.length - 1 && !shouldStop() && delayMs > 0 && didLookup) await wait(delayMs);
  }
  if (shouldStop()) summary.stopped = true;
  return summary;
}
