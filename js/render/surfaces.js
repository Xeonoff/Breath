import { floorPlan } from "../world/floor.js";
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
  // Contact shadows follow the repair instead of the two-metre map tiles.
  for (const p of floorPlan(w).patches) {
    c.fillStyle = p.boards ? "#343434" : "#929292";
    c.shadowBlur = 3;
    for (const points of p.boards ? p.boards.map((b) => b.outline) : [p.rim]) {
      c.beginPath();
      for (const [x, z] of points) c.lineTo(x, z);
      c.closePath();
      c.fill();
    }
  }
  // Only cloth needs a floor mask. Flooded areas use the same slab as dry ones.
  c.shadowBlur = 0;
  c.globalCompositeOperation = "multiply";
  c.fillStyle = "#ffff00";
  for (let i = 0; i < w.grid.length; i++) {
    if (w.zone[i] !== 6) continue;
    const { x, z } = w.point(i);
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
     float fabric=smoothstep(.2,.62,plan.r-plan.b)*step(wp.y,.1);
     diffuseColor.rgb=mix(vec3(.213,.197,.168),vec3(.06,.066,.058),wet)*grain*ao;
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
export function decking() {
  const m = new T.MeshStandardMaterial({
    color: 0x465053,
    metalness: 0.38,
    roughness: 0.55,
  });
  m.customProgramCacheKey = () => "steel";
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
     float oxide=smoothstep(.65,.86,wear*.79+detail.b*.21);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.132,.043,.012),oxide);
     diffuseColor.rgb*=.39+wear*.78+.32*detail.b+.16*detail.a;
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

// Batched geometry supplies the face tint and local fibre direction.
export function repairMaterial(type) {
  const steel = type === "steel";
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: steel ? 0.54 : 0.86,
    metalness: steel ? 0.34 : 0,
  });
  m.customProgramCacheKey = () => "repair-" + type;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: noise };
    const varying = "varying vec2 worldXZ,cutUV;\n";
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      worldXZ=position.xz;
      cutUV=uv;
    `,
      );
    const finish = {
      wood: `
        vec2 st=cutUV*vec2(1.47,.087);
        vec2 burl=fract(cutUV*vec2(3.2,.82)+age.r*.13)-.5;
        float knot=length(burl*vec2(1.,1.83));
        float curl=1.-smoothstep(.01,.29,knot);
        st.x+=age.r*.145+age.g*.051+.012*age.b-burl.x*curl*.66;
        vec4 fibre=texture2D(patina,st);
        vec4 splinter=texture2D(patina,st*vec2(1.99,2.77));
        float lines=dot(fibre,vec4(.15,.43,.32,.1));
        float cut=smoothstep(.64,.81,lines+.12*splinter.g);
        float dry=smoothstep(.39,.8,.58*age.r+.42*age.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.145,.122),dry*.74);
        float core=(1.-smoothstep(.03,.095,knot))*(.5+.34*age.g);
        float split=smoothstep(.71,.95,splinter.g*.71+fibre.b*.29);
        diffuseColor.rgb*=max(.15,.16+.71*lines+.62*splinter.b+.22*grain.a-.47*cut-core-.45*split);
        relief+=.0008*(lines+splinter.g-cut);
      `,
      steel: `
        // Rolled alternating lozenges fade with distance rather than aliasing.
        vec2 cell=cutUV/.079;
        vec2 uv=fract(cell)-.5;
        uv.x*=mod(floor(cell.x)+floor(cell.y),2.)*2.-1.;
        vec2 axis=abs(vec2(uv.x+uv.y,uv.x-uv.y));
        float stamp=axis.x*1.14+axis.y*4.85;
        float aa=clamp(.47*fwidth(stamp),.015,.82);
        float rib=(1.-smoothstep(.88-aa,.88+aa,stamp))*(1.-smoothstep(.1,.46,length(fwidth(cell))));
        float rust=smoothstep(.54,.72,.36*age.r+.41*age.g+.23*grain.b);
        // A single corroded lap joint emerges from under the broken edge.
        float seam=abs(cutUV.x)+.004*(grain.b-.5);
        float joint=1.-smoothstep(.002,.009,seam);
        float strip=1.-smoothstep(.049,.053,seam);
        float bolt=length(vec2(cutUV.x-.026,mod(cutUV.y,.38)-.19));
        float head=1.-smoothstep(.01,.014,bolt);
        float pit=1.-smoothstep(.011,.026,bolt);
        rib*=1.-strip;
        rust=max(rust, (.25+.57*grain.g)*(1.-smoothstep(.028,.095,seam)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.152,.054,.018),rust*.91);
        diffuseColor.rgb*=.44+.47*age.b+.29*grain.g+.23*grain.a+.4*rib;
        diffuseColor.rgb*=1.-.84*joint-.23*strip-.56*pit+head;
        roughShift=.27*rust-.16*rib;
        relief+=rib*.0022+strip*.003-.004*joint+.005*head;
      `,
      stone: `
        diffuseColor.rgb*=.27+.54*grain.b+.64*grain.a+.24*age.g;
        relief+=.001*grain.g;
      `,
    }[type];
    shader.fragmentShader =
      varying +
      "uniform sampler2D patina;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
        vec4 age=texture2D(patina,worldXZ*.161);
        vec4 grain=texture2D(patina,worldXZ*.94+(age.rg-.5)*.083);
        float roughShift=.14*(grain.g-.5);
        float relief=.00044*grain.b;
        ${finish}
      `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+roughShift,.28,1.);
      `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
        vec3 rx=cross(dy,normal), ry=cross(normal,dx);
        float det=dot(dx,rx);
        normal=normalize(normal-sign(det)*(dFdx(relief)*rx+dFdy(relief)*ry)/max(abs(det),.0000001));
      `,
        );
  };
  return m;
}
