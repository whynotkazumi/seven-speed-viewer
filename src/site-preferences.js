/* Shared site-wide preferences for the viewer, changelog and future static pages. */
(() => {
  const KEYS = {
    theme: 'seven-theme', language: 'seven-language',
    largeText: 'seven-access-large-text', highContrast: 'seven-access-high-contrast', reducedMotion: 'seven-access-reduced-motion'
  };
  const allowed = { theme: ['system', 'light', 'dark'], language: ['auto', 'pt-BR', 'en', 'es'] };
  const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const systemDark = () => globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const resolveTheme = (value) => value === 'system' ? (systemDark() ? 'dark' : 'light') : value;
  const resolveLanguage = (value) => {
    if (value !== 'auto') return value;
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language || 'pt-BR'];
    for (const item of langs) { const lang = String(item).toLowerCase(); if (lang.startsWith('es')) return 'es'; if (lang.startsWith('en')) return 'en'; if (lang.startsWith('pt')) return 'pt-BR'; }
    return 'pt-BR';
  };
  const translations = {
    'pt-BR': { settings:'CONFIGURAÇÕES', appearance:'APARÊNCIA', theme:'Tema', language:'Idioma', system:'Automático (dispositivo)', light:'Claro', dark:'Escuro', portuguese:'Português (Brasil)', english:'English', spanish:'Español', accessibility:'ACESSIBILIDADE', largeText:'Aumentar texto', contrast:'Contraste reforçado', motion:'Reduzir movimentos', close:'FECHAR', back:'VOLTAR AO VISUALIZADOR', history:'HISTÓRICO DE VERSÕES', intro:'Registro de recursos, melhorias técnicas e atualizações da experiência digital da SEVEN SPEED.', evolution:'Evolução contínua da experiência.', current:'VERSÃO ATUAL', footer:'Registro de versões da experiência digital.' },
    en: { settings:'SETTINGS', appearance:'APPEARANCE', theme:'Theme', language:'Language', system:'Automatic (device)', light:'Light', dark:'Dark', portuguese:'Português (Brasil)', english:'English', spanish:'Español', accessibility:'ACCESSIBILITY', largeText:'Larger text', contrast:'High contrast', motion:'Reduce motion', close:'CLOSE', back:'BACK TO VIEWER', history:'VERSION HISTORY', intro:'A record of features, technical improvements and updates to the SEVEN SPEED digital experience.', evolution:'Continuous evolution of the experience.', current:'CURRENT VERSION', footer:'Version record of the digital experience.' },
    es: { settings:'AJUSTES', appearance:'APARIENCIA', theme:'Tema', language:'Idioma', system:'Automático (dispositivo)', light:'Claro', dark:'Oscuro', portuguese:'Português (Brasil)', english:'English', spanish:'Español', accessibility:'ACCESIBILIDAD', largeText:'Aumentar texto', contrast:'Contraste reforzado', motion:'Reducir movimiento', close:'CERRAR', back:'VOLVER AL VISUALIZADOR', history:'HISTORIAL DE VERSIONES', intro:'Registro de funciones, mejoras técnicas y actualizaciones de la experiencia digital de SEVEN SPEED.', evolution:'Evolución continua de la experiencia.', current:'VERSIÓN ACTUAL', footer:'Registro de versiones de la experiencia digital.' }
  };
  const $ = (selector) => document.querySelector(selector);
  function apply() {
    const themePref = allowed.theme.includes(read(KEYS.theme, 'system')) ? read(KEYS.theme, 'system') : 'system';
    const languagePref = allowed.language.includes(read(KEYS.language, 'auto')) ? read(KEYS.language, 'auto') : 'auto';
    const theme = resolveTheme(themePref), language = resolveLanguage(languagePref), dict = translations[language];
    const root = document.documentElement;
    root.dataset.theme = theme; root.dataset.themePreference = themePref; root.dataset.languagePreference = languagePref; root.lang = language;
    root.classList.toggle('access-large-text', read(KEYS.largeText, 'false') === 'true');
    root.classList.toggle('access-high-contrast', read(KEYS.highContrast, 'false') === 'true');
    root.classList.toggle('access-reduced-motion', read(KEYS.reducedMotion, 'false') === 'true');
    document.querySelectorAll('[data-site-pref-text]').forEach((node) => { const key = node.dataset.sitePrefText; if (dict[key]) node.textContent = dict[key]; });
    document.querySelectorAll('[data-site-pref-text-aria]').forEach((node) => { const key = node.dataset.sitePrefTextAria; if (dict[key]) node.setAttribute('aria-label', dict[key]); });
    const themeSelect = $('#site-theme'), languageSelect = $('#site-language');
    if (themeSelect) themeSelect.value = themePref;
    if (languageSelect) languageSelect.value = languagePref;
    ['largeText','highContrast','reducedMotion'].forEach((key) => { const input = $(`#site-${key}`); if (input) input.checked = read(KEYS[key], 'false') === 'true'; });
    const icon = $('#theme-favicon'); if (icon) icon.href = `./assets/favicon-${theme}.svg`;
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = theme === 'dark' ? '#101010' : '#FFFFFF';
    document.querySelectorAll('[data-logo-light][data-logo-dark]').forEach((img) => { const src = theme === 'dark' ? img.dataset.logoDark : img.dataset.logoLight; if (src) img.src = src; });
    return { themePref, languagePref };
  }
  function bind() {
    const button = $('#site-preferences-open'), dialog = $('#site-preferences-dialog');
    if (!button || !dialog) return;
    button.addEventListener('click', () => { apply(); if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', ''); });
    $('#site-preferences-close')?.addEventListener('click', () => dialog.close());
    $('#site-preferences-close-bottom')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    $('#site-theme')?.addEventListener('change', (event) => { if (allowed.theme.includes(event.target.value)) write(KEYS.theme, event.target.value); apply(); });
    $('#site-language')?.addEventListener('change', (event) => { if (allowed.language.includes(event.target.value)) write(KEYS.language, event.target.value); apply(); });
    [['largeText','largeText'],['highContrast','highContrast'],['reducedMotion','reducedMotion']].forEach(([id,key]) => $(`#site-${id}`)?.addEventListener('change', (event) => { write(KEYS[key], String(event.target.checked)); apply(); }));
  }
  window.addEventListener('storage', (event) => { if (Object.values(KEYS).includes(event.key)) apply(); });
  const media = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  media?.addEventListener?.('change', () => { if (read(KEYS.theme, 'system') === 'system') apply(); });
  window.addEventListener('seven-speed:preferences-changed', apply);
  const initialize = () => { bind(); apply(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
  apply();
})();
