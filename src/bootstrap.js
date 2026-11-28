const FALLBACK_AFTER_MS = 16000;
let settled = false;
const fallback = (reason) => {
  if (settled) return;
  settled = true;
  window.showSevenSpeedFallback?.(reason);
};

window.addEventListener('seven-speed:webgl-failed', () => fallback('webgl'));
window.addEventListener('error', (event) => {
  if (event?.message?.includes('WebGL') || event?.message?.includes('three')) fallback('runtime');
});

const timeoutId = window.setTimeout(() => fallback('slow-network'), FALLBACK_AFTER_MS);
import('./main.js').then(() => {
  if (!settled) {
    settled = true;
    window.clearTimeout(timeoutId);
  }
}).catch((error) => {
  console.error('Não foi possível carregar os módulos do visualizador 3D:', error);
  fallback('module-load');
});
