// A tab left open across a deploy asks for hashed JS/CSS chunks the new build no longer has.
// Reloading picks up the new build. Webpack words the CSS case "Loading CSS chunk N failed".
const CHUNK_FAILED = /Loading (CSS )?chunk \d+ failed/;
const LAST_RELOAD_KEY = 'chunkErrorReloadedAt';
// One reload per minute at most, so a chunk that is really missing can't loop the page.
const MIN_RELOAD_INTERVAL_MS = 60_000;

export function reloadOnChunkError(message) {
  if (!CHUNK_FAILED.test(message ?? '')) {
    return false;
  }
  try {
    // Negative means the clock moved back since the last reload; treat that as expired.
    const elapsed = Date.now() - Number(sessionStorage.getItem(LAST_RELOAD_KEY));
    if (elapsed >= 0 && elapsed < MIN_RELOAD_INTERVAL_MS) {
      return false;
    }
    sessionStorage.setItem(LAST_RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage blocked: reload anyway; worst case is the old unguarded behaviour.
  }
  console.log('Chunk loading failed, reloading page...');
  window.location.reload();
  return true;
}

window.addEventListener('error', event => reloadOnChunkError(event.message));
window.addEventListener('unhandledrejection', event => reloadOnChunkError(event.reason?.message));
