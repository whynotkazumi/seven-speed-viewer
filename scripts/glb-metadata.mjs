import fs from 'node:fs';

export function inspectGLB(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.byteLength < 20 || buffer.toString('ascii', 0, 4) !== 'glTF') throw new Error(`Invalid GLB: ${filePath}`);
  const version = buffer.readUInt32LE(4);
  const declaredLength = buffer.readUInt32LE(8);
  if (version !== 2 || declaredLength !== buffer.byteLength) throw new Error(`Invalid GLB header: ${filePath}`);

  let offset = 12;
  let document = null;
  let binaryBytes = 0;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (offset + length > buffer.length) throw new Error('GLB chunk exceeds file length.');
    if (type === 0x4E4F534A) document = JSON.parse(buffer.toString('utf8', offset, offset + length).replace(/[\u0000\u0020]+$/g, ''));
    if (type === 0x004E4942) binaryBytes += length;
    offset += length;
  }
  if (!document) throw new Error('GLB JSON chunk missing.');

  const meshes = document.meshes || [];
  const primitives = meshes.flatMap((mesh) => mesh.primitives || []);
  let vertices = 0;
  let indices = 0;
  let triangles = 0;
  const modes = new Map();
  for (const primitive of primitives) {
    const positionIndex = primitive.attributes?.POSITION;
    const vertexCount = positionIndex == null ? 0 : (document.accessors?.[positionIndex]?.count || 0);
    const indexCount = primitive.indices == null ? 0 : (document.accessors?.[primitive.indices]?.count || 0);
    const mode = primitive.mode ?? 4;
    vertices += vertexCount;
    indices += indexCount;
    modes.set(mode, (modes.get(mode) || 0) + 1);
    if (mode === 4) triangles += indexCount ? Math.floor(indexCount / 3) : Math.floor(vertexCount / 3);
    else if (mode === 5 || mode === 6) triangles += Math.max(0, (indexCount || vertexCount) - 2);
  }

  return {
    path: filePath,
    bytes: buffer.byteLength,
    glbVersion: version,
    jsonBytes: document ? Buffer.byteLength(JSON.stringify(document)) : 0,
    binaryBytes,
    assetVersion: document.asset?.version || 'unknown',
    generator: document.asset?.generator || 'unknown',
    scenes: (document.scenes || []).length,
    nodes: (document.nodes || []).length,
    meshes: meshes.length,
    primitives: primitives.length,
    materials: (document.materials || []).length,
    textures: (document.textures || []).length,
    images: (document.images || []).length,
    animations: (document.animations || []).length,
    accessors: (document.accessors || []).length,
    bufferViews: (document.bufferViews || []).length,
    vertices,
    indices,
    triangles,
    modes: Object.fromEntries(modes),
    extensionsUsed: document.extensionsUsed || [],
    extensionsRequired: document.extensionsRequired || [],
    meshNames: meshes.map((mesh) => mesh.name || '<unnamed>'),
    materialNames: (document.materials || []).map((material) => material.name || '<unnamed>'),
    imageNames: (document.images || []).map((image) => image.name || '<unnamed>')
  };
}

export function formatReport(info) {
  const mb = (info.bytes / 1_000_000).toFixed(2);
  return [
    `GLB: ${info.path}`,
    `File size: ${info.bytes.toLocaleString('en-US')} bytes (${mb} MB)`,
    `Container: GLB v${info.glbVersion} / glTF ${info.assetVersion}`,
    `Generator: ${info.generator}`,
    `Scenes: ${info.scenes}`,
    `Nodes: ${info.nodes}`,
    `Meshes: ${info.meshes}`,
    `Primitives: ${info.primitives}`,
    `Materials: ${info.materials}`,
    `Textures: ${info.textures}`,
    `Images: ${info.images}`,
    `Animations: ${info.animations}`,
    `Accessors: ${info.accessors}`,
    `Buffer views: ${info.bufferViews}`,
    `Binary payload: ${info.binaryBytes.toLocaleString('en-US')} bytes`,
    `POSITION counts (summed per primitive): ${info.vertices.toLocaleString('en-US')}`,
    `Index count: ${info.indices.toLocaleString('en-US')}`,
    `Approximate triangle count: ${info.triangles.toLocaleString('en-US')}`,
    `Primitive modes: ${JSON.stringify(info.modes)}`,
    `Extensions used: ${info.extensionsUsed.join(', ') || 'none'}`,
    `Extensions required: ${info.extensionsRequired.join(', ') || 'none'}`,
    '',
    'Mesh inventory:',
    ...info.meshNames.map((name, index) => `  ${String(index).padStart(2, '0')} ${name}`),
    '',
    'Material inventory:',
    ...info.materialNames.map((name, index) => `  ${String(index).padStart(2, '0')} ${name}`),
    '',
    'Image inventory:',
    ...(info.imageNames.length ? info.imageNames.map((name, index) => `  ${String(index).padStart(2, '0')} ${name}`) : ['  No images embedded.']),
    ''
  ].join('\n');
}
