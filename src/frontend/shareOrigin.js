export function getShareOrigin() {
  try {
    const url = new URL(window.CBQ_SHARE_ORIGIN);
    return url.protocol === 'https:' && url.origin === window.CBQ_SHARE_ORIGIN ? url.origin : null;
  } catch {
    return null;
  }
}
