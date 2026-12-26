/* Zero-dependency offline glTF 2.0 binary (.glb) loader for Three.js r160.1 */
window.HD = window.HD || {};

(function (HD) {
  'use strict';

  const MAGIC_GLTF = 0x46546C67;
  const CHUNK_JSON = 0x4E4F534A;
  const CHUNK_BIN  = 0x004E4942;

  const cache = {}; // url -> Promise<parsedAsset>

  function makeTypedArray(binBuf, binOffset, view, acc) {
    const byteOffset = binOffset + (view.byteOffset || 0) + (acc.byteOffset || 0);
    const numComp = acc.type === 'SCALAR' ? 1 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC3' ? 3 : 4;
    const len = acc.count * numComp;
    if (acc.componentType === 5126) return new Float32Array(binBuf, byteOffset, len);
    if (acc.componentType === 5123) return new Uint16Array(binBuf, byteOffset, len);
    if (acc.componentType === 5125) return new Uint32Array(binBuf, byteOffset, len);
    if (acc.componentType === 5121) return new Uint8Array(binBuf, byteOffset, len);
    throw new Error('Unsupported accessor componentType: ' + acc.componentType);
  }

  function decodeBlobTexture(binBuf, binOffset, view, mime, isColor, maxAniso) {
    const bytes = new Uint8Array(binBuf, binOffset + (view.byteOffset || 0), view.byteLength);
    const blob = new Blob([bytes], { type: mime || 'image/png' });
    const url = URL.createObjectURL(blob);
    const tex = new THREE.TextureLoader().load(url, function () {
      URL.revokeObjectURL(url);
    });
    tex.flipY = false; // glTF UV origin is top-left
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso || 8;
    if (isColor && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function parseGLB(arrayBuffer) {
    const dv = new DataView(arrayBuffer);
    if (dv.getUint32(0, true) !== MAGIC_GLTF) throw new Error('Invalid GLB magic');
    const version = dv.getUint32(4, true);
    if (version !== 2) throw new Error('Unsupported glTF version: ' + version);

    let off = 12;
    let gltf = null;
    let binOffset = 0;
    while (off + 8 <= arrayBuffer.byteLength) {
      const chunkLen = dv.getUint32(off, true);
      const chunkType = dv.getUint32(off + 4, true);
      off += 8;
      if (chunkType === CHUNK_JSON) {
        const text = new TextDecoder('utf-8').decode(new Uint8Array(arrayBuffer, off, chunkLen));
        gltf = JSON.parse(text);
      } else if (chunkType === CHUNK_BIN) {
        binOffset = off;
      }
      off += chunkLen;
    }
    if (!gltf) throw new Error('GLB missing JSON chunk');

    // Build shared BufferGeometries for every mesh primitive (cheap to clone across car presets!)
    const geometries = (gltf.meshes || []).map(function (meshDef) {
      return (meshDef.primitives || []).map(function (prim) {
        const geo = new THREE.BufferGeometry();
        const attrs = prim.attributes || {};
        if (attrs.POSITION !== undefined) {
          const acc = gltf.accessors[attrs.POSITION];
          geo.setAttribute('position', new THREE.BufferAttribute(makeTypedArray(arrayBuffer, binOffset, gltf.bufferViews[acc.bufferView], acc), 3));
        }
        if (attrs.NORMAL !== undefined) {
          const acc = gltf.accessors[attrs.NORMAL];
          geo.setAttribute('normal', new THREE.BufferAttribute(makeTypedArray(arrayBuffer, binOffset, gltf.bufferViews[acc.bufferView], acc), 3));
        }
        if (attrs.TEXCOORD_0 !== undefined) {
          const acc = gltf.accessors[attrs.TEXCOORD_0];
          geo.setAttribute('uv', new THREE.BufferAttribute(makeTypedArray(arrayBuffer, binOffset, gltf.bufferViews[acc.bufferView], acc), 2));
        }
        if (prim.indices !== undefined) {
          const acc = gltf.accessors[prim.indices];
          geo.setIndex(new THREE.BufferAttribute(makeTypedArray(arrayBuffer, binOffset, gltf.bufferViews[acc.bufferView], acc), 1));
        }
        if (!attrs.NORMAL) geo.computeVertexNormals();
        return { geo: geo, matIndex: prim.material };
      });
    });

    // Decode unique textures lazily into color/linear variants
    const colorTexCache = {};
    const linearTexCache = {};
    function getTex(texIdx, isColor) {
      if (texIdx === undefined || texIdx === null) return null;
      const tCache = isColor ? colorTexCache : linearTexCache;
      if (tCache[texIdx]) return tCache[texIdx];
      const texDef = (gltf.textures || [])[texIdx];
      if (!texDef) return null;
      const imgDef = (gltf.images || [])[texDef.source];
      if (!imgDef || imgDef.bufferView === undefined) return null;
      const view = gltf.bufferViews[imgDef.bufferView];
      const t = decodeBlobTexture(arrayBuffer, binOffset, view, imgDef.mimeType, isColor, 8);
      tCache[texIdx] = t;
      return t;
    }

    const extras = (gltf.asset && gltf.asset.extras) || {};
    const lightOnTex = extras.lightOnTextureIndex !== undefined ? getTex(extras.lightOnTextureIndex, true) : null;

    // Pre-build shared base textures so clones don't duplicate GPU images
    const matDefs = gltf.materials || [];
    const baseTexRefs = matDefs.map(function (md) {
      const pbr = md.pbrMetallicRoughness || {};
      return {
        map: pbr.baseColorTexture ? getTex(pbr.baseColorTexture.index, true) : null,
        normalMap: md.normalTexture ? getTex(md.normalTexture.index, false) : null
      };
    });

    function instantiate() {
      const materials = matDefs.map(function (md, idx) {
        const pbr = md.pbrMetallicRoughness || {};
        const bc = pbr.baseColorFactor || [1, 1, 1, 1];
        const low = (md.name || '').toLowerCase();
        const refs = baseTexRefs[idx];
        const alphaMode = md.alphaMode || 'OPAQUE';
        const isPaint = low.indexOf('car_paint') !== -1;
        const isGlass = low.indexOf('glass') !== -1;
        const isLights = low.indexOf('lights') !== -1;

        const color = new THREE.Color(bc[0], bc[1], bc[2]);
        let mat;
        if (isPaint) {
          mat = new THREE.MeshPhysicalMaterial({
            color: color,
            metalness: pbr.metallicFactor !== undefined ? pbr.metallicFactor : 0.62,
            roughness: pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 0.16,
            clearcoat: 1.0,
            clearcoatRoughness: 0.035,
            envMapIntensity: 1.85
          });
        } else if (isGlass) {
          mat = new THREE.MeshPhysicalMaterial({
            color: color,
            map: refs.map,
            metalness: 0.15,
            roughness: 0.05,
            clearcoat: 1.0,
            clearcoatRoughness: 0.02,
            transparent: true,
            opacity: bc[3] !== undefined ? bc[3] : 0.45,
            depthWrite: false,
            envMapIntensity: 2.0
          });
        } else {
          const opts = {
            color: color,
            map: refs.map,
            normalMap: refs.normalMap,
            metalness: pbr.metallicFactor !== undefined ? pbr.metallicFactor : 0.25,
            roughness: pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 0.45,
            envMapIntensity: 1.25
          };
          if (alphaMode === 'MASK') {
            opts.alphaTest = md.alphaCutoff !== undefined ? md.alphaCutoff : 0.4;
          } else if (alphaMode === 'BLEND') {
            opts.transparent = true;
            opts.opacity = bc[3] !== undefined ? bc[3] : 1.0;
          }
          if (md.doubleSided) opts.side = THREE.DoubleSide;
          if (isLights && lightOnTex) {
            opts.emissive = new THREE.Color(0xffffff);
            opts.emissiveMap = lightOnTex;
            opts.emissiveIntensity = 0.0;
          }
          mat = new THREE.MeshStandardMaterial(opts);
        }
        mat.name = md.name || ('mat_' + idx);
        return mat;
      });

      const materialsByName = {};
      materials.forEach(function (m) { materialsByName[m.name] = m; });

      const nodesByName = {};
      function buildNode(nodeIdx) {
        const nd = gltf.nodes[nodeIdx];
        const obj = new THREE.Group();
        obj.name = nd.name || ('node_' + nodeIdx);
        if (nd.translation) obj.position.set(nd.translation[0], nd.translation[1], nd.translation[2]);
        if (nd.rotation) obj.quaternion.set(nd.rotation[0], nd.rotation[1], nd.rotation[2], nd.rotation[3]);
        if (nd.scale) obj.scale.set(nd.scale[0], nd.scale[1], nd.scale[2]);
        if (nd.mesh !== undefined) {
          const prims = geometries[nd.mesh] || [];
          for (let i = 0; i < prims.length; i++) {
            const p = prims[i];
            const mesh = new THREE.Mesh(p.geo, materials[p.matIndex]);
            mesh.castShadow = !materials[p.matIndex].transparent;
            mesh.receiveShadow = true;
            obj.add(mesh);
          }
        }
        if (nd.children) {
          for (let i = 0; i < nd.children.length; i++) {
            obj.add(buildNode(nd.children[i]));
          }
        }
        nodesByName[obj.name] = obj;
        return obj;
      }

      const sceneDef = (gltf.scenes || [])[gltf.scene || 0];
      const root = new THREE.Group();
      if (sceneDef && sceneDef.nodes) {
        for (let i = 0; i < sceneDef.nodes.length; i++) {
          root.add(buildNode(sceneDef.nodes[i]));
        }
      }

      return {
        root: root,
        nodesByName: nodesByName,
        materialsByName: materialsByName,
        lightOnTex: lightOnTex,
        wheelMeta: extras.wheels || null
      };
    }

    return { instantiate: instantiate, wheelMeta: extras.wheels || null };
  }

  function load(url) {
    if (!cache[url]) {
      const b64Map = window.__HD_GLB_BASE64__;
      if (b64Map && b64Map[url]) {
        cache[url] = Promise.resolve().then(function () {
          const bin = atob(b64Map[url]);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return parseGLB(bytes.buffer);
        });
      } else {
        cache[url] = fetch(url)
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status + ' loading ' + url);
            return r.arrayBuffer();
          })
          .then(parseGLB);
      }
    }
    return cache[url].then(function (asset) {
      return asset.instantiate();
    });
  }

  HD.GLBLoader = { load: load };
})(window.HD);
