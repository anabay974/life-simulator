/* Habitants de la vue 3D : vrais modèles humains animés (bibliothèque Microsoft Rocketbox, licence MIT, voir personnages/).
   Chaque modèle est chargé à la demande. Les mouvements viennent de captures d'acteurs ; ils sont précalculés dans une petite
   texture (une ligne par image, trois points par os), ce qui permet d'animer toute une foule sur la carte graphique. */
(function (root) {
  'use strict';
  const DOSSIER = 'personnages/', NOS = 23, LARGEUR = NOS * 3, MAIN = { G: 10, D: 14 };

  root.Personnages3D = (T, R, scene, mobile) => {
    const modeles = new Map(), M = new T.Matrix4(), N = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), UN = new T.Vector3(1, 1, 1);
    let index = null, gestes = null, etat = 'attente', enCours = 0;
    const lire = f => fetch(DOSSIER + f).then(r => { if (!r.ok) throw new Error(f); return r; });
    // Maillages et mouvements sont rangés en texte (base 64) : certains hébergeurs ne servent pas les fichiers binaires
    const octets = f => lire(f + '.txt').then(r => r.text()).then(t => { const b = atob(t), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o.buffer; });
    const image = f => lire(f).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    const pret = Promise.all([lire('modeles.json').then(r => r.json()), octets('mouvements')])
      .then(([j, b]) => { index = j; gestes = new Int16Array(b); etat = 'pret'; }).catch(() => { etat = 'absent'; });

    function texture(img, couleur) {
      const t = new T.Texture(img); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = couleur ? T.SRGBColorSpace : T.NoColorSpace;
      t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
    }

    // Applique les mouvements au squelette du modèle : une matrice par os et par image
    function squelette(d) {
      const clips = index.mouvements[d.sexe], noms = Object.keys(clips).filter(k => k !== 'base'), t0 = clips[noms[0]].debut, fin = clips[noms[noms.length - 1]], n = fin.debut + fin.n - t0, pas = 4 + NOS * 4;
      const o = new Uint16Array(LARGEUR * n * 4), demi = T.DataUtils.toHalfFloat, monde = [], inverse = [], mains = {};
      for (let i = 0; i < NOS; i++) { const e = d.m.slice(i * 12, i * 12 + 12); monde.push(new T.Matrix4()); inverse.push(new T.Matrix4().set(e[0], e[3], e[6], e[9], e[1], e[4], e[7], e[10], e[2], e[5], e[8], e[11], 0, 0, 0, 1).invert()); }
      const ech = d.p[1] / clips.base;
      for (let f = 0; f < n; f++) {
        const g = (t0 + f) * pas;
        for (let i = 0; i < NOS; i++) {
          const q = g + 4 + i * 4; Q.set(gestes[q], gestes[q + 1], gestes[q + 2], gestes[q + 3]).normalize();
          if (i) P.set(d.p[i * 3], d.p[i * 3 + 1], d.p[i * 3 + 2]); else P.set(gestes[g], gestes[g + 1], gestes[g + 2]).multiplyScalar(ech / 16000);
          M.compose(P, Q, UN); if (i) monde[i].multiplyMatrices(monde[d.parents[i]], M); else monde[i].copy(M);
          const e = N.multiplyMatrices(monde[i], inverse[i]).elements, k = (f * LARGEUR + i * 3) * 4;
          for (let l = 0; l < 3; l++) for (let c = 0; c < 4; c++) o[k + l * 4 + c] = demi(e[c * 4 + l]);
        }
        for (const nom of ['marcheP', 'idleP', 'marcheS', 'tel']) if (f === clips[nom].debut - t0 + 2) mains[nom] = new T.Vector3().setFromMatrixPosition(monde[nom === 'marcheS' || nom === 'tel' ? MAIN.D : MAIN.G]);
      }
      const t = new T.DataTexture(o, LARGEUR, n, T.RGBAFormat, T.HalfFloatType); t.needsUpdate = true;
      return { t, mains, t0 };
    }

    // ---------- Matière ----------
    const OS = `uniform highp sampler2D uOs;attribute vec4 aA,aB;
      mat4 osDe(float r, float i) { int x = int(i + .5) * 3, y = int(r + .5); vec4 a = texelFetch(uOs, ivec2(x, y), 0), b = texelFetch(uOs, ivec2(x + 1, y), 0), c = texelFetch(uOs, ivec2(x + 2, y), 0); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
      mat4 pose(float r) { return osDe(r, skinIndex.x) * skinWeight.x + osDe(r, skinIndex.y) * skinWeight.y + osDe(r, skinIndex.z) * skinWeight.z; }
      mat4 poseDe() {
        #ifdef FIN
          mat4 m = pose(aA.x) * (1. - aA.z) + pose(aA.y) * aA.z; if (aB.w > .01) m = m * (1. - aB.w) + pose(aB.x) * aB.w; return m;
        #else
          return pose(aA.x);
        #endif
      }\n`;
    const plier = s => s.replace('void main() {', 'attribute vec4 skinIndex,skinWeight;\n' + OS + 'void main() {\nmat4 plie = poseDe();').replace('#include <begin_vertex>', 'vec3 transformed = (plie * vec4(position * 2.2, 1.)).xyz;');
    const HABIT = `
      { vec4 tx = texture2D(map, vMapUv); float al = tx.a, pc = floor(vPiece + .5); vec3 c = tx.rgb;
        if (pc > 1.5) { if (al < .3 + .35 * hache(gl_FragCoord.xy)) discard; al = 1.; } else al = clamp(al * 2. - 1., 0., 1.);
        vec4 tt = pc < .5 ? vHaut : vPoil; float lu = dot(c, vec3(.2126, .7152, .0722));
        c = mix(c, tt.rgb * min(3., lu * uClair[pc < .5 ? 0 : 1]), al * tt.w);
        peauL = pc < .5 ? 0. : pc < 1.5 ? 1. - al : 0.; cheveuxL = pc > .5 ? al : 0.;
        diffuseColor.rgb = c + .01; }`;
    const RELIEF = `
      #ifdef RELIEF
        { vec3 q0 = dFdx(vViewPosition), q1 = dFdy(vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), Tg = q1p * s0.x + q0p * s1.x, Bt = q1p * s0.y + q0p * s1.y; float dt = max(dot(Tg, Tg), dot(Bt, Bt)), ec = dt == 0. ? 0. : inversesqrt(dt);
          vec3 r = texture2D(uRelief, vMapUv).xyz * 2. - 1.; r.xy *= vec2(1.15, -1.15); if (vPiece < 1.5) normal = normalize(-Tg * r.x * ec - Bt * r.y * ec + normal * r.z); }
      #endif`;
    function matiere(e, fin) {
      const m = R.matiere(new T.MeshLambertMaterial({ map: e.tex }), {}), base = m.onBeforeCompile;
      if (fin) m.defines = { ...(m.defines || {}), FIN: 1 };
      m.onBeforeCompile = s => {
        base(s); s.uniforms.uOs = { value: e.os.t }; s.uniforms.uClair = { value: e.clair }; s.uniforms.uRelief = { value: m.relief || null };
        s.vertexShader = 'attribute float piece;attribute vec4 aHaut,aPoil;varying float vPiece;varying vec4 vHaut,vPoil;\n' + plier(s.vertexShader)
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(plie) * normal; vPiece = piece; vHaut = aHaut; vPoil = aPoil;')
          .replace('mat3(base4) * normal', 'mat3(base4) * objectNormal');
        s.fragmentShader = 'uniform vec2 uClair;uniform sampler2D uRelief;varying float vPiece;varying vec4 vHaut,vPoil;float peauL,cheveuxL;\n' + s.fragmentShader
          .replace('#include <map_fragment>', HABIT).replace('#include <normal_fragment_maps>', RELIEF)
          // Lumière qui traverse un peu la peau, reflet des cheveux, contour éclairé par le ciel
          .replace('#include <opaque_fragment>', `{ vec3 vu = normalize(vMonde - cameraPosition), nw = normalize(inverseTransformDirection(normal, viewMatrix)); float so = dot(nw, uSoleil), bord = pow(1. - max(0., -dot(vu, nw)), 3.);
            outgoingLight += diffuseColor.rgb * uEclat * vec3(1., .42, .26) * peauL * smoothstep(-.45, .1, so) * (1. - smoothstep(.1, .6, so)) * .5;
            outgoingLight += diffuseColor.rgb * uBas * .2 * uJour + uBas * .0025;
            outgoingLight += (uBas * .16 * (.4 + .6 * nw.y) * diffuseColor.rgb * 3. + uBas * .035) * bord * uJour;
            outgoingLight += uEclat * (cheveuxL * .16 * pow(max(0., dot(reflect(vu, nw), uSoleil)), 14.) + peauL * .07 * pow(max(0., dot(reflect(vu, nw), uSoleil)), 9.)) * uJour; }
          #include <opaque_fragment>`);
      };
      const cle = m.customProgramCacheKey; m.customProgramCacheKey = () => cle() + 'perso' + (fin ? 1 : 0) + (m.relief ? 1 : 0); return m;
    }
    function ombre(e) {
      const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
      m.onBeforeCompile = s => { s.uniforms.uOs = { value: e.os.t }; s.vertexShader = plier(s.vertexShader); }; m.customProgramCacheKey = () => 'ombre-perso'; return m;
    }

    async function charger(id) {
      const d = index.modeles[id], e = modeles.get(id); enCours++;
      try {
        const [b, img] = await Promise.all([octets(id), image(id + '.webp')]);
        const n = d.n; let o = 0; const prend = (C, l) => { const a = new C(b, o, l); o += a.byteLength; return a; };
        const pos = new T.BufferAttribute(prend(Int16Array, n * 4), 4, true), nor = new T.InterleavedBuffer(prend(Int8Array, n * 4), 4), uv = new T.BufferAttribute(prend(Uint16Array, n * 2), 2, true), ix = new T.BufferAttribute(prend(Uint8Array, n * 4), 4), px = new T.BufferAttribute(prend(Uint8Array, n * 4), 4, true);
        e.d = d; e.clips = index.mouvements[d.sexe]; e.os = squelette(d); e.tex = texture(img, true); e.clair = new T.Vector2(1 / (d.lh || 1), 1 / (d.lp || 1));
        const normale = new T.InterleavedBufferAttribute(nor, 3, 0, true), part = new T.InterleavedBufferAttribute(nor, 1, 3), noir = ombre(e); e.fin = matiere(e, true); e.simple = matiere(e, false);
        e.niveaux = d.tris.map((nt, i) => {
          const g = new T.BufferGeometry(); g.setIndex(new T.BufferAttribute(prend(Uint16Array, nt * 3), 1));
          g.setAttribute('position', pos); g.setAttribute('normal', normale); g.setAttribute('piece', part); g.setAttribute('uv', uv); g.setAttribute('skinIndex', ix); g.setAttribute('skinWeight', px);
          return { g, i, m: null, cap: 0, noir };
        });
        e.etat = 'pret';
      } catch { e.etat = 'absent'; } finally { enCours--; }
    }
    function reserver(e, v) { // agrandit le lot d'instances quand il est plein
      const cap = Math.max(8, v.cap * 2), m = new T.InstancedMesh(v.g, v.i === 2 ? e.simple : e.fin, cap), g = v.g, vieux = v.m;
      const at = {}; for (const k of ['aA', 'aB', 'aHaut', 'aPoil']) { at[k] = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at[k].setUsage(T.DynamicDrawUsage); if (vieux) at[k].array.set(vieux.at[k].array); }
      if (vieux) { m.instanceMatrix.array.set(vieux.instanceMatrix.array); m.count = vieux.count; scene.remove(vieux); vieux.dispose(); } else m.count = 0;
      for (const k in at) g.setAttribute(k, at[k]);
      m.at = at; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = v.noir; scene.add(m); v.m = m; v.cap = cap;
    }

    // ---------- Textures fines, pour les personnes proches ----------
    const fins = []; let demandeFin = null;
    async function affiner(e) {
      e.hd = 'attente';
      try {
        const [a, b] = await Promise.all([image(e.id + '-hd.webp'), image(e.id + '-relief.webp')]);
        const m = matiere({ ...e, tex: texture(a, true) }, true); m.relief = texture(b, false); m.defines = { ...m.defines, RELIEF: 1 };
        e.hd = m; if (e.niveaux[0].m) e.niveaux[0].m.material = m; e.niveaux[0].hd = m; fins.push(e);
        if (fins.length > (mobile ? 2 : 5)) { const v = fins.shift(); v.niveaux[0].m.material = v.fin; v.hd.map.dispose(); v.hd.relief.dispose(); v.hd.dispose(); v.hd = v.niveaux[0].hd = null; }
      } catch { e.hd = 'absent'; }
    }

    const demandes = new Map(); let proche = 1;
    return {
      pret, modeles, get etat() { return etat; }, connait: id => !!index?.modeles[id],
      debut() { demandeFin = null; for (const e of modeles.values()) if (e.niveaux) for (const v of e.niveaux) if (v.m) v.m.count = 0; },
      // o : { id, x, y, z, cap, k, dist, clip, phase, clip2, phase2, fondu, haut, poil }. Rend le modèle, ou null s'il n'est pas encore là.
      dessiner(o) {
        if (etat !== 'pret') return null; let e = modeles.get(o.id);
        if (!e) { if (!index.modeles[o.id]) return null; modeles.set(o.id, e = { id: o.id, etat: 'attente' }); }
        if (e.etat !== 'pret') { if (e.etat === 'attente') { const d = demandes.get(o.id); if (d == null || o.dist < d) demandes.set(o.id, o.dist); } return null; }
        const v = e.niveaux[o.dist < (mobile ? 8 : 14) * proche ? 0 : o.dist < (mobile ? 34 : 55) * proche ? 1 : 2]; if (!v.m || v.m.count >= v.cap) { reserver(e, v); if (v.hd) v.m.material = v.hd; }
        if (o.dist < 9 && !e.hd && (!demandeFin || o.dist < demandeFin.dist)) demandeFin = { e, dist: o.dist };
        if (o.dist < 9 && e.hd && fins.length > 1 && fins[fins.length - 1] !== e) { const i = fins.indexOf(e); if (i >= 0) { fins.splice(i, 1); fins.push(e); } }
        const m = v.m, i = m.count++, c = Math.cos(o.cap) * o.k, s = Math.sin(o.cap) * o.k, a = m.instanceMatrix.array, j = i * 16, l = i * 4;
        a[j] = c; a[j + 1] = 0; a[j + 2] = -s; a[j + 3] = 0; a[j + 4] = 0; a[j + 5] = o.k; a[j + 6] = 0; a[j + 7] = 0; a[j + 8] = s; a[j + 9] = 0; a[j + 10] = c; a[j + 11] = 0; a[j + 12] = o.x; a[j + 13] = o.y; a[j + 14] = o.z; a[j + 15] = 1;
        const A = m.at.aA.array, B = m.at.aB.array, q = e.clips[o.clip], f = (o.phase - Math.floor(o.phase)) * q.n, f0 = Math.min(q.n - 1, Math.floor(f)), d0 = q.debut - e.os.t0;
        A[l] = d0 + f0; A[l + 1] = d0 + (f0 + 1) % q.n; A[l + 2] = f - f0; A[l + 3] = 0;
        if (o.fondu > 0.01 && o.clip2) { const r = e.clips[o.clip2]; B[l] = r.debut - e.os.t0 + Math.min(r.n - 1, Math.floor((o.phase2 - Math.floor(o.phase2)) * r.n)); B[l + 3] = o.fondu; } else B[l + 3] = 0;
        const h = m.at.aHaut.array, p = m.at.aPoil.array;
        if (o.haut && e.d.lh) { h[l] = o.haut.r; h[l + 1] = o.haut.g; h[l + 2] = o.haut.b; h[l + 3] = 1; } else h[l + 3] = 0;
        if (o.poil && e.d.lp) { p[l] = o.poil.r; p[l + 1] = o.poil.g; p[l + 2] = o.poil.b; p[l + 3] = 0.85; } else p[l + 3] = 0;
        return e;
      },
      duree: (e, clip) => { const c = e.clips[clip]; return c.n / c.fps; },
      alleger(q) { proche = 1 - q * 0.18; }, // moins de détail si l'appareil peine
      foulee: e => e.clips.marche.dist * e.d.p[1] / e.clips.base,
      fin() {
        for (const e of modeles.values()) if (e.niveaux) for (const v of e.niveaux) if (v.m) {
          const m = v.m, n = m.count; m.visible = n > 0; if (!n) continue;
          for (const b of [m.instanceMatrix, m.at.aA, m.at.aB, m.at.aHaut, m.at.aPoil]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * b.itemSize); b.needsUpdate = true; }
        }
        // Les modèles les plus proches d'abord, deux à la fois
        if (demandes.size) { for (const [id] of [...demandes].sort((a, b) => a[1] - b[1])) { if (enCours >= 2) break; const e = modeles.get(id); if (e.etat === 'attente') { e.etat = 'charge'; charger(id); } } demandes.clear(); }
        if (demandeFin && !demandeFin.e.hd && enCours < 2) affiner(demandeFin.e);
      }
    };
  };
})(window);
