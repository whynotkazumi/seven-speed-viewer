export function resolveSameOriginModelURL(path, base = globalThis.location?.href) {
  const url = new URL(path, base);
  const origin = new URL(base).origin;
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) {
    throw new TypeError('The model must be loaded from the current HTTP(S) origin.');
  }
  return url;
}

export function assertGLBBuffer(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 20) throw new TypeError('Invalid GLB buffer.');
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new TypeError('GLB signature mismatch.');
  if (view.getUint32(4, true) !== 2) throw new TypeError('Unsupported glTF binary version.');
  if (view.getUint32(8, true) !== buffer.byteLength) throw new TypeError('GLB declared length mismatch.');
  return buffer;
}

export function readGLBJSON(buffer) {
  assertGLBBuffer(buffer);
  const view = new DataView(buffer);
  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + chunkLength > buffer.byteLength) throw new TypeError('Invalid GLB chunk length.');
    if (chunkType === 0x4E4F534A) {
      const bytes = new Uint8Array(buffer, offset, chunkLength);
      const json = new TextDecoder().decode(bytes).replace(/[\u0000\u0020]+$/g, '');
      return JSON.parse(json);
    }
    offset += chunkLength;
  }
  throw new TypeError('GLB JSON chunk was not found.');
}

export async function fetchGLBBuffer(url, {
  signal,
  timeoutMs = 55_000,
  onProgress = () => {},
  fetchImpl = globalThis.fetch,
  cache = 'no-cache'
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Fetch is not available.');
  if (signal?.aborted) throw abortError();

  const controller = new AbortController();
  let timedOut = false;
  const forwardAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', forwardAbort, { once: true });
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchImpl(String(url), {
      method: 'GET',
      mode: 'same-origin',
      credentials: 'same-origin',
      cache,
      signal: controller.signal,
      headers: { Accept: 'model/gltf-binary, application/octet-stream;q=0.9, */*;q=0.2' }
    });

    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      throw new TypeError('Server returned a document instead of a GLB.');
    }

    const total = Number(response.headers.get('content-length') || 0);
    let buffer;
    if (response.body?.getReader) {
      const reader = response.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (signal?.aborted) {
          await reader.cancel().catch(() => {});
          throw abortError();
        }
        chunks.push(value);
        received += value.byteLength;
        onProgress(received, total);
      }
      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      buffer = merged.buffer;
    } else {
      buffer = await response.arrayBuffer();
      onProgress(buffer.byteLength, total || buffer.byteLength);
    }

    if (signal?.aborted) throw abortError();
    return assertGLBBuffer(buffer);
  } catch (error) {
    if (timedOut) {
      const timeoutError = new Error(`GLB request timed out after ${timeoutMs} ms.`);
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }
    if (signal?.aborted) throw abortError();
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', forwardAbort);
  }
}

export async function fetchGLBWithRetry(url, {
  signal,
  retries = 1,
  retryDelayMs = 450,
  onProgress,
  fetchImpl,
  timeoutMs = 55_000
} = {}) {
  let lastError;
  const base = new URL(String(url));
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (signal?.aborted) throw abortError();
    const attemptURL = new URL(base);
    if (attempt > 0) attemptURL.searchParams.set('_retry', String(Date.now()));
    try {
      return await fetchGLBBuffer(attemptURL, {
        signal,
        timeoutMs,
        onProgress,
        fetchImpl,
        cache: attempt > 0 ? 'reload' : 'no-cache'
      });
    } catch (error) {
      lastError = error;
      if (signal?.aborted || attempt >= retries || !isRetryable(error)) throw error;
      await delay(retryDelayMs, signal);
    }
  }
  throw lastError;
}

function isRetryable(error) {
  return error?.name === 'TypeError' || Number(error?.status) >= 500;
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const cleanup = () => signal?.removeEventListener('abort', onAbort);
    const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); cleanup(); reject(abortError()); };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function abortError() {
  const error = new Error('GLB request was aborted.');
  error.name = 'AbortError';
  return error;
}
