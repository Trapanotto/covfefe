// Brühwerk 2 — Viewer: Renderer, Studio-Licht, Picking/Umriss, Isolieren, Explode, Schnitt (Caps), Montage, LOD
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ZONES } from './registry.js';
import { StaticBatcher } from './batching.js';

const MM = 0.001;
const AXES = ['x', 'y', 'z'];
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// ---------------------------------------------------------------- Shader
const CLIP_V = `#include <common>
#include <clipping_planes_pars_vertex>`;

function capMaterial(color, sign, planes, active) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone() }, uHatch: { value: color.clone().multiplyScalar(0.42) },
      uPlanes: planes, uActive: active, uSign: { value: sign }, uSpacing: { value: 1.6 },
    },
    vertexShader: `${CLIP_V}
      varying vec3 vWorld;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vec4 wp = modelMatrix * p;
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform vec3 uHatch; uniform vec4 uPlanes[3]; uniform vec3 uActive; uniform float uSign; uniform float uSpacing;
      varying vec3 vWorld;
      #include <clipping_planes_pars_fragment>
      void main() {
        vec4 diffuseColor = vec4(1.0);
        #include <clipping_planes_fragment>
        vec3 C = cameraPosition; vec3 D = vWorld - C;
        float tE = -1.0; int k = -1;
        for (int i = 0; i < 3; i++) {
          if (uActive[i] < 0.5) continue;
          float sC = dot(uPlanes[i].xyz, C) + uPlanes[i].w;
          float sP = dot(uPlanes[i].xyz, vWorld) + uPlanes[i].w;
          if (sC < 0.0 && sP > 0.0) { float t = sC / (sC - sP); if (t > tE) { tE = t; k = i; } }
        }
        if (k < 0) discard;
        vec3 Q = (C + D * tE) * 1000.0;
        vec2 uv = k == 0 ? Q.zy : (k == 1 ? Q.xz : Q.xy);
        float h = (uv.x + uSign * uv.y) * 0.70710678 / uSpacing;
        float fw = fwidth(h);
        float dist = 0.5 - abs(fract(h) - 0.5);
        float m = 1.0 - smoothstep(0.09 - fw, 0.09 + fw, dist);
        m *= 1.0 - smoothstep(0.25, 0.6, fw);
        vec3 col = mix(uColor, uHatch, m * 0.9);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    clipping: true,
  });
}

function ghostMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x8d98a6) }, uRim: { value: new THREE.Color(0xc9d3de) } },
    vertexShader: `${CLIP_V}
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 mvPosition = modelViewMatrix * p;
        vN = normalize(normalMatrix * n); vV = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform vec3 uRim; varying vec3 vN; varying vec3 vV;
      #include <clipping_planes_pars_fragment>
      void main() {
        vec4 diffuseColor = vec4(1.0);
        #include <clipping_planes_fragment>
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        f = pow(f, 2.2);
        gl_FragColor = vec4(mix(uColor, uRim, f), 0.035 + 0.32 * f);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, clipping: true, toneMapped: false,
  });
}

