import test from 'node:test';
import assert from 'node:assert/strict';
import { assertGLBBuffer, resolveSameOriginModelURL } from '../src/glb-utils.js';

function validGLB() {
  const buffer = new ArrayBuffer(20);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, 20, true);
  return buffer;
}

test('accepts a structurally valid GLB v2 header', () => assert.equal(assertGLBBuffer(validGLB()).byteLength, 20));
test('rejects HTML or arbitrary buffers', () => assert.throws(() => assertGLBBuffer(new Uint8Array(20).fill(65).buffer), /signature/));
test('rejects mismatched declared length', () => { const b = validGLB(); new DataView(b).setUint32(8, 999, true); assert.throws(() => assertGLBBuffer(b), /length/); });
test('resolves same-origin HTTPS model URL', () => assert.equal(resolveSameOriginModelURL('./assets/car.glb', 'https://example.test/').href, 'https://example.test/assets/car.glb'));
test('rejects file protocol and cross-origin model URLs', () => {
  assert.throws(() => resolveSameOriginModelURL('file:///C:/car.glb', 'https://example.test/'), /current HTTP/);
  assert.throws(() => resolveSameOriginModelURL('https://evil.test/car.glb', 'https://example.test/'), /current HTTP/);
});
