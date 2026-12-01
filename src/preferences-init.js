/* Applies persisted preferences before the stylesheet is painted. */
(() => {
  const validThemes = ['system', 'light', 'dark'];
  const validLanguages = ['auto', 'pt-BR', 'en', 'es'];
  const read = (key, allowed, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return allowed.includes(value) ? value : fallback;
    } catch {
      return fallback;
    }
  };
  const themePreference = read('seven-theme', validThemes, 'system');
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const theme = themePreference === 'system' ? (systemDark ? 'dark' : 'light') : themePreference;
  const languagePreference = read('seven-language', validLanguages, 'auto');
  const browserLanguages = navigator.languages?.length ? navigator.languages : [navigator.language || 'pt-BR'];
  const detectLanguage = () => {
    for (const rawLanguage of browserLanguages) {
      const value = String(rawLanguage).toLowerCase();
      if (value.startsWith('es')) return 'es';
      if (value.startsWith('en')) return 'en';
      if (value.startsWith('pt')) return 'pt-BR';
    }
    return 'pt-BR';
  };
  const language = languagePreference === 'auto' ? detectLanguage() : languagePreference;

  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.themePreference = themePreference;
  document.documentElement.lang = language;
  document.documentElement.dataset.languagePreference = languagePreference;
  const favicon = document.querySelector('#theme-favicon');
  if (favicon) favicon.setAttribute('href', `./assets/favicon-${theme}.svg`);
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#101010' : '#FFFFFF');
})();
