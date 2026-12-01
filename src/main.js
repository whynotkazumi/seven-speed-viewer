import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { resolveSameOriginModelURL, fetchGLBWithRetry, readGLBJSON } from './glb-utils.js';
import { translations, resolveLanguage } from './i18n.js';

const $ = (selector) => document.querySelector(selector);
const viewport = $('#viewport');
const modelStatus = $('#model-status');
const loadingPanel = $('#model-loading');
const loadingDetail = $('#loading-detail');
const modelError = $('#model-error');
const modelErrorDetail = $('#model-error-detail');
const siteLoadingPanel = $('#site-loading-screen');
const siteLoadingProgress = $('#site-loading-progress');
const siteLoadingDetail = $('#site-loading-detail');
const siteErrorPanel = $('#site-error-screen');
const siteErrorDetail = $('#site-error-detail');
const video = $('#webcam');
const debugCanvas = $('#hand-debug');
const debugContext = debugCanvas.getContext('2d');
const cameraFrame = $('#camera-frame');
const trackingState = $('#tracking-state');
const root = document.documentElement;
const VALID_THEMES = ['system', 'light', 'dark'];
const VALID_LANGUAGES = ['auto', 'pt-BR', 'en', 'es'];
const VALID_CAMERA_SIZES = ['small', 'normal', 'large'];
const VALID_CAMERA_POSITIONS = ['tr', 'tl', 'br', 'bl'];
const VALID_CAMERA_RESOLUTIONS = ['480', '720', '1080'];
const VALID_PERFORMANCE_MODES = ['auto', 'very-low', 'low', 'standard', 'high', 'ultra'];
let themePreference = readAllowedStorage('seven-theme', VALID_THEMES, 'system');
let languagePreference = readAllowedStorage('seven-language', VALID_LANGUAGES, 'auto');
let cameraDeviceId = (() => { try { return String(localStorage.getItem('seven-camera-device') || '').slice(0, 256); } catch { return ''; } })();
let cameraResolution = readAllowedStorage('seven-camera-resolution', VALID_CAMERA_RESOLUTIONS, '480');
let cameraMirror = readAllowedStorage('seven-camera-mirror', ['true', 'false'], 'true') === 'true';
let cameraPreviewVisible = readAllowedStorage('seven-camera-preview-visible', ['true', 'false'], 'true') === 'true';
let performancePreference = readAllowedStorage('seven-performance', VALID_PERFORMANCE_MODES, 'auto');
let activePerformanceMode = 'standard';
let soundEffectsEnabled = readBooleanStorage('seven-sound-effects');
let cinematicPoints = loadCinematicPoints();
let currentLanguage = resolveLanguage(languagePreference);
let cookieConsent = null;
let modelStatusKey = 'loadingModel';
let modelStatusState = '';
let consentKnown = false;
let activeFullscreenMode = null;
let hasCameraResult = false;
let viewTween = null;
let cinematicActive = false;
let cinematicIndex = 0;
let cinematicHoldAt = 0;
let audioContext = null;
let viewportVisible = true;
let renderObserver = null;
let dragIntent = 'pending';
let dragPointerId = null;
let rotatePromptShown = false;
let gridHelper = null;
let contactShadowPlane = null;
let raycaster = null;
let modelMeshes = [];
let selectedMesh = null;
let selectedMeshIndex = -1;
let pickModeActive = false;
let isolationActive = false;
let highlightedMesh = null;
let highlightedOriginalMaterial = null;
let clippingPlane = new THREE.Plane();
let clippingEnabled = false;
let clippingAxis = 'x';
let clippingMaterials = new WeakMap();
let shadowLight = null;
let inertiaVelocityX = 0;
let inertiaVelocityY = 0;
let lastPointerMoveAt = 0;
let pointerStartX = 0;
let pointerStartY = 0;
let pointerMoved = false;
let lastTouchTap = { at: 0, x: 0, y: 0 };
let autoRotateResumeAt = 0;
let cameraLoopTimer = 0;
let lastRenderAt = 0;
let lastShadowUpdateAt = 0;
let lastShadowRotation = null;
let fullscreenCursorTimer = 0;
let fullscreenHintTimer = 0;
let fullscreenEscapeTimer = 0;
let accessibilityPreferences = {
  largeText: readBooleanStorage('seven-access-large-text'),
  highContrast: readBooleanStorage('seven-access-high-contrast'),
  reducedMotion: readBooleanStorage('seven-access-reduced-motion')
};

const APP_VERSION = '1.10.0';
const ORIGINAL_MODEL_URL = './assets/seven-speed-car.glb';
const OPTIMIZED_MODEL_URL = './assets/seven-speed-car.opt.glb';
const ZOOM_MIN = 7.0;
const ZOOM_MAX = 24.0;
const ZOOM_DEFAULT = 13.4;
const HAND_SMOOTH_ALPHA = 0.3;
const GAIN_ROTATION = 0.012;
const GAIN_ZOOM = 50;
const GAIN_BIMANUAL_ROTATION = 0.18;
const GAIN_BIMANUAL_ZOOM = 20;

let renderer;
let scene;
let camera;
let modelGroup;
let loadedModel = null;
let activeModelVariant = 'original';
let modelReady = false;
let modelLoadController = null;
let modelLoadSequence = 0;
let webglContextLost = false;
let resizeFrameId = 0;
let adaptiveFrameWindow = { startedAt: performance.now(), frames: 0, totalDelta: 0, lastChangeAt: 0 };
let viewSaveTimer = 0;
let dialogReturnFocus = null;
let animationFrame = 0;
let lastFrame = performance.now();
let rx = -0.08;
let ry = -0.42;
let rz = 0;
let targetRx = rx;
let targetRy = ry;
let targetRz = rz;
let zoom = ZOOM_DEFAULT;
let targetZoom = ZOOM_DEFAULT;
let autoRotate = false;
let pointerDown = false;
let pointerX = 0;
let pointerY = 0;
let handMotionMemory = null;
let twoHandMemory = null;
let smoothHandPositions = [null, null, null];
let handStates = [];
let lastGesture = '';
let lastPairGesture = '';
let handFrames = 0;
let handFps = 0;
let lastHandFpsAt = performance.now();
let cameraStream = null;
let handsInstance = null;
let cameraRunning = false;
let cameraBusy = false;
let cameraLoopId = 0;
let cameraStartPending = false;
let mediaDevicesChangeBound = false;
const gestureCooldowns = new Map();
const GESTURE_COOLDOWN = 360;
const CAMERA_PROCESS_INTERVAL = 66;
const TAB_ID = (crypto?.randomUUID?.() || `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`);
let syncChannel = null;
let remoteCameraOwner = '';
let cameraLockOwned = false;
let cameraLockRelease = null;
let cameraLockHeartbeat = 0;
let cameraFrameCallbackId = 0;
let lastDetectedVideoTime = -1;
let lastDetectionTimestamp = 0;
let lastCameraInferenceAt = 0;
let handLandmarker = null;
let tasksVisionModulePromise = null;
let inferenceCanvas = null;
let inferenceContext = null;
let diagnosticCanvas = null;
let diagnosticContext = null;
let lastLightingCheck = 0;
let lowLightDetected = false;
let gestureSensitivity = readAllowedStorage('seven-gesture-sensitivity', ['low', 'normal', 'high'], 'normal');
let gestureVoteWindows = [[], []];
let stableGestureStates = [null, null];
let secondaryCamera = null;
let secondaryModelGroup = null;
let secondaryModel = null;
let compareMode = false;
let compareSync = true;
let compareMobileSide = 0;
let activeCompareSide = 0;
let secondaryRx = -0.08, secondaryRy = 2.35, secondaryRz = 0, secondaryZoom = ZOOM_DEFAULT;
let secondaryTargetRx = secondaryRx, secondaryTargetRy = secondaryRy, secondaryTargetRz = secondaryRz, secondaryTargetZoom = secondaryZoom;
let gizmoEndpoints = [];
let captureModeActive = false;
let capturePreviousAutoRotate = false;
let capturePreparationTimer = 0;
let mobileSwipeStart = null;
let sectionObserver = null;
let lastCrossTabCinematicAt = 0;
let cinematicHeartbeatTimer = 0;
let crossTabMonitorTimer = 0;

function safeStorageSet(key, value) {
  try { localStorage.setItem(key, String(value)); return true; }
  catch { return false; }
}

function readAllowedStorage(key, allowed, fallback) {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value) ? value : fallback;
  } catch { return fallback; }
}

function readBooleanStorage(key) {
  try { return localStorage.getItem(key) === 'true'; }
  catch { return false; }
}

const PERFORMANCE_PROFILES = {
  'very-low': { pixelRatio: 0.62, cameraPixelRatio: 0.56, renderInterval: 50, cameraRenderInterval: 50, cameraInterval: 125, shadows: false, shadowMapSize: 256, environmentIntensity: 0.58 },
  low: { pixelRatio: 0.82, cameraPixelRatio: 0.68, renderInterval: 33, cameraRenderInterval: 40, cameraInterval: 100, shadows: false, shadowMapSize: 512, environmentIntensity: 0.72 },
  standard: { pixelRatio: 1.35, compactPixelRatio: 1.05, cameraPixelRatio: 0.98, compactCameraPixelRatio: 0.82, renderInterval: 16, cameraRenderInterval: 33, cameraInterval: 66, shadows: true, shadowMapSize: 512, environmentIntensity: 1.0 },
  high: { pixelRatio: 1.6, cameraPixelRatio: 1.12, renderInterval: 16, cameraRenderInterval: 25, cameraInterval: 56, shadows: true, shadowMapSize: 1024, environmentIntensity: 1.08 },
  ultra: { pixelRatio: 2.0, cameraPixelRatio: 1.35, renderInterval: 16, cameraRenderInterval: 20, cameraInterval: 50, shadows: true, shadowMapSize: 2048, environmentIntensity: 1.16 }
};

function detectAutomaticPerformance() {
  const memory = Number(navigator.deviceMemory || 8);
  const cores = Number(navigator.hardwareConcurrency || 8);
  const mobile = window.matchMedia?.('(max-width: 850px), (pointer: coarse)').matches === true;
  let maxTexture = 4096;
  try { maxTexture = renderer?.capabilities?.maxTextureSize || maxTexture; } catch {}
  if (memory <= 2 || cores <= 2 || maxTexture < 2048) return 'very-low';
  if (memory <= 4 || cores <= 4 || (mobile && memory <= 6)) return 'low';
  if (!mobile && memory >= 16 && cores >= 12 && maxTexture >= 8192) return 'ultra';
  if (memory >= 8 && cores >= 8 && maxTexture >= 4096) return 'high';
  return 'standard';
}

function getPerformanceProfile() {
  return PERFORMANCE_PROFILES[activePerformanceMode] || PERFORMANCE_PROFILES.standard;
}

function applyPerformanceMode(preference = performancePreference, persist = true, autoTierOverride = null) {
  if (!VALID_PERFORMANCE_MODES.includes(preference)) preference = 'auto';
  performancePreference = preference;
  activePerformanceMode = preference === 'auto' ? (autoTierOverride || detectAutomaticPerformance()) : preference;
  if (persist) { safeStorageSet('seven-performance', preference); broadcastPreference('performance', preference); }
  const select = $('#performance-mode');
  if (select) select.value = preference;
  const label = $('#performance-active-mode');
  if (label) {
    const names = { 'very-low': t('performanceVeryLow'), low: t('performanceLow'), standard: t('performanceStandard'), high: t('performanceHigh'), ultra: t('performanceUltra') };
    label.textContent = preference === 'auto' ? `${t('performanceAutoActive')} ${t('performanceActive')}: ${names[activePerformanceMode]}.` : `${t('performanceActive')}: ${names[activePerformanceMode]}.`;
  }
  if (renderer) {
    const profile = getPerformanceProfile();
    const compact = window.matchMedia('(max-width: 850px)').matches;
    const pixelRatio = cameraRunning ? (profile.compactCameraPixelRatio && compact ? profile.compactCameraPixelRatio : profile.cameraPixelRatio) : (profile.compactPixelRatio && compact ? profile.compactPixelRatio : profile.pixelRatio);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatio));
    renderer.shadowMap.enabled = profile.shadows;
    if (shadowLight) {
      shadowLight.castShadow = profile.shadows;
      shadowLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      shadowLight.shadow.needsUpdate = true;
    }
    if (contactShadowPlane) contactShadowPlane.visible = profile.shadows;
    if (scene && 'environmentIntensity' in scene) scene.environmentIntensity = profile.environmentIntensity;
    if (renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
  }
  if (renderer && camera) resizeRenderer();
  return activePerformanceMode;
}

function updateAdaptivePerformance(delta, now = performance.now()) {
  if (performancePreference !== 'auto' || !renderer || document.hidden || !viewportVisible) return;
  adaptiveFrameWindow.frames += 1;
  adaptiveFrameWindow.totalDelta += Math.min(80, delta);
  const elapsed = now - adaptiveFrameWindow.startedAt;
  if (elapsed < 4800 || adaptiveFrameWindow.frames < 45) return;
  const average = adaptiveFrameWindow.totalDelta / adaptiveFrameWindow.frames;
  const tiers = ['very-low', 'low', 'standard', 'high', 'ultra'];
  const currentIndex = Math.max(0, tiers.indexOf(activePerformanceMode));
  let nextIndex = currentIndex;
  if (average > 29 && currentIndex > 0) nextIndex -= 1;
  else if (average < 17 && now - adaptiveFrameWindow.lastChangeAt > 14000 && currentIndex < tiers.length - 1) nextIndex += 1;
  if (nextIndex !== currentIndex) {
    adaptiveFrameWindow.lastChangeAt = now;
    applyPerformanceMode('auto', false, tiers[nextIndex]);
  }
  adaptiveFrameWindow = { startedAt: now, frames: 0, totalDelta: 0, lastChangeAt: adaptiveFrameWindow.lastChangeAt };
}

function restoreSavedView() {
  try {
    const saved = JSON.parse(localStorage.getItem('seven-last-view-v1') || 'null');
    if (!saved || ![saved.rx, saved.ry, saved.rz, saved.zoom].every(Number.isFinite)) return false;
    rx = targetRx = THREE.MathUtils.clamp(saved.rx, -Math.PI * 0.9, Math.PI * 0.9);
    ry = targetRy = THREE.MathUtils.euclideanModulo(saved.ry, Math.PI * 2);
    rz = targetRz = THREE.MathUtils.clamp(saved.rz, -Math.PI, Math.PI);
    zoom = targetZoom = THREE.MathUtils.clamp(saved.zoom, ZOOM_MIN, ZOOM_MAX);
    return true;
  } catch { return false; }
}

async function copyDiagnostics() {
  const info = {
    appVersion: APP_VERSION,
    online: navigator.onLine !== false,
    language: currentLanguage,
    theme: document.documentElement.dataset.theme || 'system',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    devicePixelRatio: window.devicePixelRatio || 1,
    webgl2: (() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } })(),
    modelLoaded: modelReady,
    performanceProfile: activePerformanceMode,
    userAgent: navigator.userAgent
  };
  try { await navigator.clipboard.writeText(JSON.stringify(info, null, 2)); notify(t('diagnosticsCopied')); }
  catch { notify(t('diagnosticsUnavailable')); }
}

function updateConnectionState() {
  const badge = $('#connection-state');
  if (!badge) return;
  const online = navigator.onLine !== false;
  badge.textContent = online ? t('connectionOnline') : t('connectionOffline');
  badge.classList.toggle('is-offline', !online);
  badge.setAttribute('aria-label', online ? t('connectionOnline') : t('connectionOffline'));
}

function persistCurrentView() {
  try {
    localStorage.setItem('seven-last-view-v1', JSON.stringify({ rx: targetRx, ry: targetRy, rz: targetRz, zoom: targetZoom, savedAt: Date.now() }));
  } catch { /* Local storage may be unavailable or full. */ }
}

function scheduleViewPersistence() {
  window.clearTimeout(viewSaveTimer);
  viewSaveTimer = window.setTimeout(persistCurrentView, 420);
}

function loadCinematicPoints() {
  try {
    const raw = JSON.parse(localStorage.getItem('seven-cinematic-points') || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 12).filter((point) => point &&
      Number.isFinite(point.rx) && Number.isFinite(point.ry) && Number.isFinite(point.rz) && Number.isFinite(point.zoom))
      .map((point, index) => ({
        label: String(point.label || `Vista ${index + 1}`).slice(0, 32),
        rx: THREE.MathUtils.clamp(point.rx, -Math.PI * 0.9, Math.PI * 0.9),
        ry: THREE.MathUtils.euclideanModulo(point.ry, Math.PI * 2),
        rz: THREE.MathUtils.clamp(point.rz, -Math.PI, Math.PI),
        zoom: THREE.MathUtils.clamp(point.zoom, 7, 24)
      }));
  } catch { return []; }
}

function t(key) {
  return translations[currentLanguage]?.[key] ?? translations['pt-BR'][key] ?? key;
}

