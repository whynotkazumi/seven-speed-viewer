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
