import * as T from "three";
import { random } from "../core/base.js";

// Deterministic, seamless noise at three frequencies. One texture for the entire plant.
function noiseMap() {
  const n = 512,
    bytes = new Uint8Array(n * n * 4),
    r = random(3304);
  for (let [channel, size] of [7, 38, 129, 512].entries()) {
    const values = Float32Array.from({ length: size * size }, r);
    const value = (x, y) => values[(x % size) + (y % size) * size];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = (x * size) / n,
          b = (y * size) / n,
          i = Math.floor(a),
          j = Math.floor(b);
        let u = a - i,
          v = b - j;
        u = u * u * (3 - 2 * u);
        v = v * v * (3 - 2 * v);
        bytes[4 * (x + n * y) + channel] =
          255 *
          ((1 - v) * ((1 - u) * value(i, j) + u * value(i + 1, j)) +
            v * ((1 - u) * value(i, j + 1) + u * value(i + 1, j + 1)));
      }
  }
  const map = new T.DataTexture(bytes, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
export const noise = noiseMap();
function contacts(w) {
  const canvas = document.createElement("canvas"),
    scale = 14;
  canvas.width = canvas.height = w.n * 2 * scale;
  const c = canvas.getContext("2d");
  c.fillStyle = "white";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#242424";
  c.shadowBlur = 10;
  c.shadowColor = "black";
  c.scale(scale, scale);
  c.translate(1, 1);
  for (let i = 0; i < w.grid.length; i++)
    if (w.grid[i] === 1) {
      const { x, z } = w.point(i);
      c.fillRect(x - 1, z - 1, 2, 2);
    }
  for (let { x, z } of w.props) c.fillRect(x - 0.23, z - 0.34, 0.46, 0.68);
  for (let { x, z } of w.hides) c.fillRect(x - 0.37, z - 0.51, 0.74, 1.02);
  if (w.bench) {
    const a = w.point(w.start);
    c.fillRect(a.x + 0.45, a.z - 3.4, 0.56, 2.8);
  }
  // Encode wet concrete and textile patches in the spare channels of the contact map.
  c.shadowBlur = 0;
  c.globalCompositeOperation = "multiply";
  for (let i = 0; i < w.grid.length; i++) {
    if (![4, 6].includes(w.zone[i])) continue;
    const { x, z } = w.point(i);
    c.fillStyle = w.zone[i] === 4 ? "#ff00ff" : "#ffff00";
    c.fillRect(x - 1, z - 1, 2, 2);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.flipY = false;
  return tex;
}
export function surface(w, wall, floor) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.87 });
  const contact = wall ? null : contacts(w);
  if (contact) m.addEventListener("dispose", () => contact.dispose());
  m.customProgramCacheKey = () => (wall ? "plaster" : "slab");
  m.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: noise };
    shader.uniforms.aoPlan = { value: contact };
    shader.uniforms.span = { value: w.n * 2 };
    shader.uniforms.enamel = {
      value: new T.Color(
        [0x54716e, 0x48696b, 0x886146, 0x5b6960, 0x525c68][floor % 5],
      ),
    };
    const varying = "varying vec3 plantPos;\n";
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
   plantPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
   #include <project_vertex>`,
      );
    shader.fragmentShader =
      varying +
      "uniform sampler2D patina,aoPlan; uniform float span; uniform vec3 enamel;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
   vec3 wp=plantPos;
   vec2 q=${wall ? "vec2(wp.x+wp.z,wp.y)" : "wp.xz"};
   // Warp large motifs independently of the rotated layers of fine wear.
   vec2 drift=texture2D(patina,q*.031).rg-.5;
   vec4 broad=texture2D(patina,q*.113+drift*vec2(.123,.057));
   vec4 chipped=texture2D(patina,mat2(.466,.267,-.267,.466)*q+(broad.rg-.5)*.032);
   vec4 dust=texture2D(patina,q*1.217+drift*.081);
   float fleck=dot(chipped,vec4(.29,.23,.27,.21))+.11*dust.a;
   float wet=smoothstep(.56,.79,broad.r*.46+broad.g*.27+chipped.r*.24+fleck*.12);
   float grain=.66+.47*(dust.a-.5)+.48*(fleck-.5)+.29*(broad.b-.5);
   ${
     wall
       ? `
     float y=wp.y;
     float run=texture2D(patina,q*vec2(.63,.049)).g;
     float h=y+(chipped.a-.5)*.01;
     float edge=abs(h-1.25);
     float peel=smoothstep(.71,.79,fleck*.72+broad.g*.29+run*.09+.18*exp(-edge*9.));
     vec3 paint=h<1.25?enamel:vec3(.48,.435,.34);
     if(h>1.265&&h<1.30)paint=vec3(.43,.155,.043);
     if(h<.14)paint=vec3(.065,.061,.054);
     paint=mix(paint,vec3(.24,.205,.163),peel);
     diffuseColor.rgb=paint*grain*(1.-.49*wet)*(.33+.67*smoothstep(.01,.76,y))*(1.-smoothstep(.59,.92,run)*.43);
   `
       : `
     vec3 plan=texture2D(aoPlan,(wp.xz+1.+.19*(chipped.rg-.5))/span).rgb;
     float ao=plan.r;
     float water=smoothstep(.2,.62,plan.r-plan.g)*step(wp.y,.1);
     float fabric=smoothstep(.2,.62,plan.r-plan.b)*step(wp.y,.1);
     wet=max(wet,water);
     diffuseColor.rgb=mix(vec3(.213,.197,.168),vec3(.06,.066,.058),wet)*grain*ao;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.081,.097)*grain*ao,water);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.215,.05,.026)*grain*ao,fabric);
     wet*=1.-fabric;
     diffuseColor.rgb*=1.-.47*step(.795,fleck);
   `
   }
  `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
   #include <roughnessmap_fragment>
   roughnessFactor=clamp(.85+(dust.g-.5)*.22-wet*${wall ? ".24" : ".59"},.21,1.);
  `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
   #include <normal_fragment_maps>
   normal=normalize(normal+vec3(dust.gb-.5,chipped.b-.5)*.205);
  `,
        );
  };
  return m;
}

// Use world coordinates so wear continues across adjacent pieces instead
// of stamping the same texture once on every plank and steel panel.
export function decking(wood) {
  const m = new T.MeshStandardMaterial({
    color: wood ? 0x785337 : 0x465053,
    metalness: wood ? 0.02 : 0.38,
    roughness: wood ? 0.83 : 0.55,
  });
  m.customProgramCacheKey = () => (wood ? "boards" : "steel");
  m.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: noise };
    const vary = "varying vec2 deckPoint;\n";
    shader.vertexShader =
      vary +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
    deckPoint=(modelMatrix*instanceMatrix*vec4(position,1.)).xz;
    #include <project_vertex>`,
      );
    shader.fragmentShader =
      vary +
      "uniform sampler2D patina;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
     vec2 q=deckPoint;
     vec4 coarse=texture2D(patina,mat2(.125,.075,-.075,.125)*q);
     vec4 detail=texture2D(patina,q*1.146+.1*coarse.rg);
     float wear=coarse.g*.4+coarse.r*.32+.28*detail.g;
     ${
       wood
         ? `
     float board=floor(q.x*5.);
     vec2 grainCoord=vec2(q.x*1.28+coarse.r*.16+coarse.g*.042,q.y*.107+board*.473);
     vec4 grain=texture2D(patina,grainCoord);
     float tone=fract(sin(board*17.863)*360.725);
     diffuseColor.rgb*=.20+tone*.31+.31*grain.b+.27*grain.g+.33*wear+.22*detail.a;
     diffuseColor.rgb*=1.-.33*smoothstep(.69,.85,grain.g*.7+detail.r*.3);
     `
         : `
     float oxide=smoothstep(.65,.86,wear*.79+detail.b*.21);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.132,.043,.012),oxide);
     diffuseColor.rgb*=.39+wear*.78+.32*detail.b+.16*detail.a;
     `
     }
   `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+(wear-.5)*.38+.16*(detail.g-.5),.3,1.);
   `,
        );
  };
  return m;
}