function localizeGesture(name) {
  const keys = {
    'Palma aberta': 'gestureOpenPalm', 'Duas mãos': 'gestureTwoHands', 'Polegar': 'gestureThumb',
    'Punho fechado': 'gestureFist', 'V de paz': 'gesturePeace', 'Pinça': 'gesturePinch',
    'Indicador': 'gestureIndex', 'Três dedos': 'gestureThree', 'Indefinido': 'gestureUndefined'
  };
  return t(keys[name] || 'gestureUndefined');
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    const key = element.dataset.i18n;
    if (key && t(key)) element.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((element) => {
    const key = element.dataset.i18nAria;
    if (key && t(key)) element.setAttribute('aria-label', t(key));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((element) => {
    const key = element.dataset.i18nTitle;
    if (key && t(key)) element.setAttribute('title', t(key));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
    const key = element.dataset.i18nPlaceholder;
    if (key && t(key)) element.setAttribute('placeholder', t(key));
  });
  updateSpinControl();
  renderCinematicPoints();
  updatePartPickerLabels();
  updateIsolationControls();
  applyPerformanceMode(performancePreference, false);
  if (modelStatusKey) setModelStatus(modelStatusKey, modelStatusState);
  if (typeof syncFullscreenControls === 'function') syncFullscreenControls();
  if (cameraRunning) {
    $('#camera-button-label').textContent = t('deactivateCamera');
    $('#camera-settings-state').textContent = currentLanguage === 'en' ? 'ACTIVE' : currentLanguage === 'es' ? 'ACTIVA' : 'ATIVA';
    if (!handStates.length) {
      trackingState.textContent = t(hasCameraResult ? 'noHandsState' : 'activeWaiting');
      $('#tracking-title').textContent = t(hasCameraResult ? 'noHands' : 'waitingHands');
      $('#tracking-subtitle').textContent = t(hasCameraResult ? 'keepHandsVisible' : 'positionHands');
    } else {
      trackingState.textContent = `${handStates.length} ${handStates.length > 1 ? t('handsDetected') : t('handDetected')}`.toUpperCase();
      $('#tracking-title').textContent = `${handStates.length} ${handStates.length > 1 ? t('handsDetected') : t('handDetected')}`;
      $('#tracking-subtitle').textContent = t('realTimeTracking');
      $('#gesture').textContent = handStates.map((state) => localizeGesture(state.name)).join(' + ');
    }
  } else {
    $('#camera-button-label').textContent = t('activateCamera');
    $('#camera-settings-state').textContent = t('waiting');
    trackingState.textContent = t('inactive');
    $('#tracking-title').textContent = t('cameraOff');
    $('#tracking-subtitle').textContent = t('activateToBegin');
  }
  if (typeof updateCrossTabControls === 'function') updateCrossTabControls();
}

function setLanguagePreference(preference, persist = true) {
  if (!VALID_LANGUAGES.includes(preference)) {
    const select = $('#language-select');
    if (select) select.value = languagePreference;
    notify(t('invalidPreference'));
    return false;
  }
  languagePreference = preference;
  currentLanguage = resolveLanguage(preference);
  root.lang = currentLanguage;
  root.dataset.languagePreference = preference;
  if (persist) { safeStorageSet('seven-language', preference); broadcastPreference('language', preference); }
  const select = $('#language-select');
  if (select) select.value = preference;
  applyTranslations();
  return true;
}

function applyTheme(preference, persist = true) {
  if (!VALID_THEMES.includes(preference)) {
    const select = $('#theme-select');
    if (select) select.value = themePreference;
    notify(t('invalidPreference'));
    return false;
  }
  themePreference = preference;
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const resolved = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
  root.dataset.theme = resolved;
  root.dataset.themePreference = preference;
  document.querySelectorAll('[data-logo-light][data-logo-dark]').forEach((image) => {
    const target = resolved === 'dark' ? image.dataset.logoDark : image.dataset.logoLight;
    if (target && image.getAttribute('src') !== target) image.setAttribute('src', target);
  });
  const metaTheme = $('#theme-color-meta');
  if (metaTheme) metaTheme.setAttribute('content', resolved === 'dark' ? '#101010' : '#FFFFFF');
  const favicon = $('#theme-favicon');
  if (favicon) favicon.setAttribute('href', `./assets/favicon-${resolved}.svg`);
  if (persist) { safeStorageSet('seven-theme', preference); broadcastPreference('theme', preference); }
  const select = $('#theme-select');
  if (select) select.value = preference;
  return true;
}

function applyAccessibility() {
  root.classList.toggle('access-large-text', accessibilityPreferences.largeText);
  root.classList.toggle('access-high-contrast', accessibilityPreferences.highContrast);
  root.classList.toggle('access-reduced-motion', accessibilityPreferences.reducedMotion);
  $('#access-large-text').checked = accessibilityPreferences.largeText;
  $('#access-high-contrast').checked = accessibilityPreferences.highContrast;
  $('#access-reduced-motion').checked = accessibilityPreferences.reducedMotion;
  $('#sound-effects').checked = soundEffectsEnabled;
}

function initPreferenceControls() {
  applyTheme(themePreference, false);
  setLanguagePreference(languagePreference, false);
  applyAccessibility();
  applyPerformanceMode(performancePreference, false);
  $('#theme-select').value = themePreference;
  $('#language-select').value = languagePreference;
  $('#performance-mode').value = performancePreference;
  $('#gesture-sensitivity').value = gestureSensitivity;
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onSystemThemeChange = () => {
    if (themePreference === 'system') applyTheme('system', false);
  };
  if (media?.addEventListener) media.addEventListener('change', onSystemThemeChange);
  else media?.addListener?.(onSystemThemeChange);
  $('#theme-select').addEventListener('change', (event) => applyTheme(event.target.value));
  $('#language-select').addEventListener('change', (event) => setLanguagePreference(event.target.value));
  $('#performance-mode').addEventListener('change', (event) => {
    const selected = VALID_PERFORMANCE_MODES.includes(event.target.value) ? event.target.value : 'auto';
    applyPerformanceMode(selected, true);
    playUiSound('confirm');
  });
  const accessibilityBindings = [
    ['access-large-text', 'largeText', 'seven-access-large-text'],
    ['access-high-contrast', 'highContrast', 'seven-access-high-contrast'],
    ['access-reduced-motion', 'reducedMotion', 'seven-access-reduced-motion']
  ];
  accessibilityBindings.forEach(([id, key, storageKey]) => {
    $(`#${id}`).addEventListener('change', (event) => {
      accessibilityPreferences[key] = event.target.checked === true;
      safeStorageSet(storageKey, accessibilityPreferences[key]);
      applyAccessibility();
      broadcastPreference('accessibility', accessibilityPreferences);
    });
  });
  $('#gesture-sensitivity').addEventListener('change', (event) => {
    gestureSensitivity = ['low', 'normal', 'high'].includes(event.target.value) ? event.target.value : 'normal';
    safeStorageSet('seven-gesture-sensitivity', gestureSensitivity);
    broadcastPreference('gestureSensitivity', gestureSensitivity);
    playUiSound('confirm');
  });
  $('#sound-effects').addEventListener('change', (event) => {
    soundEffectsEnabled = event.target.checked === true;
    safeStorageSet('seven-sound-effects', soundEffectsEnabled);
    broadcastPreference('soundEffects', soundEffectsEnabled);
    if (soundEffectsEnabled) playUiSound('confirm');
  });
}

function updateSpinControl() {
  const button = $('#spin-toggle');
  const state = $('#spin-state');
  if (!button || !state) return;
  button.setAttribute('aria-pressed', String(autoRotate));
  button.classList.toggle('active', autoRotate);
  state.textContent = t(autoRotate ? 'rotationOnLabel' : 'rotationOffLabel');
}

function playUiSound(type = 'tick') {
  if (!soundEffectsEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    audioContext ||= new AudioContextClass();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    const tones = type === 'confirm' ? [620, 820] : type === 'toggle' ? [460, 680] : [540, 610];
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(tones[0], now);
    oscillator.frequency.exponentialRampToValueAtTime(tones[1], now + 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.018, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.13);
  } catch { /* Sound is optional and must never block the interface. */ }
}

function persistCinematicPoints() {
  safeStorageSet('seven-cinematic-points', JSON.stringify(cinematicPoints.slice(0, 12)));
  renderCinematicPoints();
}

function renderCinematicPoints() {
  const list = $('#cinematic-points');
  const count = $('#cinematic-count');
  const status = $('#cinematic-state');
  if (!list || !count || !status) return;
  count.textContent = `${cinematicPoints.length} / 12`;
  list.replaceChildren();
  cinematicPoints.forEach((point, index) => {
    const item = document.createElement('li');
    item.className = 'cinematic-point';
    const label = document.createElement('span');
    label.textContent = `${String(index + 1).padStart(2, '0')} · ${point.label}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.pointIndex = String(index);
    remove.textContent = '×';
    remove.setAttribute('aria-label', `${t('clearPoints')}: ${point.label}`);
    item.append(label, remove);
    list.append(item);
  });
  status.textContent = cinematicPoints.length ? `${cinematicPoints.length} ${t('pointsStored')}.` : t('noCinematicPoints');
}

function addCinematicPoint() {
  if (!modelReady || cinematicPoints.length >= 12) return;
  stopCinematic(false);
  const input = $('#cinematic-point-name');
  const label = String(input.value || '').trim().slice(0, 32) || `Vista ${cinematicPoints.length + 1}`;
  cinematicPoints.push({ label, rx, ry, rz, zoom });
  persistCinematicPoints();
  input.value = '';
  playUiSound('confirm');
  notify(t('pointAdded'));
}

function removeCinematicPoint(index) {
  if (!Number.isInteger(index) || index < 0 || index >= cinematicPoints.length) return;
  stopCinematic(false);
  cinematicPoints.splice(index, 1);
  persistCinematicPoints();
  playUiSound();
}

function clearCinematicPoints() {
  stopCinematic(false);
  cinematicPoints = [];
  persistCinematicPoints();
  playUiSound();
  notify(t('cinematicCleared'));
}

function startCinematic() {
  if (cinematicPoints.length < 2) {
    notify(t('needTwoPoints'));
    return;
  }
  setAutoRotate(false);
  cinematicActive = true;
  broadcastCinematicState(true);
  cinematicIndex = -1;
  cinematicHoldAt = 0;
  $('#cinematic-play').textContent = t('stopCinematic');
  $('#cinematic-play').setAttribute('aria-pressed', 'true');
  playUiSound('confirm');
  notify(t('cinematicStarted'));
  moveToNextCinematicPoint(performance.now());
}

function stopCinematic(showMessage = true) {
  if (!cinematicActive && !viewTween) return;
  cinematicActive = false;
  broadcastCinematicState(false);
  viewTween = null;
  targetRx = rx; targetRy = ry; targetRz = rz; targetZoom = zoom;
  $('#cinematic-play').textContent = t('playCinematic');
  $('#cinematic-play').setAttribute('aria-pressed', 'false');
  if (showMessage) notify(t('cinematicStopped'));
}

function moveToNextCinematicPoint(now) {
  if (!cinematicActive || cinematicPoints.length < 2) return;
  cinematicIndex = (cinematicIndex + 1) % cinematicPoints.length;
  const point = cinematicPoints[cinematicIndex];
  animateViewTo(point, 2100, () => { cinematicHoldAt = performance.now() + 650; });
}

function animateViewTo(view, duration = 950, onComplete = null) {
  if (!view) return;
  viewTween = {
    start: performance.now(), duration: accessibilityPreferences.reducedMotion ? 120 : duration,
    from: { rx, ry, rz, zoom },
    to: { rx: view.rx, ry: view.ry, rz: view.rz, zoom: view.zoom },
    secondaryOffset: compareMode ? { rx: secondaryRx - rx, ry: secondaryRy - ry, rz: secondaryRz - rz, zoom: secondaryZoom - zoom } : null,
    onComplete
  };
}

function updateViewTween(now) {
  if (!viewTween) return;
  const tween = viewTween;
  const progress = THREE.MathUtils.clamp((now - tween.start) / tween.duration, 0, 1);
  const eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
  for (const key of ['rx', 'ry', 'rz', 'zoom']) {
    const value = THREE.MathUtils.lerp(tween.from[key], tween.to[key], eased);
    if (key === 'rx') { rx = value; targetRx = value; }
    else if (key === 'ry') { ry = value; targetRy = value; }
    else if (key === 'rz') { rz = value; targetRz = value; }
    else { zoom = value; targetZoom = value; }
    if (compareMode && tween.secondaryOffset) {
      const secondaryValue = value + (tween.secondaryOffset[key] || 0);
      if (key === 'rx') { secondaryRx = secondaryValue; secondaryTargetRx = secondaryValue; }
      else if (key === 'ry') { secondaryRy = secondaryValue; secondaryTargetRy = secondaryValue; }
      else if (key === 'rz') { secondaryRz = secondaryValue; secondaryTargetRz = secondaryValue; }
      else { secondaryZoom = secondaryValue; secondaryTargetZoom = secondaryValue; }
    }
  }
  if (progress >= 1) {
    viewTween = null;
    scheduleViewPersistence();
    tween.onComplete?.();
  }
}

function checkPortraitPrompt() {
  const isMobilePortrait = window.matchMedia?.('(max-width: 850px) and (orientation: portrait)').matches;
  if (isMobilePortrait && !rotatePromptShown) {
    rotatePromptShown = true;
    notify(t('rotatePhone'));
  } else if (!isMobilePortrait) {
    rotatePromptShown = false;
  }
}

function openDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  dialogReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  requestAnimationFrame(() => (dialog.querySelector('button, select, input, [tabindex="0"]') || dialog).focus?.({ preventScroll: true }));
}

function closeDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
  requestAnimationFrame(() => { if (dialogReturnFocus?.isConnected) dialogReturnFocus.focus({ preventScroll: true }); dialogReturnFocus = null; });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
    const request = indexedDB.open('seven-speed-private-storage', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('crypto')) request.result.createObjectStore('crypto');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB error'));
  });
}

async function getConsentEncryptionKey() {
  if (!window.crypto?.subtle || !window.isSecureContext) throw new Error('WebCrypto requires a secure context');
  const db = await openDatabase();
  try {
    const existing = await new Promise((resolve, reject) => {
      const transaction = db.transaction('crypto', 'readonly');
      const request = transaction.objectStore('crypto').get('consent-aes-key');
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
    if (existing) return existing;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('crypto', 'readwrite');
      transaction.objectStore('crypto').put(key, 'consent-aes-key');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    return key;
  } finally { db.close(); }
}

function bytesToBase64(bytes) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

async function encryptConsent(record) {
  const key = await getConsentEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = new TextEncoder().encode(JSON.stringify(record));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload));
  const packed = new Uint8Array(iv.length + cipher.length);
  packed.set(iv, 0);
  packed.set(cipher, iv.length);
  if (!safeStorageSet('seven-consent-v1', bytesToBase64(packed))) throw new Error('Could not persist encrypted consent');
  try { localStorage.removeItem('seven-consent-fallback'); } catch { /* Storage can be restricted. */ }
}

async function decryptConsent() {
  const encoded = (() => { try { return localStorage.getItem('seven-consent-v1'); } catch { return null; } })();
  if (!encoded) return null;
  const packed = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  if (packed.length <= 12) throw new Error('Invalid encrypted consent record');
  const key = await getConsentEncryptionKey();
  const iv = packed.slice(0, 12);
  const cipher = packed.slice(12);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  return JSON.parse(new TextDecoder().decode(clear));
}

function validateConsentRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return {
    essential: true,
    analytics: value.analytics === true,
    marketing: value.marketing === true,
    savedAt: Number.isFinite(value.savedAt) ? value.savedAt : Date.now()
  };
}

async function loadConsent() {
  try {
    const encrypted = validateConsentRecord(await decryptConsent());
    if (encrypted) return encrypted;
  } catch { /* An unreadable or unavailable encrypted record is not trusted. */ }
  try {
    const fallback = JSON.parse(localStorage.getItem('seven-consent-fallback') || 'null');
    return validateConsentRecord(fallback);
  } catch { return null; }
}

async function saveConsent(analytics, marketing) {
  const record = {
    essential: true,
    analytics: analytics === true,
    marketing: marketing === true,
    savedAt: Date.now()
  };
  cookieConsent = record;
  try {
    await encryptConsent(record);
  } catch {
    // Only non-sensitive consent flags are stored in the fallback record.
    safeStorageSet('seven-consent-fallback', JSON.stringify(record));
  }
  consentKnown = true;
  $('#cookie-preferences-inline')?.classList.add('hidden');
  $('#open-cookie-settings')?.setAttribute('aria-expanded', 'false');
  notify(t('consentSaved'));
  broadcastPreference('consent', record);
}

async function initCookieConsent() {
  cookieConsent = await loadConsent();
  consentKnown = Boolean(cookieConsent);
}

function showCookieSettings() {
  $('#consent-analytics').checked = cookieConsent?.analytics === true;
  $('#consent-marketing').checked = cookieConsent?.marketing === true;
  const panel = $('#cookie-preferences-inline');
  const opening = panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !opening);
  $('#open-cookie-settings').setAttribute('aria-expanded', String(opening));
  if (opening) panel.scrollIntoView({ behavior: accessibilityPreferences.reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
}

async function toggleFullscreen(target, mode) {
  try {
    if (document.fullscreenElement === target) {
      await document.exitFullscreen();
      return;
    }
    if (document.fullscreenElement) await document.exitFullscreen();
    if (!target.requestFullscreen) throw new Error('Fullscreen API unavailable');
    await target.requestFullscreen();
    activeFullscreenMode = mode;
  } catch {
    notify(t('fullscreenUnavailable'));
  }
}

function syncFullscreenControls() {
  const full = document.fullscreenElement;
  activeFullscreenMode = full === viewport ? 'model' : full === $('#viewer-frame') ? 'viewer' : null;
  if (activeFullscreenMode === 'model') {
    viewport.classList.remove('fullscreen-cursor-hidden', 'fullscreen-hint-dismissed');
    revealFullscreenCursor();
  } else {
    if (captureModeActive) exitCaptureMode();
    viewport.classList.remove('fullscreen-cursor-hidden', 'fullscreen-hint-dismissed');
    window.clearTimeout(fullscreenCursorTimer);
    window.clearTimeout(fullscreenHintTimer);
    window.clearTimeout(fullscreenEscapeTimer);
  }
  $('#fullscreen').setAttribute('aria-pressed', String(activeFullscreenMode === 'viewer'));
  $('#fullscreen-view').setAttribute('aria-pressed', String(activeFullscreenMode === 'model'));
  $('#fullscreen').textContent = activeFullscreenMode === 'viewer' ? t('fullscreenExit') : t('fullscreenAll');
  $('#fullscreen-view').textContent = activeFullscreenMode === 'model' ? t('fullscreenExit') : t('fullscreenModel');
  $('#fullscreen').setAttribute('aria-label', activeFullscreenMode === 'viewer' ? t('fullscreenExit') : t('fullscreenAll'));
  $('#fullscreen-view').setAttribute('aria-label', activeFullscreenMode === 'model' ? t('fullscreenExit') : t('fullscreenModel'));
}

function setModelStatus(labelKey, state = '') {
  modelStatusKey = labelKey;
  modelStatusState = state;
  modelStatus.className = `model-status ${state}`.trim();
  modelStatus.replaceChildren();
  const indicator = document.createElement('span');
  indicator.className = 'status-indicator';
  const label = t(labelKey) || String(labelKey);
  modelStatus.append(indicator, document.createTextNode(` ${label}`));
}

function showSiteLoading() {
  if (!siteLoadingPanel) return;
  siteLoadingPanel.classList.remove('hidden', 'is-hiding');
  if (siteLoadingProgress) siteLoadingProgress.style.width = '0%';
  if (siteLoadingDetail) siteLoadingDetail.textContent = t('siteLoadingDetail');
}

function hideSiteLoading() {
  if (!siteLoadingPanel || siteLoadingPanel.classList.contains('hidden')) return;
  siteLoadingPanel.classList.add('is-hiding');
  window.setTimeout(() => siteLoadingPanel.classList.add('hidden'), 520);
}

function showSiteError(message) {
  if (siteErrorDetail) siteErrorDetail.textContent = message || t('modelErrorDescription');
  hideSiteLoading();
  siteErrorPanel?.classList.remove('hidden');
  document.documentElement.classList.add('site-error-active');
}

function hideSiteError() {
  siteErrorPanel?.classList.add('hidden');
  document.documentElement.classList.remove('site-error-active');
}

function showModelError(message) {
  const detail = message || t('modelErrorDescription');
  modelErrorDetail.textContent = detail;
  modelError.classList.remove('hidden');
  loadingPanel.classList.add('hidden');
  setModelStatus('modelFailed', 'error');
  showSiteError(detail);
}

function createScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080808);
  scene.fog = new THREE.Fog(0x080808, 18, 43);

  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1200);
  camera.position.set(0, 2.4, ZOOM_DEFAULT);
  camera.lookAt(0, 0, 0);
  secondaryCamera = new THREE.PerspectiveCamera(38, 1, 0.1, 1200);
  secondaryCamera.position.copy(camera.position);
  secondaryCamera.lookAt(0, 0, 0);

  const compact = window.matchMedia('(max-width: 850px)').matches;
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
    stencil: false,
    depth: true
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.05 : 1.35));
  renderer.setSize(viewport.clientWidth, viewport.clientHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.localClippingEnabled = true;
  renderer.domElement.className = 'three-canvas';
  renderer.domElement.setAttribute('aria-label', t('viewportLabel'));
  viewport.prepend(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    webglContextLost = true;
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    showModelError(t('webglLost'));
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    webglContextLost = false;
    showSiteLoading();
    modelError.classList.add('hidden');
    loadModel();
    updateRenderActivity();
  }, false);

  // Neutral studio reflections generated locally; no external HDR download.
  try {
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmremGenerator.fromScene(room, 0.04).texture;
    scene.environment = environment;
    room.dispose?.();
    pmremGenerator.dispose();
  } catch (error) {
    console.warn('Ambiente de estúdio indisponível; usando iluminação direta.', error);
  }

  scene.add(new THREE.HemisphereLight(0xffffff, 0x262a30, 1.3));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
  shadowLight = keyLight;
  keyLight.position.set(7, 9, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 48;
  keyLight.shadow.camera.left = -10;
  keyLight.shadow.camera.right = 10;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -10;
  keyLight.shadow.bias = -0.00012;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 0.9);
  fillLight.position.set(-8, 3, -7);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xe5edf5, 0.42);
  rimLight.position.set(0, 5, -9);
  scene.add(rimLight);
  const frontLight = new THREE.PointLight(0xffffff, 0.42, 60);
  frontLight.position.set(0, 1, 11);
  scene.add(frontLight);

  gridHelper = new THREE.GridHelper(26, 26, 0x5c5c5c, 0x292929);
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.16;
  gridHelper.position.y = -4.7;
  scene.add(gridHelper);

  // A light contact receiver. The transparent ShadowMaterial keeps it visually quiet.
  contactShadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.14 })
  );
  contactShadowPlane.rotation.x = -Math.PI / 2;
  contactShadowPlane.position.y = -4.69;
  contactShadowPlane.receiveShadow = true;
  contactShadowPlane.renderOrder = 1;
  scene.add(contactShadowPlane);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  applyPerformanceMode(performancePreference, false);

  modelGroup = new THREE.Group();
  modelGroup.name = 'Seven Speed — modelo 3D';
  scene.add(modelGroup);
  secondaryModelGroup = new THREE.Group();
  secondaryModelGroup.name = 'Seven Speed — comparação B';
  secondaryModelGroup.visible = false;
  scene.add(secondaryModelGroup);
  raycaster = new THREE.Raycaster();

  resizeRenderer();
  window.addEventListener('resize', scheduleRendererResize, { passive: true });
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(scheduleRendererResize);
    observer.observe(viewport);
  }
  bindViewportControls();
  if ('IntersectionObserver' in window) {
    renderObserver = new IntersectionObserver((entries) => {
      viewportVisible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0.03);
      updateRenderActivity();
    }, { threshold: [0, 0.03, 0.1] });
    renderObserver.observe(viewport);
  }
  document.addEventListener('visibilitychange', updateRenderActivity);
  window.addEventListener('resize', checkPortraitPrompt, { passive: true });
  window.addEventListener('orientationchange', checkPortraitPrompt, { passive: true });
  if (!('IntersectionObserver' in window)) {
    const checkVisibilityFallback = () => {
      const rect = viewport.getBoundingClientRect();
      viewportVisible = rect.bottom > 0 && rect.top < window.innerHeight;
      updateRenderActivity();
    };
    window.addEventListener('scroll', checkVisibilityFallback, { passive: true });
  }
  checkPortraitPrompt();
  updateRenderActivity();
}

function scheduleRendererResize() {
  if (resizeFrameId) return;
  resizeFrameId = requestAnimationFrame(() => {
    resizeFrameId = 0;
    resizeRenderer();
    if (compareMode) {
      const mobile = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
      if (mobile) activeCompareSide = compareMobileSide;
    }
  });
}

function resizeRenderer() {
  if (!renderer || !camera) return;
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  const mobileCompare = compareMode && window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
  const leftWidth = mobileCompare ? width : (compareMode ? Math.floor(width / 2) : width);
  const rightWidth = mobileCompare ? width : (compareMode ? width - leftWidth : width);
  camera.aspect = leftWidth / height;
  camera.updateProjectionMatrix();
  if (secondaryCamera) {
    secondaryCamera.aspect = rightWidth / height;
    secondaryCamera.updateProjectionMatrix();
  }
  const profile = getPerformanceProfile();
  const compact = window.matchMedia('(max-width: 850px)').matches;
  const pixelRatioCap = cameraRunning ? (profile.compactCameraPixelRatio && compact ? profile.compactCameraPixelRatio : profile.cameraPixelRatio) : (profile.compactPixelRatio && compact ? profile.compactPixelRatio : profile.pixelRatio);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.setSize(width, height, false);
  updateZoomControls();
}

function markUserInteraction() {
  autoRotateResumeAt = performance.now() + 2000;
  scheduleViewPersistence();
  if (cinematicActive) stopCinematic(false);
}

function dismissViewportHint() {
  const hint = $('#viewport-hint');
  if (hint && !hint.classList.contains('dismissed')) hint.classList.add('dismissed');
}

function updateZoomControls() {
  const zoomIn = $('#zoom-in');
  const zoomOut = $('#zoom-out');
  if (!zoomIn || !zoomOut) return;
  const selectedZoom = compareMode && !compareSync && activeCompareSide === 1 ? secondaryTargetZoom : targetZoom;
  const atNearLimit = selectedZoom <= ZOOM_MIN + 0.015;
  const atFarLimit = selectedZoom >= ZOOM_MAX - 0.015;
  zoomIn.disabled = !modelReady || atNearLimit;
  zoomOut.disabled = !modelReady || atFarLimit;
  zoomIn.setAttribute('aria-disabled', String(zoomIn.disabled));
  zoomOut.setAttribute('aria-disabled', String(zoomOut.disabled));
  const readout = $('#zoom-readout');
  if (readout) readout.textContent = `${(ZOOM_DEFAULT / selectedZoom).toFixed(1).replace('.', ',')}×`;
}

function restoreHighlightedMesh() {
  if (!highlightedMesh || !highlightedOriginalMaterial) return;
  const replacement = highlightedMesh.material;
  const materials = Array.isArray(replacement) ? replacement : [replacement];
  materials.forEach((material) => material?.dispose?.());
  highlightedMesh.material = highlightedOriginalMaterial;
  highlightedMesh = null;
  highlightedOriginalMaterial = null;
}

function highlightMesh(mesh) {
  restoreHighlightedMesh();
  if (!mesh?.material) return;
  highlightedMesh = mesh;
  highlightedOriginalMaterial = mesh.material;
  const applyHighlight = (material) => {
    const clone = material.clone();
    if (clone.emissive) {
      clone.emissive.set(0x260303);
      clone.emissiveIntensity = Math.max(Number(clone.emissiveIntensity || 0), 0.075);
    }
    clone.needsUpdate = true;
    return clone;
  };
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map(applyHighlight) : applyHighlight(mesh.material);
}

function buildModelMeshList() {
  const picker = $('#part-picker');
  if (!picker || !loadedModel) return;
  restoreHighlightedMesh();
  modelMeshes = [];
  selectedMesh = null;
  selectedMeshIndex = -1;
  isolationActive = false;
  picker.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = t('selectPart');
  picker.append(placeholder);
  const secondaryMeshes = [];
  secondaryModel?.traverse((object) => { if (object.isMesh && object.geometry) secondaryMeshes.push(object); });
  loadedModel.traverse((object) => {
    if (!object.isMesh || !object.geometry) return;
    const index = modelMeshes.length;
    const entry = { mesh: object, secondaryMesh: secondaryMeshes[index] || null, index, initialVisible: object.visible !== false };
    modelMeshes.push(entry);
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = `${t('partOption')} ${String(index + 1).padStart(2, '0')}`;
    picker.append(option);
  });
  updatePartPickerLabels();
  updateIsolationControls();
}

function updatePartPickerLabels() {
  const picker = $('#part-picker');
  if (!picker) return;
  Array.from(picker.options).forEach((option, index) => {
    if (index === 0) option.textContent = t('selectPart');
    else option.textContent = `${t('partOption')} ${String(index).padStart(2, '0')}`;
  });
}

function updateIsolationControls() {
  const selectedLabel = $('#selected-part-label');
  const isolateButton = $('#isolate-part');
  const restoreButton = $('#restore-parts');
  if (selectedLabel) selectedLabel.textContent = selectedMeshIndex >= 0 ? `${t('selectedPart')}: ${t('partOption')} ${String(selectedMeshIndex + 1).padStart(2, '0')}` : t('noPartSelected');
  if (isolateButton) isolateButton.disabled = !selectedMesh;
  if (restoreButton) restoreButton.disabled = !isolationActive;
}

function selectModelMesh(mesh) {
  if (!mesh) return;
  restoreHighlightedMesh();
  selectedMesh = mesh;
  selectedMeshIndex = modelMeshes.findIndex((entry) => entry.mesh === mesh);
  if (selectedMeshIndex >= 0) $('#part-picker').value = String(selectedMeshIndex);
  highlightMesh(mesh);
  updateIsolationControls();
  playUiSound('tick');
}

function selectMeshAt(clientX, clientY) {
  if (!raycaster || !camera || !modelMeshes.length) return;
  const rect = viewport.getBoundingClientRect();
  const mobile = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
  const side = compareMode ? (mobile ? compareMobileSide : (clientX >= rect.left + rect.width / 2 ? 1 : 0)) : 0;
  activeCompareSide = side;
  const usingSecondary = compareMode && side === 1;
  const hitCamera = usingSecondary ? secondaryCamera : camera;
  const hitGroup = usingSecondary ? secondaryModelGroup : modelGroup;
  const viewLeft = !compareMode || mobile || side === 0 ? rect.left : rect.left + rect.width / 2;
  const viewWidth = compareMode && !mobile ? rect.width / 2 : rect.width;
  const pointer = new THREE.Vector2(((clientX - viewLeft) / viewWidth) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  hitGroup?.updateMatrixWorld(true);
  hitCamera.updateMatrixWorld(true);
  raycaster.setFromCamera(pointer, hitCamera);
  const visibleMeshes = modelMeshes.map((entry) => usingSecondary ? entry.secondaryMesh : entry.mesh).filter((mesh) => mesh?.visible);
  const hits = raycaster.intersectObjects(visibleMeshes, false);
  if (hits.length) {
    const canonicalEntry = modelMeshes.find((entry) => (usingSecondary ? entry.secondaryMesh : entry.mesh) === hits[0].object);
    if (canonicalEntry) selectModelMesh(canonicalEntry.mesh);
  } else notify(t('selectPartFirst'));
}

function setPickMode(enabled) {
  pickModeActive = enabled === true;
  if (pickModeActive && isolationActive) restoreAllModelMeshes(true);
  viewport.classList.toggle('part-pick-mode', pickModeActive);
  $('#select-part-mode').setAttribute('aria-pressed', String(pickModeActive));
  $('#select-part-mode').textContent = t(pickModeActive ? 'pickModeActive' : 'pickOnModel');
  notify(t(pickModeActive ? 'partSelectionEnabled' : 'partSelectionDisabled'));
}

function isolateSelectedMesh() {
  if (!selectedMesh) { notify(t('selectPartFirst')); return; }
  restoreHighlightedMesh();
  modelMeshes.forEach(({ mesh, secondaryMesh }) => { const visible = mesh === selectedMesh; mesh.visible = visible; if (secondaryMesh) secondaryMesh.visible = visible; });
  isolationActive = true;
  updateIsolationControls();
  markUserInteraction();
  playUiSound('confirm');
  notify(t('partIsolated'));
}

function restoreAllModelMeshes(silent = false) {
  modelMeshes.forEach(({ mesh, secondaryMesh, initialVisible }) => { mesh.visible = initialVisible; if (secondaryMesh) secondaryMesh.visible = initialVisible; });
  isolationActive = false;
  updateIsolationControls();
  if (selectedMesh) highlightMesh(selectedMesh);
  if (!silent) { playUiSound('tick'); notify(t('allPartsVisible')); }
}

function getMaterialOriginalClipping(material) {
  if (!clippingMaterials.has(material)) {
    clippingMaterials.set(material, Array.isArray(material.clippingPlanes) ? [...material.clippingPlanes] : null);
  }
  return clippingMaterials.get(material);
}

function applyClippingToMaterials(enabled) {
  if (!loadedModel) return;
  [loadedModel, secondaryModel].filter(Boolean).forEach((rootModel) => rootModel.traverse((object) => {
    if (!object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      const original = getMaterialOriginalClipping(material);
      material.clippingPlanes = enabled ? [...(original || []), clippingPlane] : (original ? [...original] : null);
      material.clipShadows = enabled;
      material.needsUpdate = true;
    });
  }));
}

function updateClippingPlane() {
  if (!loadedModel || !clippingEnabled) return;
  clippingAxis = ['x', 'y', 'z'].includes($('#clip-axis').value) ? $('#clip-axis').value : 'x';
  const percent = Number($('#clip-position').value);
  modelGroup?.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(loadedModel);
  const axisMin = bounds.min[clippingAxis];
  const axisMax = bounds.max[clippingAxis];
  const axisCenter = (axisMin + axisMax) * 0.5;
  const coordinate = axisCenter + (THREE.MathUtils.clamp(percent, -50, 50) / 100) * (axisMax - axisMin);
  const normal = new THREE.Vector3(clippingAxis === 'x' ? 1 : 0, clippingAxis === 'y' ? 1 : 0, clippingAxis === 'z' ? 1 : 0);
  const point = new THREE.Vector3(bounds.getCenter(new THREE.Vector3()).x, bounds.getCenter(new THREE.Vector3()).y, bounds.getCenter(new THREE.Vector3()).z);
  point[clippingAxis] = coordinate;
  clippingPlane.setFromNormalAndCoplanarPoint(normal, point);
  const output = $('#clip-position-value');
  if (output) output.textContent = `${percent}%`;
  applyClippingToMaterials(true);
}

function setClippingEnabled(enabled) {
  clippingEnabled = enabled === true;
  if (renderer) renderer.localClippingEnabled = true;
  $('#clip-enabled').checked = clippingEnabled;
  $('#clip-position').disabled = !clippingEnabled;
  $('#clip-axis').disabled = !clippingEnabled;
  if (clippingEnabled) updateClippingPlane();
  else applyClippingToMaterials(false);
}

function resetClipping() {
  setClippingEnabled(false);
  $('#clip-position').value = '0';
  $('#clip-position-value').textContent = '0%';
  $('#clip-axis').value = 'x';
  clippingAxis = 'x';
  playUiSound('tick');
}

function revealFullscreenCursor() {
  if (activeFullscreenMode !== 'model') return;
  viewport.classList.remove('fullscreen-cursor-hidden', 'fullscreen-hint-dismissed');
  window.clearTimeout(fullscreenCursorTimer);
  window.clearTimeout(fullscreenHintTimer);
  window.clearTimeout(fullscreenEscapeTimer);
  fullscreenEscapeTimer = window.setTimeout(() => viewport.classList.add('fullscreen-hint-dismissed'), 3600);
  fullscreenCursorTimer = window.setTimeout(() => viewport.classList.add('fullscreen-cursor-hidden'), 2600);
  fullscreenHintTimer = window.setTimeout(() => viewport.classList.add('fullscreen-hint-dismissed'), 3600);
}

function updateModelProgress(loaded, total = 0) {
  const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : null;
  const transferred = (loaded / (1024 * 1024)).toFixed(1);
  const text = percent === null ? `${t('transferred')} ${transferred} MB…` : `${t('loadingFile')} ${percent}%`;
  loadingDetail.textContent = text;
  if (siteLoadingDetail) siteLoadingDetail.textContent = text;
  const progress = percent === null ? 0 : percent;
  const progressBar = $('#loading-progress-bar');
  if (progressBar) {
    progressBar.style.width = `${progress}%`;
    progressBar.parentElement?.setAttribute('aria-valuenow', String(progress));
  }
  if (siteLoadingProgress) {
    siteLoadingProgress.style.width = `${progress}%`;
    siteLoadingProgress.parentElement?.setAttribute('aria-valuenow', String(progress));
  }
}

function disposeLoadedGLTF(gltf) {
  const sceneToDispose = gltf?.scene;
  if (!sceneToDispose) return;
  sceneToDispose.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
}

function handleLoadedGLTF(gltf, sequence) {
  if (sequence !== modelLoadSequence) { disposeLoadedGLTF(gltf); return; }
  loadedModel = gltf.scene;
  const bounds = new THREE.Box3().setFromObject(loadedModel);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const largestDimension = Math.max(size.x, size.y, size.z);

  if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
    showModelError(t('modelInvalid'));
    return;
  }

  const fitScale = 8.3 / largestDimension;
  loadedModel.scale.setScalar(fitScale);
  loadedModel.position.copy(center).multiplyScalar(-fitScale);
  loadedModel.updateMatrixWorld(true);
  const normalizedBounds = new THREE.Box3().setFromObject(loadedModel);
  const floorY = normalizedBounds.min.y - 0.025;

  const deviceAnisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 1;
  const qualityAnisotropy = activePerformanceMode === 'ultra' ? deviceAnisotropy : activePerformanceMode === 'high' ? Math.min(8, deviceAnisotropy) : activePerformanceMode === 'standard' ? Math.min(4, deviceAnisotropy) : activePerformanceMode === 'low' ? Math.min(2, deviceAnisotropy) : 1;
  loadedModel.traverse((object) => {
    if (!object.isMesh) return;
    object.frustumCulled = true;
    object.castShadow = true;
    object.receiveShadow = false;
    if (object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if ('envMapIntensity' in material) material.envMapIntensity = 0.62;
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((key) => {
          const texture = material[key];
          if (texture && 'anisotropy' in texture && texture.anisotropy < qualityAnisotropy) {
            texture.anisotropy = qualityAnisotropy;
            texture.needsUpdate = true;
          }
        });
        material.needsUpdate = true;
      });
    }
  });

  if (contactShadowPlane) contactShadowPlane.position.y = floorY;
  if (gridHelper) gridHelper.position.y = floorY - 0.035;
  modelGroup.add(loadedModel);
  if (secondaryModelGroup) {
    if (secondaryModel) secondaryModelGroup.remove(secondaryModel);
    secondaryModel = loadedModel.clone(true);
    secondaryModelGroup.add(secondaryModel);
    secondaryModelGroup.visible = compareMode;
  }
  modelGroup.rotation.set(rx, ry, rz);
  lastShadowRotation = { rx, ry, rz };
  lastShadowUpdateAt = performance.now();
  if (renderer?.shadowMap) renderer.shadowMap.needsUpdate = true;
  clippingMaterials = new WeakMap();
  buildModelMeshList();
  if (clippingEnabled) updateClippingPlane();
  modelReady = true;
  window.sevenSpeedDebug?.('model-ready', { meshes: modelMeshes.length, version: APP_VERSION });
  setModelStatus('modelReady', 'ready');
  updateZoomControls();
  loadingPanel.classList.add('is-fading');
  window.setTimeout(() => loadingPanel.classList.add('hidden'), 340);
  hideSiteLoading();
  hideSiteError();
  viewport.classList.add('model-ready');
  $('#viewport-hint').classList.remove('hidden', 'dismissed');
  window.dispatchEvent(new CustomEvent('seven-speed:model-ready'));
  notify(t('modelReady'));
}

async function createConfiguredGLTFLoader(buffer) {
  const documentJSON = readGLBJSON(buffer);
  const extensions = new Set([...(documentJSON.extensionsUsed || []), ...(documentJSON.extensionsRequired || [])]);
  const loader = new GLTFLoader();
  const decoderResources = [];

  if (extensions.has('KHR_draco_mesh_compression')) {
    const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
    const draco = new DRACOLoader();
    draco.setDecoderPath(new URL('./assets/draco/', document.baseURI).href);
    loader.setDRACOLoader(draco);
    decoderResources.push(draco);
  }

  if (extensions.has('KHR_texture_basisu')) {
    const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js');
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath(new URL('./assets/basis/', document.baseURI).href);
    ktx2.detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
    decoderResources.push(ktx2);
  }

  return {
    loader,
    dispose() { decoderResources.forEach((resource) => resource.dispose?.()); }
  };
}

function modelCandidates() {
  const mode = new URLSearchParams(window.location.search).get('glb');
  if (mode === 'original') return [ORIGINAL_MODEL_URL];
  const features = window.SEVEN_FEATURES || {};
  if (mode === 'optimized' || features.optimizedModelEnabled === true) {
    return [OPTIMIZED_MODEL_URL, ORIGINAL_MODEL_URL];
  }
  return [ORIGINAL_MODEL_URL];
}

async function loadModel() {
  const sequence = ++modelLoadSequence;
  modelLoadController?.abort();
  const controller = new AbortController();
  modelLoadController = controller;
  window.sevenSpeedDebug?.('model-load-start', { version: APP_VERSION });

  if (loadedModel) {
    if (secondaryModel && secondaryModelGroup) secondaryModelGroup.remove(secondaryModel);
    secondaryModel = null;
    restoreHighlightedMesh();
    modelMeshes.forEach(({ mesh, secondaryMesh, initialVisible }) => {
      mesh.visible = initialVisible;
      if (secondaryMesh) secondaryMesh.visible = initialVisible;
    });
    isolationActive = false;
    applyClippingToMaterials(false);
    modelMeshes = [];
    selectedMesh = null;
    selectedMeshIndex = -1;
    modelGroup.remove(loadedModel);
    loadedModel.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    loadedModel = null;
  }

  modelReady = false;
  setPickMode(false);
  viewport.classList.remove('model-ready');
  modelError.classList.add('hidden');
  hideSiteError();
  showSiteLoading();
  loadingPanel.classList.remove('hidden', 'is-fading');
  loadingDetail.textContent = t('modelLoadingDetail');
  updateModelProgress(0, 0);
  setModelStatus('loadingModel');

  try {
    await (window.sevenFeaturesReady || Promise.resolve());
    const candidates = modelCandidates();
    let lastError = null;

    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += 1) {
      const candidatePath = candidates[candidateIndex];
      let modelURL;
      try {
        modelURL = resolveSameOriginModelURL(candidatePath, document.baseURI);
        modelURL.searchParams.set('v', APP_VERSION);
      } catch (error) {
        lastError = error;
        continue;
      }

      try {
        loadingDetail.textContent = candidatePath === OPTIMIZED_MODEL_URL
          ? t('loadingOptimizedModel') || 'Carregando modelo otimizado…'
          : t('modelLoadingDetail');
        const buffer = await fetchGLBWithRetry(modelURL, {
          signal: controller.signal,
          retries: 1,
          retryDelayMs: 450,
          timeoutMs: 55_000,
          onProgress: (loaded, total) => updateModelProgress(loaded, total)
        });

        if (sequence !== modelLoadSequence) return;
        updateModelProgress(buffer.byteLength, buffer.byteLength);
        const configured = await createConfiguredGLTFLoader(buffer);
        try {
          const resourceBase = new URL('.', modelURL).href;
          const gltf = await new Promise((resolve, reject) => configured.loader.parse(buffer, resourceBase, resolve, reject));
          if (sequence !== modelLoadSequence) {
            disposeLoadedGLTF(gltf);
            return;
          }
          activeModelVariant = candidatePath === OPTIMIZED_MODEL_URL ? 'optimized' : 'original';
          handleLoadedGLTF(gltf, sequence);
          window.sevenSpeedDebug?.('model-source-selected', { variant: activeModelVariant, bytes: buffer.byteLength });
          return;
        } finally {
          configured.dispose();
        }
      } catch (error) {
        if (sequence !== modelLoadSequence || controller.signal.aborted || error?.name === 'AbortError') return;
        lastError = error;
        if (candidatePath === OPTIMIZED_MODEL_URL && candidates[candidateIndex + 1] === ORIGINAL_MODEL_URL) {
          window.sevenSpeedDebug?.('optimized-model-fallback', { reason: String(error?.message || error) });
          console.warn('[SEVEN SPEED] Modelo otimizado indisponível; usando GLB original.', error);
          updateModelProgress(0, 0);
          continue;
        }
        break;
      }
    }

    if (sequence !== modelLoadSequence || controller.signal.aborted) return;
    const message = lastError?.name === 'TimeoutError'
      ? t('modelTimeout')
      : lastError?.message?.includes('signature') || lastError?.message?.includes('document')
        ? t('modelInvalid')
        : Number(lastError?.status) === 404 ? t('modelHttpError') : t('modelErrorDescription');
    window.sevenSpeedDebug?.('model-load-failed', {
      message: String(lastError?.message || lastError),
      status: lastError?.status || 0
    });
    console.error('[SEVEN SPEED] GLB load failed:', lastError);
    showModelError(message);
  } catch (error) {
    if (error?.name !== 'AbortError') {
      console.error('[SEVEN SPEED] Unexpected model load failure:', error);
      showModelError(t('modelErrorDescription'));
    }
  } finally {
    if (modelLoadController === controller) modelLoadController = null;
  }
}

function updateRenderActivity() {
  const shouldRun = Boolean(renderer) && !document.hidden && viewportVisible && !window.__sevenSpeedFallbackActive;
  if (!shouldRun || webglContextLost) {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    if (cameraLoopId) window.clearTimeout(cameraLoopId);
    cameraLoopId = 0;
    if (cameraFrameCallbackId && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(cameraFrameCallbackId);
    cameraFrameCallbackId = 0;
    return;
  }
  if (!animationFrame) {
    lastFrame = performance.now();
    animationFrame = requestAnimationFrame(animate);
  }
  if (cameraRunning) scheduleCameraFrame();
}

function cameraProcessingTick(now = performance.now()) {
  if (!cameraRunning || document.hidden || !viewportVisible) return;
  processCameraFrame(now);
}

function animate() {
  animationFrame = 0;
  if (!renderer || !scene || !camera || webglContextLost || document.hidden || !viewportVisible || window.__sevenSpeedFallbackActive) return;
  const now = performance.now();
  const delta = Math.min(48, now - lastFrame);
  lastFrame = now;
  updateAdaptivePerformance(delta, now);

  updateViewTween(now);
  if (cinematicActive && !viewTween && now >= cinematicHoldAt) moveToNextCinematicPoint(now);
  if (autoRotate && modelReady && !viewTween && !cinematicActive && now >= autoRotateResumeAt) {
    const rotationStep = delta * 0.00022;
    targetRy += rotationStep;
    if (compareMode) secondaryTargetRy += rotationStep;
  }
  if (!pointerDown && (Math.abs(inertiaVelocityX) > 0.00015 || Math.abs(inertiaVelocityY) > 0.00015)) {
    const frameScale = delta / 16.67;
    const inertiaSides = compareMode ? (compareSync ? [0, 1] : [activeCompareSide]) : [0];
    inertiaSides.forEach((side) => {
      if (side === 0) {
        targetRy += inertiaVelocityX * frameScale;
        targetRx = THREE.MathUtils.clamp(targetRx + inertiaVelocityY * frameScale, -Math.PI * 0.9, Math.PI * 0.9);
      } else {
        secondaryTargetRy += inertiaVelocityX * frameScale;
        secondaryTargetRx = THREE.MathUtils.clamp(secondaryTargetRx + inertiaVelocityY * frameScale, -Math.PI * 0.9, Math.PI * 0.9);
      }
    });
    const damping = Math.exp(-delta / 105);
    inertiaVelocityX *= damping;
    inertiaVelocityY *= damping;
  } else if (Math.abs(inertiaVelocityX) <= 0.00015 && Math.abs(inertiaVelocityY) <= 0.00015) {
    inertiaVelocityX = 0;
    inertiaVelocityY = 0;
  }
  if (!viewTween) {
    rx += (targetRx - rx) * 0.09;
    ry += (targetRy - ry) * 0.09;
    rz += (targetRz - rz) * 0.09;
    zoom += (targetZoom - zoom) * 0.1;
  }
  const cameraFraming = Math.pow(Math.max(1, 1.18 / Math.max(0.35, camera.aspect)), 0.34);
  camera.position.z = zoom * cameraFraming;
  camera.position.y += (2.4 * cameraFraming - camera.position.y) * 0.04;
  camera.lookAt(0, 0, 0);
  if (modelGroup) {
    modelGroup.rotation.set(rx, ry, rz);
    const shadowMoved = !lastShadowRotation ||
      Math.abs(rx - lastShadowRotation.rx) + Math.abs(ry - lastShadowRotation.ry) + Math.abs(rz - lastShadowRotation.rz) > 0.0015;
    if (shadowMoved && now - lastShadowUpdateAt >= 110 && renderer?.shadowMap) {
      renderer.shadowMap.needsUpdate = true;
      lastShadowRotation = { rx, ry, rz };
      lastShadowUpdateAt = now;
    }
  }
  if (gridHelper) {
    const away = THREE.MathUtils.clamp((zoom - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN), 0, 1);
    gridHelper.material.opacity = THREE.MathUtils.lerp(0.075, 0.19, away);
  }
  updateZoomControls();

  secondaryRx += (secondaryTargetRx - secondaryRx) * 0.09;
  secondaryRy += (secondaryTargetRy - secondaryRy) * 0.09;
  secondaryRz += (secondaryTargetRz - secondaryRz) * 0.09;
  secondaryZoom += (secondaryTargetZoom - secondaryZoom) * 0.1;
  if (secondaryModelGroup) secondaryModelGroup.rotation.set(secondaryRx, secondaryRy, secondaryRz);
  if (secondaryCamera) {
    const secondaryFraming = Math.pow(Math.max(1, 1.18 / Math.max(0.35, secondaryCamera.aspect)), 0.34);
    secondaryCamera.position.set(0, 2.4 * secondaryFraming, secondaryZoom * secondaryFraming);
    secondaryCamera.lookAt(0, 0, 0);
  }

  const profile = getPerformanceProfile();
  const renderInterval = cameraRunning ? profile.cameraRenderInterval : profile.renderInterval;
  if (now - lastRenderAt >= renderInterval) {
    renderViewerFrame();
    drawOrientationGizmo();
    lastRenderAt = now;
  }
  animationFrame = requestAnimationFrame(animate);
}

function renderViewerFrame() {
  if (!compareMode || !secondaryCamera || !secondaryModelGroup) {
    if (modelGroup) modelGroup.visible = true;
    if (secondaryModelGroup) secondaryModelGroup.visible = false;
    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);
    const fullAspect = width / height;
    if (Math.abs(camera.aspect - fullAspect) > 0.0001) {
      camera.aspect = fullAspect;
      camera.updateProjectionMatrix();
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.render(scene, camera);
    return;
  }
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  const mobile = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
  const half = Math.floor(width / 2);
  renderer.setScissorTest(true);
  if (mobile) {
    const side = compareMobileSide;
    const activeCamera = side === 0 ? camera : secondaryCamera;
    activeCamera.aspect = width / height;
    activeCamera.updateProjectionMatrix();
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
    renderer.clear(true, true, true);
    modelGroup.visible = side === 0;
    secondaryModelGroup.visible = side === 1;
    renderer.render(scene, activeCamera);
  } else {
    const halfWidth = half;
    camera.aspect = halfWidth / height;
    secondaryCamera.aspect = (width - half) / height;
    camera.updateProjectionMatrix();
    secondaryCamera.updateProjectionMatrix();
    renderer.setViewport(0, 0, halfWidth, height);
    renderer.setScissor(0, 0, halfWidth, height);
    renderer.clear(true, true, true);
    modelGroup.visible = true;
    secondaryModelGroup.visible = false;
    renderer.render(scene, camera);
    renderer.setViewport(half, 0, width - half, height);
    renderer.setScissor(half, 0, width - half, height);
    renderer.clear(true, true, true);
    modelGroup.visible = false;
    secondaryModelGroup.visible = true;
    renderer.render(scene, secondaryCamera);
  }
  modelGroup.visible = true;
  secondaryModelGroup.visible = true;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, width, height);
}

function adjustRotation(dx, dy, dz = 0) {
  const sides = compareMode ? (compareSync ? [0, 1] : [activeCompareSide]) : [0];
  sides.forEach((side) => {
    if (side === 0) {
      targetRy += dx;
      targetRx = THREE.MathUtils.clamp(targetRx + dy, -Math.PI * 0.9, Math.PI * 0.9);
      targetRz += dz;
    } else {
      secondaryTargetRy += dx;
      secondaryTargetRx = THREE.MathUtils.clamp(secondaryTargetRx + dy, -Math.PI * 0.9, Math.PI * 0.9);
      secondaryTargetRz += dz;
    }
  });
  scheduleViewPersistence();
}

function adjustZoom(amount) {
  const sides = compareMode ? (compareSync ? [0, 1] : [activeCompareSide]) : [0];
  sides.forEach((side) => {
    if (side === 0) targetZoom = THREE.MathUtils.clamp(targetZoom + amount, ZOOM_MIN, ZOOM_MAX);
    else secondaryTargetZoom = THREE.MathUtils.clamp(secondaryTargetZoom + amount, ZOOM_MIN, ZOOM_MAX);
  });
  updateZoomControls();
  scheduleViewPersistence();
}

function setCompareMode(enabled, { silent = false } = {}) {
  const wasEnabled = compareMode;
  compareMode = enabled === true && Boolean(secondaryCamera && secondaryModelGroup && modelReady);
  const mobile = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;

  if (compareMode) {
    secondaryModelGroup.visible = true;
    if (!wasEnabled) {
      // Start view B with a deliberate rear three-quarter angle, preserving its independence.
      secondaryRx = secondaryTargetRx = -0.08;
      secondaryRy = secondaryTargetRy = compareSync ? targetRy : 2.35;
      secondaryRz = secondaryTargetRz = 0;
      secondaryZoom = secondaryTargetZoom = targetZoom;
    }
  } else {
    if (secondaryModelGroup) secondaryModelGroup.visible = false;
    modelGroup && (modelGroup.visible = true);
    activeCompareSide = 0;
    compareMobileSide = 0;
    // The split cameras use a half-width frustum. Restore the full viewport projection
    // before returning to the single view, then glide to the original presentation pose.
    if (renderer) renderer.setScissorTest(false);
    resizeRenderer();
    secondaryRx = secondaryTargetRx = -0.08;
    secondaryRy = secondaryTargetRy = 2.35;
    secondaryRz = secondaryTargetRz = 0;
    secondaryZoom = secondaryTargetZoom = ZOOM_DEFAULT;
    if (wasEnabled) {
      inertiaVelocityX = 0;
      inertiaVelocityY = 0;
      stopCinematic(false);
      animateViewTo({ rx: -0.08, ry: -0.42, rz: 0, zoom: ZOOM_DEFAULT }, 620);
    }
  }

  $('#split-view-toggle').setAttribute('aria-pressed', String(compareMode));
  $('#split-sync-toggle').classList.toggle('hidden', !compareMode);
  $('#split-sync-toggle').setAttribute('aria-pressed', String(compareSync));
  $('#split-sync-toggle').textContent = t(compareSync ? 'syncViews' : 'separateViews');
  if (mobile) activeCompareSide = compareMobileSide;
  $('#compare-switch').classList.toggle('hidden', !compareMode || !mobile);
  $('#compare-switch').textContent = t(compareMobileSide === 0 ? 'viewB' : 'viewA');
  $('#split-divider').classList.toggle('hidden', !compareMode || mobile);
  viewport.classList.toggle('compare-mode', compareMode);
  if (compareMode && compareSync) {
    secondaryTargetRx = targetRx; secondaryTargetRy = targetRy; secondaryTargetRz = targetRz; secondaryTargetZoom = targetZoom;
  }
  resizeRenderer();
  if (!silent && wasEnabled !== compareMode) playUiSound('toggle');
}

function drawOrientationGizmo() {
  const canvas = $('#orientation-gizmo');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const suppressed = !modelGroup || compareMode || pointerDown || activeFullscreenMode === 'model' || captureModeActive;
  canvas.style.visibility = suppressed ? 'hidden' : 'visible';
  canvas.style.pointerEvents = suppressed ? 'none' : 'auto';
  if (suppressed) { ctx.clearRect(0, 0, canvas.width, canvas.height); gizmoEndpoints = []; return; }
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const center = { x: w * 0.5, y: h * 0.53 };
  const quaternion = modelGroup.quaternion.clone();
  const axes = [
    { name: 'X', vector: new THREE.Vector3(1,0,0), color: '#FE0002' },
    { name: 'Y', vector: new THREE.Vector3(0,1,0), color: '#bfc3c8' },
    { name: 'Z', vector: new THREE.Vector3(0,0,1), color: '#8a9098' }
  ];
  gizmoEndpoints = axes.map((axis) => {
    const v = axis.vector.clone().applyQuaternion(quaternion);
    const x = center.x + (v.x * 0.82 + v.z * 0.28) * 30;
    const y = center.y - (v.y * 0.82 - v.z * 0.22) * 30;
    ctx.strokeStyle = axis.color; ctx.fillStyle = axis.color; ctx.lineWidth = axis.name === 'X' ? 2 : 1.4;
    ctx.beginPath(); ctx.moveTo(center.x, center.y); ctx.lineTo(x, y); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.font = '700 10px Arial'; ctx.textAlign = 'center'; ctx.fillText(axis.name, x + (x >= center.x ? 8 : -8), y + (y >= center.y ? 12 : -7));
    return { ...axis, x, y, sign: v.x * axis.vector.x + v.y * axis.vector.y + v.z * axis.vector.z >= 0 ? 1 : -1 };
  });
}

function alignViewToAxis(axisName, sign = 1) {
  let view;
  if (axisName === 'X') view = { rx: 0, ry: sign > 0 ? Math.PI / 2 : -Math.PI / 2, rz: 0, zoom };
  else if (axisName === 'Y') view = { rx: sign > 0 ? Math.PI / 2 : -Math.PI / 2, ry: 0, rz: 0, zoom };
  else view = { rx: 0, ry: sign > 0 ? 0 : Math.PI, rz: 0, zoom };
  markUserInteraction();
  animateViewTo(view, 700);
}

function startCaptureMode() {
  if (activeFullscreenMode !== 'model') return;
  window.clearTimeout(capturePreparationTimer);
  captureModeActive = true;
  capturePreviousAutoRotate = autoRotate;
  if (cinematicActive) stopCinematic(false);
  if (autoRotate) setAutoRotate(false);
  viewport.classList.add('capture-mode-active', 'capture-clean');
  $('#capture-now').classList.add('hidden');
  capturePreparationTimer = window.setTimeout(() => {
    $('#capture-now').classList.remove('hidden');
    $('#capture-now').focus({ preventScroll: true });
  }, 3000);
}

function exitCaptureMode() {
  captureModeActive = false;
  window.clearTimeout(capturePreparationTimer);
  viewport.classList.remove('capture-mode-active', 'capture-clean');
  $('#capture-now').classList.add('hidden');
  if (capturePreviousAutoRotate) setAutoRotate(true);
  capturePreviousAutoRotate = false;
  revealFullscreenCursor();
}

async function captureViewer() {
  if (!renderer?.domElement) return;
  try {
    renderViewerFrame();
    const sourceDataUrl = renderer.domElement.toDataURL('image/png');
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = renderer.domElement.width;
    exportCanvas.height = renderer.domElement.height;
    const exportContext = exportCanvas.getContext('2d');
    if (!exportContext) throw new Error('2D capture context unavailable');
    exportContext.drawImage(renderer.domElement, 0, 0);
    const edgeRadius = Math.max(exportCanvas.width, exportCanvas.height) * 0.72;
    const vignette = exportContext.createRadialGradient(exportCanvas.width * 0.5, exportCanvas.height * 0.48, edgeRadius * 0.28, exportCanvas.width * 0.5, exportCanvas.height * 0.48, edgeRadius);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.10)');
    exportContext.fillStyle = vignette;
    exportContext.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    const composedDataUrl = exportCanvas.toDataURL('image/png');
    const dataUrl = composedDataUrl && composedDataUrl !== 'data:,' ? composedDataUrl : sourceDataUrl;
    const encodedPng = dataUrl.split(',')[1] || '';
    const binaryPng = atob(encodedPng);
    const pngBytes = new Uint8Array(binaryPng.length);
    for (let index = 0; index < binaryPng.length; index += 1) pngBytes[index] = binaryPng.charCodeAt(index);
    const blob = new Blob([pngBytes], { type: 'image/png' });
    if (navigator.clipboard?.write && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        notify(t('captureCopied'));
        exitCaptureMode();
        return;
      } catch { /* Clipboard may be denied; offer download instead. */ }
    }
    const link = document.createElement('a');
    link.href = dataUrl; link.download = `seven-speed-view-${new Date().toISOString().replace(/[:.]/g,'-')}.png`;
    document.body.append(link); link.click(); link.remove();
    notify(t('captureDownloaded'));
    exitCaptureMode();
  } catch (error) {
    console.warn('Falha na captura do canvas:', error);
    notify(t('captureFailed'));
  }
}

function bindViewportControls() {
  viewport.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button, select, a, input, .camera-frame, .fallback-caption, .inspection-panel, .fullscreen-escape-hint')) return;
    if (pickModeActive) return;
    pointerDown = true;
    const viewportRect = viewport.getBoundingClientRect();
    activeCompareSide = compareMode ? (window.matchMedia('(max-width: 700px), (pointer: coarse)').matches ? compareMobileSide : (event.clientX >= viewportRect.left + viewportRect.width / 2 ? 1 : 0)) : 0;
    dragIntent = event.pointerType === 'touch' ? 'pending' : 'horizontal';
    dragPointerId = event.pointerId;
    pointerX = pointerStartX = event.clientX;
    pointerY = pointerStartY = event.clientY;
    pointerMoved = false;
    lastPointerMoveAt = event.timeStamp || performance.now();
    inertiaVelocityX = 0;
    inertiaVelocityY = 0;
    markUserInteraction();
    if (dragIntent === 'horizontal') {
      viewport.setPointerCapture?.(event.pointerId);
      viewport.classList.add('dragging');
      dismissViewportHint();
    }
  });
  viewport.addEventListener('pointermove', (event) => {
    if (activeFullscreenMode === 'model') revealFullscreenCursor();
    if (!pointerDown) return;
    if (dragPointerId !== null && event.pointerId !== dragPointerId) return;
    const dx = event.clientX - pointerX;
    const dy = event.clientY - pointerY;
    if (dragIntent === 'pending') {
      if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.1) {
        pointerDown = false;
        pointerMoved = true; // Prevent a vertical page scroll from being mistaken for a tap.
        dragIntent = 'vertical';
        return;
      }
      dragIntent = 'horizontal';
      viewport.setPointerCapture?.(event.pointerId);
      viewport.classList.add('dragging');
      dismissViewportHint();
      markUserInteraction();
    }
    if (dragIntent !== 'horizontal') return;
    const now = event.timeStamp || performance.now();
    const elapsed = Math.max(8, now - lastPointerMoveAt);
    pointerX = event.clientX;
    pointerY = event.clientY;
    lastPointerMoveAt = now;
    pointerMoved = pointerMoved || Math.abs(event.clientX - pointerStartX) > 4 || Math.abs(event.clientY - pointerStartY) > 4;
    adjustRotation(dx * 0.008, dy * 0.008);

    const frameScale = 16.67 / elapsed;
    inertiaVelocityX = THREE.MathUtils.clamp(dx * 0.0012 * frameScale, -0.018, 0.018);
    inertiaVelocityY = THREE.MathUtils.clamp(dy * 0.0010 * frameScale, -0.014, 0.014);
    markUserInteraction();
  });
  const releasePointer = (event) => {
    if (pickModeActive || event?.target?.closest?.('button, select, a, input, .inspection-panel, .camera-frame, .fallback-caption, .fullscreen-escape-hint')) return;
    if (dragPointerId !== null && event?.pointerId !== undefined && event.pointerId !== dragPointerId) return;
    const wasTouchTap = event?.pointerType === 'touch' && dragIntent !== 'horizontal' && !pointerMoved;
    pointerDown = false;
    const wasHorizontal = dragIntent === 'horizontal';
    dragIntent = 'pending';
    dragPointerId = null;
    viewport.classList.remove('dragging');
    if (!wasHorizontal) {
      inertiaVelocityX = 0;
      inertiaVelocityY = 0;
    }
    if (wasTouchTap) {
      const now = event.timeStamp || performance.now();
      const closeTap = now - lastTouchTap.at < 340 && Math.hypot(event.clientX - lastTouchTap.x, event.clientY - lastTouchTap.y) < 28;
      if (closeTap) {
        lastTouchTap.at = 0;
        resetView();
      } else {
        lastTouchTap = { at: now, x: event.clientX, y: event.clientY };
      }
    }
  };
  viewport.addEventListener('pointerup', releasePointer);
  viewport.addEventListener('pointercancel', releasePointer);
  viewport.addEventListener('lostpointercapture', releasePointer);
  viewport.addEventListener('contextmenu', (event) => event.preventDefault());
  viewport.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (compareMode && !window.matchMedia('(max-width: 700px), (pointer: coarse)').matches) {
      activeCompareSide = event.clientX >= viewport.getBoundingClientRect().left + viewport.clientWidth / 2 ? 1 : 0;
    }
    markUserInteraction();
    dismissViewportHint();
    adjustZoom(event.deltaY * 0.008);
  }, { passive: false });
  viewport.addEventListener('dblclick', (event) => { if (!pickModeActive) resetView(); });
  viewport.addEventListener('click', (event) => {
    if (!pickModeActive || event.target.closest('button, select, a, input, .inspection-panel, .camera-frame, .fullscreen-escape-hint')) return;
    selectMeshAt(event.clientX, event.clientY);
    setPickMode(false);
  });
  const gizmo = $('#orientation-gizmo');
  const activateGizmoAxis = (x, y) => {
    const rect = gizmo.getBoundingClientRect();
    const px = (x - rect.left) * gizmo.width / rect.width;
    const py = (y - rect.top) * gizmo.height / rect.height;
    const nearest = gizmoEndpoints.map((point) => ({ point, distance: Math.hypot(point.x - px, point.y - py) })).sort((a,b) => a.distance-b.distance)[0];
    if (nearest && nearest.distance < 23) alignViewToAxis(nearest.point.name, nearest.point.sign);
  };
  gizmo.addEventListener('click', (event) => activateGizmoAxis(event.clientX, event.clientY));
  gizmo.addEventListener('keydown', (event) => {
    if (['Enter',' '].includes(event.key)) { event.preventDefault(); alignViewToAxis('Z', 1); }
  });
  document.addEventListener('keydown', (event) => {
    if (activeFullscreenMode === 'model' && event.key !== 'Tab') revealFullscreenCursor();
    if (event.key === 'Escape' && captureModeActive) exitCaptureMode();
  });
}

function resetView() {
  markUserInteraction();
  dismissViewportHint();
  inertiaVelocityX = 0;
  inertiaVelocityY = 0;
  stopCinematic(false);
  animateViewTo({ rx: -0.08, ry: -0.42, rz: 0, zoom: ZOOM_DEFAULT }, 850);
  if (compareMode) {
    secondaryTargetRx = -0.08; secondaryTargetRy = compareSync ? -0.42 : 2.35; secondaryTargetRz = 0; secondaryTargetZoom = ZOOM_DEFAULT;
  }
  updateZoomControls();
  playUiSound('confirm');
}

function setAutoRotate(enabled) {
  if (enabled && cinematicActive) stopCinematic(false);
  autoRotate = enabled;
  autoRotateResumeAt = enabled ? performance.now() : 0;
  updateSpinControl();
  playUiSound('toggle');
  notify(enabled ? t('autoRotationOn') : t('autoRotationOff'));
}

function zoomBy(amount) {
  markUserInteraction();
  dismissViewportHint();
  adjustZoom(amount);
  playUiSound();
}

function notify(message) {
  const region = $('#toast-region');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  region.appendChild(toast);
  window.setTimeout(() => toast.remove(), 3200);
}

// ----- Reconhecimento de gestos: classificador e filtros mantidos do projeto original. -----
function angle(a, b, c) {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const abz = (a.z || 0) - (b.z || 0);
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const cbz = (c.z || 0) - (b.z || 0);
  const dot = abx * cbx + aby * cby + abz * cbz;
  const magA = Math.sqrt(abx * abx + aby * aby + abz * abz);
  const magC = Math.sqrt(cbx * cbx + cby * cby + cbz * cbz);
  if (!magA || !magC) return 0;
  return Math.acos(THREE.MathUtils.clamp(dot / (magA * magC), -1, 1)) * 180 / Math.PI;
}

function palmMetrics(landmarks) {
  const wrist = landmarks[0];
  const mcps = [landmarks[5], landmarks[9], landmarks[13], landmarks[17]];
  const cx = (wrist.x + mcps[0].x + mcps[1].x + mcps[2].x + mcps[3].x) / 5;
  const cy = (wrist.y + mcps[0].y + mcps[1].y + mcps[2].y + mcps[3].y) / 5;
  const palm = Math.max(0.035, Math.hypot(landmarks[5].x - landmarks[17].x, landmarks[5].y - landmarks[17].y));
  return { cx, cy, palm };
}

function finger(landmarks, mcp, pip, dip, tip) {
  const palm = palmMetrics(landmarks);
  const firstAngle = angle(landmarks[mcp], landmarks[pip], landmarks[dip]);
  const secondAngle = angle(landmarks[pip], landmarks[dip], landmarks[tip]);
  const radial = Math.hypot(landmarks[tip].x - palm.cx, landmarks[tip].y - palm.cy) / palm.palm;
  const radialThreshold = gestureSensitivity === 'low' ? 1.68 : gestureSensitivity === 'high' ? 1.43 : 1.55;
  return firstAngle > 138 && secondAngle > 135 && radial > radialThreshold;
}

function classify(landmarks) {
  const palm = palmMetrics(landmarks);
  const extended = {
    thumb: angle(landmarks[1], landmarks[2], landmarks[4]) > 130 && Math.hypot(landmarks[4].x - palm.cx, landmarks[4].y - palm.cy) / palm.palm > 1.15,
    index: finger(landmarks, 5, 6, 7, 8),
    middle: finger(landmarks, 9, 10, 11, 12),
    ring: finger(landmarks, 13, 14, 15, 16),
    pinky: finger(landmarks, 17, 18, 19, 20)
  };
  const count = Object.values(extended).filter(Boolean).length;
  const pinch = Math.hypot(landmarks[4].x - landmarks[8].x, landmarks[4].y - landmarks[8].y) / palm.palm;
  const pinchThreshold = gestureSensitivity === 'low' ? 0.31 : gestureSensitivity === 'high' ? 0.45 : 0.38;
  if (pinch < pinchThreshold) return { name: 'Pinça', confidence: 0.98, extended };
  if (count === 0) return { name: 'Punho fechado', confidence: 0.95, extended };
  if (extended.index && extended.middle && !extended.ring && !extended.pinky) return { name: 'V de paz', confidence: 0.96, extended };
  if (extended.index && !extended.middle && !extended.ring && !extended.pinky) return { name: 'Indicador', confidence: 0.95, extended };
  if (extended.index && extended.middle && extended.ring && !extended.pinky) return { name: 'Três dedos', confidence: 0.93, extended };
  if (extended.thumb && !extended.index && !extended.middle && !extended.ring && !extended.pinky) return { name: 'Polegar', confidence: 0.93, extended };
  if (count >= 4) return { name: 'Palma aberta', confidence: 0.97, extended };
  return { name: 'Indefinido', confidence: 0.7, extended };
}

function oneEuroAxis(state, value, timestamp, minCutoff = 1.15, beta = 0.035, derivativeCutoff = 1.0) {
  if (!state) return { raw: value, filtered: value, derivative: 0, at: timestamp };
  const dt = Math.max(1 / 120, Math.min(0.12, (timestamp - state.at) / 1000));
  const derivativeRaw = (value - state.raw) / dt;
  const derivativeAlpha = 1 / (1 + (1 / (2 * Math.PI * derivativeCutoff)) / dt);
  const derivative = derivativeAlpha * derivativeRaw + (1 - derivativeAlpha) * state.derivative;
  const cutoff = minCutoff + beta * Math.abs(derivative);
  const alpha = 1 / (1 + (1 / (2 * Math.PI * cutoff)) / dt);
  return { raw: value, filtered: alpha * value + (1 - alpha) * state.filtered, derivative, at: timestamp };
}

function smoothHand(handIndex, x, y, z) {
  const timestamp = performance.now();
  const state = smoothHandPositions[handIndex];
  if (!state) {
    smoothHandPositions[handIndex] = { x: oneEuroAxis(null, x, timestamp), y: oneEuroAxis(null, y, timestamp), z: oneEuroAxis(null, z, timestamp) };
    return { x, y, z };
  }
  const next = {
    x: oneEuroAxis(state.x, x, timestamp),
    y: oneEuroAxis(state.y, y, timestamp),
    z: oneEuroAxis(state.z, z, timestamp)
  };
  smoothHandPositions[handIndex] = next;
  return { x: next.x.filtered, y: next.y.filtered, z: next.z.filtered };
}

function stabilizeGesture(index, detected) {
  const window = gestureVoteWindows[index] || (gestureVoteWindows[index] = []);
  window.push(detected);
  if (window.length > 5) window.shift();
  const counts = new Map();
  window.forEach((item) => {
    const entry = counts.get(item.name) || { count: 0, confidence: 0 };
    entry.count += 1; entry.confidence += item.confidence;
    counts.set(item.name, entry);
  });
  const winner = [...counts.entries()].sort((a,b) => b[1].count - a[1].count)[0];
  const current = stableGestureStates[index];
  const needed = current && winner?.[0] !== current.name ? 4 : 3;
  if (winner && winner[1].count >= needed && winner[1].confidence / winner[1].count >= 0.72) {
    stableGestureStates[index] = { ...detected, name: winner[0], confidence: winner[1].confidence / winner[1].count };
  }
  return stableGestureStates[index] || { name: 'Indefinido', confidence: 0.5, extended: detected.extended };
}

function drawHands(landmarkSets) {
  if (!debugCanvas.width || !debugCanvas.height) return;
  debugContext.clearRect(0, 0, debugCanvas.width, debugCanvas.height);
  const links = [
    [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
  ];
  landmarkSets.forEach((landmarks) => {
    debugContext.strokeStyle = '#FE0002';
    debugContext.lineWidth = Math.max(1.2, debugCanvas.width / 230);
    debugContext.lineCap = 'round';
    links.forEach(([start, end]) => {
      debugContext.beginPath();
      debugContext.moveTo(landmarks[start].x * debugCanvas.width, landmarks[start].y * debugCanvas.height);
      debugContext.lineTo(landmarks[end].x * debugCanvas.width, landmarks[end].y * debugCanvas.height);
      debugContext.stroke();
    });
    landmarks.forEach((point) => {
      debugContext.beginPath();
      debugContext.arc(point.x * debugCanvas.width, point.y * debugCanvas.height, Math.max(1.7, debugCanvas.width / 145), 0, Math.PI * 2);
      debugContext.fillStyle = '#FFFFFF';
      debugContext.fill();
    });
  });
}

function canTriggerGesture(name, cooldown = GESTURE_COOLDOWN) {
  const now = performance.now();
  const previous = gestureCooldowns.get(name) || 0;
  if (now - previous < cooldown) return false;
  gestureCooldowns.set(name, now);
  return true;
}

function toggleSpinFromGesture() {
  setAutoRotate(!autoRotate);
}

function twoHandCommand(landmarkSets) {
  if (landmarkSets.length < 2) {
    twoHandMemory = null;
    lastPairGesture = '';
    return;
  }
  const first = landmarkSets[0];
  const second = landmarkSets[1];
  const a = first[9];
  const b = second[9];
  const rawMidX = (a.x + b.x) / 2;
  const rawMidY = (a.y + b.y) / 2;
  const rawDistance = Math.hypot(a.x - b.x, a.y - b.y);
  const rawAngle = Math.atan2(b.y - a.y, b.x - a.x);
  const midpoint = smoothHand(2, rawMidX, rawMidY, 0);
  const firstGesture = handStates[0]?.name || '';
  const secondGesture = handStates[1]?.name || '';
  const pairGesture = `${firstGesture}|${secondGesture}`;

  if (pairGesture !== lastPairGesture) {
    if (firstGesture === 'Polegar' && secondGesture === 'Polegar' && canTriggerGesture('two-thumbs', 700)) resetView();
    if (firstGesture === 'Punho fechado' && secondGesture === 'Punho fechado' && canTriggerGesture('two-fists', 700)) toggleSpinFromGesture();
    lastPairGesture = pairGesture;
  }

  if (!twoHandMemory) {
    twoHandMemory = { distance: rawDistance, angle: rawAngle, x: midpoint.x, y: midpoint.y };
    return;
  }

  const distanceDelta = rawDistance - twoHandMemory.distance;
  const angleDelta = Math.atan2(Math.sin(rawAngle - twoHandMemory.angle), Math.cos(rawAngle - twoHandMemory.angle));
  const centerDx = midpoint.x - twoHandMemory.x;
  const centerDy = midpoint.y - twoHandMemory.y;
  if (Math.abs(distanceDelta) + Math.abs(angleDelta) + Math.abs(centerDx) + Math.abs(centerDy) > 0.0018) markUserInteraction();
  adjustZoom(-distanceDelta * GAIN_BIMANUAL_ZOOM);
  adjustRotation(centerDx * 1.8, centerDy * 1.25, angleDelta * GAIN_BIMANUAL_ROTATION);

  twoHandMemory = { distance: rawDistance, angle: rawAngle, x: midpoint.x, y: midpoint.y };
}

function updateTrackingUI(landmarkSets) {
  cameraFrame.classList.toggle('hand-detected', landmarkSets.length > 0);
  if (!landmarkSets.length) {
    trackingState.textContent = t('noHandsState');
    trackingState.classList.remove('active');
    $('#tracking-title').textContent = t('noHands');
    $('#tracking-subtitle').textContent = lowLightDetected ? t('lowLight') : t('keepHandsVisible');
    $('#gesture').textContent = '—';
    $('#confidence').textContent = '—';
    smoothHandPositions = [null, null, null];
    gestureVoteWindows = [[], []]; stableGestureStates = [null, null];
    handMotionMemory = null;
    twoHandMemory = null;
    lastGesture = '';
    lastPairGesture = '';
    debugContext.clearRect(0, 0, debugCanvas.width, debugCanvas.height);
    return;
  }

  trackingState.textContent = `${landmarkSets.length} ${landmarkSets.length > 1 ? t('handsDetected') : t('handDetected')}`.toUpperCase();
  trackingState.classList.add('active');
  $('#tracking-title').textContent = `${landmarkSets.length} ${landmarkSets.length > 1 ? t('handsDetected') : t('handDetected')}`;
  const bounds = landmarkSets[0].reduce((box, point) => ({ minX: Math.min(box.minX, point.x), minY: Math.min(box.minY, point.y), maxX: Math.max(box.maxX, point.x), maxY: Math.max(box.maxY, point.y) }), { minX: 1, minY: 1, maxX: 0, maxY: 0 });
  const size = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  $('#tracking-subtitle').textContent = (bounds.minX < .025 || bounds.minY < .025 || bounds.maxX > .975 || bounds.maxY > .975) ? t('handPartiallyOut') : (size < .13 ? t('moveHandCloser') : t('realTimeTracking'));
  $('#gesture').textContent = handStates.map((state) => localizeGesture(state.name)).join(' + ');
  const averageConfidence = handStates.reduce((sum, state) => sum + state.confidence, 0) / handStates.length;
  $('#confidence').textContent = `${Math.round(averageConfidence * 100)}%`;
}

function updateCompareGestureTarget(landmarkSets) {
  if (!compareMode || compareSync || !landmarkSets.length) return;
  // In independent split-view mode, use the hand's horizontal position in the
  // camera preview to select the corresponding viewport. Two hands spanning
  // both halves keep the previously selected side to avoid unstable switching.
  const mobileCompare = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
  if (mobileCompare || landmarkSets.length > 1) return;
  const palm = palmMetrics(landmarkSets[0]);
  const previewX = cameraMirror ? 1 - palm.cx : palm.cx;
  activeCompareSide = previewX >= 0.5 ? 1 : 0;
  updateZoomControls();
}

function processHands(landmarkSets, handednessPairs = []) {
  if (landmarkSets.length) dismissViewportHint();
  updateCompareGestureTarget(landmarkSets);
  if (landmarkSets.length < 2) smoothHandPositions[1] = null;
  cameraFrame.classList.toggle('hand-detected', landmarkSets.length > 0);
  if (landmarkSets.length && cinematicActive) stopCinematic(false);
  drawHands(landmarkSets);
  handStates = landmarkSets.map((landmarks, index) => {
    const raw = classify(landmarks);
    const sourceScore = handednessPairs[index]?.score ?? 0.82;
    raw.confidence = Math.min(raw.confidence, 0.55 + sourceScore * 0.45);
    return stabilizeGesture(index, raw);
  });
  updateTrackingUI(landmarkSets);

  if (landmarkSets.length >= 2) {
    handMotionMemory = null;
    twoHandCommand(landmarkSets);
  } else if (landmarkSets.length === 1) {
    twoHandMemory = null;
    lastPairGesture = '';
    const landmarks = landmarkSets[0];
    const gesture = handStates[0];
    const palm = palmMetrics(landmarks);
    const depth = landmarks[9].z || 0;
    const filteredPalm = smoothHand(0, palm.cx, palm.cy, depth);

    if (gesture.name === 'Palma aberta') {
      const now = performance.now();
      if (!handMotionMemory) handMotionMemory = { x: filteredPalm.x, y: filteredPalm.y, z: filteredPalm.z, at: now };
      const elapsed = Math.max(16, now - handMotionMemory.at);
      const dx = filteredPalm.x - handMotionMemory.x;
      const dy = filteredPalm.y - handMotionMemory.y;
      const gain = Math.min(1.4, elapsed / 33);
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(filteredPalm.z - handMotionMemory.z) > 0.0018) markUserInteraction();
      adjustRotation(dx * 7 * GAIN_ROTATION * 100 * gain, dy * 5.4 * GAIN_ROTATION * 100 * gain);
      adjustZoom((filteredPalm.z - handMotionMemory.z) * GAIN_ZOOM * gain);
      handMotionMemory = { x: filteredPalm.x, y: filteredPalm.y, z: filteredPalm.z, at: now };
    } else {
      handMotionMemory = null;
    }

    if (gesture.name === 'Polegar' && lastGesture !== 'Polegar' && canTriggerGesture('thumb-reset', 700)) resetView();
    if (gesture.name === 'Punho fechado' && lastGesture !== 'Punho fechado' && canTriggerGesture('single-fist', 700)) toggleSpinFromGesture();
    if (gesture.name === 'V de paz' && lastGesture !== 'V de paz' && canTriggerGesture('peace-zoom', 450)) zoomBy(-0.45);
    if (gesture.name === 'Pinça') { markUserInteraction(); adjustZoom(-0.012); }
    lastGesture = gesture.name;
  } else {
    handMotionMemory = null;
    twoHandMemory = null;
    lastGesture = '';
    lastPairGesture = '';
  }

  handFrames += 1;
  const now = performance.now();
  if (now - lastHandFpsAt >= 1000) {
    handFps = Math.round(handFrames * 1000 / (now - lastHandFpsAt));
    handFrames = 0;
    lastHandFpsAt = now;
    $('#handfps').textContent = `${handFps} FPS`;
  }
}

function setCameraSize(size) {
  if (!VALID_CAMERA_SIZES.includes(size)) {
    $('#camera-size').value = readAllowedStorage('seven-camera-size', VALID_CAMERA_SIZES, 'normal');
    notify(t('invalidPreference'));
    return;
  }
  cameraFrame.classList.remove('cam-small', 'cam-normal', 'cam-large');
  cameraFrame.classList.add(`cam-${size}`);
  safeStorageSet('seven-camera-size', size);
  broadcastPreference('cameraSize', size);
}

function setCameraPosition(position) {
  if (!VALID_CAMERA_POSITIONS.includes(position)) {
    $('#camera-position').value = readAllowedStorage('seven-camera-position', VALID_CAMERA_POSITIONS, 'br');
    notify(t('invalidPreference'));
    return;
  }
  cameraFrame.classList.remove('cam-tl', 'cam-tr', 'cam-bl', 'cam-br');
  cameraFrame.classList.add(`cam-${position}`);
  safeStorageSet('seven-camera-position', position);
  broadcastPreference('cameraPosition', position);
}

async function refreshCameraDevices() {
  const select = $('#camera-device');
  if (!select || !navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput');
    const current = cameraDeviceId;
    select.replaceChildren();
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = t('cameraDefault');
    select.append(defaultOption);
    devices.forEach((device, index) => {
      const option = document.createElement('option');
      option.value = device.deviceId;
      option.textContent = device.label || `${t('cameraDevice')} ${index + 1}`;
      select.append(option);
    });
    if (current && devices.some((device) => device.deviceId === current)) select.value = current;
    else select.value = '';
  } catch (error) {
    console.warn('Não foi possível listar as câmeras:', error);
  }
}

async function updateCameraConfiguration() {
  cameraDeviceId = String($('#camera-device').value || '').slice(0, 256);
  cameraResolution = VALID_CAMERA_RESOLUTIONS.includes($('#camera-resolution').value) ? $('#camera-resolution').value : '480';
  cameraMirror = $('#camera-mirror').checked === true;
  safeStorageSet('seven-camera-device', cameraDeviceId);
  safeStorageSet('seven-camera-resolution', cameraResolution);
  safeStorageSet('seven-camera-mirror', cameraMirror);
  broadcastPreference('cameraConfig', { deviceId: cameraDeviceId, resolution: cameraResolution, mirror: cameraMirror });
  cameraFrame.classList.toggle('camera-unmirrored', !cameraMirror);
  cameraFrame.classList.toggle('landmarks-screen-normalized', cameraMirror);
  if (cameraRunning) {
    stopCamera(false);
    await startCamera();
  }
}

function setCameraButtons(active) {
  const button = $('#camera-toggle');
  button.classList.toggle('active', active);
  button.disabled = !active && cameraInUseElsewhere();
  $('#camera-button-label').textContent = active ? t('deactivateCamera') : (cameraInUseElsewhere() ? t('cameraInUseOtherTab') : t('activateCamera'));
  $('#camera-settings-state').textContent = active ? (currentLanguage === 'en' ? 'ACTIVE' : currentLanguage === 'es' ? 'ACTIVA' : 'ATIVA') : t('waiting');
  if (active) {
    trackingState.textContent = t('activeWaiting');
    $('#tracking-title').textContent = t('waitingHands');
    $('#tracking-subtitle').textContent = t('positionHands');
  } else {
    trackingState.textContent = t('inactive');
    trackingState.classList.remove('active');
    $('#tracking-title').textContent = t('cameraOff');
    $('#tracking-subtitle').textContent = t('activateToBegin');
    $('#gesture').textContent = '—';
    $('#confidence').textContent = '—';
    $('#handfps').textContent = '—';
  }
}

async function loadTasksVisionLandmarker() {
  if (handLandmarker) return handLandmarker;
  if (!tasksVisionModulePromise) {
    tasksVisionModulePromise = import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs');
  }
  const visionModule = await tasksVisionModulePromise;
  const vision = await visionModule.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm');
  const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  const commonOptions = { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.66, minHandPresenceConfidence: 0.62, minTrackingConfidence: 0.66 };
  try {
    handLandmarker = await visionModule.HandLandmarker.createFromOptions(vision, { ...commonOptions, baseOptions: { modelAssetPath, delegate: 'GPU' } });
  } catch (gpuError) {
    console.warn('Delegate GPU indisponível para o tracking; usando CPU.', gpuError);
    handLandmarker = await visionModule.HandLandmarker.createFromOptions(vision, { ...commonOptions, baseOptions: { modelAssetPath, delegate: 'CPU' } });
  }
  return handLandmarker;
}

async function acquireCameraOwnership() {
  if (cameraLockOwned) return true;
  if (navigator.locks?.request) {
    let resolveLock;
    const acquired = new Promise((resolve) => { resolveLock = resolve; });
    navigator.locks.request('seven-speed-camera-device', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
      if (!lock) { resolveLock(false); return; }
      cameraLockOwned = true;
      cameraLockRelease = null;
      cameraLockHeartbeat = window.setInterval(() => announceCameraState(true), 2500);
      resolveLock(true);
      await new Promise((resolve) => { cameraLockRelease = resolve; });
    }).catch(() => resolveLock(false));
    const result = await acquired;
    if (result) announceCameraState(true);
    return result;
  }
  const lockKey = 'seven-camera-lock-v1';
  let previous = null;
  try { previous = JSON.parse(localStorage.getItem(lockKey) || 'null'); } catch {}
  if (previous && previous.owner !== TAB_ID && Number(previous.expiresAt) > Date.now()) {
    remoteCameraOwner = previous.owner;
    updateCrossTabControls();
    return false;
  }
  const record = { owner: TAB_ID, expiresAt: Date.now() + 7000 };
  safeStorageSet(lockKey, JSON.stringify(record));
  let verified = null;
  try { verified = JSON.parse(localStorage.getItem(lockKey) || 'null'); } catch {}
  if (verified?.owner !== TAB_ID) return false;
  cameraLockOwned = true;
  cameraLockHeartbeat = window.setInterval(() => {
    if (!cameraLockOwned) return;
    safeStorageSet(lockKey, JSON.stringify({ owner: TAB_ID, expiresAt: Date.now() + 7000 }));
    announceCameraState(true);
  }, 2500);
  announceCameraState(true);
  return true;
}

function announceCameraState(active, includeStorage = true) {
  const message = { type: 'camera-state', active: Boolean(active), owner: TAB_ID, source: TAB_ID, at: Date.now() };
  syncChannel?.postMessage(message);
  if (includeStorage) safeStorageSet('seven-camera-state-v1', JSON.stringify(message));
}

function releaseCameraOwnership() {
  if (!cameraLockOwned) return;
  cameraLockOwned = false;
  if (cameraLockHeartbeat) window.clearInterval(cameraLockHeartbeat);
  cameraLockHeartbeat = 0;
  if (cameraLockRelease) { const release = cameraLockRelease; cameraLockRelease = null; release(); }
  try {
    const record = JSON.parse(localStorage.getItem('seven-camera-lock-v1') || 'null');
    if (record?.owner === TAB_ID) localStorage.removeItem('seven-camera-lock-v1');
  } catch {}
  announceCameraState(false);
}

function cameraInUseElsewhere() {
  return Boolean(remoteCameraOwner && remoteCameraOwner !== TAB_ID);
}

function updateCrossTabControls() {
  const button = $('#camera-toggle');
  if (!button) return;
  button.disabled = !cameraRunning && cameraInUseElsewhere();
  $('#camera-button-label').textContent = cameraRunning ? t('deactivateCamera') : (cameraInUseElsewhere() ? t('cameraInUseOtherTab') : t('activateCamera'));
}

function sortLandmarksByHandedness(landmarkSets, handednessSets = []) {
  const pairs = landmarkSets.map((landmarks, index) => {
    const category = handednessSets[index]?.[0]?.categoryName || handednessSets[index]?.categories?.[0]?.categoryName || '';
    const score = handednessSets[index]?.[0]?.score ?? handednessSets[index]?.categories?.[0]?.score ?? 0.7;
    const adjusted = cameraMirror ? landmarks.map((point) => ({ ...point, x: 1 - point.x })) : landmarks.map((point) => ({ ...point }));
    return { landmarks: adjusted, category: cameraMirror ? (category === 'Left' ? 'Right' : category === 'Right' ? 'Left' : category) : category, score };
  });
  pairs.sort((a, b) => {
    const order = (value) => value === 'Left' ? 0 : value === 'Right' ? 1 : 2;
    return order(a.category) - order(b.category) || (palmMetrics(a.landmarks).cx - palmMetrics(b.landmarks).cx);
  });
  return pairs;
}

function prepareInferenceInput() {
  if (!video.videoWidth || !video.videoHeight) return video;
  const profile = getPerformanceProfile();
  const maxSide = activePerformanceMode === 'very-low' ? 320 : activePerformanceMode === 'low' ? 384 : activePerformanceMode === 'ultra' ? 512 : 448;
  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  inferenceCanvas ||= document.createElement('canvas');
  if (inferenceCanvas.width !== width || inferenceCanvas.height !== height) {
    inferenceCanvas.width = width; inferenceCanvas.height = height;
    inferenceContext = inferenceCanvas.getContext('2d', { alpha: false, desynchronized: true });
  }
  inferenceContext.drawImage(video, 0, 0, width, height);
  return inferenceCanvas;
}

function diagnoseCameraImage() {
  if (!video.videoWidth || performance.now() - lastLightingCheck < 1000) return;
  lastLightingCheck = performance.now();
  diagnosticCanvas ||= document.createElement('canvas');
  diagnosticCanvas.width = 32; diagnosticCanvas.height = 32;
  diagnosticContext ||= diagnosticCanvas.getContext('2d', { willReadFrequently: true });
  try {
    diagnosticContext.drawImage(video, 0, 0, 32, 32);
    const data = diagnosticContext.getImageData(0, 0, 32, 32).data;
    let luminance = 0;
    for (let i = 0; i < data.length; i += 4) luminance += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    lowLightDetected = luminance / (data.length / 4) < 48;
  } catch { lowLightDetected = false; }
}

function scheduleCameraFrame() {
  if (!cameraRunning || document.hidden || !viewportVisible) return;
  if ('requestVideoFrameCallback' in video) {
    cameraFrameCallbackId = video.requestVideoFrameCallback((now, metadata) => {
      cameraFrameCallbackId = 0;
      cameraProcessingTick(now, metadata);
      scheduleCameraFrame();
    });
  } else if (!cameraLoopId) {
    cameraLoopId = window.setTimeout(() => {
      cameraLoopId = 0;
      cameraProcessingTick(performance.now(), null);
      scheduleCameraFrame();
    }, getPerformanceProfile().cameraInterval || CAMERA_PROCESS_INTERVAL);
  }
}

function processCameraFrame(now = performance.now()) {
  if (!cameraRunning || !handLandmarker || video.readyState < 2 || cameraBusy) return;
  const minInterval = getPerformanceProfile().cameraInterval || CAMERA_PROCESS_INTERVAL;
  if (now - lastCameraInferenceAt < minInterval) return;
  if (video.currentTime === lastDetectedVideoTime) return;
  lastCameraInferenceAt = now;
  lastDetectedVideoTime = video.currentTime;
  cameraBusy = true;
  try {
    diagnoseCameraImage();
    const input = prepareInferenceInput();
    const timestamp = Math.max(now, lastDetectionTimestamp + 1);
    lastDetectionTimestamp = timestamp;
    const results = handLandmarker.detectForVideo(input, timestamp);
    hasCameraResult = true;
    const pairs = sortLandmarksByHandedness(results.landmarks || [], results.handedness || []);
    processHands(pairs.map((pair) => pair.landmarks), pairs);
  } catch (error) {
    console.warn('Erro no processamento de vídeo do HandLandmarker:', error);
  } finally { cameraBusy = false; }
}

async function startCamera() {
  if (window.SEVEN_FEATURES?.trackingEnabled === false) { notify(t('trackingUnavailable')); return; }
  if (cameraRunning || cameraStartPending) return;
  cameraStartPending = true;
  $('#camera-button-label').textContent = t('cameraStarting');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error(t('cameraUnavailable'));
    if (!await acquireCameraOwnership()) throw new Error(t('cameraInUseOtherTab'));
    const resolutions = { '480': { width: 640, height: 480 }, '720': { width: 1280, height: 720 }, '1080': { width: 1920, height: 1080 } };
    const preferredResolution = resolutions[cameraResolution] || resolutions['720'];
    const videoConstraints = { width: { ideal: preferredResolution.width }, height: { ideal: preferredResolution.height }, frameRate: { ideal: 24, max: 30 } };
    if (cameraDeviceId) videoConstraints.deviceId = { exact: cameraDeviceId };
    else videoConstraints.facingMode = { ideal: 'user' };
    try { cameraStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false }); }
    catch (deviceError) {
      if (!cameraDeviceId) throw deviceError;
      cameraDeviceId = ''; safeStorageSet('seven-camera-device', '');
      delete videoConstraints.deviceId; videoConstraints.facingMode = { ideal: 'user' };
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
    }
    video.srcObject = cameraStream;
    await video.play();
    debugCanvas.width = video.videoWidth || preferredResolution.width;
    debugCanvas.height = video.videoHeight || preferredResolution.height;
    cameraFrame.classList.toggle('camera-unmirrored', !cameraMirror);
    cameraFrame.classList.toggle('landmarks-screen-normalized', cameraMirror);
    cameraFrame.classList.remove('hidden');
    cameraFrame.classList.toggle('preview-hidden', !cameraPreviewVisible);
    await refreshCameraDevices();
    await loadTasksVisionLandmarker();
    hasCameraResult = false;
    cameraRunning = true;
    window.sevenSpeedDebug?.('camera-started', { width: video.videoWidth, height: video.videoHeight });
    const cameraResolutionLabel = $('#camera-resolution-indicator');
    if (cameraResolutionLabel) cameraResolutionLabel.textContent = `${video.videoWidth}×${video.videoHeight}`;
    lastDetectedVideoTime = -1;
    lastDetectionTimestamp = 0;
    lastCameraInferenceAt = 0;
    gestureVoteWindows = [[], []]; stableGestureStates = [null, null];
    resizeRenderer();
    setCameraButtons(true);
    notify(t('cameraStarted'));
    announceCameraState(true);
    updateRenderActivity();
    scheduleCameraFrame();
  } catch (error) {
    console.error('Não foi possível iniciar a câmera:', error);
    cameraStream?.getTracks().forEach((track) => track.stop());
    cameraStream = null; video.srcObject = null;
    cameraFrame.classList.add('hidden');
    setCameraButtons(false);
    releaseCameraOwnership();
    const cameraMessage = error?.name === 'NotAllowedError' || error?.name === 'SecurityError' ? t('cameraPermissionDenied') : error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError' ? t('cameraNotFound') : error?.name === 'NotReadableError' || error?.name === 'TrackStartError' ? t('cameraInUse') : (error.message || t('cameraGenericError'));
    notify(cameraMessage);
  } finally {
    cameraStartPending = false;
    if (!cameraRunning) $('#camera-button-label').textContent = cameraInUseElsewhere() ? t('cameraInUseOtherTab') : t('activateCamera');
  }
}

function stopCamera(showNotice = true) {
  if (cameraRunning) window.sevenSpeedDebug?.('camera-stopped');
  cameraRunning = false;
  hasCameraResult = false;
  lastCameraInferenceAt = 0;
  if (cameraLoopId) window.clearTimeout(cameraLoopId);
  cameraLoopId = 0;
  if (cameraFrameCallbackId && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(cameraFrameCallbackId);
  cameraFrameCallbackId = 0;
  cameraStream?.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  video.pause(); video.srcObject = null;
  cameraFrame.classList.add('hidden'); cameraFrame.classList.remove('hand-detected');
  if (handLandmarker) { try { handLandmarker.close(); } catch (error) { console.warn('Encerramento do HandLandmarker:', error); } handLandmarker = null; }
  smoothHandPositions = [null, null, null]; gestureVoteWindows = [[], []]; stableGestureStates = [null, null];
  handMotionMemory = null; twoHandMemory = null; handStates = []; lastGesture = ''; lastPairGesture = '';
  debugContext.clearRect(0, 0, debugCanvas.width, debugCanvas.height);
  setCameraButtons(false);
  releaseCameraOwnership();
  resizeRenderer();
  if (showNotice) notify(t('cameraStopped'));
  updateRenderActivity();
}

function toggleCamera() {
  if (cameraRunning) stopCamera();
  else startCamera();
}

function broadcastPreference(key, value) {
  const message = { type: 'preference', key, value, source: TAB_ID, at: Date.now() };
  syncChannel?.postMessage(message);
  safeStorageSet(`seven-sync-${key}`, JSON.stringify(message));
}

function broadcastCinematicState(active) {
  if (cinematicHeartbeatTimer) window.clearInterval(cinematicHeartbeatTimer);
  cinematicHeartbeatTimer = 0;
  const publish = (isActive) => {
    const message = { type: 'cinematic-state', active: Boolean(isActive), source: TAB_ID, at: Date.now() };
    syncChannel?.postMessage(message);
    safeStorageSet('seven-cinematic-state-v1', JSON.stringify(message));
  };
  publish(active);
  if (active) cinematicHeartbeatTimer = window.setInterval(() => publish(true), 3000);
}

function applyRemotePreference(key, value) {
  switch (key) {
    case 'theme': if (VALID_THEMES.includes(value)) applyTheme(value, false); break;
    case 'language': if (VALID_LANGUAGES.includes(value)) setLanguagePreference(value, false); break;
    case 'performance': if (VALID_PERFORMANCE_MODES.includes(value)) applyPerformanceMode(value, false); break;
    case 'accessibility':
      if (value && typeof value === 'object') {
        accessibilityPreferences = { largeText: value.largeText === true, highContrast: value.highContrast === true, reducedMotion: value.reducedMotion === true };
        Object.entries(accessibilityPreferences).forEach(([keyName, enabled]) => safeStorageSet(`seven-access-${keyName.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, enabled));
        applyAccessibility();
      }
      break;
    case 'gestureSensitivity': if (['low','normal','high'].includes(value)) { gestureSensitivity = value; safeStorageSet('seven-gesture-sensitivity', value); $('#gesture-sensitivity').value = value; } break;
    case 'soundEffects': soundEffectsEnabled = value === true; safeStorageSet('seven-sound-effects', soundEffectsEnabled); $('#sound-effects').checked = soundEffectsEnabled; break;
    case 'cameraSize': if (VALID_CAMERA_SIZES.includes(value)) { setCameraSizeRemote(value); } break;
    case 'cameraPosition': if (VALID_CAMERA_POSITIONS.includes(value)) { setCameraPositionRemote(value); } break;
    case 'cameraPreviewVisible': cameraPreviewVisible = value === true; safeStorageSet('seven-camera-preview-visible', cameraPreviewVisible); $('#camera-preview-visible').checked = cameraPreviewVisible; cameraFrame.classList.toggle('preview-hidden', !cameraPreviewVisible); break;
    case 'cameraConfig':
      if (value && typeof value === 'object') {
        cameraDeviceId = String(value.deviceId || '').slice(0, 256);
        cameraResolution = VALID_CAMERA_RESOLUTIONS.includes(String(value.resolution)) ? String(value.resolution) : '480';
        cameraMirror = value.mirror === true;
        safeStorageSet('seven-camera-device', cameraDeviceId); safeStorageSet('seven-camera-resolution', cameraResolution); safeStorageSet('seven-camera-mirror', cameraMirror);
        $('#camera-resolution').value = cameraResolution; $('#camera-mirror').checked = cameraMirror; cameraFrame.classList.toggle('camera-unmirrored', !cameraMirror); cameraFrame.classList.toggle('landmarks-screen-normalized', cameraMirror);
        refreshCameraDevices().then(() => { $('#camera-device').value = cameraDeviceId; });
        if (cameraRunning) { stopCamera(false); startCamera(); }
      }
      break;
    case 'consent': cookieConsent = validateConsentRecord(value); consentKnown = Boolean(cookieConsent); $('#consent-analytics').checked = cookieConsent?.analytics === true; $('#consent-marketing').checked = cookieConsent?.marketing === true; break;
  }
}

function setCameraSizeRemote(size) {
  cameraFrame.classList.remove('cam-small', 'cam-normal', 'cam-large'); cameraFrame.classList.add(`cam-${size}`); safeStorageSet('seven-camera-size', size); $('#camera-size').value = size;
}
function setCameraPositionRemote(position) {
  cameraFrame.classList.remove('cam-tl', 'cam-tr', 'cam-bl', 'cam-br'); cameraFrame.classList.add(`cam-${position}`); safeStorageSet('seven-camera-position', position); $('#camera-position').value = position;
}

function handleCrossTabMessage(message) {
  if (!message || message.source === TAB_ID) return;
  if (message.type === 'preference') { applyRemotePreference(message.key, message.value); return; }
  if (message.type === 'camera-state') {
    if (message.owner !== TAB_ID) remoteCameraOwner = message.active ? message.owner : (remoteCameraOwner === message.owner ? '' : remoteCameraOwner);
    updateCrossTabControls();
    return;
  }
  if (message.type === 'camera-release') { if (remoteCameraOwner === message.owner) remoteCameraOwner = ''; updateCrossTabControls(); return; }
  if (message.type === 'cinematic-state') {
    const fresh = Boolean(message.active && Date.now() - Number(message.at || Date.now()) < 9000);
    lastCrossTabCinematicAt = fresh ? Date.now() : 0;
    $('#cross-tab-cinematic-status').classList.toggle('hidden', !fresh);
  }
}

function setupCrossTabSync() {
  try { syncChannel = 'BroadcastChannel' in window ? new BroadcastChannel('seven-speed-live-v1') : null; } catch { syncChannel = null; }
  if (syncChannel) syncChannel.addEventListener('message', (event) => handleCrossTabMessage(event.data));
  window.addEventListener('storage', (event) => {
    if (!event.key) return;
    if (event.key === 'seven-theme') applyTheme(readAllowedStorage('seven-theme', VALID_THEMES, 'system'), false);
    if (event.key === 'seven-language') setLanguagePreference(readAllowedStorage('seven-language', VALID_LANGUAGES, 'auto'), false);
    if (event.key === 'seven-access-large-text' || event.key === 'seven-access-high-contrast' || event.key === 'seven-access-reduced-motion') {
      accessibilityPreferences.largeText = readBooleanStorage('seven-access-large-text');
      accessibilityPreferences.highContrast = readBooleanStorage('seven-access-high-contrast');
      accessibilityPreferences.reducedMotion = readBooleanStorage('seven-access-reduced-motion');
      applyAccessibility();
    }
    if (event.key.startsWith('seven-sync-') && event.newValue) {
      try { handleCrossTabMessage(JSON.parse(event.newValue)); } catch {}
    }
    if (event.key === 'seven-camera-lock-v1') {
      try {
        const lock = JSON.parse(event.newValue || 'null');
        const freshLock = Boolean(lock?.owner && lock.owner !== TAB_ID && Number(lock.expiresAt || 0) > Date.now());
        if (freshLock) remoteCameraOwner = lock.owner;
        else if (!lock || lock.owner === remoteCameraOwner) remoteCameraOwner = '';
      } catch { remoteCameraOwner = ''; }
      updateCrossTabControls();
    }
    if (event.key === 'seven-camera-state-v1') {
      try {
        const state = JSON.parse(event.newValue || 'null');
        const freshState = Boolean(state?.active && state.owner && state.owner !== TAB_ID && Date.now() - Number(state.at || 0) < 8000);
        if (freshState) remoteCameraOwner = state.owner;
        else if (!state || state.owner === remoteCameraOwner) remoteCameraOwner = '';
      } catch { remoteCameraOwner = ''; }
      updateCrossTabControls();
    }
    if (event.key === 'seven-cinematic-state-v1') {
      try {
        const state = JSON.parse(event.newValue || 'null');
        const fresh = Boolean(state?.active && Date.now() - Number(state.at || 0) < 9000);
        lastCrossTabCinematicAt = fresh ? Date.now() : 0;
        $('#cross-tab-cinematic-status').classList.toggle('hidden', !fresh);
      } catch {}
    }
  });
  try {
    const cameraState = JSON.parse(localStorage.getItem('seven-camera-state-v1') || 'null');
    if (cameraState?.active && cameraState.owner !== TAB_ID && Date.now() - cameraState.at < 8000) remoteCameraOwner = cameraState.owner;
    const cinematicState = JSON.parse(localStorage.getItem('seven-cinematic-state-v1') || 'null');
    if (cinematicState?.active && cinematicState.source !== TAB_ID && Date.now() - cinematicState.at < 9000) {
      lastCrossTabCinematicAt = Date.now(); $('#cross-tab-cinematic-status').classList.remove('hidden');
    }
  } catch {}
  crossTabMonitorTimer = window.setInterval(() => {
    try {
      const cameraState = JSON.parse(localStorage.getItem('seven-camera-state-v1') || 'null');
      const cameraFresh = Boolean(cameraState?.active && cameraState.owner !== TAB_ID && Date.now() - Number(cameraState.at || 0) < 8000);
      if (!cameraFresh && remoteCameraOwner && remoteCameraOwner !== TAB_ID) remoteCameraOwner = '';
      else if (cameraFresh) remoteCameraOwner = cameraState.owner;
      const cinematicState = JSON.parse(localStorage.getItem('seven-cinematic-state-v1') || 'null');
      const cinematicFresh = Boolean(cinematicState?.active && cinematicState.source !== TAB_ID && Date.now() - Number(cinematicState.at || 0) < 9000);
      lastCrossTabCinematicAt = cinematicFresh ? Date.now() : 0;
      $('#cross-tab-cinematic-status').classList.toggle('hidden', !cinematicFresh);
      updateCrossTabControls();
    } catch { /* Storage may be unavailable in private or restricted contexts. */ }
  }, 3000);
  window.addEventListener('pagehide', () => {
    if (crossTabMonitorTimer) window.clearInterval(crossTabMonitorTimer);
    if (cinematicHeartbeatTimer) window.clearInterval(cinematicHeartbeatTimer);
    if (cameraLockOwned) {
      syncChannel?.postMessage({ type: 'camera-release', owner: TAB_ID, source: TAB_ID, at: Date.now() });
      try { const lock = JSON.parse(localStorage.getItem('seven-camera-lock-v1') || 'null'); if (lock?.owner === TAB_ID) localStorage.removeItem('seven-camera-lock-v1'); } catch {}
      const released = { type: 'camera-state', active: false, owner: TAB_ID, source: TAB_ID, at: Date.now() };
      syncChannel?.postMessage(released);
      safeStorageSet('seven-camera-state-v1', JSON.stringify(released));
    }
    if (cinematicActive) { cinematicActive = false; broadcastCinematicState(false); }
    stopCamera(false);
  });
  updateCrossTabControls();
}

function setupMobileSectionNavigation() {
  const sections = ['intro-section', 'experience-section', 'interaction-notes'].map((id) => document.getElementById(id));
  const nav = $('#mobile-section-nav');
  const buttons = Array.from(nav.querySelectorAll('[data-section-target]'));
  buttons.forEach((button) => button.addEventListener('click', () => {
    const target = document.getElementById(button.dataset.sectionTarget);
    target?.scrollIntoView({ behavior: accessibilityPreferences.reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }));
  if ('IntersectionObserver' in window) {
    sectionObserver = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a,b) => b.intersectionRatio-a.intersectionRatio)[0];
      if (!visible) return;
      buttons.forEach((button) => button.classList.toggle('active', button.dataset.sectionTarget === visible.target.id));
    }, { threshold: [0.18, 0.35, 0.55] });
    sections.forEach((section) => section && sectionObserver.observe(section));
  }
  document.addEventListener('touchstart', (event) => {
    if (!window.matchMedia('(max-width: 850px), (pointer: coarse)').matches || event.touches.length !== 1) return;
    if (event.target.closest('.viewport, .viewer-frame, .control-rail, .settings-dialog, input, select, button, a')) { mobileSwipeStart = null; return; }
    const touch = event.touches[0]; mobileSwipeStart = { x: touch.clientX, y: touch.clientY, at: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', (event) => {
    if (!mobileSwipeStart || event.changedTouches.length !== 1) { mobileSwipeStart = null; return; }
    const touch = event.changedTouches[0];
    const dx = touch.clientX - mobileSwipeStart.x; const dy = touch.clientY - mobileSwipeStart.y;
    if (Math.abs(dx) > 72 && Math.abs(dy) < 48) {
      const currentIndex = Math.max(0, buttons.findIndex((button) => button.classList.contains('active')));
      const nextIndex = Math.max(0, Math.min(sections.length - 1, currentIndex + (dx < 0 ? 1 : -1)));
      sections[nextIndex]?.scrollIntoView({ behavior: accessibilityPreferences.reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
    mobileSwipeStart = null;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { mobileSwipeStart = null; }, { passive: true });
}

function showConsoleMessage() {
  try {
    // The application never calls console.clear(); the switch only enables extra diagnostics.
    window.showDevLog = () => {
      safeStorageSet('seven-dev-log-enabled', 'true');
      window.__sevenSpeedDebugLogs = true;
      console.info('%cSEVEN SPEED · DEV LOG ATIVADO', 'color:#FE0002;font-weight:800;letter-spacing:.08em;');
      console.info('O histórico do console será preservado nas próximas visitas.');
      return 'Dev log enabled';
    };
    window.hideDevLog = () => {
      safeStorageSet('seven-dev-log-enabled', 'false');
      window.__sevenSpeedDebugLogs = false;
      console.info('SEVEN SPEED · Dev log desativado. O histórico continuará preservado.');
      return 'Dev log disabled';
    };
    window.__sevenSpeedDebugLogs = readBooleanStorage('seven-dev-log-enabled');
    window.sevenSpeedDebug = (eventName, details = null) => {
      if (!window.__sevenSpeedDebugLogs) return;
      console.debug('[SEVEN SPEED]', String(eventName).slice(0, 100), details ?? '');
    };
    window.__debug = Object.freeze({
      get modelReady() { return modelReady; },
      get rendererReady() { try { return Boolean(renderer && renderer.getContext() && !renderer.getContext().isContextLost()); } catch { return false; } },
      get meshCount() { return modelMeshes.length; },
      get modelVariant() { return activeModelVariant; },
      get compareMode() { return compareMode; },
      get version() { return APP_VERSION; }
    });
    console.log('%cIiih, tá querendo ver o que aqui? Sai pra lá.', 'color:#FE0002;font-size:16px;font-weight:800;letter-spacing:.04em;padding:8px 0;');
    console.info('Para habilitar diagnósticos persistentes, execute showDevLog() no console.');
  } catch { /* Console APIs may be restricted. */ }
}

function verifyCreditPresence() {
  const credit = document.querySelector('[data-credit-guard="seven-speed-tech-credit"]');
  const valid = Boolean(credit && credit.textContent.replace(/\s+/g, ' ').trim() === 'Mauro Reis Filho · whynotkazumi');
  root.dataset.creditIntegrity = valid ? 'present' : 'modified';
  if (!valid) console.warn(t('creditIntegrityWarning'));
  return valid;
}

function setCameraPreviewVisible(visible) {
  cameraPreviewVisible = visible === true;
  safeStorageSet('seven-camera-preview-visible', cameraPreviewVisible);
  broadcastPreference('cameraPreviewVisible', cameraPreviewVisible);
  $('#camera-preview-visible').checked = cameraPreviewVisible;
  $('#gesture-sensitivity').value = gestureSensitivity;
  $('#clip-axis').disabled = true;
  $('#clip-position').disabled = true;
  $('#clip-enabled').checked = false;
  $('#clip-position-value').textContent = '0%';
  cameraFrame.classList.toggle('preview-hidden', !cameraPreviewVisible);
}

function bindUI() {
  const progress = $('#reading-progress');
  const topButton = $('#back-to-top');
  const updateScrollChrome = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / max));
    if (progress) progress.value = ratio * 100;
    topButton?.classList.toggle('visible', window.scrollY > 520);
  };
  window.addEventListener('scroll', updateScrollChrome, { passive: true });
  window.addEventListener('resize', updateScrollChrome, { passive: true });
  updateScrollChrome();
  topButton?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: root.classList.contains('access-reduced-motion') ? 'auto' : 'smooth' }));

  initPreferenceControls();
  initCookieConsent();
  setupCrossTabSync();
  setupMobileSectionNavigation();

  $('#camera-toggle').addEventListener('click', toggleCamera);
  $('#spin-toggle').addEventListener('click', () => setAutoRotate(!autoRotate));
  $('#reset-view').addEventListener('click', resetView);
  $('#rail-reset').addEventListener('click', resetView);
  $('#zoom-in').addEventListener('click', () => zoomBy(-0.8));
  $('#zoom-out').addEventListener('click', () => zoomBy(0.8));
  $('#quick-view-front').addEventListener('click', () => alignViewToAxis('Z', 1));
  $('#quick-view-side').addEventListener('click', () => alignViewToAxis('X', 1));
  $('#quick-view-top').addEventListener('click', () => alignViewToAxis('Y', 1));
  $('#zoom-reset').addEventListener('click', () => { markUserInteraction(); adjustZoom(ZOOM_DEFAULT - targetZoom); updateZoomControls(); notify(t('zoomReset')); });
  $('#grid-toggle').addEventListener('click', () => { if (!gridHelper) return; gridHelper.visible = !gridHelper.visible; $('#grid-toggle').setAttribute('aria-pressed', String(gridHelper.visible)); notify(gridHelper.visible ? t('gridShown') : t('gridHidden')); });
  $('#copy-diagnostics').addEventListener('click', copyDiagnostics);
  updateConnectionState();
  $('#fullscreen').addEventListener('click', () => toggleFullscreen($('#viewer-frame'), 'viewer'));
  $('#fullscreen-view').addEventListener('click', () => toggleFullscreen(viewport, 'model'));
  const fullscreenExitHint = $('#fullscreen-escape-hint');
  const exitModelFullscreen = () => {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => notify(t('fullscreenUnavailable')));
  };
  fullscreenExitHint.addEventListener('click', exitModelFullscreen);
  fullscreenExitHint.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); exitModelFullscreen(); }
  });
  document.addEventListener('fullscreenchange', syncFullscreenControls);
  $('#camera-size').addEventListener('change', (event) => setCameraSize(event.target.value));
  $('#camera-position').addEventListener('change', (event) => setCameraPosition(event.target.value));
  $('#camera-device').addEventListener('change', updateCameraConfiguration);
  $('#camera-resolution').addEventListener('change', updateCameraConfiguration);
  $('#camera-mirror').addEventListener('change', updateCameraConfiguration);
  $('#camera-preview-visible').addEventListener('change', (event) => setCameraPreviewVisible(event.target.checked));
  $('#split-view-toggle').addEventListener('click', () => setCompareMode(!compareMode));
  $('#split-sync-toggle').addEventListener('click', () => {
    compareSync = !compareSync;
    if (compareSync) { secondaryTargetRx = targetRx; secondaryTargetRy = targetRy; secondaryTargetRz = targetRz; secondaryTargetZoom = targetZoom; }
    $('#split-sync-toggle').setAttribute('aria-pressed', String(compareSync));
    $('#split-sync-toggle').textContent = t(compareSync ? 'syncViews' : 'separateViews');
    playUiSound('toggle');
  });
  $('#compare-switch').addEventListener('click', () => { compareMobileSide = compareMobileSide === 0 ? 1 : 0; activeCompareSide = compareMobileSide; setCompareMode(compareMode, { silent: true }); playUiSound('toggle'); });
  $('#capture-mode').addEventListener('click', startCaptureMode);
  $('#capture-now').addEventListener('click', captureViewer);
  $('#retry-model').addEventListener('click', loadModel);
  $('#site-error-retry').addEventListener('click', () => {
    hideSiteError();
    showSiteLoading();
    loadingPanel.classList.remove('hidden', 'is-fading');
    modelError.classList.add('hidden');
    loadModel();
  });
  $('#reload-model').addEventListener('click', () => { resetClipping(); if (isolationActive) restoreAllModelMeshes(true); setPickMode(false); loadModel(); });

  $('#cinematic-add').addEventListener('click', addCinematicPoint);
  $('#cinematic-play').addEventListener('click', () => cinematicActive ? stopCinematic() : startCinematic());
  $('#cinematic-clear').addEventListener('click', clearCinematicPoints);
  $('#inspection-toggle').addEventListener('click', () => {
    const panel = $('#inspection-panel');
    const open = panel.classList.toggle('hidden') === false;
    $('#inspection-toggle').setAttribute('aria-expanded', String(open));
  });
  $('#inspection-close').addEventListener('click', () => { $('#inspection-panel').classList.add('hidden'); $('#inspection-toggle').setAttribute('aria-expanded', 'false'); });
  $('#clip-enabled').addEventListener('change', (event) => setClippingEnabled(event.target.checked));
  $('#clip-axis').addEventListener('change', updateClippingPlane);
  $('#clip-position').addEventListener('input', updateClippingPlane);
  $('#clip-reset').addEventListener('click', resetClipping);
  $('#part-picker').addEventListener('change', (event) => {
    const index = Number(event.target.value);
    if (!event.target.value || !Number.isInteger(index) || !modelMeshes[index]) { restoreHighlightedMesh(); selectedMesh = null; selectedMeshIndex = -1; updateIsolationControls(); return; }
    if (isolationActive) restoreAllModelMeshes(true);
    selectModelMesh(modelMeshes[index].mesh);
  });
  $('#select-part-mode').addEventListener('click', () => setPickMode(!pickModeActive));
  $('#isolate-part').addEventListener('click', isolateSelectedMesh);
  $('#restore-parts').addEventListener('click', restoreAllModelMeshes);
  $('#cinematic-points').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-point-index]');
    if (button) removeCinematicPoint(Number(button.dataset.pointIndex));
  });
  $('#cinematic-point-name').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); addCinematicPoint(); }
  });

  viewport.addEventListener('keydown', (event) => {
    const key = event.key;
    if (event.target.matches('input, select, textarea, button')) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '0', ' ', 'Spacebar', 'r', 'R', 'a', 'A', 'f', 'F'].includes(key)) stopCinematic(false);
    const step = event.shiftKey ? 0.18 : 0.08;
    if (key === 'ArrowLeft') { adjustRotation(-step, 0); event.preventDefault(); }
    else if (key === 'ArrowRight') { adjustRotation(step, 0); event.preventDefault(); }
    else if (key === 'ArrowUp') { adjustRotation(0, -step); event.preventDefault(); }
    else if (key === 'ArrowDown') { adjustRotation(0, step); event.preventDefault(); }
    else if (key === '+' || key === '=') { zoomBy(-0.8); event.preventDefault(); }
    else if (key === '-') { zoomBy(0.8); event.preventDefault(); }
    else if (key === '0' || key === 'r' || key === 'R') { resetView(); event.preventDefault(); }
    else if (key === ' ' || key === 'Spacebar' || key === 'a' || key === 'A') { setAutoRotate(!autoRotate); event.preventDefault(); }
    else if (key === 'f' || key === 'F') { toggleFullscreen(viewport, 'model'); event.preventDefault(); }
  });

  const menu = $('#menu-toggle');
  const nav = $('.header-nav');
  menu.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? '×' : '☰';
  });
  nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded', 'false');
    menu.textContent = '☰';
  }));

  $('#site-settings-toggle').addEventListener('click', () => openDialog('site-settings'));
  document.querySelectorAll('[data-close-dialog]').forEach((button) => {
    button.addEventListener('click', () => closeDialog(button.dataset.closeDialog));
  });
  $('#site-settings').addEventListener('close', () => {
    $('#cookie-preferences-inline').classList.add('hidden');
    $('#open-cookie-settings').setAttribute('aria-expanded', 'false');
  });
  $('#open-cookie-settings').addEventListener('click', showCookieSettings);
  $('#reject-cookies').addEventListener('click', () => saveConsent(false, false));
  $('#save-cookie-settings').addEventListener('click', () => saveConsent($('#consent-analytics').checked, $('#consent-marketing').checked));

  $('#current-year').textContent = new Date().getFullYear();
  const cameraSize = readAllowedStorage('seven-camera-size', VALID_CAMERA_SIZES, 'normal');
  const cameraPosition = readAllowedStorage('seven-camera-position', VALID_CAMERA_POSITIONS, 'br');
  $('#camera-size').value = cameraSize;
  $('#camera-position').value = cameraPosition;
  $('#camera-resolution').value = cameraResolution;
  $('#camera-mirror').checked = cameraMirror;
  $('#camera-preview-visible').checked = cameraPreviewVisible;
  $('#gesture-sensitivity').value = gestureSensitivity;
  $('#clip-axis').disabled = true;
  $('#clip-position').disabled = true;
  $('#clip-enabled').checked = false;
  $('#clip-position-value').textContent = '0%';
  cameraFrame.classList.toggle('preview-hidden', !cameraPreviewVisible);
  applyPerformanceMode(performancePreference, false);
  cameraFrame.classList.toggle('camera-unmirrored', !cameraMirror);
  cameraFrame.classList.toggle('landmarks-screen-normalized', cameraMirror);
  setCameraSize(cameraSize);
  setCameraPosition(cameraPosition);
  refreshCameraDevices();
  if (!mediaDevicesChangeBound && navigator.mediaDevices?.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', refreshCameraDevices);
    mediaDevicesChangeBound = true;
  }
  renderCinematicPoints();
  updateIsolationControls();
  updateSpinControl();
  updateZoomControls();
  checkPortraitPrompt();
  syncFullscreenControls();
}

