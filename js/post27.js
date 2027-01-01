// v27 — SPRINT AAA POST-PROCESSING PIPELINE (custom, dependency-free, Three r160)
//   scene → HDR (half-float) render target → bright-pass (1/4 res) → separable gaussian bloom (wide radius)
//   → composite: ACES filmic tone mapping + exposure/eye-adaptation + bloom + vignette + radial motion blur
//     + chromatic aberration + edge speed lines → sRGB output.
// Safety:
//   • Only enabled when the GPU can render to RGBA16F (half-float). Otherwise the game falls back to the direct
//     renderer.render(scene, camera) path (identical to v26.2) — never a black screen.
//   • 'low' (절전) tier → bypassed completely (direct render).
//   • WebGL1 / WebGL2 compatible GLSL (ES 1.00 style shaders: varying / texture2D / gl_FragColor), no NaN/div-by-zero paths.
import * as THREE from '../vendor/three.module.min.js';

const QUAD_VERT = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// bright-pass with 4-tap box downsample + soft knee (operates on LINEAR HDR colour from the half-float scene target)
const BRIGHT_FRAG = `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
uniform float uMaxVal;
varying vec2 vUv;
vec3 tap(vec2 o){
  vec3 c = texture2D(tSrc, vUv + uTexel * o).rgb;
  c = max(c, vec3(0.0));
  float m = max(c.r, max(c.g, c.b));
  if (m > uMaxVal) c *= uMaxVal / m;
  return c;
}
void main(){
  vec3 c = (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.25;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(c * contrib, 1.0);
}`;

// separable 5-tap gaussian (linear sampling optimised offsets)
const BLUR_FRAG = `
uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 0.227027;
  c += (texture2D(tSrc, vUv + uDir * 1.384615).rgb + texture2D(tSrc, vUv - uDir * 1.384615).rgb) * 0.316216;
  c += (texture2D(tSrc, vUv + uDir * 3.230769).rgb + texture2D(tSrc, vUv - uDir * 3.230769).rgb) * 0.070270;
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
}`;

const COMPOSITE_FRAG = `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform vec2 uRes;
uniform float uExposure;
uniform float uBloom;
uniform float uVignette;
uniform float uCA;
uniform float uRadial;
uniform float uSpeed;
uniform float uFlash;
uniform float uTime;
uniform float uTaps;
varying vec2 vUv;

vec3 v27RTFit(vec3 v){
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / max(b, vec3(1e-5));
}
vec3 v27Aces(vec3 color, float exposure){
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 ACESOutputMat = mat3(
    vec3(1.60475, -0.10208, -0.00327),
    vec3(-0.53108, 1.10813, -0.07276),
    vec3(-0.07367, -0.00605, 1.07602)
  );
  color = max(color, vec3(0.0));
  color *= exposure / 0.6;
  color = ACESInputMat * color;
  color = v27RTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}
vec3 v27ToSRGB(vec3 c){
  c = clamp(c, 0.0, 1.0);
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
float v27Hash(float n){ return fract(sin(n * 127.1 + 3.71) * 43758.5453); }

void main(){
  vec2 uv = vUv;
  vec2 dir = uv - vec2(0.5, 0.5);
  float r = length(dir * vec2(1.0, 0.85)) * 2.0;      // 0 centre → ~1.0 mid-edge → 1.41+ corners
  vec2 nd = normalize(dir + vec2(1e-5, 1e-5));

  // chromatic aberration (high speed only — radial R/B split)
  vec2 caOff = nd * (uCA * 0.0045 * r * r);
  // radial motion blur toward the screen edges (outer region only)
  float rad = uRadial * 0.075 * smoothstep(0.18, 0.95, r);
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  float taps = clamp(uTaps, 1.0, 4.0);
  for (int i = 0; i < 5; i++) {
    if (float(i) > taps) break;
    float f = float(i) / taps;
    vec2 su = uv + dir * (rad * f);
    float w = 1.0 - f * 0.55;
    if (uCA > 0.002) {
      acc.r += texture2D(tScene, su + caOff).r * w;
      acc.g += texture2D(tScene, su).g * w;
      acc.b += texture2D(tScene, su - caOff).b * w;
    } else {
      acc += texture2D(tScene, su).rgb * w;
    }
    wsum += w;
  }
  vec3 col = acc / max(wsum, 1e-4);

  // wide bloom
  vec3 bloom = texture2D(tBloom, uv).rgb;
  col += bloom * uBloom;

  // exposure (includes tunnel eye-adaptation kick) + flash
  col *= uExposure * (1.0 + uFlash * 0.55);
  col = v27Aces(col, 1.0);

  // procedural speed lines rushing along the edges (high speed / boost only, very restrained)
  if (uSpeed > 0.01) {
    float ang = atan(dir.y * (uRes.y / max(uRes.x, 1.0)), dir.x);
    float a01 = ang / 6.2831853 + 0.5;
    float cells = 128.0;
    float id = floor(a01 * cells);
    float f = fract(a01 * cells);
    float h = v27Hash(id * 1.73 + 11.0);
    float act = step(0.66, h);
    float lineA = smoothstep(0.44, 0.5, f) * (1.0 - smoothstep(0.5, 0.56, f));
    float flick = 0.55 + 0.45 * sin(uTime * 24.0 + id * 4.7);
    float radialBand = smoothstep(0.52, 0.86, r) * (1.0 - smoothstep(1.32, 1.6, r));
    float sl = act * lineA * flick * radialBand * uSpeed;
    col += vec3(0.72, 0.88, 1.0) * sl * 0.55;
  }

  // vignette (subtle cinematic corner falloff)
  float vig = 1.0 - uVignette * smoothstep(0.42, 1.38, r);
  col *= clamp(vig, 0.0, 1.0);

  gl_FragColor = vec4(v27ToSRGB(col), 1.0);
}`;

