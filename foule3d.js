/* Déplacements à pied de la vue 3D : contourner les obstacles fixes et s'éviter entre passants.
   Chacun garde son trajet et son horaire ; on calcule seulement de combien il doit s'écarter sur le côté pour passer.
   Une dernière correction sépare les corps qui se toucheraient encore. Ce fichier ne dépend pas de three.js. */
(function (root) {
  'use strict';
  const CASE = 2, cle = (i, j) => (i + 512) * 4096 + j + 512, DEVANT = 2.6;

  root.Foule3D = () => {
    const fixes = [], cases = new Map(), gens = new Map();
    function poser(o) { // o : centre, demi-tailles, et « rond » pour un cercle
      const n = fixes.length; fixes.push(o); o.vu = 0;
      for (let i = Math.floor((o.x - o.hx - 0.5) / CASE); i <= Math.floor((o.x + o.hx + 0.5) / CASE); i++) for (let j = Math.floor((o.z - o.hz - 0.5) / CASE); j <= Math.floor((o.z + o.hz + 0.5) / CASE); j++) {
        const k = cle(i, j); if (!cases.has(k)) cases.set(k, []); cases.get(k).push(n);
      }
    }
    const rect = (x0, x1, z0, z1) => poser({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, rond: false });
    const rond = (x, z, r) => poser({ x, z, hx: r, hz: r, rond: true });
    let tour = 0;
    function autour(x0, x1, z0, z1, f) { // chaque obstacle proche, une seule fois
      tour++;
      for (let i = Math.floor(x0 / CASE); i <= Math.floor(x1 / CASE); i++) for (let j = Math.floor(z0 / CASE); j <= Math.floor(z1 / CASE); j++) {
        const l = cases.get(cle(i, j)); if (l) for (const n of l) { const o = fixes[n]; if (o.vu !== tour && !o.ote) { o.vu = tour; f(o); } }
      }
    }
    const dedans = (o, x, z, r) => { const dx = Math.max(0, Math.abs(x - o.x) - (o.rond ? 0 : o.hx)), dz = Math.max(0, Math.abs(z - o.z) - (o.rond ? 0 : o.hz)), q = r + (o.rond ? o.hx : 0); return dx * dx + dz * dz < q * q; };
    function libre(x, z, r) { let ok = true; autour(x - r, x + r, z - r, z + r, o => { if (ok && dedans(o, x, z, r)) ok = false; }); return ok; }
    // Une porte ou un portail reste toujours accessible
    function degager(x, z, r) { let n = 0; autour(x - r, x + r, z - r, z + r, o => { if (dedans(o, x, z, r)) { o.ote = true; n++; } }); return n; }
    // Véhicules en circulation : { x, z, dx, dz (direction), v, long (demi-longueur) }
    const vehicules = [], LARGE = 0.92;
    function sortirVehicules(p, r) {
      for (const c of vehicules) {
        const X = p.rx - c.x, Z = p.rz - c.z; if (Math.abs(X) > 4 || Math.abs(Z) > 4) continue;
        const s = X * c.dx + Z * c.dz, q = X * c.dz - Z * c.dx, ps = c.long + r - Math.abs(s), pq = LARGE + r - Math.abs(q); if (ps <= 0 || pq <= 0) continue;
        if (pq < ps) { const k = q < 0 ? -pq : pq; p.rx += c.dz * k; p.rz -= c.dx * k; } else { const k = s < 0 ? -ps : ps; p.rx += c.dx * k; p.rz += c.dz * k; }
      }
    }
    // Sort un corps des obstacles qu'il touche
    function sortir(p, r) {
      for (let n = 0; n < 3; n++) {
        let touche = false;
        autour(p.rx - r, p.rx + r, p.rz - r, p.rz + r, o => {
          if (!dedans(o, p.rx, p.rz, r)) return; touche = true; const dx = p.rx - o.x, dz = p.rz - o.z;
          if (o.rond) { const d = Math.hypot(dx, dz) || 0.01, q = (r + o.hx) / d; p.rx = o.x + (d > 0.02 ? dx : 0.01) * q; p.rz = o.z + dz * q; return; }
          const px = o.hx - Math.abs(dx), pz = o.hz - Math.abs(dz);
          if (px > 0 && pz > 0) { if (px < pz) p.rx = o.x + (dx < 0 ? -1 : 1) * (o.hx + r); else p.rz = o.z + (dz < 0 ? -1 : 1) * (o.hz + r); return; } // en plein dedans : côté le plus proche
          const cx = Math.max(-o.hx, Math.min(o.hx, dx)), cz = Math.max(-o.hz, Math.min(o.hz, dz)), ex = dx - cx, ez = dz - cz, d = Math.hypot(ex, ez) || 0.01, q = r / d; p.rx = o.x + cx + ex * q; p.rz = o.z + cz + ez * q;
        });
        if (!touche) return;
      }
    }

    // ---------- Se décaler à temps ----------
    const lo = new Float64Array(64), hi = new Float64Array(64); let nb = 0;
    const ajouter = (a, b) => { if (nb < 64) { lo[nb] = a; hi[nb++] = b; } };
    // Plus petit décalage vers la gauche (+) ou la droite (-) qui laisse le passage, ou null si rien n'est libre
    function trouver(prefere, max) {
      let mieux = null, cout = 1e9; const essai = v => { if (Math.abs(v) > max) return; for (let i = 0; i < nb; i++) if (v > lo[i] + 1e-6 && v < hi[i] - 1e-6) return; const c = Math.abs(v) + (v > 0 ? 0.12 : 0) - (v * prefere > 0 ? 0.35 : 0); if (c < cout) { cout = c; mieux = v; } };
      essai(0); if (mieux === 0) return 0; for (let i = 0; i < nb; i++) { essai(lo[i]); essai(hi[i]); } return mieux;
    }
    // a : passant ; (x, z) : point visé sur son trajet ; (ux, uz) : direction ; max : écart toléré
    function ecart(a, x, z, ux, uz, r, max, vitesse, reste, deja) {
      const gx = uz, gz = -ux, avant = Math.min(DEVANT, reste), m = max + 0.6; nb = 0; // (gx, gz) : vers la gauche
      const x1 = x + ux * avant, z1 = z + uz * avant;
      autour(Math.min(x, x1) - m * Math.abs(gx) - 0.4, Math.max(x, x1) + m * Math.abs(gx) + 0.4, Math.min(z, z1) - m * Math.abs(gz) - 0.4, Math.max(z, z1) + m * Math.abs(gz) + 0.4, o => {
        const dx = o.x - x, dz = o.z - z, s = dx * ux + dz * uz, l = dx * gx + dz * gz, es = o.rond ? o.hx : Math.abs(ux) * o.hx + Math.abs(uz) * o.hz, el = o.rond ? o.hx : Math.abs(gx) * o.hx + Math.abs(gz) * o.hz;
        if (s + es > -0.55 && s - es < avant) ajouter(l - el - r - 0.06, l + el + r + 0.06);
      });
      for (const c of vehicules) { // une voiture arrêtée se contourne ; une voiture qui roule s'arrête d'elle-même
        if (c.v > 0.6) continue; const dx = c.x - x, dz = c.z - z; if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
        const s = dx * ux + dz * uz, l = dx * gx + dz * gz, k = Math.abs(ux * c.dx + uz * c.dz), t = Math.abs(gx * c.dx + gz * c.dz), es = k * c.long + t * LARGE, el = t * c.long + k * LARGE;
        if (s + es > -0.4 && s - es < Math.min(4, reste)) { ajouter(l - el - r - 0.1, l + el + r + 0.1); max = Math.max(max, 3.4); }
      }
      const base = nb, p = deja; // écart déjà pris : on évite de changer d'avis
      for (let i = Math.floor((x - 3) / CASE); i <= Math.floor((x + 3) / CASE); i++) for (let j = Math.floor((z - 3) / CASE); j <= Math.floor((z + 3) / CASE); j++) for (const b of gens.get(cle(i, j)) || []) {
        if (b === a || b.groupe === a.groupe) continue;
        const dx = b.rx - x, dz = b.rz - z, s = dx * ux + dz * uz; if (s < -0.1 || s > 4) continue;
        const v = b.vit2 ? b.vit2 * (b.ux * ux + b.uz * uz) : 0, vient = vitesse - v; if (vient < 0.12 && s > 0.7) continue; // il s'éloigne ou va à la même allure
        const t = Math.min(2.4, Math.max(0, s - 0.4) / Math.max(0.3, vient)); if (t >= 2.4) continue;
        const l = dx * gx + dz * gz + (b.vit2 ? b.vit2 * (b.ux * gx + b.uz * gz) * t : 0), q = r + b.rayon + 0.08; ajouter(l - q, l + q);
      }
      let e = trouver(p, max); if (e === null && nb > base) { nb = base; e = trouver(p, max); } return e; // dans la cohue, on tient compte au moins des obstacles fixes
    }

    // ---------- Séparer les corps ----------
    function ranger(l) { gens.clear(); for (const a of l) { const k = cle(Math.floor(a.rx / CASE), Math.floor(a.rz / CASE)), c = gens.get(k); if (c) c.push(a); else gens.set(k, [a]); } }
    const occupe = (x, z, r) => { const i0 = Math.floor(x / CASE), j0 = Math.floor(z / CASE); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const b of gens.get(cle(i, j)) || []) if (Math.hypot(b.rx - x, b.rz - z) < r) return true; return false; };
    function separer(l) {
      for (let n = 0; n < 2; n++) {
        ranger(l);
        for (const a of l) {
          const i0 = Math.floor(a.rx / CASE), j0 = Math.floor(a.rz / CASE);
          for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const b of gens.get(cle(i, j)) || []) {
            if (b.id <= a.id) continue; let dx = b.rx - a.rx, dz = b.rz - a.rz, d = Math.hypot(dx, dz); const q = a.rayon + b.rayon; if (d >= q) continue;
            if (d < 0.01) { const w = (a.id * 37 + b.id * 11) % 63 / 10; dx = Math.cos(w) * 0.01; dz = Math.sin(w) * 0.01; d = 0.01; }
            const ma = a.vit2 ? 1 : 0.15, mb = b.vit2 ? 1 : 0.15, e = (q - d) / d * 0.9 / (ma + mb); // celui qui marche cède le passage à celui qui est arrêté
            a.rx -= dx * e * ma; a.rz -= dz * e * ma; b.rx += dx * e * mb; b.rz += dz * e * mb;
          }
        }
        for (const a of l) if (!a.force) { sortirVehicules(a, a.rayon); sortir(a, a.rayon); }
      }
    }
    return { vehicules, rect, rond, libre, occupe, degager, sortir, ecart, ranger, separer, fixes };
  };
})(typeof window !== 'undefined' ? window : globalThis);
