import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(72, 1, 0.045, 65),
  renderer = new T.WebGLRenderer({ powerPreference: "high-performance" });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
const normal = new T.MeshNormalMaterial(),
  target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
  }),
  composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
function pass(values, code) {
  const shader = new ShaderPass({
    uniforms: Object.fromEntries(
      Object.entries({ tDiffuse: null, ...values }).map(([k, value]) => [
        k,
        { value },
      ]),
    ),
    vertexShader: `varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: "varying vec2 uv0;uniform sampler2D tDiffuse;" + code,
  });
  composer.addPass(shader);
  return shader.uniforms;
}
const edge = pass(
  {
    norm: null,
    depth: null,
    pixel: new T.Vector2(),
    aspect: 1,
    radius: 0,
    pulse: 0,
  },
  `
uniform sampler2D norm,depth;uniform vec2 pixel;uniform float aspect,radius,pulse;
float z(vec2 p){return 2.925/(65.-texture2D(depth,p).x*64.955);}
vec4 sampleAt(float x,float y){vec2 p=uv0+pixel*.52*vec2(x,y);return vec4(texture2D(norm,p).rgb,log(z(p))*3.);}
void main(){
vec3 base=texture2D(tDiffuse,uv0).rgb;
float d=z(uv0)*length(vec3((uv0-.5)*vec2(aspect,1.)*1.453,1.));
float mask=(1.-smoothstep(radius-1.2,radius,d))*pulse;
if(mask>0.){
vec4 a=sampleAt(-1.,-1.),b=sampleAt(1.,-1.),c=sampleAt(-1.,1.),e=sampleAt(1.,1.);
vec4 gx=b+e-a-c+2.*(sampleAt(1.,0.)-sampleAt(-1.,0.));
vec4 gy=c+e-a-b+2.*(sampleAt(0.,1.)-sampleAt(0.,-1.));
float line=smoothstep(.37,1.65,length(gx)+length(gy));
base+=vec3(.045,1.36,.26)*mask*line;}
gl_FragColor=vec4(base,1.);}`,
);
const outlines = composer.passes.at(-1);
edge.norm.value = target.texture;
edge.depth.value = target.depthTexture;
const bloom = new UnrealBloomPass(new T.Vector2(256, 256), 0.35, 0.23, 0.85);
composer.addPass(bloom);
const vhs = pass(
  { time: 0, fear: 0, hypoxia: 0, damage: 0, glitch: 0, grain: 1 },
  `
uniform float time,fear,hypoxia,damage,glitch,grain;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
vec2 p=uv0;float t=floor(time*25.);
float band=step(.96,hash(vec2(floor(p.y*32.),t)))+.55*step(.989,fract(p.y+time*.14));
p.x+=glitch*(.003*sin(p.y*57.+time*6.)*(fear+hypoxia)+band*.024);
vec2 off=vec2(.00055+glitch*.002,0.);
vec3 c=vec3(texture2D(tDiffuse,p+off).r,texture2D(tDiffuse,p).g,texture2D(tDiffuse,p-off).b);
c=pow(clamp(c/(vec3(1.)+c*.34),0.,1.),vec3(.48));
c+=damage*vec3(.38,.015,.1)+glitch*band*vec3(.14,.01,.08);
c*=1.-smoothstep(.27-.17*fear,.86-.28*fear,length(p-.5));
c*=.94+.06*sin(gl_FragCoord.y*3.);
c+=grain*(hash(gl_FragCoord.xy+t)-.5)*(.038+fear*.08);
gl_FragColor=vec4(c,1.);}`,
);
let quality = 1,
  scale = 1;
export function resize(q = quality, s = scale) {
  quality = q;
  scale = s;
  let ratio = Math.min(devicePixelRatio, 1.75) * [0.65, 0.88, 1][q],
    w = Math.floor(innerWidth * ratio),
    h = Math.floor(innerHeight * ratio);
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = renderer.domElement.style.height = "100%";
  camera.aspect = edge.aspect.value = w / h;
  camera.updateProjectionMatrix();
  composer.setSize(w, h);
  bloom.enabled = q > 0;
  let f = [0.38, 0.5, 0.5][q] * s;
  target.setSize(Math.ceil(w * f), Math.ceil(h * f));
  edge.pixel.value.set(1 / target.width, 1 / target.height);
}
addEventListener("resize", () => resize());
resize();
export function render(p, t, opt) {
  let intensity = opt.safe ? 0 : 0.05 + p.dizzy * 0.08 + p.fear * 0.6;
  if (
    outlines.enabled === !p.hasLight &&
    !p.flash &&
    p.fear > 0.75 &&
    !opt.safe &&
    Math.random() < 0.08
  )
    return;
  edge.radius.value = p.radius;
  const adaptation = Math.min(1, (t - (p.darkSince ?? -1)) / 0.65);
  edge.pulse.value = p.pulse * adaptation * adaptation * (3 - 2 * adaptation);
  for (let [k, v] of Object.entries({
    time: t,
    fear: Math.min(
      1,
      p.fear + Math.max(0, p.bpm - 150) / 40 + (p.hp === 1 ? 0.3 : 0),
    ),
    hypoxia: p.debt,
    damage: p.hit,
    glitch: intensity,
    grain: opt.safe ? 0 : quality * 0.5,
  }))
    vhs[k].value = v;
  outlines.enabled = !p.hasLight && p.radius > 0;
  if (outlines.enabled) {
    camera.layers.disable(1);
    scene.overrideMaterial = normal;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.enable(1);
    renderer.setRenderTarget(null);
  }
  composer.render();
}

export async function prepareScene(g) {
  // Compile with the same linear output as the composer, including culled meshes.
  const previous = renderer.getRenderTarget();
  let ready;
  try {
    renderer.setRenderTarget(composer.renderTarget1);
    ready = renderer.compileAsync(scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
  }
  await ready;
  // Actual passes also initialise morph textures, shadow atlases and fullscreen shaders.
  const player = { ...g.p, fear: 0, hasLight: false, radius: 1, pulse: 0 };
  render(player, g.t, optionsForWarmup);
  player.hasLight = true;
  render(player, g.t, optionsForWarmup);
}
const optionsForWarmup = { safe: true };