function halfFloatRenderable(renderer) {
  try {
    const gl = renderer.getContext();
    const isGL2 = (typeof WebGL2RenderingContext !== 'undefined') && (gl instanceof WebGL2RenderingContext);
    if (isGL2) {
      return !!(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));
    }
    return !!(gl.getExtension('EXT_color_buffer_half_float') && gl.getExtension('OES_texture_half_float'));
  } catch (e) { return false; }
}

export function createPost27(renderer, opts = {}) {
  const supported = halfFloatRenderable(renderer);
  let quality = 'high';
  let enabled = false;
  let W = 0, H = 0;
  let bw = 0, bh = 0;

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  const quadMesh = new THREE.Mesh(quadGeo, null);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  const rtOpts = { depthBuffer: false, stencilBuffer: false };
  const mkRT = (w, h, float, depth) => {
    const rt = new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: float ? THREE.HalfFloatType : THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: !!depth, stencilBuffer: false,
      generateMipmaps: false,
    });
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    rt.texture.wrapS = THREE.ClampToEdgeWrapping; rt.texture.wrapT = THREE.ClampToEdgeWrapping;
    return rt;
  };

  let rtScene = null, rtA = null, rtB = null, rtBlurA = null, rtBlurB = null;
  let sceneSamples = 0;

  const brightMat = new THREE.ShaderMaterial({
    uniforms: {
      tSrc: { value: null }, uTexel: { value: new THREE.Vector2(1 / 256, 1 / 256) },
      uThreshold: { value: 1.05 }, uKnee: { value: 0.35 }, uMaxVal: { value: 6.0 },
    },
    vertexShader: QUAD_VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false,
  });
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } },
    vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
  });
  const compMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null }, tBloom: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
      uExposure: { value: 1.12 }, uBloom: { value: 0.55 }, uVignette: { value: 0.42 },
      uCA: { value: 0 }, uRadial: { value: 0 }, uSpeed: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uTaps: { value: 4 },
    },
    vertexShader: QUAD_VERT, fragmentShader: COMPOSITE_FRAG, depthTest: false, depthWrite: false,
  });

  function disposeTargets() {
    for (const rt of [rtScene, rtA, rtB, rtBlurA, rtBlurB]) { try { if (rt) rt.dispose(); } catch (e) {} }
    rtScene = rtA = rtB = rtBlurA = rtBlurB = null;
  }

  // WebGL context loss safety: while the context is lost (or if it never restores cleanly) bypass the post
  // pipeline and render directly; on restore drop the stale render targets so they are rebuilt on the next frame.
  let _ctxLost = false;
  try {
    const cv = renderer.domElement;
    cv.addEventListener('webglcontextlost', () => { _ctxLost = true; enabled = false; W = 0; H = 0; }, false);
    cv.addEventListener('webglcontextrestored', () => {
      _ctxLost = false; disposeTargets(); W = 0; H = 0;
      enabled = supported && quality !== 'low';
    }, false);
  } catch (e) {}

  function ensureSize(w, h) {
    if (w === W && h === H && rtScene) return;
    W = w; H = h;
    disposeTargets();
    if (!supported) return;
    // cap the internal scene colour target at 1920 on the long edge (retina phones/4K keep 60 fps)
    const long = Math.max(w, h);
    const sc = long > 1920 ? 1920 / long : 1;
    const sw = Math.max(4, Math.round(w * sc)), sh = Math.max(4, Math.round(h * sc));
    // multisample on desktop only (MSAA resolve cost on mobile Safari is high; sharpness there comes from DPR)
    sceneSamples = (!opts.mobile) ? 4 : 0;
    rtScene = new THREE.WebGLRenderTarget(sw, sh, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType, format: THREE.RGBAFormat,
      depthBuffer: true, stencilBuffer: false, generateMipmaps: false,
      samples: sceneSamples,
    });
    rtScene.texture.colorSpace = THREE.LinearSRGBColorSpace;
    rtScene.texture.wrapS = THREE.ClampToEdgeWrapping; rtScene.texture.wrapT = THREE.ClampToEdgeWrapping;
    bw = Math.max(4, Math.round(sw / 4)); bh = Math.max(4, Math.round(sh / 4));
    rtA = mkRT(bw, bh, true, false);
    rtB = mkRT(bw, bh, true, false);
    rtBlurA = mkRT(bw, bh, true, false);
    rtBlurB = mkRT(bw, bh, true, false);
  }

  function quad(mat, target) {
    quadMesh.material = mat;
    renderer.setRenderTarget(target || null);
    renderer.render(quadScene, quadCam);
  }

  const api = {
    supported,
    get active() { return !!(enabled && supported); },
    get quality() { return quality; },
    setQuality(q) {
      quality = q || 'high';
      enabled = supported && quality !== 'low';
    },
    resize(w, h) { ensureSize(Math.max(2, w | 0), Math.max(2, h | 0)); },
    // params: { exposure, bloom, threshold, vignette, ca, radial, speed, flash, time }
    render(scene, camera, params = {}) {
      if (_ctxLost) { try { renderer.setRenderTarget(null); renderer.render(scene, camera); } catch (e) {} return false; }
      const cw = renderer.domElement.width, ch = renderer.domElement.height;
      ensureSize(Math.max(2, cw | 0), Math.max(2, ch | 0));
      if (!api.active) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return false;
      }
      if (!rtScene) { ensureSize(Math.max(2, cw | 0), Math.max(2, ch | 0)); if (!rtScene) { renderer.setRenderTarget(null); renderer.render(scene, camera); return false; } }
      const prevRT = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      try {
        // 1) scene → linear HDR target (tone mapping is NOT applied by the renderer when drawing into a render target)
        renderer.setRenderTarget(rtScene);
        renderer.autoClear = true;
        renderer.render(scene, camera);

        // 2) bright pass → 1/4 res
        brightMat.uniforms.tSrc.value = rtScene.texture;
        brightMat.uniforms.uTexel.value.set(1 / rtScene.width, 1 / rtScene.height);
        brightMat.uniforms.uThreshold.value = params.threshold != null ? params.threshold : 1.05;
        quad(brightMat, rtA);

        // 3) wide gaussian bloom: H → V, twice (second pass widens the radius)
        const dx = 1 / bw, dy = 1 / bh;
        blurMat.uniforms.tSrc.value = rtA.texture;
        blurMat.uniforms.uDir.value.set(dx * 1.0, 0);
        quad(blurMat, rtB);
        blurMat.uniforms.tSrc.value = rtB.texture;
        blurMat.uniforms.uDir.value.set(0, dy * 1.0);
        quad(blurMat, rtBlurA);
        blurMat.uniforms.tSrc.value = rtBlurA.texture;
        blurMat.uniforms.uDir.value.set(dx * 2.0, 0);
        quad(blurMat, rtBlurB);
        blurMat.uniforms.tSrc.value = rtBlurB.texture;
        blurMat.uniforms.uDir.value.set(0, dy * 2.0);
        quad(blurMat, rtBlurA);

        // 4) composite → screen
        const u = compMat.uniforms;
        u.tScene.value = rtScene.texture;
        u.tBloom.value = rtBlurA.texture;
        u.uRes.value.set(cw, ch);
        u.uExposure.value = params.exposure != null ? params.exposure : 1.12;
        u.uBloom.value = params.bloom != null ? params.bloom : 0.55;
        u.uVignette.value = params.vignette != null ? params.vignette : 0.42;
        u.uCA.value = params.ca || 0;
        u.uRadial.value = params.radial || 0;
        u.uSpeed.value = params.speed || 0;
        u.uFlash.value = params.flash || 0;
        u.uTime.value = params.time || 0;
        u.uTaps.value = params.taps != null ? params.taps : (opts.mobile ? 1 : 4);
        quad(compMat, null);
      } catch (e) {
        // any GL failure → fall back to direct render next frame
        try { renderer.setRenderTarget(null); renderer.render(scene, camera); } catch (e2) {}
        enabled = false;
      } finally {
        renderer.setRenderTarget(prevRT || null);
        renderer.autoClear = prevAutoClear;
      }
      return true;
    },
    getDebug() {
      return { supported, enabled, quality, W, H, bw, bh, samples: sceneSamples, hasTarget: !!rtScene };
    },
    dispose() {
      disposeTargets();
      try { quadGeo.dispose(); brightMat.dispose(); blurMat.dispose(); compMat.dispose(); } catch (e) {}
    },
  };
  api.setQuality('high');
  return api;
}
