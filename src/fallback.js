/* Compatibility fallback kept in ES5 so older browsers can execute it. */
(function () {
  var activated = false;

  function dispatchFallbackEvent(reason) {
    var event;
    try {
      event = new CustomEvent('seven-speed:fallback-active', { detail: { reason: reason } });
    } catch (error) {
      event = document.createEvent('CustomEvent');
      event.initCustomEvent('seven-speed:fallback-active', false, false, { reason: reason });
    }
    document.dispatchEvent(event);
  }

  function activate(reason) {
    if (activated) return;
    activated = true;
    window.__sevenSpeedFallbackActive = true;

    /* A aplicação precisa de HTTP(S): nunca tente resolver o GLB a partir de file://. */
    if (window.location && window.location.protocol === 'file:') {
      var localLoading = document.getElementById('site-loading-screen');
      var localSiteError = document.getElementById('site-error-screen');
      var localTitle = document.getElementById('site-error-title');
      var localDetail = document.getElementById('site-error-detail');
      var localRetry = document.getElementById('site-error-retry');
      var localPanel = document.getElementById('compatibility-fallback');
      if (localLoading && localLoading.classList) {
        localLoading.classList.add('is-hiding');
        window.setTimeout(function () { localLoading.classList.add('hidden'); }, 520);
      }
      if (localPanel && localPanel.classList) localPanel.classList.add('hidden');
      if (localTitle) localTitle.textContent = 'ABERTURA LOCAL NÃO SUPORTADA';
      if (localDetail) {
        localDetail.textContent = 'Erro de segurança: esta página não pode carregar o modelo nem criar links para file:/// quando é aberta diretamente como arquivo local. Inicie o servidor na pasta do projeto com “py server.py” e acesse “http://localhost:8080”. Em produção, publique o site usando HTTPS.';
      }
      if (localRetry) {
        localRetry.textContent = 'INICIE O SERVIDOR LOCAL';
        localRetry.disabled = true;
        localRetry.setAttribute('aria-disabled', 'true');
      }
      if (localSiteError && localSiteError.classList) localSiteError.classList.remove('hidden');
      dispatchFallbackEvent('file-protocol');
      return;
    }

    var root = document.documentElement;
    var loading = document.getElementById('model-loading');
    var error = document.getElementById('model-error');
    var panel = document.getElementById('compatibility-fallback');
    var status = document.getElementById('model-status');
    var siteLoading = document.getElementById('site-loading-screen');
    var siteError = document.getElementById('site-error-screen');
    var video = document.getElementById('fallback-video');

    if (root && root.classList) root.classList.add('compatibility-mode');
    if (loading && loading.classList) loading.classList.add('hidden');
    if (siteLoading && siteLoading.classList) siteLoading.classList.add('is-hiding');
    if (siteError && siteError.classList) siteError.classList.add('hidden');
    if (siteLoading) window.setTimeout(function () { if (siteLoading.classList) siteLoading.classList.add('hidden'); }, 520);
    if (error && error.classList) error.classList.add('hidden');
    if (panel && panel.classList) panel.classList.remove('hidden');
    if (status) {
      status.className = 'model-status ready';
      status.textContent = 'VIDEO · COMPATIBILITY';
    }

    if (video) {
      try {
        video.load();
        var motionPreference = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        var reduceMotion = motionPreference && motionPreference.matches;
        if (!reduceMotion && typeof video.play === 'function') {
          var playRequest = video.play();
          if (playRequest && typeof playRequest.catch === 'function') {
            playRequest.catch(function () {});
          }
        }
      } catch (videoError) {
        /* The poster remains visible if video playback is unsupported. */
      }
    }

    dispatchFallbackEvent(reason || 'unknown');
  }

  window.showSevenSpeedFallback = activate;

  if (window.location && window.location.protocol === 'file:') {
    if (document.readyState === 'loading' && document.addEventListener) {
      document.addEventListener('DOMContentLoaded', function () { activate('file-protocol'); }, { once: true });
    } else {
      activate('file-protocol');
    }
  }

  if (document.addEventListener) {
    document.addEventListener('click', function (event) {
      var target = event.target;
      while (target && target !== document) {
        if (target.id === 'fallback-retry') {
          window.location.reload();
          return;
        }
        target = target.parentNode;
      }
    }, false);
  }
}());