function boot() {
  if (window.__sevenSpeedFallbackActive) return;
  showConsoleMessage();
  restoreSavedView();
  verifyCreditPresence();
  bindUI();
  try {
    createScene();
    loadModel();
    window.__sevenSpeedAppStarted = true;
  } catch (error) {
    console.error('Falha ao inicializar a visualização 3D:', error);
    window.dispatchEvent(new CustomEvent('seven-speed:webgl-failed', { detail: { message: String(error?.message || '') } }));
    if (!window.__sevenSpeedFallbackActive) showModelError(t('modelErrorDescription'));
  }
  window.addEventListener('offline', () => { updateConnectionState(); notify(t('offlineNotice')); });
  window.addEventListener('online', () => {
    updateConnectionState();
    notify(t('onlineNotice'));
    if (!modelReady && !modelError.classList.contains('hidden')) loadModel();
  });
  window.addEventListener('pagehide', persistCurrentView);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persistCurrentView(); });
  window.addEventListener('beforeunload', () => {
    modelLoadController?.abort();
    window.clearTimeout(viewSaveTimer);
    persistCurrentView();
    stopCamera(false);
    cancelAnimationFrame(animationFrame);
    if (cameraLoopId) window.clearTimeout(cameraLoopId);
    window.clearTimeout(fullscreenCursorTimer);
    window.clearTimeout(fullscreenHintTimer);
    window.clearTimeout(fullscreenEscapeTimer);
    if (renderObserver) renderObserver.disconnect();
    if (audioContext && audioContext.state !== 'closed') audioContext.close().catch(() => {});
  });
}

boot();