const BLUR = (dir) => new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, d: { value: 1 / 512 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float d; varying vec2 vUv;
    void main(){ vec4 s = vec4(0.0); vec2 o = ${dir === 'h' ? 'vec2(d, 0.0)' : 'vec2(0.0, d)'};
      s += texture2D(tDiffuse, vUv - 4.0*o) * 0.051; s += texture2D(tDiffuse, vUv - 3.0*o) * 0.0918;
      s += texture2D(tDiffuse, vUv - 2.0*o) * 0.12245; s += texture2D(tDiffuse, vUv - 1.0*o) * 0.1531;
      s += texture2D(tDiffuse, vUv) * 0.1633;
      s += texture2D(tDiffuse, vUv + 1.0*o) * 0.1531; s += texture2D(tDiffuse, vUv + 2.0*o) * 0.12245;
      s += texture2D(tDiffuse, vUv + 3.0*o) * 0.0918; s += texture2D(tDiffuse, vUv + 4.0*o) * 0.051;
      gl_FragColor = s; }`,
  depthTest: false, depthWrite: false,
});

// ---------------------------------------------------------------- Viewer
export class Viewer {
  /**
   * @param {HTMLElement} container  Element, in das die Canvas gelegt wird
   * @param {{showPorts?:boolean, showZones?:boolean}} opts
   */
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = opts;
    this._ev = {};
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'viewer-canvas';
    container.appendChild(this.canvas);

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;
    r.localClippingEnabled = true;
    r.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.scene.background = this._backgroundTexture();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 40);
    this.camera.position.set(0.75, 0.55, 1.05);
    this.controls = new OrbitControls(this.camera, this.canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, screenSpacePanning: true, minDistance: 0.03, maxDistance: 6, zoomSpeed: 0.9 });
    this.controls.target.set(0, 0.17, 0);
    this.controls.addEventListener('start', () => { this._camAnim = null; this._exFollow = null; });

    this.modelRoot = new THREE.Group();
    this.modelRoot.name = 'model-root (mm→m)';
    this.modelRoot.scale.setScalar(MM);
    this.modelRoot.userData.isModelRoot = true;
    this.scene.add(this.modelRoot);
    this.helpers = new THREE.Group(); this.helpers.name = 'helpers';
    this.scene.add(this.helpers);

    this._initLights();
    this._initGround();
    this._initSection();
    this._initOutline();
    this.ghostMat = ghostMaterial();
    this.ghostMat.clippingPlanes = this.clipPlanes;

    this.explode = { value: 0, target: 0 };
    this.montage = { active: false, playing: false, progress: 0, target: 0, stepDur: 0.85, steps: [] };
    this.iso = { mode: null, ghost: true, parts: new Set(), asm: null };
    this.selected = null; this.hovered = null; this.treeHover = [];
    this.lodBias = 1;
    /** Performance-Schalter (Debug/Messung): Transmissions-Pass filtern, Schattenkarte nur bei Änderung */
    this.perf = { transmissionCull: true, occlusion: true, shadowOnDemand: true, instancing: true, staticBatch: true, shadowThrottle: true };
    /** Qualitätsstufe: 'standard' (transparente Materialien ohne Transmissions-Pass) | 'high' (echte Transmission) */
    this.quality = 'standard';
    this.batcher = new StaticBatcher(this);
    this.parts = [];
    this.caps = [];
    this._capCache = new Map();
    this._materials = new Set();
    this._dirtyXform = true; this._csDirty = true; this._csTime = 0; this._capsDirty = true;
    this.frameCallbacks = [];
    this.stats = { fps: 0, calls: 0, triangles: 0 };
    this._fpsAcc = 0; this._fpsN = 0;

    this._initPointer();
    this._resizeObs = new ResizeObserver(() => this.resize());
    this._resizeObs.observe(container);
    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.resize();
    this.clock = new THREE.Clock();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  // ---------------------------------------------------------------- Events
  on(ev, fn) { (this._ev[ev] ||= []).push(fn); return () => { this._ev[ev] = this._ev[ev].filter((f) => f !== fn); }; }
  emit(ev, ...a) { for (const f of this._ev[ev] || []) { try { f(...a); } catch (e) { console.error(e); } } }
  /** fn(dt) wird jedes Frame vor dem Rendern aufgerufen */
  onFrame(fn) { this.frameCallbacks.push(fn); }

  // ---------------------------------------------------------------- Setup
  _backgroundTexture() {
    const W = 4, H = 256, data = new Uint8Array(W * H * 4);
    const top = [0x2b, 0x2f, 0x36], mid = [0x1b, 0x1e, 0x23], bot = [0x0f, 0x10, 0x13];
    for (let y = 0; y < H; y++) {
      const t = y / (H - 1);
      const c = t > 0.45 ? top.map((v, i) => mid[i] + (v - mid[i]) * ((t - 0.45) / 0.55)) : mid.map((v, i) => bot[i] + (v - bot[i]) * (t / 0.45));
      for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255; }
    }
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }

  _initLights() {
    // prozedurale Studio-Umgebung (Softboxen) → PMREM
    const env = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 12), new THREE.MeshBasicMaterial({ color: 0x24272c, side: THREE.BackSide }));
    room.position.y = 2.5; env.add(room);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ color: 0x101113 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.95; env.add(floor);
    const panel = (w, h, k, pos, color = 0xffffff) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...pos); m.lookAt(0, 0.4, 0); env.add(m);
    };
    panel(3.2, 2.2, 6.5, [-3.2, 3.2, 3.4]);             // Key-Softbox vorne links oben
    panel(4.5, 4.5, 2.6, [0, 5.8, 0]);                  // Deckenfläche
    panel(0.7, 4.2, 7.5, [4.4, 2.2, -3.0]);             // Streiflicht hinten rechts
    panel(0.7, 4.2, 4.5, [-4.4, 2.2, -3.2]);            // Streiflicht hinten links
    panel(2.4, 1.6, 2.0, [4.2, 1.2, 3.6], 0xffe7cf);    // warmes Fill vorne rechts
    panel(6, 0.5, 1.4, [0, 0.2, 5.5]);                  // flacher Frontstreifen
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pm.fromScene(env, 0.035).texture;
    pm.dispose();
    env.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.95;

    const key = (this.keyLight = new THREE.DirectionalLight(0xffffff, 1.5));
    key.position.set(-0.55, 1.15, 0.75);
    key.target.position.set(0, 0.15, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.2, far: 3.5 });
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.0006;
    this.scene.add(key, key.target);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.35);
    fill.position.set(0.8, 0.4, -0.6);
    this.scene.add(fill);
  }

  _initGround() {
    const g = (this.ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false })));
    g.rotation.x = -Math.PI / 2; g.position.y = -0.0004; g.receiveShadow = true; g.renderOrder = -1;
    g.userData.helper = true;
    this.scene.add(g);
    // Kontaktschatten (Tiefe von unten, weichgezeichnet)
    const cs = (this.cs = { group: new THREE.Group(), w: 1, h: 1, height: 0.22, res: 512 });
    cs.group.position.y = 0.0002;
    cs.rt = new THREE.WebGLRenderTarget(cs.res, cs.res); cs.rt.texture.generateMipmaps = false;
    cs.rtB = new THREE.WebGLRenderTarget(cs.res, cs.res); cs.rtB.texture.generateMipmaps = false;
    cs.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: cs.rt.texture, opacity: 0.62, transparent: true, depthWrite: false }));
    cs.plane.renderOrder = 1; cs.plane.scale.y = -1;
    cs.blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1)); cs.blurPlane.visible = false;
    cs.cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, cs.height); cs.cam.rotation.x = Math.PI / 2;
    cs.group.add(cs.plane, cs.blurPlane, cs.cam);
    cs.depth = new THREE.MeshDepthMaterial();
    cs.depth.userData.darkness = { value: 1.25 };
    cs.depth.onBeforeCompile = (sh) => {
      sh.uniforms.darkness = cs.depth.userData.darkness;
      sh.fragmentShader = 'uniform float darkness;\n' + sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );');
    };
    cs.depth.depthTest = false; cs.depth.depthWrite = false;
    cs.hBlur = BLUR('h'); cs.vBlur = BLUR('v');
    this.scene.add(cs.group);
    this._sizeContact(new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 0.3, 0.3)));
  }

  _sizeContact(box) {
    const cs = this.cs, s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    cs.w = Math.max(s.x, 0.05) * 1.5 + 0.12; cs.h = Math.max(s.z, 0.05) * 1.5 + 0.12;
    cs.group.position.x = c.x; cs.group.position.z = c.z;
    cs.plane.scale.set(cs.w, -1, cs.h);
    cs.blurPlane.scale.set(cs.w, cs.h, 1);
    Object.assign(cs.cam, { left: -cs.w / 2, right: cs.w / 2, top: cs.h / 2, bottom: -cs.h / 2 });
    cs.cam.updateProjectionMatrix();
    this._csDirty = true;
  }

  _renderContact() {
    const r = this.renderer, cs = this.cs, sc = this.scene;
    const bg = sc.background, hidden = [];
    for (const o of [this.ground, cs.plane, this.helpers]) { if (o.visible) { hidden.push(o); o.visible = false; } }
    const capsVis = this.caps.length && this._sectionActive;
    if (capsVis) for (const c of this.caps) c.visible = false;
    sc.background = null; sc.overrideMaterial = cs.depth;
    const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(cs.rt); r.clear(); r.render(sc, cs.cam);
    sc.overrideMaterial = null;
    const blur = (amount) => {
      cs.blurPlane.visible = true;
      cs.blurPlane.material = cs.hBlur; cs.hBlur.uniforms.tDiffuse.value = cs.rt.texture; cs.hBlur.uniforms.d.value = amount / 256;
      r.setRenderTarget(cs.rtB); r.render(cs.blurPlane, cs.cam);
      cs.blurPlane.material = cs.vBlur; cs.vBlur.uniforms.tDiffuse.value = cs.rtB.texture; cs.vBlur.uniforms.d.value = amount / 256;
      r.setRenderTarget(cs.rt); r.render(cs.blurPlane, cs.cam);
      cs.blurPlane.visible = false;
    };
    blur(1.6); blur(0.6);
    r.setRenderTarget(null); r.setClearColor(cc, ca);
    sc.background = bg;
    for (const o of hidden) o.visible = true;
    if (capsVis) this._capsDirty = true;
  }

  _initSection() {
    this.clipPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e5), new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e5), new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e5)];
    this.section = { x: { enabled: false, value: 0, flip: false }, y: { enabled: false, value: 150, flip: false }, z: { enabled: false, value: 0, flip: false } };
    this._capPlanes = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] };
    this._capActive = { value: new THREE.Vector3() };
    this._sectionActive = false;
    // Ebenen-Rahmen
    this.sectionFrames = AXES.map((a) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, -0.5, 0), new THREE.Vector3(0.5, -0.5, 0), new THREE.Vector3(0.5, 0.5, 0), new THREE.Vector3(-0.5, 0.5, 0)]);
      const l = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0xd97b38, transparent: true, opacity: 0.55, depthTest: true }));
      l.visible = false; l.userData.axis = a; this.helpers.add(l);
      return l;
    });
  }

  _initOutline() {
    this.maskRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const mk = (c) => new THREE.MeshBasicMaterial({ color: c, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, transparent: true });
    this.maskSel = mk(0xff0000); this.maskHov = mk(0x00ff00);
    this.maskSel.clippingPlanes = this.clipPlanes; this.maskHov.clippingPlanes = this.clipPlanes;
    this.overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tMask: { value: this.maskRT.texture }, uTexel: { value: new THREE.Vector2(1 / 4, 1 / 4) }, uSel: { value: new THREE.Vector3(0.851, 0.482, 0.22) }, uHov: { value: new THREE.Vector3(0.92, 0.93, 0.95) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tMask; uniform vec2 uTexel; uniform vec3 uSel; uniform vec3 uHov; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tMask, vUv);
          float s = 0.0, h = 0.0;
          for (int i = 0; i < 12; i++) {
            float a = float(i) * 0.5235988;
            vec2 d = vec2(cos(a), sin(a)) * uTexel;
            vec4 m1 = texture2D(tMask, vUv + d * 1.0); vec4 m2 = texture2D(tMask, vUv + d * 2.2);
            s = max(s, max(m1.r, m2.r)); h = max(h, max(m1.g, m2.g));
          }
          float se = clamp(s - c.r, 0.0, 1.0), he = clamp(h - c.g, 0.0, 1.0) * (1.0 - c.r);
          if (se > 0.0) gl_FragColor = vec4(uSel, se);
          else if (he > 0.0) gl_FragColor = vec4(uHov, he * 0.8);
          else if (c.r > 0.0) gl_FragColor = vec4(uSel, 0.09);
          else if (c.g > 0.0) gl_FragColor = vec4(uHov, 0.04);
          else discard;
        }`,
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.overlay.frustumCulled = false;
    this.overlayScene = new THREE.Scene();
    this.overlayScene.add(this.overlay);
  }

  // ---------------------------------------------------------------- Modell
  /** Nach allen build()/connect()-Aufrufen: Modell übernehmen */
  setModel(registry) {
    this.registry = registry;
    if (registry.root.parent !== this.modelRoot) this.modelRoot.add(registry.root);
    if (!registry._restCaptured && registry.captureRest) registry.captureRest(); // Ruhelage für checkZones({ rest: true })
    this._syncParts();
    registry.on('part', () => { this._pendingSync = true; });
    this.resetView(false);
    if (this.opts.showPorts) this._buildPortMarkers();
    if (this.opts.showZones) this._buildZones();
    this.emit('model', registry);
  }

  _syncParts() {
    const reg = this.registry;
    this.parts = reg.parts.slice();
    for (const p of this.parts) {
      if (!p.basePos) p.basePos = p.node.position.clone();
      if (!p._seen) { p.basePos = p.node.position.clone(); p._seen = true; }
      p.object.traverse((o) => {
        if (!o.isMesh || o.userData.isCap) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) if (m && !this._materials.has(m)) { m.clippingPlanes = this.clipPlanes; m.clipShadows = true; this._materials.add(m); this._qualityMat(m); }
      });
    }
    this._collectRenderLists();
    this.batcher.collect();
    this._explodeBoxes = null;
    this.montage.steps = reg.steps();
    this.modelRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.modelRoot);
    if (!box.isEmpty()) { this.modelBox = box; this._sizeContact(box); this._sizeFrames(); }
    if (this._sectionActive) this._ensureCaps();
    this._applyLodBias();
    this._applyVisibility();
    this._dirtyXform = true;
  }

  // ---------------------------------------------------------------- Qualitätsstufe
  /**
   * 'standard': Materialien mit transmission > 0 werden als klassisch transparente PBR-Materialien gezeichnet
   * (kein zusätzlicher Transmissions-Pass, der sonst alle opaken Objekte ein zweites Mal rendert).
   * 'high': echte Transmission (Brechung, Unschärfe, Absorption) wie im Material definiert.
   */
  setQuality(q) {
    q = q === 'high' ? 'high' : 'standard';
    if (q === this.quality) return q;
    this.quality = q;
    for (const m of this._materials) this._qualityMat(m);
    if (this.registry) { this._collectRenderLists(); this.batcher.collect(); }
    this._shadowForce = true; this._csDirty = true; this._capsDirty = true;
    this.emit('quality', q);
    return q;
  }
  _qualityMat(m) {
    const ud = m.userData || (m.userData = {});
    if (!ud._qTrans && !(m.transmission > 0)) return;
    if (!ud._qTrans) ud._qTrans = { transmission: m.transmission, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, envMapIntensity: m.envMapIntensity, specularIntensity: m.specularIntensity };
    const o = ud._qTrans;
    if (this.quality === 'high') {
      Object.assign(m, { transmission: o.transmission, transparent: o.transparent, opacity: o.opacity, depthWrite: o.depthWrite, envMapIntensity: o.envMapIntensity });
      if (o.specularIntensity != null) m.specularIntensity = o.specularIntensity;
    } else {
      // Ersatzoptik: Deckkraft aus Transmissionsgrad, Tönung bleibt (color), Reflexe etwas kräftiger,
      // damit klares Glas/SAN nicht „verschwindet“; dünne Silikonschläuche schreiben Tiefe (keine Sortierfehler).
      const t = o.transmission;
      const op = Math.min(0.92, Math.max(0.2, 1 - 0.8 * t));
      Object.assign(m, { transmission: 0, transparent: true, opacity: op, depthWrite: op > 0.5, envMapIntensity: (o.envMapIntensity ?? 1) * (t > 0.8 ? 1.6 : 1.2) });
      if (o.specularIntensity != null) m.specularIntensity = Math.min(1, (o.specularIntensity ?? 1) * 1.2);
    }
    m.needsUpdate = true;
  }

  _sizeFrames() {
    const b = this.modelBox, s = b.getSize(new THREE.Vector3()).multiplyScalar(1.08), c = b.getCenter(new THREE.Vector3());
    const [fx, fy, fz] = this.sectionFrames;
    fx.rotation.set(0, Math.PI / 2, 0); fx.scale.set(s.z, s.y, 1); fx.position.set(0, c.y, c.z);
    fy.rotation.set(-Math.PI / 2, 0, 0); fy.scale.set(s.x, s.z, 1); fy.position.set(c.x, 0, c.z);
    fz.rotation.set(0, 0, 0); fz.scale.set(s.x, s.y, 1); fz.position.set(c.x, c.y, 0);
    this._updatePlanes();
  }

  // ---------------------------------------------------------------- Performance: LOD-Liste, Transmissions-Pass, Schatten
  /**
   * Sammelt Normteil-LODs und transmissive Meshes; hängt an opake Meshes einen Filter für den
   * Transmissions-Pass von three.js (der sonst ALLE opaken Objekte ein zweites Mal rendert).
   */
  _collectRenderLists() {
    const V = this;
    if (!this._tpBefore) {
      this._tpBefore = function (r, scene, cam, geo) {
        if (!V._tpActive || !V.perf.transmissionCull || !geo) return;
        const ud = this.userData;
        if (r.getRenderTarget() === null) {
          // Hauptbild: Kandidaten (liegen im Bild hinter Glas/Silikon) mit Occlusion-Query umschließen →
          // im nächsten Bild weiß man, ob das Objekt überhaupt sichtbar war (sonst verdeckt, z. B. vom Gehäuse)
          if (V.perf.occlusion && V._occOK && !ud._occPending && !ud.isBatch && !ud.noOcc && V._tpGridHit(this, geo)) {
            const gl = r.getContext();
            if (!ud._occQ) ud._occQ = gl.createQuery();
            gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, ud._occQ); ud._occActive = true;
          }
          return;
        }
        if (V._tpSkip(this, geo)) { ud._tpCount = geo.drawRange.count; geo.drawRange.count = -1; ud._tpSkipped = true; }
      };
      this._tpAfter = function (r, scene, cam, geo) {
        const ud = this.userData;
        if (ud._tpSkipped) { geo.drawRange.count = ud._tpCount; ud._tpSkipped = false; }
        if (ud._occActive) { const gl = r.getContext(); gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); ud._occActive = false; ud._occPending = true; V._occPendingList.push(this); }
      };
    }
    const def = THREE.Object3D.prototype.onBeforeRender;
    this._lods = []; this._transMeshes = [];
    const visit = (o, inNorm) => {
      if (o.isLOD && o.levels.some((l) => l.userData && l.userData.baseDistance != null)) this._lods.push(o);
      const norm = inNorm || !!(o.isLOD && o.userData.isNormLOD);
      if (o.isMesh && !o.userData.isCap) {
        const m = Array.isArray(o.material) ? o.material[0] : (o.userData._orig || o.material);
        if (m && (m.transmission > 0 || (m.userData && m.userData._qTrans))) this._transMeshes.push(o);
        else if (o.onBeforeRender === def || o.onBeforeRender === this._tpBefore) {
          o.onBeforeRender = this._tpBefore; o.onAfterRender = this._tpAfter;
          if (norm) o.userData._norm = true;
          // große Teile (Gehäuse, Träger) zuerst zeichnen: besseres Early-Z und verlässliche Verdeckungs-Queries
          if (o.renderOrder === 0 && !o.userData._orig && m && !m.transparent) {
            const g = o.geometry; if (g && !g.boundingSphere) g.computeBoundingSphere();
            const sc = new THREE.Vector3(); o.getWorldScale(sc);
            const rmm = g && g.boundingSphere ? (g.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z)) / MM : 0;
            if (rmm > 60) { o.renderOrder = -Math.min(4, Math.floor(rmm / 60)); o.userData._baseRO = o.renderOrder; } // größer → früher
            // Kleinteile (< 12 mm Hüllradius) werfen keinen Schlagschatten (unsichtbar klein, spart Schattenpass)
            if (o.castShadow && rmm > 0 && rmm < 12 && !o.isInstancedMesh) { o.castShadow = false; o.userData._smallNoShadow = true; }
          }
        }
      }
      for (const c of o.children) visit(c, norm);
    };
    visit(this.modelRoot, false);
    this._shadowSigLast = null;
  }

  /** Lokale Hüllkugeln (Cluster) einer transmissiven Geometrie – lange Schläuche decken so nicht ihre ganze BBox ab */
  _tpClusters(o) {
    const g = o.geometry, P = g && g.attributes.position;
    if (!P) return [];
    const ud = o.userData;
    if (ud._tpCl && ud._tpClGeo === g && ud._tpClVer === P.version) return ud._tpCl;
    if (!g.boundingBox) g.computeBoundingBox();
    const diag = g.boundingBox.getSize(new THREE.Vector3()).length();
    const vox = Math.max(3, diag / 14), map = new Map();
    // je Dreieck (Schwerpunkt → Voxel), Box über alle 3 Ecken: große Flächen (Scheiben) bleiben vollständig abgedeckt
    const I = g.index, nT = (I ? I.count : P.count) / 3;
    for (let t = 0; t < nT; t++) {
      const a = I ? I.getX(t * 3) : t * 3, b2 = I ? I.getX(t * 3 + 1) : t * 3 + 1, c2 = I ? I.getX(t * 3 + 2) : t * 3 + 2;
      const k = `${Math.floor((P.getX(a) + P.getX(b2) + P.getX(c2)) / 3 / vox)},${Math.floor((P.getY(a) + P.getY(b2) + P.getY(c2)) / 3 / vox)},${Math.floor((P.getZ(a) + P.getZ(b2) + P.getZ(c2)) / 3 / vox)}`;
      let b = map.get(k);
      if (!b) map.set(k, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
      for (const i of [a, b2, c2]) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z;
      }
    }
    const out = [];
    // [cx, cy, cz, hx, hy, hz] (lokale AABB-Mitte + Halbachsen; Welt-Radius über Spaltenlängen → auch bei ungleichmäßiger Skalierung)
    for (const b of map.values()) out.push([(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, (b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2]);
    ud._tpCl = out; ud._tpClGeo = g; ud._tpClVer = P.version;
    return out;
  }

  // ---- Automatische Instanzierung gleicher Normteil-Varianten (nur Hauptbild)
  /**
   * Vor dem Hauptbild: sichtbare Normteil-Meshes (aktuelle LOD-Stufe, im Sichtkegel) nach Geometrie + Material
   * gruppieren; Gruppen ab 3 Stück werden als EIN InstancedMesh gezeichnet und die Einzel-Meshes für diesen
   * Render-Aufruf ausgeblendet. Picking, Umriss, Ghost, Explode und Montage arbeiten weiter auf den Einzel-Meshes.
   * Bei aktivem Schnitt aus (Schnittflächen hängen an den Einzel-Meshes).
   */
  _prepareBatches() {
    const B = this._batch || (this._batch = { pool: new Map(), hidden: [], lods: [], frustum: new THREE.Frustum(), pm: new THREE.Matrix4(), sph: new THREE.Sphere() });
    B.hidden.length = 0; B.lods.length = 0; B.frame = (B.frame || 0) + 1;
    for (const im of B.pool.values()) im.visible = false;
    if (!this.perf.instancing || !this._lods || !this._lods.length || this._sectionActive) return;
    const cam = this.camera;
    B.frustum.setFromProjectionMatrix(B.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const worldVisible = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
    const groups = new Map();
    const take = (m) => {
      if (!m.isMesh || m.isInstancedMesh || m.userData.isCap || !m.visible || Array.isArray(m.material) || !m.material) return;
      if (!m.layers.isEnabled(0)) return; // im statischen Batch
      const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      if (!B.frustum.intersectsSphere(B.sph.copy(g.boundingSphere).applyMatrix4(m.matrixWorld))) return; // würde ohnehin verworfen
      if (m.matrixWorld.determinant() < 0) return; // gespiegelt → Wickelreihenfolge
      // hinter Glas: einzeln lassen (Transmissions-Pass + Verdeckungs-Query) – außer zuletzt verdeckt (alle 30 Bilder neu prüfen)
      if (this.perf.transmissionCull && this._tpGridHit(m, g) && !(m.userData._occSeen === false && (B.frame + m.id) % 30 !== 0)) return;
      const k = g.id + '|' + m.material.id + '|' + (m.receiveShadow ? 1 : 0);
      let list = groups.get(k); if (!list) groups.set(k, (list = [])); list.push(m);
    };
    for (const lod of this._lods) {
      if (!lod.userData.isNormLOD || !worldVisible(lod)) continue;
      lod.update(cam); lod.autoUpdate = false; B.lods.push(lod); // im Hauptbild nicht erneut umschalten (würde Ausgeblendetes zeigen)
      for (const L of lod.levels) {
        const o = L.object; if (!o.visible) continue;
        if (o.isMesh) take(o); else for (const c of o.children) if (c.visible) take(c);
      }
    }
    for (const [k, list] of groups) {
      if (list.length < 3) continue;
      let im = B.pool.get(k);
      if (!im || im.instanceMatrix.count < list.length) {
        if (im) { this.scene.remove(im); im.dispose(); }
        im = new THREE.InstancedMesh(list[0].geometry, list[0].material, Math.max(8, Math.ceil(list.length * 1.5)));
        im.frustumCulled = false; im.castShadow = false; im.receiveShadow = list[0].receiveShadow;
        im.matrixAutoUpdate = false; im.matrixWorldAutoUpdate = false;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.onBeforeRender = this._tpBefore; im.onAfterRender = this._tpAfter; im.userData._norm = true; im.userData.isBatch = true;
        im.raycast = () => {};
        B.pool.set(k, im); this.scene.add(im);
      }
      im.material = list[0].material;
      const arr = im.instanceMatrix.array;
      for (let i = 0; i < list.length; i++) { arr.set(list[i].matrixWorld.elements, i * 16); list[i].visible = false; B.hidden.push(list[i]); }
      im.count = list.length; im.instanceMatrix.needsUpdate = true; im.visible = true;
    }
  }
  /** nach dem Hauptbild: Einzel-Meshes wieder sichtbar, Instanz-Meshes aus */
  _endBatches() {
    const B = this._batch; if (!B) return;
    for (const m of B.hidden) m.visible = true;
    for (const l of B.lods) l.autoUpdate = true;
    B.hidden.length = 0; B.lods.length = 0;
    for (const im of B.pool.values()) im.visible = false;
  }

  // ---- Verdeckungstest transmissiver Flächen (WebGL2-Occlusion-Query, Ergebnis 1–2 Bilder verzögert)
  /** Proxy (Cluster-Boxen als InstancedMesh) je transmissivem Mesh; nach dem Hauptbild gegen den Tiefenpuffer getestet */
  _occProxy(o) {
    const O = this._occ || (this._occ = {
      scene: new THREE.Scene(), box: new THREE.BoxGeometry(1, 1, 1), frame: 0,
      mat: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
    });
    const cl = this._tpClusters(o);
    let px = o.userData._occProxy;
    if (!px || px.userData.cl !== cl) {
      if (px) { O.scene.remove(px); px.dispose(); }
      const list = cl.length ? cl : [[0, 0, 0, 0.5, 0.5, 0.5]];
      px = new THREE.InstancedMesh(O.box, O.mat, list.length);
      const m = new THREE.Matrix4();
      list.forEach((c, i) => px.setMatrixAt(i, m.makeScale(Math.max(1e-3, c[3] * 2.2), Math.max(1e-3, c[4] * 2.2), Math.max(1e-3, c[5] * 2.2)).setPosition(c[0], c[1], c[2])));
      px.computeBoundingSphere();
      px.matrixAutoUpdate = false; px.matrixWorldAutoUpdate = false;
      px.userData = { cl, visible: true, pending: false, query: null };
      const V = this;
      px.onBeforeRender = function () {
        const gl = V.renderer.getContext(), q = this.userData;
        if (q.pending) return;
        if (!q.query) q.query = gl.createQuery();
        gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, q.query); q.active = true;
      };
      px.onAfterRender = function () {
        const gl = V.renderer.getContext(), q = this.userData;
        if (q.active) { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); q.active = false; q.pending = true; q.issued = O.frame; }
      };
      O.scene.add(px);
      o.userData._occProxy = px;
    }
    return px;
  }
  /** letztes bekanntes Ergebnis: transmissives Mesh sichtbar (nicht verdeckt)? */
  _occVisible(o) {
    if (!this.perf.occlusion || !this.renderer.capabilities.isWebGL2) return true;
    const px = this._occProxy(o), q = px.userData, gl = this.renderer.getContext();
    if (q.pending && gl.getQueryParameter(q.query, gl.QUERY_RESULT_AVAILABLE)) { q.visible = gl.getQueryParameter(q.query, gl.QUERY_RESULT) > 0; q.pending = false; }
    if (q.pending && this._occ.frame - q.issued > 30) q.visible = true; // Ergebnis bleibt aus → sicherheitshalber sichtbar
    return q.visible;
  }
  /** nach dem Hauptbild: Proxies der sichtbaren transmissiven Meshes gegen den aktuellen Tiefenpuffer rendern */
  _renderOcclusion() {
    if (!this.perf.occlusion || !this._transMeshes || !this._transMeshes.length || !this.renderer.capabilities.isWebGL2) return;
    const O = this._occ; if (!O) return;
    O.frame++;
    const worldVisible = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
    for (const o of this._transMeshes) {
      const px = o.userData._occProxy; if (!px) continue;
      px.visible = !!(o.material && o.material.transmission > 0) && worldVisible(o);
      px.matrixWorld.copy(o.matrixWorld);
    }
    const r = this.renderer, bg = O.scene.background;
    r.render(O.scene, this.camera);
    O.scene.background = bg;
  }

  /**
   * Vor dem Hauptbild: Bildschirm-Raster (32 px) mit der kleinsten Tiefe sichtbarer transmissiver Flächen je Zelle.
   * Nur opake Objekte, die in einer solchen Zelle HINTER Glas/Silikon liegen, landen im Transmissions-Pass.
   */
  _prepareTransmission() {
    this._occOK = !!this.renderer.capabilities.isWebGL2;
    if (!this._occPendingList) this._occPendingList = [];
    if (this._occOK) this._pollOcclusion();
    const W = this._w || 1, H = this._h || 1, cam = this.camera, CS = 32;
    const cols = Math.ceil(W / CS), rows = Math.ceil(H / CS);
    if (!this._tpGrid || this._tpGrid.length !== cols * rows) this._tpGrid = new Float32Array(cols * rows);
    const grid = this._tpGrid; grid.fill(Infinity);
    Object.assign(this, { _tpCols: cols, _tpRows: rows, _tpCS: CS, _tpFocal: H / (2 * Math.tan((cam.fov * Math.PI) / 360)) });
    const v = this._tpV2 || (this._tpV2 = new THREE.Vector3());
    const worldVisible = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
    let any = false;
    for (const o of this._transMeshes || []) {
      if (!o.material || !(o.material.transmission > 0) || !worldVisible(o) || !this._occVisible(o)) continue;
      const e = o.matrixWorld.elements;
      const sx0 = Math.hypot(e[0], e[1], e[2]), sy0 = Math.hypot(e[4], e[5], e[6]), sz0 = Math.hypot(e[8], e[9], e[10]);
      const cl = o.isInstancedMesh ? [] : this._tpClusters(o);
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); const s = o.boundingSphere, q = s.radius; cl.push([s.center.x, s.center.y, s.center.z, q, q, q]); }
      for (const c of cl) {
        v.set(c[0], c[1], c[2]).applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
        const r = Math.hypot(sx0 * c[3], sy0 * c[4], sz0 * c[5]), depth = -v.z;
        if (depth <= r + cam.near) { grid.fill(0); this._tpAny = true; return; } // Kamera in/an Glas: alles rendern
        v.applyMatrix4(cam.projectionMatrix);
        const sx = (v.x + 1) * 0.5 * W, sy = (1 - v.y) * 0.5 * H, rp = (r / depth) * this._tpFocal + 12; // Rand: Unschärfe/Brechung
        const c0 = Math.max(0, Math.floor((sx - rp) / CS)), c1 = Math.min(cols - 1, Math.floor((sx + rp) / CS));
        const r0 = Math.max(0, Math.floor((sy - rp) / CS)), r1 = Math.min(rows - 1, Math.floor((sy + rp) / CS));
        const dn = depth - r;
        for (let yy = r0; yy <= r1; yy++) for (let xx = c0; xx <= c1; xx++) { const i = yy * cols + xx; if (dn < grid[i]) { grid[i] = dn; any = true; } }
      }
    }
    this._tpAny = any;
  }

  /** true = Objekt im Transmissions-Pass auslassen (< 3 px, nicht hinter einer sichtbaren Glas-/Silikonfläche, im letzten Bild verdeckt) */
  _tpSkip(o, geo) {
    if (!this._tpAny || o.userData.isBatch) return true;
    if (!this._tpGridHit(o, geo)) return true;
    return o.userData._occSeen === false; // im letzten Hauptbild vollständig verdeckt (Normteile: ohne Query, nur Rastertest)
  }
  /** liegt das Objekt im Bild hinter einer (sichtbaren) transmissiven Fläche? (≥ 3 px) */
  _tpGridHit(o, geo) {
    if (!this._tpAny) return false;
    const sph = o.isInstancedMesh ? (o.boundingSphere || (o.computeBoundingSphere(), o.boundingSphere)) : (geo.boundingSphere || (geo.computeBoundingSphere(), geo.boundingSphere));
    if (!sph) return false;
    const c = this._tpV || (this._tpV = new THREE.Vector3());
    c.copy(sph.center).applyMatrix4(o.matrixWorld);
    const rad = sph.radius * o.matrixWorld.getMaxScaleOnAxis();
    c.applyMatrix4(this.camera.matrixWorldInverse);
    const depth = -c.z;
    if (depth <= rad) return true; // Kamera im/nah am Objekt
    const rpx = (rad / depth) * this._tpFocal;
    if (rpx < 3) return false;
    c.applyMatrix4(this.camera.projectionMatrix);
    const sx = (c.x + 1) * 0.5 * this._w, sy = (1 - c.y) * 0.5 * this._h, far = depth + rad;
    const CS = this._tpCS, cols = this._tpCols, grid = this._tpGrid;
    const c0 = Math.max(0, Math.floor((sx - rpx) / CS)), c1 = Math.min(cols - 1, Math.floor((sx + rpx) / CS));
    const r0 = Math.max(0, Math.floor((sy - rpx) / CS)), r1 = Math.min(this._tpRows - 1, Math.floor((sy + rpx) / CS));
    for (let yy = r0; yy <= r1; yy++) for (let xx = c0; xx <= c1; xx++) if (grid[yy * cols + xx] <= far) return true;
    return false;
  }
  /** Ergebnisse der Objekt-Queries aus früheren Bildern abholen */
  _pollOcclusion() {
    const gl = this.renderer.getContext(), list = this._occPendingList, keep = [];
    for (const o of list) {
      const ud = o.userData;
      if (gl.getQueryParameter(ud._occQ, gl.QUERY_RESULT_AVAILABLE)) { ud._occSeen = gl.getQueryParameter(ud._occQ, gl.QUERY_RESULT) > 0; ud._occPending = false; }
      else keep.push(o);
    }
    this._occPendingList = keep;
  }

  /** Signatur aller sichtbaren Schattenwerfer (Lage, Sichtbarkeit, Geometrie-Version) → Schattenkarte nur bei Änderung neu */
  _shadowSignature() {
    let h = 0, n = 0, hm = 0;
    this.modelRoot.traverseVisible((o) => {
      if (!o.isMesh || !o.castShadow) return;
      const e = o.matrixWorld.elements; n++;
      let x = n * (e[0] + 2 * e[1] + 3 * e[4] + 5 * e[5] + 7 * e[9] + 11 * e[12] + 13 * e[13] + 17 * e[14]);
      const pa = o.geometry && o.geometry.attributes.position;
      if (pa) x += pa.version * 0.37 * n;
      if (o.isInstancedMesh) x += o.count * 19 + o.instanceMatrix.version * 23;
      if (o.userData._bwMinor) hm += x; else h += x;
    });
    for (const b of this.batcher.root.children) h += b.geometry.id * 0.013;
    this._shadowSigMinor = hm;
    return h + n * 1e-6;
  }

  // ---------------------------------------------------------------- Auswahl / Hover
  select(part, o = {}) {
    if (typeof part === 'string') part = this.registry.getPart(part);
    if (this.selected === part) { if (o.focus) this.focus(part); return; }
    if (this.selected) this._layer(this.selected, 1, false);
    this.selected = part || null;
    if (part) this._layer(part, 1, true);
    if (o.focus && part) this.focus(part);
    this.emit('select', this.selected);
  }
  hover(part) {
    if (this.hovered === part) return;
    if (this.hovered && !this.treeHover.includes(this.hovered)) this._layer(this.hovered, 2, false);
    this.hovered = part || null;
    if (part) this._layer(part, 2, true);
    this.canvas.style.cursor = part ? 'pointer' : '';
    this.emit('hover', this.hovered);
  }
  /** Hervorhebung mehrerer Teile (z. B. beim Überfahren im Baum) */
  highlight(parts = []) {
    for (const p of this.treeHover) if (p !== this.hovered) this._layer(p, 2, false);
    this.treeHover = parts.filter(Boolean);
    for (const p of this.treeHover) this._layer(p, 2, true);
  }
  _layer(part, l, on) { part.object.traverse((o) => { if (o.isMesh && !o.userData.isCap) on ? o.layers.enable(l) : o.layers.disable(l); }); }

  // ---------------------------------------------------------------- Sichtbarkeit / Isolieren
  setAssemblyVisible(id, v) { const a = this.registry.getAssembly(id); if (a) { a.visible = v; this._applyVisibility(); } }
  setPartVisible(part, v) { part.visible = v; this._applyVisibility(); }
  showAll() { for (const a of this.registry.assemblies) a.visible = true; for (const p of this.parts) p.visible = true; this._applyVisibility(); }
  /**
   * Isolieren. mode: 'part' (Auswahl allein) | 'assembly' (Baugruppe der Auswahl) | null (aus)
   * ghost: Rest als Geist (true) oder ausgeblendet (false)
   */
  isolate(mode, o = {}) {
    if (o.ghost != null) this.iso.ghost = !!o.ghost;
    const target = o.part || this.selected;
    if (!mode || (!target && !o.asm)) { this.iso.mode = null; this.iso.parts.clear(); this.iso.asm = null; }
    else {
      this.iso.mode = mode;
      this.iso.parts = new Set(o.parts || (target ? [target] : []));
      this.iso.asm = o.asm ? this.registry.getAssembly(o.asm) : target.asm;
    }
    this._applyVisibility();
    this.emit('isolate', { ...this.iso });
  }
  setGhost(on) { this.iso.ghost = !!on; this._applyVisibility(); this.emit('isolate', { ...this.iso }); }

  _montageLocal(p) {
    const M = this.montage; if (!M.active) return 1;
    const i = M.steps.indexOf(p.step);
    return Math.max(0, Math.min(1, M.progress - i));
  }

  _applyVisibility() {
    const I = this.iso;
    for (const p of this.parts) {
      let vis = p.asm.visible && p.visible && this._montageLocal(p) > 0;
      let ghost = false;
      if (I.mode) {
        const inside = I.mode === 'part' ? I.parts.has(p) : p.asm === I.asm;
        if (!inside) { if (I.ghost) ghost = true; else vis = false; }
      }
      p.node.visible = vis;
      if (ghost !== !!p._ghost) this._setGhost(p, ghost);
    }
    this._capsDirty = true; this._csDirty = true; this._viewerTouched = true;
  }

  _setGhost(p, on) {
    p._ghost = on;
    p.object.traverse((o) => {
      if (o.userData.isCap) return;
      if (!o.isMesh) return;
      if (on) {
        if (!o.userData._orig) { o.userData._orig = o.material; o.userData._cast = o.castShadow; }
        o.material = this.ghostMat; o.castShadow = false; o.renderOrder = 2;
      } else if (o.userData._orig) {
        o.material = o.userData._orig; o.castShadow = o.userData._cast; o.renderOrder = o.userData._baseRO ?? 0;
        delete o.userData._orig;
      }
    });
  }

  // ---------------------------------------------------------------- Explode / Montage
  /** t ∈ [0,1] */
  setExplode(t, animate = true) {
    const nt = Math.max(0, Math.min(1, t));
    if (Math.abs(nt - this.explode.value) > 1e-4 && this.registry && this.explodeFollow !== false) this._startExplodeFollow();
    this.explode.target = nt;
    if (!animate) { this.explode.value = this.explode.target; this._dirtyXform = true; this._stepExplodeFollow(true); }
    this._dirtyXform = true;
  }

  /** Box (Welt, m) aller sichtbaren Meshes */
  _visibleBox() {
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    this.modelRoot.traverseVisible((m) => {
      if (!m.isMesh || m.userData.isCap) return;
      const g = m.geometry; if (!g) return;
      if (m.isInstancedMesh) { if (!m.boundingBox) m.computeBoundingBox(); tmp.copy(m.boundingBox); }
      else { if (!g.boundingBox) g.computeBoundingBox(); tmp.copy(g.boundingBox); }
      if (tmp.isEmpty()) return;
      box.union(tmp.applyMatrix4(m.matrixWorld));
    });
    return box;
  }
  /**
   * Kamera-Nachführung bei Explosion: beim Start einer Explosionsänderung werden Ruhe- (e = 0) und Voll-Box (e = 1)
   * der sichtbaren Teile bestimmt; danach folgen Ziel (Boxmitte) und Abstand (Passabstand der Box-Ecken × Anfangsverhältnis) dem Explosionsgrad.
   * Die Box wird linear zwischen beiden interpoliert (konservativ: konvex in e). Nur wenn die Maschine vorher
   * überwiegend im Bild war (Abstand ≥ 0,6 × Passabstand) – Nahansichten bleiben unangetastet. Abbruch bei Nutzer-Eingabe.
   */
  _startExplodeFollow() {
    if (this._exFollow) return;
    const E = this.explode, M = this.montage, save = E.value, act = M.active;
    M.active = false;
    const at = (v) => { E.value = v; this._applyTransforms(); this.modelRoot.updateMatrixWorld(true); return this._visibleBox(); };
    const b0 = at(0), b1 = at(1);
    E.value = save; M.active = act; this._applyTransforms(); this.modelRoot.updateMatrixWorld(true);
    if (b0.isEmpty() || b1.isEmpty()) { this._exFollow = { skip: true }; return; }
    const F = { b0, b1, sph: new THREE.Sphere(), box: new THREE.Box3() };
    const s0 = this._exSphere(F, easeInOut(save)).clone();
    const d0 = this.camera.position.distanceTo(this.controls.target);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const fit0 = this._fitDist(F.box, s0.center, dir);
    if (d0 < 0.6 * fit0) { this._exFollow = { skip: true }; return; } // Nahansicht: nicht eingreifen (bis die Explosion steht)
    Object.assign(F, { c0: s0.center.clone(), q: d0 / fit0, e0: easeInOut(save), d0, t0: this.controls.target.clone(), t: new THREE.Vector3() });
    this._exFollow = F;
    this._camAnim = null;
  }
  /** Abstand, ab dem alle 8 Ecken der Box (um Mitte c, Blickrichtung dir = Ziel→Kamera) ins Bild passen (Insets berücksichtigt) */
  _fitDist(box, c, dir) {
    const up0 = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up0, dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right);
    const tv = Math.tan((this.camera.fov * Math.PI) / 360);
    const visW = Math.max(1, (this._w || 1) - (this.insets.left || 0) - (this.insets.right || 0)), visH = Math.max(1, this._h || 1);
    const th = tv * (visW / visH), o = new THREE.Vector3();
    let d = 0;
    for (let i = 0; i < 8; i++) {
      o.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
      const z = o.dot(dir);
      d = Math.max(d, z + Math.abs(o.dot(right)) / th, z + Math.abs(o.dot(up)) / tv);
    }
    return d;
  }
  _exSphere(F, e) {
    F.box.min.lerpVectors(F.b0.min, F.b1.min, e); F.box.max.lerpVectors(F.b0.max, F.b1.max, e);
    return F.box.getBoundingSphere(F.sph);
  }
  _stepExplodeFollow(final) {
    const F = this._exFollow; if (!F) return;
    if (F.skip) { if (final || Math.abs(this.explode.target - this.explode.value) < 1e-4) this._exFollow = null; return; }
    const e = easeInOut(this.explode.value), s = this._exSphere(F, e);
    // beim Auseinanderziehen den Rahmen so weit öffnen, dass alles ins Bild passt (Verhältnis ≥ 1,03)
    const w = e > F.e0 ? Math.min(1, (e - F.e0) / Math.max(1e-3, 1 - F.e0)) : 0;
    const q = F.q + (Math.max(F.q, 1.03) - F.q) * w;
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const d = Math.max(0.05, q * this._fitDist(F.box, s.center, dir));
    F.t.copy(F.t0).add(s.center).sub(F.c0);
    this.controls.target.copy(F.t);
    this.camera.position.copy(F.t).addScaledVector(dir, d);
    if (final || Math.abs(this.explode.target - this.explode.value) < 1e-4) this._exFollow = null;
  }

  montagePlay() {
    const M = this.montage; M.steps = this.registry.steps();
    if (!M.active || M.progress >= M.steps.length - 1e-6) { M.active = true; M.progress = 0; }
    M.playing = true; M.target = M.steps.length; this._montageEmit();
  }
  montagePause() { const M = this.montage; M.playing = false; M.target = M.progress; this._montageEmit(); }
  montageStep(dir = 1) {
    const M = this.montage; M.steps = this.registry.steps();
    if (!M.active) { M.active = true; M.progress = dir > 0 ? 0 : M.steps.length; }
    M.playing = false;
    M.target = dir > 0 ? Math.min(M.steps.length, Math.floor(M.progress + 1e-6) + 1) : Math.max(0, Math.ceil(M.progress - 1e-6) - 1);
    this._montageEmit();
  }
  montageStop() { const M = this.montage; M.active = false; M.playing = false; M.progress = M.target = M.steps.length; this._applyVisibility(); this._dirtyXform = true; this._montageEmit(); }
  montageState() {
    const M = this.montage, n = M.steps.length, idx = Math.min(n, Math.ceil(M.progress - 1e-6));
    const step = M.steps[Math.max(0, idx - 1)];
    const names = M.active && idx > 0 ? [...new Set(this.parts.filter((p) => p.step === step).map((p) => p.name))] : [];
    return { active: M.active, playing: M.playing, index: idx, total: n, label: names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '') };
  }
  _montageEmit() { this.emit('montage', this.montageState()); }

  _flyVector(p) {
    const v = p.explode.clone();
    if (v.lengthSq() < 1e-6) return new THREE.Vector3(0, 110, 0);
    return v.setLength(Math.max(60, v.length() * 2.2));
  }

  _applyTransforms() {
    const e = easeInOut(this.explode.value), reg = this.registry;
    for (const a of reg.assemblies) a.node.position.copy(a.explode).multiplyScalar((a.explodeDist ?? reg.explodeDistance) * e);
    const M = this.montage, tmp = new THREE.Vector3();
    for (const p of this.parts) {
      tmp.copy(p.explode).multiplyScalar(e);
      if (M.active) { const l = this._montageLocal(p); if (l < 1) tmp.addScaledVector(this._flyVector(p), 1 - ease(l)); }
      p.node.position.copy(p.basePos).add(tmp);
    }
    this._capsDirty = true; this._csDirty = true; this._viewerTouched = true;
  }

  // ---------------------------------------------------------------- Schnitt
  /**
   * Schnittebene setzen. axis 'x'|'y'|'z'; o: { enabled, value (mm), flip }
   * Standard: es bleibt die Seite mit Koordinate ≤ value (flip: ≥ value).
   */
  setSection(axis, o = {}) {
    const s = this.section[axis];
    Object.assign(s, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)));
    this._updatePlanes();
    this.emit('section', JSON.parse(JSON.stringify(this.section)));
  }
  sectionRange(axis) {
    const b = this.modelBox; const i = AXES.indexOf(axis);
    if (!b) return [-200, 200];
    return [Math.floor(b.min.getComponent(i) / MM) - 2, Math.ceil(b.max.getComponent(i) / MM) + 2];
  }
  _updatePlanes() {
    let any = false;
    AXES.forEach((a, i) => {
      const s = this.section[a], pl = this.clipPlanes[i], n = new THREE.Vector3();
      if (s.enabled) {
        any = true;
        n.setComponent(i, s.flip ? 1 : -1);
        pl.normal.copy(n); pl.constant = (s.flip ? -1 : 1) * s.value * MM;
      } else { n.setComponent(i, -1); pl.normal.copy(n); pl.constant = 1e5; }
      this._capPlanes.value[i].set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
      this._capActive.value.setComponent(i, s.enabled ? 1 : 0);
      const f = this.sectionFrames[i];
      f.visible = s.enabled;
      if (s.enabled) f.position.setComponent(i, s.value * MM);
    });
    this._sectionActive = any;
    if (any) this._ensureCaps();
    this._capsDirty = true;
    this._shadowForce = true; // clipShadows: Schnitt ändert die Schattenkarte
  }

  _capMatFor(mesh, part) {
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const c = (m && m.color ? m.color.clone() : new THREE.Color(0.5, 0.5, 0.5));
    if (m && m.metalness > 0.5) c.lerp(new THREE.Color(0.55, 0.56, 0.58), 0.35).multiplyScalar(0.8);
    else c.lerp(new THREE.Color(0.16, 0.16, 0.17), 0.18);
    const sign = hash(part.id) & 1 ? 1 : -1;
    const key = c.getHexString() + sign;
    if (!this._capCache.has(key)) {
      const cm = capMaterial(c, sign, this._capPlanes, this._capActive);
      cm.clippingPlanes = this.clipPlanes;
      this._capCache.set(key, cm);
    }
    return this._capCache.get(key);
  }

  _ensureCaps() {
    for (const p of this.parts) {
      if (p._capsBuilt || !p.cap) continue;
      p._capsBuilt = true;
      const list = [];
      p.object.traverse((o) => { if (o.isMesh && !o.userData.isCap) list.push(o); });
      for (const o of list) {
        const m = Array.isArray(o.material) ? o.material[0] : o.userData._orig || o.material;
        if (!m || m.transparent || m.transmission > 0 || m.side === THREE.DoubleSide || o.userData.noCap) continue;
        const cm = this._capMatFor(o, p);
        let cap;
        if (o.isInstancedMesh) { cap = new THREE.InstancedMesh(o.geometry, cm, o.count); cap.instanceMatrix = o.instanceMatrix; cap.boundingSphere = o.boundingSphere; cap.boundingBox = o.boundingBox; }
        else cap = new THREE.Mesh(o.geometry, cm);
        cap.userData.isCap = true; cap.userData.partId = p.id; cap.userData.src = o; cap.userData.part = p;
        cap.raycast = () => {};
        cap.castShadow = false; cap.receiveShadow = false; cap.visible = false;
        o.add(cap);
        this.caps.push(cap);
      }
    }
  }

  _updateCaps() {
    this._capsDirty = false;
    const act = this._sectionActive;
    if (!act) { for (const c of this.caps) c.visible = false; return; }
    const box = new THREE.Box3();
    const planes = this.clipPlanes.filter((_, i) => this.section[AXES[i]].enabled);
    for (const c of this.caps) {
      const src = c.userData.src, part = c.userData.part;
      if (part._ghost) { c.visible = false; continue; }
      const g = src.geometry;
      if (src.isInstancedMesh) { if (!src.boundingBox) src.computeBoundingBox(); box.copy(src.boundingBox); }
      else { if (!g.boundingBox) g.computeBoundingBox(); box.copy(g.boundingBox); }
      box.applyMatrix4(src.matrixWorld);
      c.visible = planes.some((pl) => pl.intersectsBox(box));
    }
  }

  // ---------------------------------------------------------------- Kamera
  /** Kamera auf Teil / Baugruppe / Box fokussieren */
  focus(target, o = {}) {
    let box;
    if (!target) box = this.modelBox;
    else if (target.isBox3) box = target;
    else {
      const obj = target.node || target;
      obj.updateWorldMatrix(true, true);
      box = new THREE.Box3();
      obj.traverseVisible((m) => { if (m.isMesh && !m.userData.isCap) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); } });
      if (box.isEmpty()) box.setFromObject(obj);
    }
    if (!box || box.isEmpty()) return;
    const sph = box.getBoundingSphere(new THREE.Sphere());
    const vf = (this.camera.fov * Math.PI) / 180;
    const visW = Math.max(1, (this._w || 1) - (this.insets.left || 0) - (this.insets.right || 0)), visH = Math.max(1, this._h || 1);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * (visW / visH));
    const fov = Math.min(vf, hf);
    const dist = Math.max(0.05, (sph.radius / Math.sin(fov / 2)) * (o.margin ?? 1.15));
    const dir = o.dir ? new THREE.Vector3(...o.dir).normalize() : this.camera.position.clone().sub(this.controls.target).normalize();
    this._animateCamera(sph.center, sph.center.clone().addScaledVector(dir, dist), o.animate !== false);
  }
  /** Standardansicht (schräg vorne rechts) */
  resetView(animate = true) {
    const b = this.modelBox || new THREE.Box3(new THREE.Vector3(-0.12, 0, -0.215), new THREE.Vector3(0.12, 0.345, 0.215));
    this.focus(b, { dir: [0.62, 0.42, 0.78], margin: 1.05, animate });
  }
  /** Ansichten: 'front' | 'back' | 'left' | 'right' | 'top' | 'iso' */
  viewPreset(name) {
    const d = { front: [0, 0.05, 1], back: [0, 0.05, -1], left: [-1, 0.05, 0], right: [1, 0.05, 0], top: [0, 1, 0.001], iso: [0.62, 0.42, 0.78] }[name];
    if (d) this.focus(this.modelBox, { dir: d, margin: 1.05 });
  }
  _animateCamera(target, pos, animate) {
    if (!animate) { this.controls.target.copy(target); this.camera.position.copy(pos); this.controls.update(); this._camAnim = null; return; }
    this._camAnim = { t: 0, dur: 0.7, t0: this.controls.target.clone(), p0: this.camera.position.clone(), t1: target.clone(), p1: pos.clone() };
  }

  /** Freiraum für eingeblendete Panels (CSS-px) – zentriert das Bild im sichtbaren Bereich */
  setInsets(ins) { Object.assign(this.insets, ins); this._applyViewOffset(); }
  _applyViewOffset() {
    const W = this._w || 1, H = this._h || 1, i = this.insets;
    const dx = ((i.left || 0) - (i.right || 0)) / 2, dy = ((i.top || 0) - (i.bottom || 0)) / 2;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) this.camera.clearViewOffset();
    else this.camera.setViewOffset(W, H, -dx, -dy, W, H);
    this.camera.updateProjectionMatrix();
  }

  /** LOD-Detailfaktor: > 1 = feinere Stufen auf größere Distanz, < 1 = früher vereinfachen */
  setLodBias(b) { this.lodBias = b; this._applyLodBias(); }
  /**
   * Umschaltdistanzen nach projizierter Größe: Stufe mit userData.px wechselt, wenn die Teilgröße
   * (lod.userData.size, mm) auf dem Bildschirm px CSS-Pixel unterschreitet – abhängig von Viewport-Höhe und FOV.
   */
  _applyLodBias() {
    const H = this._h || 900, f = 2 * Math.tan((this.camera.fov * Math.PI) / 360);
    const apply = (o) => {
      const s = o.userData.size;
      for (const l of o.levels) {
        const u = l.userData; if (!u || u.baseDistance == null) continue;
        l.distance = (s != null && u.px != null && isFinite(u.px) ? (s * MM * H) / (f * u.px) : u.baseDistance) * this.lodBias;
      }
    };
    if (this._lods) this._lods.forEach(apply);
    else this.modelRoot.traverse((o) => { if (o.isLOD) apply(o); });
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this._w = w; this._h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this._applyViewOffset();
    const pr = this.renderer.getPixelRatio();
    this.maskRT.setSize(Math.round(w * pr), Math.round(h * pr));
    this.overlay.material.uniforms.uTexel.value.set(1 / (w * pr), 1 / (h * pr)).multiplyScalar(Math.max(1, pr * 0.75));
    if (this._lods) this._applyLodBias();
  }

  // ---------------------------------------------------------------- Picking
  _initPointer() {
    const c = this.canvas, ndc = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this._ptr = { x: 0, y: 0, inside: false, down: null, moved: false, lastTap: 0, lastTapPos: [0, 0] };
    c.addEventListener('pointermove', (e) => { this._ptr.x = e.clientX; this._ptr.y = e.clientY; this._ptr.inside = true; this._ptr.moved = true; });
    c.addEventListener('pointerleave', () => { this._ptr.inside = false; this.hover(null); });
    c.addEventListener('pointerdown', (e) => { this._ptr.down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; });
    c.addEventListener('pointerup', (e) => {
      const d = this._ptr.down; this._ptr.down = null;
      if (!d || d.b !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
      const hit = this.pick(e.clientX, e.clientY);
      const now = performance.now();
      const dbl = e.pointerType !== 'mouse' && now - this._ptr.lastTap < 320 && Math.hypot(e.clientX - this._ptr.lastTapPos[0], e.clientY - this._ptr.lastTapPos[1]) < 24;
      this._ptr.lastTap = now; this._ptr.lastTapPos = [e.clientX, e.clientY];
      this.select(hit ? hit.part : null);
      if (dbl && hit) this.focus(hit.part);
    });
    c.addEventListener('dblclick', (e) => { const hit = this.pick(e.clientX, e.clientY); if (hit) { this.select(hit.part); this.focus(hit.part); } });
    this._ndc = ndc;
  }

  /** Teil unter Bildschirmkoordinate → { part, point(Welt-mm), object } | null */
  pick(cx, cy) {
    const rect = this.canvas.getBoundingClientRect();
    this._ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hits = [];
    const ghosts = this.iso.mode && this.iso.ghost;
    this.modelRoot.traverseVisible((o) => {
      if (!o.isMesh || o.userData.isCap) return;
      if (ghosts && o.material === this.ghostMat) return;
      o.raycast(this.raycaster, hits);
    });
    hits.sort((a, b) => a.distance - b.distance);
    const act = this.clipPlanes.filter((_, i) => this.section[AXES[i]].enabled);
    for (const h of hits) {
      if (act.some((pl) => pl.distanceToPoint(h.point) < 0)) continue;
      const part = this.registry.partOf(h.object);
      if (part && part.pickable) return { part, point: h.point.clone().multiplyScalar(1 / MM), object: h.object };
    }
    return null;
  }

  // ---------------------------------------------------------------- Hilfsanzeigen
  _buildPortMarkers() {
    const geo = new THREE.SphereGeometry(2.2, 12, 8);
    const mW = new THREE.MeshBasicMaterial({ color: 0x47a3ff, depthTest: false, transparent: true, opacity: 0.85 });
    const mE = new THREE.MeshBasicMaterial({ color: 0xffc247, depthTest: false, transparent: true, opacity: 0.85 });
    this.portLayer = document.createElement('div'); this.portLayer.className = 'port-labels';
    this.container.appendChild(this.portLayer);
    this.portMarkers = [];
    for (const p of this.registry.ports.values()) {
      const m = new THREE.Mesh(geo, p.kind === 'elec' ? mE : mW);
      m.position.set(...p.pos).multiplyScalar(MM); m.scale.setScalar(MM); m.renderOrder = 10;
      this.helpers.add(m);
      const el = document.createElement('span'); el.textContent = p.name; this.portLayer.appendChild(el);
      this.portMarkers.push({ m, el });
    }
  }
  _buildZones() {
    const cols = { housing: 0x888888, water: 0x47a3ff, thermal: 0xff6b47, brewgroup: 0xd97b38, grinder: 0xb38b59, milk: 0xf2f2f2, electronics: 0xffc247, front: 0x6bd49a };
    for (const [id, zs] of Object.entries(ZONES)) for (const z of zs) {
      const g = new THREE.BoxGeometry(z.x[1] - z.x[0], z.y[1] - z.y[0], z.z[1] - z.z[0]);
      const l = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: cols[id] || 0xffffff, transparent: true, opacity: 0.45 }));
      l.position.set((z.x[0] + z.x[1]) / 2, (z.y[0] + z.y[1]) / 2, (z.z[0] + z.z[1]) / 2).multiplyScalar(MM); l.scale.setScalar(MM);
      this.helpers.add(l);
    }
  }
  _updatePortLabels() {
    if (!this.portMarkers) return;
    const v = new THREE.Vector3();
    for (const { m, el } of this.portMarkers) {
      v.setFromMatrixPosition(m.matrixWorld).project(this.camera);
      if (v.z > 1) { el.style.display = 'none'; continue; }
      el.style.display = '';
      el.style.transform = `translate(${((v.x + 1) / 2) * this._w + 6}px, ${((1 - v.y) / 2) * this._h - 8}px)`;
    }
  }

  /** Kontaktschatten bei Animation aktualisieren lassen */
  shadowsDirty() { this._csDirty = true; }

  // ---------------------------------------------------------------- Loop
  _loop() {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.1, this.clock.getDelta());
    const r = this.renderer;
    if (this._pendingSync && this.registry) { this._pendingSync = false; this._syncParts(); }

    // Kamera-Animation
    if (this._camAnim) {
      const A = this._camAnim; A.t += dt / A.dur; const k = easeInOut(Math.min(1, A.t));
      this.controls.target.lerpVectors(A.t0, A.t1, k); this.camera.position.lerpVectors(A.p0, A.p1, k);
      if (A.t >= 1) this._camAnim = null;
    }
    this.controls.update(dt);

    // Explode
    const E = this.explode;
    if (Math.abs(E.target - E.value) > 1e-4) { E.value += (E.target - E.value) * (1 - Math.exp(-dt * 6)); if (Math.abs(E.target - E.value) < 1e-4) E.value = E.target; this._dirtyXform = true; this._stepExplodeFollow(false); this.emit('explode', E.value); }
    // Montage
    const M = this.montage;
    if (M.active && Math.abs(M.target - M.progress) > 1e-6) {
      const sp = dt / M.stepDur;
      M.progress = M.target > M.progress ? Math.min(M.target, M.progress + sp) : Math.max(M.target, M.progress - sp);
      if (M.playing && M.progress >= M.steps.length) M.playing = false;
      this._dirtyXform = true; this._applyVisibility();
      if ((this._mLast | 0) !== Math.ceil(M.progress - 1e-6) || !M.playing) this._montageEmit();
      this._mLast = Math.ceil(M.progress - 1e-6);
    }
    if (this._dirtyXform && this.registry) { this._dirtyXform = false; this._applyTransforms(); }

    for (const f of this.frameCallbacks) f(dt);

    // Hover-Picking (einmal pro Frame, nicht während Ziehen)
    if (this._ptr.moved && this._ptr.inside && !this._ptr.down && this.registry) {
      this._ptr.moved = false;
      const hit = this.pick(this._ptr.x, this._ptr.y);
      this.hover(hit ? hit.part : null);
    }

    this.scene.updateMatrixWorld();
    if (this.registry) {
      // Normteil-LOD-Stufen vor der Batch-Prüfung umschalten (sonst zeichnet ein Batch eine Stufe, die gerade wechselt, ein Bild zu lang)
      this.camera.updateMatrixWorld();
      if (this.perf.staticBatch && this._lods) for (const l of this._lods) if (l.userData.isNormLOD && l.autoUpdate) l.update(this.camera);
      this.batcher.enabled = !!this.perf.staticBatch;
      this.batcher.update(!!this._viewerTouched);
      this._viewerTouched = false;
    }
    if (this._capsDirty) this._updateCaps();
    this._csTime += dt;
    if (this._csDirty && this._csTime > 0.12 && this.registry) { this._csDirty = false; this._csTime = 0; this._renderContact(); }

    // Schattenkarte nur neu, wenn sich Schattenwerfer bewegt/geändert haben (Licht steht fest) – spätestens alle 2 s
    this._shadowAge = (this._shadowAge || 0) + dt;
    const sig = this.registry ? this._shadowSignature() : 0;
    // kleine, ständig bewegte Teile (Lüfterrad …) erneuern die Schattenkarte nur alle 0,5 s
    const minor = this._shadowSigMinor !== this._shadowMinorLast && (this._shadowAge > 0.5 || !this.perf.shadowThrottle);
    if (!this.perf.shadowOnDemand || this._shadowForce || sig !== this._shadowSigLast || minor || this._shadowAge > 2) {
      r.shadowMap.needsUpdate = true; this._shadowSigLast = sig; this._shadowMinorLast = this._shadowSigMinor; this._shadowForce = false; this._shadowAge = 0;
    }

    r.info.reset();
    r.autoClear = false;
    r.setRenderTarget(null);
    r.clear();
    this._prepareTransmission();
    this._prepareBatches();
    this._tpActive = true;
    try { r.render(this.scene, this.camera); } finally { this._tpActive = false; this._endBatches(); }
    this._renderOcclusion();

    // Umriss (Auswahl rot-Kanal, Hover grün-Kanal)
    const hasSel = !!this.selected, hasHov = !!this.hovered || this.treeHover.length > 0;
    if (hasSel || hasHov) {
      const bg = this.scene.background; this.scene.background = null;
      const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.setRenderTarget(this.maskRT); r.setClearColor(0x000000, 0); r.clear();
      const cam = this.camera;
      if (hasSel) { this.scene.overrideMaterial = this.maskSel; cam.layers.set(1); r.render(this.scene, cam); }
      if (hasHov) { this.scene.overrideMaterial = this.maskHov; cam.layers.set(2); r.render(this.scene, cam); }
      cam.layers.set(0); this.scene.overrideMaterial = null; this.scene.background = bg;
      r.setRenderTarget(null); r.setClearColor(cc, ca);
      r.render(this.overlayScene, this.overlayCam);
    }
    this._updatePortLabels();

    // Statistik
    // Statistik: Mittelwert je Bild über das Messfenster (Schattenkarte wird nicht jedes Bild neu gerendert)
    this._fpsAcc += dt; this._fpsN++;
    this._accCalls = (this._accCalls || 0) + r.info.render.calls;
    this._accTri = (this._accTri || 0) + r.info.render.triangles;
    if (this._fpsAcc > 0.5) {
      this.stats = {
        fps: Math.round(this._fpsN / this._fpsAcc), calls: Math.round(this._accCalls / this._fpsN), triangles: Math.round(this._accTri / this._fpsN),
        lastCalls: r.info.render.calls, lastTriangles: r.info.render.triangles, geometries: r.info.memory.geometries,
      };
      this._fpsAcc = 0; this._fpsN = 0; this._accCalls = 0; this._accTri = 0;
      this.emit('stats', this.stats);
    }
  }
}
