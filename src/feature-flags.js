/* Static same-origin feature flags. Defaults keep the uncompressed GLB as the safe fallback. */
window.SEVEN_FEATURES = Object.freeze({ trackingEnabled: true, optimizedModelEnabled: false });
window.sevenFeaturesReady = fetch('./feature-flags.json', { cache: 'no-cache', credentials: 'same-origin' })
  .then((response) => response.ok ? response.json() : null)
  .then((flags) => {
    if (flags && typeof flags === 'object') {
      window.SEVEN_FEATURES = Object.freeze({
        trackingEnabled: typeof flags.trackingEnabled === 'boolean' ? flags.trackingEnabled : true,
        optimizedModelEnabled: flags.optimizedModelEnabled === true,
        optimizedModelFile: typeof flags.optimizedModelFile === 'string' ? flags.optimizedModelFile : 'assets/seven-speed-car.opt.glb'
      });
    }
    return window.SEVEN_FEATURES;
  })
  .catch(() => window.SEVEN_FEATURES);
