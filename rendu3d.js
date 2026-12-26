// Matières, ciel, mer, végétation et carrosseries de la vue 3D.
// Tout est calculé ici, sans image à télécharger : une texture de bruit et quelques formules par matière.
(function (root) {
  'use strict';
  root.Rendu3D = function (T) {
    const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const lisse = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

    // Matières reconnues par le shader de la ville
    const MAT = { ENDUIT: 0, BRIQUE: 2, TUILE: 3, HERBE: 4, BITUME: 5, DALLE: 6, BOIS: 7, HAIE: 8, CAMPAGNE: 9, TOLE: 10, BASSIN: 12, LISSE: 13, PERSIENNE: 14 };

    // ----- Texture de bruit répétable : R grandes formes, G détail, B et A pente de R (pour les vagues) -----
    const TN = 256;
    function bruitRepete(cases, graine) { // valeur lissée sur une grille qui se referme sur elle-même
      const g = new Float32Array(cases * cases); for (let i = 0; i < g.length; i++) g[i] = hash(i * 1.37 + graine);
      return (x, y) => {
        const X = x * cases, Y = y * cases, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), i0 = i % cases, i1 = (i + 1) % cases, j0 = (j % cases) * cases, j1 = ((j + 1) % cases) * cases;
        return (g[j0 + i0] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i0] * (1 - a) + g[j1 + i1] * a) * b;
      };
    }
    const bruit = (() => {
      const oct = [4, 8, 16, 32, 64, 128].map((c, i) => bruitRepete(c, i * 91 + 7)), fin = [bruitRepete(64, 501), bruitRepete(128, 777)];
      const h = new Float32Array(TN * TN), d = new Uint8Array(TN * TN * 4);
      for (let y = 0; y < TN; y++) for (let x = 0; x < TN; x++) { let s = 0, a = 0.5; for (const o of oct) { s += o(x / TN, y / TN) * a; a *= 0.5; } h[y * TN + x] = s; }
      let lo = 1, hi = 0; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const H = (x, y) => (h[((y + TN) % TN) * TN + (x + TN) % TN] - lo) / (hi - lo);
      for (let y = 0; y < TN; y++) for (let x = 0; x < TN; x++) {
        const i = (y * TN + x) * 4;
        d[i] = H(x, y) * 255; d[i + 1] = (fin[0](x / TN, y / TN) * 0.5 + fin[1](x / TN, y / TN) * 0.3 + hash(x * 3.1 + y * 517.7) * 0.2) * 255;
        d[i + 2] = 127.5 + Math.max(-127, Math.min(127, (H(x + 1, y) - H(x - 1, y)) * 900)); d[i + 3] = 127.5 + Math.max(-127, Math.min(127, (H(x, y + 1) - H(x, y - 1)) * 900));
      }
      const t = new T.DataTexture(d, TN, TN, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
    })();

    // Réglages communs à toutes les matières ; la vue 3D les met à jour à chaque image
    const u = {
      uBruit: { value: bruit }, uTemps: { value: 0 }, uVent: { value: 0 }, uNeige: { value: 0 }, uMouille: { value: 0 }, uNuit: { value: 0 }, uCouvert: { value: 0.2 }, uJour: { value: 1 }, uNu: { value: 0 }, uAube: { value: 0 }, uDegage: { value: 1 },
      uHaut: { value: new T.Color() }, uBas: { value: new T.Color() }, uSoleil: { value: new T.Vector3(0, 1, 0) }, uLune: { value: new T.Vector3(0, 1, 0) }, uEclat: { value: new T.Color() },
      uSol: { value: null }, uCadre: { value: new T.Vector4(0, 0, 1, 1) },
      uPhotoC: { value: null }, uPhotoN: { value: null }, uPhoto: { value: 0 }
    };
    // Photos de vraies matières (Poly Haven et ambientCG, domaine public), une couche par matière. Chaque photo est ramenée à une
    // moyenne neutre : elle apporte le grain et les défauts, la ville garde ses couleurs. Sans elles, le dessin calculé suffit.
    const couches = (o, n, srgb) => { const t = new T.DataArrayTexture(o, n, n, o.length / n / n / 4); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
    u.uPhotoC.value = couches(new Uint8Array([137, 137, 137, 255]), 1, true); u.uPhotoN.value = couches(new Uint8Array([128, 128, 255, 255]), 1, false);
    async function photos() {
      const lire = async f => {
        const r = await fetch('matieres/' + f); if (!r.ok) throw new Error(f); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
        const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return [new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer), c.width];
      };
      try { const [c, n] = await Promise.all([lire('couleurs.webp'), lire('reliefs.webp')]); u.uPhotoC.value = couches(c[0], c[1], true); u.uPhotoN.value = couches(n[0], n[1], false); u.uPhoto.value = 1; } catch {}
    }
    const CIEL = 'vec3 cielVers(vec3 r){vec3 c=mix(uBas,uHaut,pow(clamp(r.y,0.,1.),.5));return mix(c,uBas*vec3(.42,.44,.4),smoothstep(.02,-.25,r.y));}\n';

    // Rendu des couleurs : hautes lumières douces, ombres profondes sans être bouchées
    T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = max(vec3(0.), color * toneMappingExposure); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(l), c, .84));
      return saturate((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14)); }`);

    // ----- Shader des solides -----
    // o.balance : le vent agite ; o.vernis : reflets du ciel ; o.feuille : lumière au travers des feuilles ; o.ville : matières par sommet
    function matiere(mat, o = {}) {
      const v = !!o.ville;
      mat.onBeforeCompile = s => {
        Object.assign(s.uniforms, u);
        s.vertexShader = `attribute float mat;varying float vMat;varying vec3 vMonde,vNorm;uniform float uVent,uTemps;\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          mat4 base4 = modelMatrix;
          #ifdef USE_INSTANCING
            base4 = base4 * instanceMatrix;
            ${o.balance ? 'float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .17; transformed.xz += vec2(sin(uTemps * 1.9 + ph + position.y * .6), sin(uTemps * 1.5 + ph + position.x)) * (.012 + uVent * .1) * max(0., transformed.y + 1.9);' : ''}
          #endif
          vMonde = (base4 * vec4(transformed, 1.)).xyz; vNorm = normalize(mat3(base4) * normal); ${v ? 'vMat = mat;' : 'vMat = 0.;'}`);
        // Les pièces déjà teintées (vitres, pneus, yeux, semelles) gardent leur couleur ; le blanc prend celle de l'objet
        if (o.absolu) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (min(color.r, min(color.g, color.b)) > .99) vColor = instanceColor;\n#endif');
        let f = s.fragmentShader;
        if (o.feuille) f = f.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
        f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + (v ? VILLE : o.ecorce ? ECORCE : '') + (o.feuille ? 'if (length(vViewPosition) < uDegage * (.8 + .4 * hache(gl_FragCoord.xy))) discard;' : '') + (o.caduc ? 'if (uNu > .01 && texture2D(uBruit, vMonde.xz * .53 + vMonde.y * vec2(.37, .61)).g < uNu * .72 + .02) discard;' : '') + `
          float hautN = normalize(vNorm).y, clair = dot(diffuseColor.rgb, vec3(.33));
          float blanc = uNeige * smoothstep(.3, .72, hautN + (texture2D(uBruit, vMonde.xz * .09).r - .5) * .5) * (.45 + .55 * smoothstep(.02, .1, clair));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .88, .94), blanc);
          diffuseColor.rgb *= 1. - .34 * uMouille * step(.5, float(${v}));
          { float nu = texture2D(uBruit, vMonde.xz * .0011 + uTemps * vec2(.0016, .0005)).r; // ombre des nuages
            diffuseColor.rgb *= 1. - .34 * uJour * smoothstep(.62 - uCouvert * .3, .8 - uCouvert * .3, nu) * (1. - uCouvert * .7); }`);
        f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { vec3 pl = vMonde + normalize(vNorm) * .7; vec2 q = (pl.xz - uCadre.xy) * uCadre.zw; // lueur des réverbères
            float lum = texture2D(uSol, q).g * step(0., min(q.x, q.y)) * step(max(q.x, q.y), 1.);
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .32) * lum * lum * uNuit * 1.9 * exp(-max(0., vMonde.y - 1.5) * .42); }
          ${o.feuille ? 'totalEmissiveRadiance += diffuseColor.rgb * uEclat * .5 * pow(max(0., dot(normalize(vMonde - cameraPosition), uSoleil)), 3.);' : ''}`);
        if (v || o.vernis) f = f.replace('#include <opaque_fragment>', `{ vec3 vu = normalize(vMonde - cameraPosition), nm = normalize(vNorm);
            float fr = pow(1. - max(0., -dot(vu, nm)), 4.);
            ${o.vernis ? `vec3 re = reflect(vu, nm); outgoingLight = mix(outgoingLight, cielVers(re), ${o.vernis} * (.1 + .75 * fr)); outgoingLight += uEclat * pow(max(0., dot(re, uSoleil)), 90.) * 1.6;`
    : `float plat = smoothstep(.9, 1., nm.y) * uMouille * (1. - uNeige) * step(vMonde.y, .5); vec3 nr = normalize(nm + vec3(bf.g - .5, 0., bg.g - .5) * .12);
              outgoingLight = mix(outgoingLight, cielVers(reflect(vu, nr)), plat * (.12 + .6 * fr) * smoothstep(.2, .75, bg.r + .15));
              if (id == 12.) outgoingLight = mix(outgoingLight, cielVers(reflect(vu, normalize(nm + vec3(bg.g - .5, 0., bf.g - .5) * .2))), .12 + .7 * fr);`} }
          #include <opaque_fragment>`);
        // Brume dorée du côté du soleil
        f = f.replace('#include <fog_fragment>', `float bru = smoothstep(fogNear, fogFar, vFogDepth); { float so = max(0., dot(normalize(vMonde - cameraPosition), uSoleil)); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uEclat * (pow(so, 5.) * .1 + pow(so, 24.) * .16), bru); }`);
        if (v || o.ecorce) f = f.replace('#include <normal_fragment_maps>', 'if (relief.z > 0.) normal = normalize(mat3(viewMatrix) * (N0 + (axeU * relief.x + axeV * relief.y) * (1. - smoothstep(25., 90., loin))));');
        s.fragmentShader = 'precision highp sampler2DArray;uniform sampler2DArray uPhotoC,uPhotoN;uniform float uPhoto;varying float vMat;varying vec3 vMonde,vNorm;uniform float uTemps,uNeige,uMouille,uNuit,uCouvert,uJour,uNu,uDegage;uniform sampler2D uBruit,uSol;uniform vec4 uCadre;uniform vec3 uHaut,uBas,uSoleil,uEclat;\n' + CIEL + HACHE + f;
      };
      mat.customProgramCacheKey = () => 'm' + [o.balance, o.vernis, o.feuille, o.ville, o.caduc, o.absolu, o.ecorce].join(); return mat;
    }
    const ECORCE = `vec3 N0 = normalize(vNorm), Pm = vMonde, relief = vec3(0.); float loin = length(vViewPosition); bool parX = abs(N0.x) > abs(N0.z);
      vec2 uv = vec2(parX ? Pm.z : Pm.x, Pm.y); vec3 axeU = parX ? vec3(0., 0., 1.) : vec3(1., 0., 0.), axeV = vec3(0., 1., 0.);
      { vec3 q = vec3(uv.x, -uv.y, 7.); q.xy /= 1.1; diffuseColor.rgb *= mix(vec3(1.), texture(uPhotoC, q).rgb * 4., uPhoto); relief = vec3((texture(uPhotoN, q).xy * 2. - 1.) * 1.5 * uPhoto, 1.); }`;
    const HACHE = 'float hache(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}\n';
    // Matières de la ville. uv suit la surface en mètres ; « net » efface le détail quand il devient plus petit qu'un pixel.
    const PHOTO = `
      vec3 relief = vec3(0.), axeU = vec3(1., 0., 0.), axeV = vec3(0., 1., 0.);
      // Deux tirages décalés, mélangés par grandes taches, pour que la répétition ne se voie pas
      #define PHOTO(c, m, force, bosse) { vec2 q1 = vec2(uv.x, -uv.y) / m, q2 = q1 * .83 + vec2(.37, .61); float me = smoothstep(.35, .65, bg.g * .3 + bg.r * .7); \
        vec3 d = mix(texture(uPhotoC, vec3(q1, c)).rgb, texture(uPhotoC, vec3(q2, c)).rgb, me) * 4.; c0 *= mix(vec3(1.), d, uPhoto * force); \
        vec2 r2 = mix(texture(uPhotoN, vec3(q1, c)).xy, texture(uPhotoN, vec3(q2, c)).xy, me) * 2. - 1.; relief = vec3(r2 * bosse * uPhoto, 1.); }
      #define PHOTO1(c, m, force, bosse) { vec3 q1 = vec3(vec2(uv.x, -uv.y) / m, c); c0 *= mix(vec3(1.), texture(uPhotoC, q1).rgb * 4., uPhoto * force); relief = vec3((texture(uPhotoN, q1).xy * 2. - 1.) * bosse * uPhoto, 1.); }
      `;
    const VILLE = PHOTO + `
      vec3 N0 = normalize(vNorm), Pm = vMonde; float id = floor(vMat + .5), loin = length(vViewPosition);
      vec2 tg = normalize(vec2(N0.z, -N0.x) + vec2(1e-4, 0.));
      vec2 uv = abs(N0.y) > .93 || id == 9. ? Pm.xz : vec2(dot(Pm.xz, tg), Pm.y / sqrt(max(.05, 1. - N0.y * N0.y)));
      float px = max(length(dFdx(uv)), length(dFdy(uv)));
      vec4 bg = texture2D(uBruit, uv * .035 + .13), bf = texture2D(uBruit, uv * .31), bt = texture2D(uBruit, Pm.xz * .0045 + .4);
      vec3 c0 = diffuseColor.rgb; bool sol0 = abs(N0.y) > .93 || id == 9.; axeU = sol0 ? vec3(1., 0., 0.) : vec3(tg.x, 0., tg.y); axeV = sol0 ? vec3(0., 0., 1.) : normalize(cross(N0, axeU)); if (axeV.y < 0.) axeV = -axeV;
      if (id == 0.) { // enduit : nuances, coulures, pied de mur plus sombre
        c0 *= .9 + .2 * bg.r + .08 * (bf.g - .5);
        if (abs(N0.y) < .3) c0 *= 1. - .09 * smoothstep(.4, .85, texture2D(uBruit, uv * vec2(.16, .012)).r);
        PHOTO(0., 3.6, .75, 1.)
        if (abs(N0.y) < .3) { c0 = mix(c0, c0 * vec3(.62, .6, .55), smoothstep(1.5, .0, Pm.y + bf.r * 1.6 - .6) * .55); // éclaboussures au pied
          if (Pm.y < .62 && Pm.y > .19 && dot(diffuseColor.rgb, vec3(.33)) > .09) { c0 = mix(c0, vec3(.4, .375, .34), .55); PHOTO1(8., 1.9, 1., 1.3) } }
      } else if (id == 2.) { // briques
        vec2 b = vec2(uv.x / .44, uv.y / .15); b.x += .5 * mod(floor(b.y), 2.); vec2 fb = fract(b); float net = (1. - smoothstep(.05, .14, px)) * (1. - uPhoto);
        float joint = 1. - smoothstep(.0, .05, min(fb.x, 1. - fb.x)) * smoothstep(.0, .13, min(fb.y, 1. - fb.y));
        c0 *= .88 + .24 * bg.r; vec3 br = c0 * (.78 + .42 * hache(floor(b))); br = mix(br, vec3(.52, .47, .41), joint * .6); c0 = mix(c0, br, net); c0 *= mix(1., 1.3, uPhoto); PHOTO1(1., 1.05, .72, 1.3)
      } else if (id == 3.) { // tuiles : rangs qui se recouvrent, mousse par endroits
        vec2 b = vec2(uv.x / .34, uv.y / .38); b.x += .5 * mod(floor(b.y), 2.); vec2 fb = fract(b); float net = (1. - smoothstep(.08, .24, px)) * (1. - uPhoto);
        float onde = .72 + .34 * sin(fb.x * 3.1416), rang = mix(1.08, .62, smoothstep(.72, 1., fb.y));
        c0 *= .8 + .42 * bg.r; c0 *= mix(1., onde * rang * (.82 + .36 * hache(floor(b))), net); c0 = mix(c0, c0 * vec3(.75, .86, .62), smoothstep(.6, .85, bf.r) * .5); PHOTO(2., 3.6, .95, 1.4)
      } else if (id == 4.) { // herbe
        float g1 = texture2D(uBruit, Pm.xz * .9).g; c0 *= mix(vec3(.72, .84, .66), vec3(1.2, 1.1, .92), bg.r) * (.82 + .36 * bt.r); c0 *= mix(1., .62 + .76 * g1, 1. - smoothstep(20., 90., loin)); c0 *= .88 + .24 * bf.g; c0 = mix(c0, c0 * vec3(1.25, 1.12, .72), smoothstep(.55, .8, bf.r * .5 + bt.g * .5) * .5); PHOTO(3., 1.7, .9, 1.2)
      } else if (id == 5.) { // bitume : grain, rapiéçages, traces de roues
        float g1 = texture2D(uBruit, Pm.xz * 1.7).g; c0 *= .82 + .34 * bg.r; c0 *= mix(1., .78 + .44 * g1, 1. - smoothstep(12., 60., loin)); c0 *= 1. - .16 * smoothstep(.45, .75, bt.r); PHOTO(4., 5.6, .55, .8)
      } else if (id == 6.) { // dalles
        vec2 b = Pm.xz / 1.15, fb = fract(b); float net = 1. - smoothstep(.05, .3, px), j = 1. - smoothstep(0., .025 + px, min(min(fb.x, 1. - fb.x), min(fb.y, 1. - fb.y)));
        c0 *= .86 + .2 * bg.r + .12 * (bf.g - .5); c0 *= mix(1., (.93 + .14 * hache(floor(b))) * (1. - .32 * j), net); PHOTO(5., 2.7, 1., .8)
      } else if (id == 7.) { // planches
        float b = uv.y / .16, net = 1. - smoothstep(.04, .1, px); c0 *= .85 + .3 * bg.r; c0 *= mix(1., (.85 + .3 * hache(vec2(floor(b), 3.))) * (1. - .4 * step(.9, fract(b))), net * (1. - uPhoto)); PHOTO1(6., 1.5, .9, 1.)
      } else if (id == 8.) { // haies et massifs
        float g1 = texture2D(uBruit, uv * 1.1).g, g2 = texture2D(uBruit, uv * .45 + .3).r; c0 *= mix(.95, .35 + 1.3 * smoothstep(.2, .8, g1 * .6 + g2 * .5), 1. - smoothstep(30., 120., loin)); c0 *= .8 + .4 * bg.r;
      } else if (id == 9.) { // campagne : parcelles, chemins creux, bois sur les hauteurs
        vec2 w = Pm.xz + (texture2D(uBruit, Pm.xz * .0011).rg - .5) * vec2(150., 60.); w = mat2(.94, .34, -.34, .94) * w; vec2 b = vec2(w.x / 118., w.y / 82.); b.x += hache(vec2(floor(b.y), 5.)) * .8; vec2 k = floor(b), fb = fract(b); float h1 = hache(k + 9.), h2 = hache(k + 31.);
        vec3 ch = h1 < .4 ? vec3(.15, .2, .075) : h1 < .62 ? vec3(.21, .24, .1) : h1 < .8 ? vec3(.4, .33, .17) : h1 < .92 ? vec3(.17, .22, .07) : vec3(.23, .17, .115);
        float sil = sin((h2 < .5 ? w.x : w.y) * 1.7) * .5 + .5; float pres = 1. - smoothstep(150., 420., loin); ch *= mix(1., .86 + .28 * bg.r, pres); ch *= mix(1., .86 + .28 * sil, step(.62, h1) * step(Pm.y, 30.) * (1. - smoothstep(.15, .7, px)) * (1. - smoothstep(180., 420., loin)));
        float bord = min(min(fb.x, 1. - fb.x) * 118., min(fb.y, 1. - fb.y) * 82.); ch = mix(vec3(.075, .13, .045) * (.7 + .7 * bf.r), ch, smoothstep(1.4, 3.6 + bg.r * 3., bord));
        float bois = smoothstep(.5, .6, bt.r + (Pm.y - 14.) * .006 + (bg.r - .5) * .22) * smoothstep(1., 16., Pm.y); vec3 fo = mix(vec3(.045, .1, .035), vec3(.12, .2, .07), texture2D(uBruit, w.yx * .019).r * .7 + mix(.2, texture2D(uBruit, w * .13).r * .4, pres));
        c0 = mix(ch, fo, bois) * diffuseColor.rgb * 1.55; c0 *= mix(1., .88 + .24 * bf.g, pres);
      } else if (id == 10.) { // tôle ondulée
        float net = 1. - smoothstep(.06, .18, px); c0 *= .88 + .2 * bg.r; c0 *= mix(1., .8 + .32 * (sin(uv.x * 15.) * .5 + .5), net * step(abs(N0.y), .93)); c0 = mix(c0, vec3(.3, .16, .09), smoothstep(.72, .9, bf.r) * .35);
      } else if (id == 12.) { float ca = texture2D(uBruit, Pm.xz * .16 + uTemps * .02).r + texture2D(uBruit, Pm.xz * .13 - uTemps * .017).r; c0 *= .8 + .5 * smoothstep(.9, 1.25, ca); }
      else if (id == 14.) { // persiennes : lames inclinées dans un cadre
        float la = fract(uv.y / .085), net = 1. - smoothstep(.02, .06, px); c0 *= .9 + .16 * bg.r; c0 *= mix(.86, .55 + .55 * la, net); }
      if (id != 9.) { // lumière du ciel masquée au pied des murs et au ras des bâtiments
        vec2 q = (Pm.xz - uCadre.xy) * uCadre.zw; float om = texture2D(uSol, q).r;
        if (abs(N0.y) < .3) c0 *= mix(.6, 1., smoothstep(-.3, 2.6, Pm.y)); else if (N0.y > .9 && Pm.y < .7) c0 *= om;
      }
      diffuseColor.rgb = c0;`;

    // Occlusion au sol et lueur des réverbères, calculées une fois pour toute la ville
    function sol(x0, z0, larg, prof, solides, arbres, lampes) {
      const W = 1024, H = Math.round(1024 * prof / larg), e = W / larg; let a = new Float32Array(W * H), b = new Float32Array(W * H); const g = new Float32Array(W * H);
      for (const s of solides) for (let j = Math.max(0, Math.floor((s.z0 - z0) * e)); j < Math.min(H, (s.z1 - z0) * e); j++) for (let i = Math.max(0, Math.floor((s.x0 - x0) * e)); i < Math.min(W, (s.x1 - x0) * e); i++) a[j * W + i] = Math.min(1, s.y1 / 5);
      const disque = (cx, cz, r, f) => { for (let j = Math.max(0, Math.floor((cz - r - z0) * e)); j < Math.min(H, (cz + r - z0) * e); j++) for (let i = Math.max(0, Math.floor((cx - r - x0) * e)); i < Math.min(W, (cx + r - x0) * e); i++) f(j * W + i, Math.hypot(i / e + x0 - cx, j / e + z0 - cz) / r); };
      for (const t of arbres) disque(t.x, t.z, 2.2 * t.t, (k, d) => { if (d < 1) a[k] = Math.max(a[k], 0.55 * (1 - d * d)); });
      for (const [x, z] of lampes) disque(x, z, 15, (k, d) => { if (d < 1) g[k] += Math.exp(-d * d * 6) * (1 - d); });
      const flou = (r, dx, dy, n, m) => { for (let l = 0; l < m; l++) { const o = l * dy, at = i => o + Math.min(n - 1, Math.max(0, i)) * dx; let s = 0; for (let i = -r; i <= r; i++) s += a[at(i)]; for (let i = 0; i < n; i++) { b[o + i * dx] = s / (2 * r + 1); s += a[at(i + r + 1)] - a[at(i - r)]; } } [a, b] = [b, a]; };
      for (let n = 0; n < 2; n++) { flou(3, 1, W, W, H); flou(3, W, 1, H, W); }
      const d = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { d[i * 4] = 255 * (1 - 0.62 * Math.min(1, a[i] * 1.25)); d[i * 4 + 1] = 255 * Math.min(1, g[i]); d[i * 4 + 3] = 255; }
      const t = new T.DataTexture(d, W, H, T.RGBAFormat); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
      u.uSol.value = t; u.uCadre.value.set(x0, z0, 1 / larg, 1 / prof);
    }

    // ----- Brins d'herbe autour du regard -----
    // Une seule parcelle, repliée sur elle-même : chaque touffe garde sa place dans la ville quand on avance.
    function pelouse(rects, x0, z0, larg, prof, mobile) {
      const pm = mobile ? 2 : 3, W = Math.round(larg * pm), H = Math.round(prof * pm), d = new Uint8Array(W * H * 4), c = new T.Color();
      for (const r of rects.slice().sort((a, b) => a.y - b.y)) {
        const e = r.herbe ? 1 : 0, i0 = Math.max(0, Math.ceil((r.x0 - x0) * pm) + e), i1 = Math.min(W, Math.floor((r.x1 - x0) * pm) + 1 - e * 2), j0 = Math.max(0, Math.ceil((r.z0 - z0) * pm) + e), j1 = Math.min(H, Math.floor((r.z1 - z0) * pm) + 1 - e * 2);
        c.copy(r.c).convertLinearToSRGB(); const v = [c.r * 255, c.g * 255, c.b * 255, r.herbe ? 100 + Math.min(150, r.y * 200) : 0];
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) d.set(v, (j * W + i) * 4);
      }
      const t = new T.DataTexture(d, W, H, T.RGBAFormat); t.colorSpace = T.NoColorSpace; t.magFilter = t.minFilter = T.NearestFilter; t.needsUpdate = true;
      const COTE = mobile ? 15 : 24, n = mobile ? 2600 : 9000, brins = mobile ? 9 : 12, p = [], b = [];
      for (let i = 0; i < brins; i++) {
        const a = hash(i * 7.3) * 6.28, r = 0.17 * Math.sqrt(hash(i * 3.1 + 2)), x = Math.cos(a * 3) * r, z = Math.sin(a * 3) * r, l = 0.007 + 0.005 * hash(i + 9), h = 0.055 + 0.06 * hash(i * 5.7), pe = 0.035 * (hash(i * 9.1) - 0.3), ca = Math.cos(a), sa = Math.sin(a);
        p.push(x - ca * l, 0, z - sa * l, x + ca * l, 0, z + sa * l, x + sa * pe * 1.6, h, z - ca * pe * 1.6); b.push(0, 0, 1);
      }
      const g = new T.InstancedBufferGeometry(); g.instanceCount = n; g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('pointe', new T.Float32BufferAttribute(b, 1));
      const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { o[i * 3] = hash(i * 1.37 + 0.5) * COTE; o[i * 3 + 1] = hash(i * 2.91 + 7.7) * COTE; o[i * 3 + 2] = hash(i * 4.3); } g.setAttribute('place', new T.InstancedBufferAttribute(o, 3));
      const uni = { uPre: { value: t }, uPreC: { value: new T.Vector4(x0, z0, 1 / larg, 1 / prof) }, uVise: { value: new T.Vector3() }, uCote: { value: COTE } };
      const m = matiere(new T.MeshLambertMaterial({ side: T.DoubleSide }), {}), base = m.onBeforeCompile;
      m.onBeforeCompile = s => {
        base(s); Object.assign(s.uniforms, uni);
        s.vertexShader = 'attribute float pointe;attribute vec3 place;uniform sampler2D uPre,uBruit;uniform vec4 uPreC;uniform vec3 uVise;uniform float uCote,uNeige;varying vec3 vBrin;\n' + s.vertexShader.replace('#include <begin_vertex>', `
          vec2 ou = place.xy + uCote * floor((uVise.xz - place.xy) / uCote + .5); vec4 pre = texture2D(uPre, (ou - uPreC.xy) * uPreC.zw); vec4 bh = texture2D(uBruit, ou * .035 + .13);
          float gr = step(.3, pre.a) * (1. - smoothstep(.34, .49, distance(ou, uVise.xz) / uCote)) * (1. - uNeige) * (.6 + .5 * place.z + .5 * bh.g); float an = place.z * 40.; vec3 tr = position; tr.xz = mat2(cos(an), sin(an), -sin(an), cos(an)) * tr.xz;
          tr.xz += pointe * vec2(sin(uTemps * 2.1 + ou.x * .7), sin(uTemps * 1.7 + ou.y * .6)) * (.004 + uVent * .02);
          vec3 transformed = gr < .02 ? vec3(0., -50., 0.) : vec3(ou.x, (pre.a * 255. - 100.) / 200., ou.y) + tr * vec3(1., gr, 1.);
          vBrin = pow(pre.rgb, vec3(2.2)) * mix(vec3(.72, .84, .66), vec3(1.2, 1.1, .92), bh.r) * mix(.62, 1.5, pointe) * (.8 + .45 * place.z) * mix(vec3(1.), vec3(1.25, 1.1, .7), step(.86, fract(place.z * 7.)));`)
          .replace('attribute float mat;', '').replace('vMat = 0.;', 'vMat = 0.;').replace('uniform float uVent,uTemps;', 'uniform float uVent,uTemps;');
        s.fragmentShader = 'varying vec3 vBrin;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = vBrin;').replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
      };
      m.customProgramCacheKey = () => 'brins'; const x = new T.Mesh(g, m); x.frustumCulled = false; x.receiveShadow = true;
      x.viser = (px, pz) => uni.uVise.value.set(px, 0, pz); x.portee = COTE; return x;
    }

    // ----- Ciel : dégradé, soleil, lune et nuages éclairés -----
    const ciel = new T.Mesh(new T.SphereGeometry(1500, 32, 18), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: u,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 uHaut,uBas,uSoleil,uLune,uEclat;uniform float uTemps,uCouvert,uNuit,uAube;uniform sampler2D uBruit;varying vec3 d;
        float nuage(vec2 p){return texture2D(uBruit,p).r*.62+texture2D(uBruit,p*2.7+.31).r*.26+texture2D(uBruit,p*7.9+.7).r*.12;}
        void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.),s=max(dot(n,uSoleil),0.);
          vec3 c=mix(uBas,uHaut,pow(h,.5));
          c+=uEclat*(smoothstep(.99955,.9998,s)*2.4+pow(s,260.)*.5+pow(s,24.)*.2+pow(s,5.)*.09*(1.-h));
          c=mix(c,uEclat*vec3(1.05,.95,.75)+vec3(.04,.0,.02),uAube*pow(s,2.5)*.75*exp(-h*3.2)); // embrasement autour du soleil bas
          float l=dot(n,uLune);c+=vec3(.86,.9,1.)*uNuit*(1.-uCouvert)*(smoothstep(.99945,.99962,l)*(.62+.4*texture2D(uBruit,n.xy*5.).r)+pow(max(l,0.),420.)*.16);
          if(n.y>.004){vec2 p=n.xz/(n.y+.14)*.085+uTemps*vec2(.00055,.00016);
            float dn=nuage(p),se=.7-uCouvert*.45,dens=smoothstep(se,se+.24,dn);
            float vers=nuage(p+(uSoleil.xz-n.xz*.3)*.012),ombre=clamp((dn-vers)*4.2+.62-dens*.22,0.,1.);
            vec3 som=mix(uBas*.72,uHaut*.55+uBas*.3,.4),cl=mix(uBas*1.02+vec3(.05),vec3(1.)*max(max(uBas.r,uBas.g),uBas.b)*1.12,.65)+uEclat*.3*(1.-uCouvert);
            vec3 cn=mix(som,cl,ombre)+uEclat*(pow(s,10.)*.45+uAube*pow(s,1.5)*.4*ombre)*(1.-dens*.6);
            c=mix(c,cn,dens*smoothstep(.004,.13,n.y)*mix(.94,.75,uNuit));}
          c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
          gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}`
    }));
    ciel.frustumCulled = false; ciel.renderOrder = -2;

    // ----- Mer -----
    const matMer = new T.ShaderMaterial({
      fog: true, toneMapped: false, uniforms: Object.assign(T.UniformsUtils.clone(T.UniformsLib.fog), u, { uCote: { value: 0 }, uFond: { value: new T.Color(0x0e4a5c) } }),
      vertexShader: '#include <fog_pars_vertex>\nvarying vec3 vM;void main(){vec4 w=modelMatrix*vec4(position,1.);vM=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `#include <common>
        #include <fog_pars_fragment>
        uniform sampler2D uBruit;uniform float uTemps,uVent,uJour,uCote,uCouvert;uniform vec3 uHaut,uBas,uSoleil,uEclat,uFond;varying vec3 vM;\n` + CIEL + `
        void main(){vec3 v=vM-cameraPosition;float l=length(v);v/=l;vec2 p=vM.xz;
          vec2 a=texture2D(uBruit,p*.011+uTemps*vec2(.006,.003)).ba-.5,b=texture2D(uBruit,p*.037+uTemps*vec2(-.009,.012)).ba-.5,c=texture2D(uBruit,p*.13+uTemps*vec2(.021,-.017)).ba-.5;
          vec2 g=(a*.5+b*.45+c*.4*(1.-smoothstep(40.,260.,l)))*(.32+uVent*.4)*(1.-.6*smoothstep(100.,900.,l));
          vec3 n=normalize(vec3(g.x,1.,g.y)),r=reflect(v,n);r.y=abs(r.y);
          float f=.02+.98*pow(1.-max(0.,-dot(v,n)),5.);f=min(f,.82);
          float cr=texture2D(uBruit,p*.02+uTemps*.004).r;vec3 eau=mix(uFond,uFond*vec3(1.5,1.65,1.45),smoothstep(.35,.8,cr))*(.12+uJour*.95)*(1.-uCouvert*.3);
          eau+=vec3(.05,.13,.12)*uJour*(1.-smoothstep(0.,60.,vM.x-uCote));
          vec3 o=mix(eau,cielVers(r),f);
          o+=uEclat*(pow(max(0.,dot(r,uSoleil)),240.)*2.6+pow(max(0.,dot(r,uSoleil)),24.)*.14);
          float ec=texture2D(uBruit,p*.06+uTemps*vec2(.012,.004)).r*texture2D(uBruit,p*.21-uTemps*.01).g;
          float ecume=smoothstep(.2,.5,ec+.42*exp(-(vM.x-uCote)*.42))*exp(-max(0.,vM.x-uCote-1.)*.3)+smoothstep(.5-uVent*.12,.62,ec)*uVent*.7;
          o=mix(o,vec3(.85,.9,.92)*(.12+.88*uJour),clamp(ecume,0.,.85));
          gl_FragColor=vec4(o,1.);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`
    });

    // ----- Fenêtres : cadre, reflet du ciel, rideaux et pièce éclairée. La couleur d'instance porte (allumée, hasard, genre) -----
    const matVitre = (() => {
      const m = new T.MeshLambertMaterial();
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, u);
        s.vertexShader = 'varying vec3 vMonde,vNorm,vInfo;varying vec2 vUv2,vTaille;\n' + s.vertexShader.replace('#include <color_vertex>', '').replace('#include <begin_vertex>', `#include <begin_vertex>
          mat4 b4 = modelMatrix * instanceMatrix; vMonde = (b4 * vec4(position, 1.)).xyz; vNorm = normalize(mat3(b4) * normal); vUv2 = position.xy; vTaille = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vInfo = instanceColor;`);
        s.fragmentShader = 'varying vec3 vMonde,vNorm,vInfo;varying vec2 vUv2,vTaille;uniform vec3 uHaut,uBas,uSoleil,uEclat;uniform float uNuit,uJour;\n' + CIEL + s.fragmentShader.replace('#include <color_pars_fragment>', '').replace('#include <color_fragment>', `
          vec2 m = vUv2 * vTaille, bord = vTaille * .5 - abs(m); float pix = max(fwidth(m.x), fwidth(m.y)); bool grand = vInfo.b > .5;
          float cadre = 1. - smoothstep(.075, .075 + pix, min(bord.x, bord.y));
          float croi = grand ? smoothstep(.04 + pix, .04, abs(abs(m.x) - vTaille.x * .166)) : smoothstep(.035 + pix, .035, abs(m.x)) + smoothstep(.022 + pix, .022, abs(m.y - vTaille.y * .16)) * .9;
          cadre = clamp(max(cadre, croi * (vTaille.x > .9 ? 1. : 0.)), 0., 1.) ;
          diffuseColor.rgb = mix(vec3(.03, .04, .05), grand ? vec3(.2, .23, .25) : vec3(.78, .76, .71), cadre);`)
          .replace('#include <emissivemap_fragment>', `
          { vec3 vu = normalize(vMonde - cameraPosition), nn = normalize(vNorm + vec3(vInfo.g - .5, (fract(vInfo.g * 7.3) - .5) * .8, fract(vInfo.g * 3.7) - .5) * .05), re = reflect(vu, nn);
            float fr = .14 + .8 * pow(1. - max(0., -dot(vu, nn)), 3.);
            float rid = grand ? step(.72, vInfo.g) * step(m.y, vTaille.y * (.5 - vInfo.g * .3)) * .0 : step(.35, vInfo.g) * smoothstep(.2 + .16 * vInfo.g, .24 + .16 * vInfo.g, abs(vUv2.x)) * (.8 + .2 * sin(m.x * 50.));
            vec3 dedans = mix(vec3(.035, .045, .055), vec3(.42, .4, .36), rid) * (.1 + .75 * uJour);
            vec3 lampe = mix(vec3(1., .62, .28), grand ? vec3(1., .9, .72) : vec3(1., .74, .42), fract(vInfo.g * 5.1)) * (.55 + .55 * smoothstep(.55, -.1, length(vUv2 - vec2(0., .22)))) * mix(1., .72, rid);
            vec3 verre = dedans * smoothstep(.0, .28, bord.y + step(m.y, 0.) * .3) ; verre = mix(verre, cielVers(re) * .82, fr * (1. - vInfo.r * uNuit * .7));
            verre += lampe * vInfo.r * (.22 + 1.15 * uNuit); verre += uEclat * pow(max(0., dot(re, uSoleil)), 220.) * 2.5;
            totalEmissiveRadiance += verre * (1. - cadre); }`);
      };
      m.customProgramCacheKey = () => 'vitre'; return m;
    })();

    // ----- Outils de géométrie -----
    function fusion(liste) { // [géométrie, couleur] réunies en une seule, avec couleurs par sommet
      const P = [], N = [], K = [], U = [], c = new T.Color();
      for (let [g, coul] of liste) {
        if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, k = g.attributes.color; c.set(coul ?? 0xffffff);
        for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); if (k) K.push(k.getX(i), k.getY(i), k.getZ(i)); else K.push(c.r, c.g, c.b); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); return g;
    }
    const cube = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);

    // ----- Feuillages : bouquets de feuilles posés autour de quelques masses -----
    const texFeuilles = pin => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
      for (let i = 0; i < (pin ? 420 : 300); i++) {
        const a = hash(i * 3 + 1) * 6.283, r = Math.pow(hash(i * 5 + 2), 0.62) * 112, l = Math.round(118 + hash(i * 7 + 3) * 137 * (0.45 + 0.55 * i / 300)); x.save(); x.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); x.rotate(pin ? a + (hash(i) - 0.5) * 0.9 : hash(i * 11) * 6.283);
        x.fillStyle = 'rgb(' + Math.min(255, l + 6) + ',' + Math.min(255, l + 10) + ',' + Math.round(l * 0.86) + ')'; x.beginPath(); x.ellipse(0, 0, pin ? 17 : 8 + hash(i * 13) * 7, pin ? 1.9 : 4 + hash(i * 17) * 3.4, 0, 0, 6.3); x.fill(); x.restore();
      }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 2; return t;
    };
    const feuille = (pin, caduc) => matiere(new T.MeshLambertMaterial({ map: texFeuilles(pin), alphaTest: 0.38, side: T.DoubleSide, vertexColors: true, alphaToCoverage: true }), { balance: true, feuille: true, caduc });
    // masses : [x, y, z, rayon] ; les normales partent du centre, ce qui donne un modelé doux
    function couronne(masses, parMasse, taille, cy, graine) {
      const P = [], N = [], K = [], U = [], v = new T.Vector3(), n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), haut = Math.max(...masses.map(m => m[1] + m[3])), base = Math.min(...masses.map(m => m[1] - m[3])); let k = graine;
      const sommet = (x, y, z, nx, ny, nz, ao, s, t) => { P.push(x, y, z); N.push(nx, ny, nz); K.push(ao, ao, ao); U.push(s, t); };
      for (const [mx, my, mz, r] of masses) {
        const g = new T.IcosahedronGeometry(r * 0.66, 0), p = g.attributes.position; // cœur sombre et plein
        for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); n.copy(v).normalize(); sommet(mx + v.x, my + v.y, mz + v.z, n.x, n.y, n.z, 0.42, 0.5 + (hash(i * 7 + k) - 0.5) * 0.12, 0.5 + (hash(i * 3 + k) - 0.5) * 0.12); }
        for (let i = 0; i < parMasse; i++) {
          k++; const y = 1 - 2 * (i + 0.5) / parMasse, th = i * 2.39996 + graine, q = Math.sqrt(1 - y * y); n.set(Math.cos(th) * q, y, Math.sin(th) * q);
          const d = r * (0.72 + hash(k * 3) * 0.3), cx = mx + n.x * d, cyy = my + n.y * d * 0.92, cz = mz + n.z * d, t = taille * r * (0.8 + hash(k * 5) * 0.5) * 0.5;
          a.set(hash(k * 7) - 0.5, hash(k * 9) - 0.5, hash(k * 13) - 0.5).cross(n).normalize(); b.crossVectors(n, a); b.addScaledVector(n, (hash(k * 17) - 0.5) * 1.1).normalize();
          v.set(cx, cyy - cy, cz).normalize().multiplyScalar(0.55).addScaledVector(n, 0.6).normalize();
          const ao = 0.5 + 0.5 * lisse(base, haut, cyy) + (hash(k * 19) - 0.5) * 0.16;
          for (const [s, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) sommet(cx + (a.x * s + b.x * w) * t, cyy + (a.y * s + b.y * w) * t, cz + (a.z * s + b.z * w) * t, v.x, v.y, v.z, ao, s * 0.5 + 0.5, w * 0.5 + 0.5);
        }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); return g;
    }
    // Trois silhouettes de feuillus, un conifère, un buisson ; origine au milieu de la couronne
    const couronnes = [
      couronne([[0, 0.5, 0, 1.5], [1.05, -0.2, 0.4, 1.1], [-0.95, -0.1, 0.6, 1.15], [0.1, -0.35, -1.05, 1.1], [-0.3, 1.35, -0.1, 0.95]], 12, 1.5, -0.6, 3),
      couronne([[0, 0, 0, 1.25], [0.25, 1.35, 0.1, 1.05], [-0.3, -0.95, 0.2, 1.05], [0, 2.4, -0.1, 0.7]], 13, 1.45, 0, 41),
      couronne([[0.9, 0.3, 0, 1.2], [-0.9, 0.45, 0.35, 1.2], [0, 0.2, -1, 1.15], [0.1, 0.15, 1.15, 1.05], [0, 0.95, 0, 1.15]], 11, 1.55, -1, 87)];
    const conifere = couronne([[0, -2.1, 0, 1.55], [0, -1.05, 0, 1.28], [0, 0, 0, 1], [0, 1.05, 0, 0.72], [0, 2.1, 0, 0.42]], 12, 1.35, -1.5, 13);
    const buisson = couronne([[0, 0, 0, 0.62], [0.5, -0.12, 0.1, 0.46], [-0.45, -0.1, -0.12, 0.48]], 7, 1.6, -0.5, 23);
    const branches = fusion([...Array.from({ length: 8 }, (_, i) => { const l = 1.5 + hash(i * 3) * 0.9; return [new T.CylinderGeometry(0.012, 0.055, l, 3, 1, true).translate(0, l / 2, 0).rotateZ(0.35 + hash(i * 5) * 0.75).rotateY(i * 2.4).translate(0, 1.25 + hash(i * 7) * 1.1, 0)]; })]);
    const tronc = fusion([[new T.CylinderGeometry(0.13, 0.27, 2.7, 7)], [new T.CylinderGeometry(0.03, 0.12, 2.2, 5).translate(0, 2.4, 0)], [new T.CylinderGeometry(0.05, 0.1, 1.5, 5).rotateZ(-0.7).translate(0.5, 1.5, 0.1)], [new T.CylinderGeometry(0.05, 0.1, 1.5, 5).rotateZ(0.65).translate(-0.48, 1.45, 0)], [new T.CylinderGeometry(0.04, 0.09, 1.3, 5).rotateX(0.7).translate(0, 1.5, 0.45)]]);

    function doux(g) { // normales lissées, sauf aux arêtes franches
      const p = g.attributes.position, n = g.attributes.normal, m = new Map(), v = [], cle = i => p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + ',' + p.getZ(i).toFixed(2);
      for (let i = 0; i < p.count; i++) { v.push(new T.Vector3().fromBufferAttribute(n, i)); const k = cle(i); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
      const s = new T.Vector3(); for (const l of m.values()) for (const i of l) { s.set(0, 0, 0); for (const j of l) if (v[i].dot(v[j]) > 0.62) s.add(v[j]); s.normalize(); n.setXYZ(i, s.x, s.y, s.z); }
      return g;
    }
    // ----- Voitures : profil extrudé aux arêtes adoucies, vitrage sombre, roues et feux -----
    function profil(pts, larg, biseau) {
      const s = new T.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y)); s.closePath();
      return profil0(new T.ExtrudeGeometry(s, { depth: larg - 2 * biseau, bevelEnabled: true, bevelThickness: biseau, bevelSize: biseau, bevelOffset: -biseau, bevelSegments: 2, steps: 1 }), larg, biseau); }
    function profil0(g, larg, biseau) { return doux(g.translate(0, 0, -(larg - 2 * biseau) / 2).rotateY(-Math.PI / 2)); }
    const roues = (x, zs, r) => zs.flatMap(z => [-x, x].flatMap(a => [[new T.CylinderGeometry(r, r, 0.22, 14).rotateZ(Math.PI / 2).translate(a, r, z), 0x141618], [new T.CylinderGeometry(r * 0.6, r * 0.6, 0.24, 10).rotateZ(Math.PI / 2).translate(a, r, z), 0x9a9fa3]]));
    // Passage de roue : un disque sombre un peu plus grand que le pneu
    const passages = (x, zs, r) => zs.flatMap(z => [-x, x].map(a => [new T.CylinderGeometry(r, r, 0.03, 16).rotateZ(Math.PI / 2).translate(a, r * 0.86, z), 0x0b0d0e]));
    // l'avant est du côté +z
    const berline = fusion([
      [profil([[-2.02, 0.34], [-2.05, 0.62], [-1.98, 0.9], [-1.55, 0.96], [0.85, 0.97], [1.45, 0.91], [1.85, 0.8], [2.0, 0.66], [2.05, 0.5], [2.03, 0.34]], 1.76, 0.1)],
      [profil([[-1.72, 0.92], [-1.25, 1.4], [-0.95, 1.46], [0.1, 1.46], [0.35, 1.4], [1.12, 0.92]], 1.56, 0.09), 0x10161b],
      [profil([[-1.26, 1.4], [-0.95, 1.475], [0.1, 1.475], [0.34, 1.41], [0.2, 1.43], [-0.98, 1.43]], 1.42, 0.02)], [cube(1.58, 0.5, 0.07, 0, 1.16, -0.42).scale(1, 1, 1)],
      ...passages(0.878, [-1.28, 1.28], 0.4), ...roues(0.8, [-1.28, 1.28], 0.33), [cube(1.5, 0.1, 0.05, 0, 0.42, 2.06), 0x1a1d20], [cube(1.5, 0.1, 0.05, 0, 0.42, -2.06), 0x1a1d20],
      [cube(0.16, 0.12, 0.12, 0.93, 1.02, 0.62)], [cube(0.16, 0.12, 0.12, -0.93, 1.02, 0.62)], [cube(0.46, 0.11, 0.02, 0, 0.62, -2.08), 0xe8e6da]]);
    const fourgon = fusion([
      [profil([[-2.35, 0.36], [-2.38, 2.2], [-2.2, 2.36], [1.0, 2.36], [1.35, 2.2], [1.85, 1.25], [2.2, 1.08], [2.28, 0.36]], 1.9, 0.09)],
      [profil([[1.18, 2.05], [1.4, 2.08], [1.87, 1.28], [1.65, 1.26]], 1.68, 0.03), 0x10161b], [cube(1.93, 0.62, 0.8, 0, 1.62, 0.98), 0x10161b],
      ...passages(0.948, [-1.45, 1.45], 0.43), ...roues(0.87, [-1.45, 1.45], 0.36), [cube(1.7, 0.14, 0.05, 0, 0.44, 2.28), 0x1a1d20], [cube(1.7, 0.14, 0.05, 0, 0.44, -2.38), 0x1a1d20]]);
    const matAuto = matiere(new T.MeshLambertMaterial({ vertexColors: true }), { vernis: 0.55, absolu: true });

    // ----- Corps des habitants : volumes tournés, blanc = couleur portée -----
    const tour = (pts, n = 12) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), n);
    const boule = (r, x, y, z, a = 10, b = 8) => new T.SphereGeometry(r, a, b).translate(x, y, z);
    const corps = {
      torse: fusion([[tour([[0.165, -0.03], [0.158, 0.1], [0.172, 0.24], [0.196, 0.38], [0.21, 0.47], [0.2, 0.535], [0.14, 0.588], [0.06, 0.63]]).scale(1.12, 1, 0.68)]]),
      bassin: fusion([[tour([[0.001, -0.13], [0.12, -0.12], [0.168, -0.04], [0.17, 0.05], [0.162, 0.1]]).scale(1.08, 1, 0.76)], [tour([[0.17, 0.05], [0.173, 0.06], [0.173, 0.09], [0.168, 0.095]]).scale(1.08, 1, 0.76), 0x3a2c22]]),
      jambe: fusion([[tour([[0.05, -0.8], [0.056, -0.62], [0.064, -0.46], [0.072, -0.3], [0.09, -0.06], [0.086, 0.02]], 9)]]),
      bras: fusion([[tour([[0.036, -0.56], [0.043, -0.4], [0.047, -0.28], [0.053, -0.1], [0.057, 0], [0.036, 0.056], [0.001, 0.066]], 8)]]),
      courte: fusion([[tour([[0.062, -0.24], [0.063, -0.2], [0.064, -0.05], [0.058, 0.025], [0.035, 0.062], [0.001, 0.07]], 8)]]),
      main: fusion([[boule(0.042, 0, -0.61, 0.005, 7, 6).scale(0.8, 1, 1)], [new T.BoxGeometry(0.03, 0.075, 0.055).translate(0, -0.655, 0.008)]]),
      tete: fusion([[new T.SphereGeometry(0.128, 13, 9).scale(0.92, 1.12, 1.02)], [boule(0.088, 0, -0.07, 0.03, 9, 6).scale(0.92, 1, 1)], [new T.CylinderGeometry(0.052, 0.062, 0.18, 9).translate(0, -0.18, -0.012)], [new T.ConeGeometry(0.021, 0.055, 5).rotateX(-0.32).translate(0, -0.012, 0.134)], [boule(0.027, 0.121, -0.012, -0.004, 6, 5)], [boule(0.027, -0.121, -0.012, -0.004, 6, 5)]]),
      visage: fusion([...[-1, 1].flatMap(x => [[new T.SphereGeometry(0.0185, 6, 4).scale(1.15, 0.8, 0.5).translate(x * 0.045, 0.012, 0.13), 0xf4f1ea], [new T.SphereGeometry(0.0105, 5, 4).scale(1, 1, 0.6).translate(x * 0.044, 0.012, 0.1385), 0x1c1512], [new T.BoxGeometry(0.044, 0.009, 0.012).rotateZ(x * -0.12).translate(x * 0.046, 0.043, 0.132), 0x2a1d15]]), [new T.BoxGeometry(0.05, 0.011, 0.01).translate(0, -0.078, 0.117), 0x8a4640]]),
      cheveux: fusion([[new T.SphereGeometry(0.141, 14, 9, 0, 6.2832, 0, 1.72).scale(0.96, 1.12, 1.05).rotateX(-0.46).translate(0, 0.004, -0.008)]]),
      long: fusion([[new T.SphereGeometry(0.128, 10, 8).scale(1, 1.5, 0.52).translate(0, -0.02, 0.022)]]),
      pied: fusion([[new T.SphereGeometry(0.06, 8, 6).scale(0.85, 0.72, 2.05).translate(0, -0.815, 0.055)], [new T.BoxGeometry(0.078, 0.022, 0.21).translate(0, -0.85, 0.055), 0xcfcac0]]),
      sac: fusion([[new T.BoxGeometry(0.11, 0.32, 0.27).translate(0, -0.86, 0)], [new T.TorusGeometry(0.06, 0.008, 4, 8, 3.14).rotateY(1.5708).translate(0, -0.7, 0)]]),
      manteau: fusion([[tour([[0.215, -0.44], [0.2, -0.2], [0.185, 0.0], [0.185, 0.06]]).scale(1.1, 1, 0.82)], [tour([[0.21, -0.44], [0.001, -0.42]]).scale(1.1, 1, 0.82), 0x222222]]),
      parapluie: fusion([[new T.SphereGeometry(0.66, 10, 4, 0, 6.2832, 0, 1.12).scale(1, 0.62, 1).translate(0, 0.36, 0)], [new T.CircleGeometry(0.585, 10).rotateX(1.5708).translate(0, 0.545, 0), 0x55585c]]),
      tel: fusion([[new T.BoxGeometry(0.072, 0.15, 0.01)]]),
      manche: fusion([[new T.CylinderGeometry(0.01, 0.01, 0.95, 5).translate(0, 0.12, 0)]])
    };
    const feux = fusion([[cube(0.42, 0.15, 0.06, -0.58, 0, 0)], [cube(0.42, 0.15, 0.06, 0.58, 0, 0)]]);

    // ----- Mobilier : réverbère à lanterne, volet à lames, palmier -----
    const lampadaire = fusion([[new T.CylinderGeometry(0.13, 0.17, 0.6, 8).translate(0, 0.3, 0)], [new T.CylinderGeometry(0.045, 0.07, 3.7, 7).translate(0, 2.35, 0)], [new T.CylinderGeometry(0.1, 0.05, 0.12, 8).translate(0, 4.2, 0)], [new T.CylinderGeometry(0.05, 0.24, 0.2, 6).translate(0, 4.7, 0)], ...[-1, 1].flatMap(a => [-1, 1].map(b => [cube(0.02, 0.36, 0.02, a * 0.12, 4.44, b * 0.12)]))]);
    const volet = cube(1, 1, 0.08, 0, 0, 0); volet.setAttribute('mat', new T.Float32BufferAttribute(new Float32Array(24).fill(MAT.PERSIENNE), 1));
    const stipe = (() => { const l = []; let y = 0; for (let i = 0; i < 9; i++) { const r = 0.2 - i * 0.009, h = 0.84; l.push([new T.CylinderGeometry(r * 0.86, r * 1.08, h, 8).translate(Math.sin(i * 0.12) * 0.25, y + h / 2, 0)]); y += h - 0.02; } return fusion(l); })();
    const palme = (() => { // palmes arquées, folioles en dents de peigne
      const P = [], N = [], K = [], tri = (a, b, c, n, k) => { for (const q of [a, b, c]) { P.push(...q); N.push(...n); K.push(k * 0.36, k * 0.5, k * 0.16); } };
      for (let p = 0; p < 17; p++) {
        const an = p * 2.39996, monte = 0.95 - p * 0.085, L = 2.9 + hash(p * 5) * 0.7, c = Math.cos(an), s = Math.sin(an), pt = t => { const r = L * t * (1 - 0.18 * t), y = monte * L * t * 0.75 - 1.55 * t * t * (1.15 + p * 0.02); return [c * r + 0.2, y, s * r]; };
        const k = 0.55 + 0.5 * (1 - p / 17) + hash(p) * 0.15;
        for (let i = 1; i < 13; i++) { const t = i / 13, a = pt(t - 0.035), b = pt(t + 0.035), m = pt(t), l = 0.95 * Math.sin(Math.min(1, t * 1.25 + 0.12) * 3.0) + 0.1; for (const g of [-1, 1]) tri(a, b, [m[0] - s * g * l + c * l * 0.55, m[1] - l * 0.42, m[2] + c * g * l + s * l * 0.55], [c * 0.4 - s * g * 0.3, 0.8, s * 0.4 + c * g * 0.3], k * (0.85 + 0.3 * hash(i + p * 13))); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); return g;
    })();

    // ----- Relief autour de la ville : plat près des rues, puis des collines ; jamais du côté de la mer -----
    const val = bruitRepete(64, 1234);
    const fbm = (x, z) => { let s = 0, a = 0.5, f = 1 / 26000; for (let i = 0; i < 6; i++) { const X = ((x * f + 3.7) % 1 + 1) % 1, Z = ((z * f + 5.3) % 1 + 1) % 1; s += val(X, Z) * a; a *= 0.48; f *= 2.03; } return s; };
    function relief(cote, larg, prof) {
      const alt = (x, z) => { const dx = Math.max(0, -170 - x), dz = Math.max(0, -170 - z, z - prof - 170), d = Math.hypot(dx, dz); if (!d) return -0.12; const n = fbm(x, z); return -0.12 + lisse(cote - 4, cote - 330, x) * (lisse(0, 260, d) * 26 * n * 1.5 + lisse(120, 1150, d) * Math.pow(n, 1.5) * 420); };
      const X = [], Z = [], nx = 84, nz = 100;
      for (let i = 0; i <= nx; i++) { const k = i / nx; X.push(cote - 1650 * Math.pow(1 - k, 1.35)); }
      for (let j = 0; j <= nz; j++) { const k = j / nz * 2 - 1; Z.push(prof / 2 + Math.sign(k) * 1600 * Math.pow(Math.abs(k), 1.25)); }
      const p = [], ix = [], id = []; for (const z of Z) for (const x of X) { p.push(x, alt(x, z), z); id.push(MAT.CAMPAGNE); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('mat', new T.Float32BufferAttribute(id, 1)); g.setIndex(ix); g.computeVertexNormals(); g.alt = alt; return g;
    }

    // Tache douce : halos et fumées
    const tache = (r, v, b) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32), k = 'rgba(' + r + ',' + v + ',' + b + ','; g.addColorStop(0, k + '1)'); g.addColorStop(0.25, k + '.55)'); g.addColorStop(0.6, k + '.13)'); g.addColorStop(1, k + '0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };

    return { MAT, photos, pelouse, u, matiere, sol, ciel, matMer, matVitre, fusion, cube, feuille, couronnes, conifere, buisson, tronc, branches, berline, fourgon, matAuto, feux, corps, lampadaire, volet, stipe, palme, relief, tache };
  };
})(typeof window !== 'undefined' ? window : globalThis);
