// =====================================================================
//  APEX CSARNOK — látvány: besütött fény (lightmap), valódi tükröződés,
//  fénysugarak a lámpák alatt, lebegő por, neonfelirat, mozgófejes
//  partifények a tánctéren, és filmes utófeldolgozás (MSAA, bloom,
//  színkorrekció, vignetta, sebességnél színszórás).
//  A fénytérképet a tools/blender/hall_bake.py számolja (Cycles, GPU).
// =====================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const LM_URL = 'assets/models/hall_lm.jpg?v=3';
export const LM_SCALE = 11.24;                 // lm_encode.py kiírja
const LM_GAIN = .13;
// lámpák (Blender: x, y, z=4.95) → three: (x, 4.95, -y)
const LAMPS = []; for (const y of [-9, -3, 3, 9]) for (let x = -18; x <= 18; x += 6) LAMPS.push(new THREE.Vector3(x, 4.95, -y));
const DANCE = new THREE.Vector3(11, 0, -1);

export async function setupHallFX({ scene, renderer, camera, hall, touch }) {
  const fx = { update() {}, render: null, resize() {} };
  const hi = !touch;

  // ------------------------------------------------ besütött fény
  const lm = await new THREE.TextureLoader().loadAsync(LM_URL).catch(() => null);
  if (lm) {
    lm.colorSpace = THREE.SRGBColorSpace; lm.flipY = false; lm.channel = 1;
    lm.anisotropy = 4; lm.generateMipmaps = true; lm.minFilter = THREE.LinearMipmapLinearFilter;
  }
  const done = new Set();
  hall.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.uv1) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (done.has(m) || !m.isMeshStandardMaterial) continue; done.add(m);
      if (lm) { m.lightMap = lm; m.lightMapIntensity = LM_SCALE * LM_GAIN; }
      // a szórt fényt a fénytérkép adja: a környezeti térkép főleg a csillogásért felel
      m.envMapIntensity = m.metalness > .5 ? 1.0 : .22;
      m.needsUpdate = true;
    }
  });

  // ------------------------------------------------ fénysugarak a lámpák alatt
  if (hi) {
    const geo = beamGeometry();
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(1, .93, .8) }, uStr: { value: .085 } },
      vertexShader: `varying float vH; varying vec3 vW; varying vec3 vN;
        void main(){ vH = uv.y; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uStr; varying float vH; varying vec3 vW; varying vec3 vN;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec3 v = normalize(cameraPosition - vW);
          float edge = pow(1. - abs(dot(v, vN)), 1.6);          // a sugár széle halványabb
          float fall = pow(vH, 1.4);                              // fent erős, lent elhal
          float dust = .65 + .35 * n(vW.xz * 1.3 + vec2(uTime * .05, vW.y * .4 - uTime * .08));
          float a = (1. - edge * .85) * fall * dust * uStr;
          gl_FragColor = vec4(uColor * a, 1.);
        }`,
    });
    const beams = new THREE.InstancedMesh(geo, mat, LAMPS.length);
    LAMPS.forEach((p, i) => beams.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y - .06, p.z)));
    beams.frustumCulled = false; beams.renderOrder = 5; scene.add(beams);
    fx.beams = mat;
  }

  // ------------------------------------------------ lebegő por
  {
    const N = hi ? 2600 : 700, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      // a lámpák alatt sűrűbb
      const L = LAMPS[i % LAMPS.length], near = Math.random() < .55;
      pos[i * 3] = near ? L.x + (Math.random() - .5) * 4 : (Math.random() - .5) * 42;
      pos[i * 3 + 1] = Math.random() * 5.2;
      pos[i * 3 + 2] = near ? L.z + (Math.random() - .5) * 2.4 : (Math.random() - .5) * 28;
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: renderer.getPixelRatio() } },
      vertexShader: `attribute float seed; uniform float uTime; uniform float uPx; varying float vA;
        void main(){ vec3 p = position;
          float t = uTime * (.05 + seed * .06);
          p.x += sin(t * 2. + seed * 40.) * .6; p.z += cos(t * 1.7 + seed * 31.) * .6; p.y = mod(p.y + t * .35, 5.2);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_PointSize = uPx * (1.2 + seed * 2.2) * (9. / -mv.z);
          vA = (.35 + .65 * sin(uTime * (1. + seed * 2.) + seed * 60.) * .5 + .5) * smoothstep(5.2, 3.8, p.y) * smoothstep(0., .6, p.y) * smoothstep(26., 4., -mv.z);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - .5; float d = length(c); if (d > .5) discard;
          gl_FragColor = vec4(vec3(1., .95, .85) * vA * (1. - d * 2.) * .55, 1.); }`,
    });
    const dust = new THREE.Points(g, m); dust.frustumCulled = false; dust.renderOrder = 6; scene.add(dust);
    fx.dust = m;
  }

  // ------------------------------------------------ neonfelirat a táncpult mögötti falon
  {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const neon = (txt, x, y, size, col, glow) => {
      g.font = `900 ${size}px "Outfit", "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = glow; g.lineJoin = 'round';
      for (const [blur, w, a] of [[60, 22, .35], [30, 14, .6], [12, 8, 1]]) { g.shadowBlur = blur; g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.strokeText(txt, x, y); }
      g.globalAlpha = 1; g.shadowBlur = 0; g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.strokeText(txt, x, y);
    };
    neon('APEX', 760, 250, 300, '#ff3fd2', '#ff3fd2');
    neon('CSARNOK', 1460, 270, 170, '#2de0ff', '#2de0ff');
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false, color: new THREE.Color(2.4, 2.4, 2.4), blending: THREE.AdditiveBlending });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), m);
    sign.position.set(11, 5.3, 14.82); sign.rotation.y = Math.PI; scene.add(sign);
    fx.sign = m;
    // a neon fénye a falon és a padlón
    for (const [x, col] of [[8.6, 0xff3fd2], [13.6, 0x2de0ff]]) { const l = new THREE.PointLight(col, 6, 9, 1.8); l.position.set(x, 4.6, 13.6); scene.add(l); }
  }

  // ------------------------------------------------ mozgófejes partifények a tánctér fölött
  const heads = [];
  if (hi) {
    const cone = new THREE.ConeGeometry(1, 1, 32, 1, true); cone.translate(0, -.5, 0);
    const cols = [0xff2fd0, 0x2de0ff, 0x8f7bff, 0xffc53d];
    cols.forEach((col, i) => {
      const base = new THREE.Vector3(DANCE.x + (i % 2 ? 2.6 : -2.6), 5.4, DANCE.z + (i < 2 ? -2.6 : 2.6));
      const sl = new THREE.SpotLight(col, 60, 14, .22, .5, 1.6); sl.position.copy(base); scene.add(sl, sl.target);
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: new THREE.Color(col) } },
        vertexShader: `varying float vH; varying vec3 vN; varying vec3 vW; void main(){ vH = -position.y; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform vec3 uColor; varying float vH; varying vec3 vN; varying vec3 vW; void main(){ vec3 v = normalize(cameraPosition - vW); float e = abs(dot(v, vN)); float a = pow(e, 2.2) * (1. - vH) * .32; gl_FragColor = vec4(uColor * a, 1.); }`,
      });
      const beam = new THREE.Mesh(cone, m); beam.position.copy(base); beam.renderOrder = 7; scene.add(beam);
      const len = 6.2, rad = Math.tan(.22) * len; beam.scale.set(rad, len, rad);
      heads.push({ sl, beam, base, ph: i * 1.7, len });
    });
  }

  // ------------------------------------------------ valódi tükröződés: a csarnok saját környezeti térképe
  {
    const rt = new THREE.WebGLCubeRenderTarget(hi ? 256 : 128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cam = new THREE.CubeCamera(.2, 90, rt); cam.position.set(4, 2.4, -2); scene.add(cam);
    const hidden = []; scene.traverse(o => { if (o.userData.noEnv && o.visible) { o.visible = false; hidden.push(o); } });
    cam.update(renderer, scene);
    hidden.forEach(o => { o.visible = true; });
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromCubemap(rt.texture).texture;
    // a csarnok anyagai saját erősséggel kapják (a szórt fényt már a fénytérkép adja);
    // a szereplők a jelenet környezeti térképét használják
    for (const m of done) { m.envMap = env; m.envMapIntensity = m.metalness > .5 ? 1.0 : .12; m.needsUpdate = true; }
    scene.environment = env; scene.environmentIntensity = .7;
    pm.dispose(); rt.dispose(); scene.remove(cam);
  }

  // ------------------------------------------------ utófeldolgozás
  if (hi) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), .55, .62, .92);
    composer.addPass(bloom);
    const grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uCA: { value: 0 }, uVig: { value: .38 }, uSat: { value: 1.12 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uCA, uVig, uSat; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime * 7.) * 43758.5453); }
        void main(){
          vec2 d = vUv - .5; float r2 = dot(d, d);
          vec3 c;
          if (uCA > .001) { vec2 o = d * uCA * r2 * 2.; c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b); }
          else c = texture2D(tDiffuse, vUv).rgb;
          float l = dot(c, vec3(.2126, .7152, .0722));
          c = mix(vec3(l), c, uSat);
          c *= mix(vec3(1.), vec3(.96, .98, 1.05), smoothstep(.0, .6, 1. - l));     // árnyékok kissé hidegek
          c *= 1. - uVig * smoothstep(.12, .62, r2 * 1.6);
          c += (h(vUv * 913.) - .5) * .012;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    composer.addPass(grade);
    composer.addPass(new OutputPass());
    fx.render = () => composer.render();
    fx.resize = (w, h) => { composer.setSize(w, h); };
    fx.grade = grade.uniforms;
  }

  fx.update = (dt, t, speed = 0) => {
    if (fx.beams) fx.beams.uniforms.uTime.value = t;
    if (fx.dust) fx.dust.uniforms.uTime.value = t;
    if (fx.grade) { fx.grade.uTime.value = t; fx.grade.uCA.value += ((speed > 9 ? Math.min(.035, (speed - 9) * .004) : 0) - fx.grade.uCA.value) * Math.min(1, dt * 6); }
    for (const hd of heads) {
      const a = t * .7 + hd.ph, tgt = new THREE.Vector3(DANCE.x + Math.sin(a * 1.3) * 2.6, 0, DANCE.z + Math.cos(a) * 2.6);
      hd.sl.target.position.copy(tgt);
      const dir = tgt.clone().sub(hd.base).normalize();
      hd.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      hd.beam.scale.y = hd.base.distanceTo(tgt) * 1.02;
    }
    if (fx.sign) { const f = .92 + Math.sin(t * 23) * .02 + (Math.sin(t * 1.3) > .985 ? -.5 : 0); fx.sign.color.setScalar(2.4 * f); }
  };
  return fx;
}

// lámpa alatti fénysugár: alul kiszélesedő, lekerekített hasáb (uv.y: 1 fent, 0 lent)
function beamGeometry() {
  const top = [1.55, .11], bot = [2.3, 1.1], H = 4.9, seg = 16;
  const pts = [];
  // lekerekített téglalap körvonala
  const ring = (w, d, y, v) => {
    const out = [];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      const k = 1 / Math.max(Math.abs(cx), Math.abs(cz) + 1e-6), sq = Math.pow(k, .75);
      out.push([cx * w * sq, y, cz * d * sq, v]);
    }
    return out;
  };
  const r0 = ring(top[0], top[1], 0, 1), r1 = ring(bot[0], bot[1], -H, 0);
  const pos = [], uv = [], idx = [];
  for (const r of [r0, r1]) for (const p of r) { pos.push(p[0], p[1], p[2]); uv.push(0, p[3]); }
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; idx.push(i, j, seg + j, i, seg + j, seg + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
