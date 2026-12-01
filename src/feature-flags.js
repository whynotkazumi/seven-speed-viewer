/* Static, same-origin kill switch. Defaults to enabled if the flag file is unavailable. */
window.SEVEN_FEATURES = Object.freeze({ trackingEnabled: true });
fetch('./feature-flags.json', { cache: 'no-cache', credentials: 'same-origin' })
  .then((response) => response.ok ? response.json() : null)
  .then((flags) => { if (flags && typeof flags.trackingEnabled === 'boolean') window.SEVEN_FEATURES = Object.freeze({ ...window.SEVEN_FEATURES, trackingEnabled: flags.trackingEnabled }); })
  .catch(() => {});
