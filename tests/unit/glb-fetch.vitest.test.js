import { describe, expect, it, vi } from 'vitest';
import { fetchGLBBuffer, fetchGLBWithRetry } from '../../src/glb-utils.js';

function validGLB() {
  const bytes = new ArrayBuffer(20);
  const view = new DataView(bytes);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, 20, true);
  return bytes;
}

function response(buffer = validGLB(), status = 200, type = 'model/gltf-binary') {
  return new Response(buffer, { status, headers: { 'content-type': type, 'content-length': String(buffer.byteLength) } });
}

const url = 'https://seven-speed.test/assets/car.glb?v=1.10.0';

describe('GLB network pipeline', () => {
  it('accepts a valid GLB response', async () => {
    const result = await fetchGLBBuffer(url, { fetchImpl: vi.fn().mockResolvedValue(response()) });
    expect(result.byteLength).toBe(20);
  });

  it('rejects HTTP 404 without retry', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(new ArrayBuffer(0), 404));
    await expect(fetchGLBWithRetry(url, { fetchImpl, retries: 1 })).rejects.toMatchObject({ status: 404 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects an HTML document disguised as a model response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(new TextEncoder().encode('<html>error</html>').buffer, 200, 'text/html'));
    await expect(fetchGLBBuffer(url, { fetchImpl })).rejects.toThrow(/document instead of a GLB/i);
  });

  it('rejects arbitrary bytes with the wrong GLB signature', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(new Uint8Array(20).fill(65).buffer));
    await expect(fetchGLBBuffer(url, { fetchImpl })).rejects.toThrow(/signature/i);
  });

  it('times out a stalled fetch', async () => {
    const fetchImpl = vi.fn((_target, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted by timeout')), { once: true });
    }));
    await expect(fetchGLBBuffer(url, { fetchImpl, timeoutMs: 12 })).rejects.toMatchObject({ name: 'TimeoutError' });
  });

  it('retries transient HTTP 5xx and accepts the next valid response', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(response(new ArrayBuffer(0), 503))
      .mockResolvedValueOnce(response());
    const result = await fetchGLBWithRetry(url, { fetchImpl, retries: 1, retryDelayMs: 0 });
    expect(result.byteLength).toBe(20);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('aborts an obsolete request when the caller cancels it', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn((_target, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    const pending = fetchGLBBuffer(url, { fetchImpl, signal: controller.signal, timeoutMs: 5_000 });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
