/* Adresses, itinéraires et optimisation. Services publics gratuits de l'IGN (Géoplateforme), sans clé. */
const IGN = 'https://data.geopf.fr';
const dors = ms => new Promise(f => setTimeout(f, ms));
async function cherche(q, n = 5) {
  if (String(q).trim().length < 4) return [];
  const r = await fetch(`${IGN}/geocodage/search?limit=${n}&q=${encodeURIComponent(q.slice(0, 180))}`); if (!r.ok) throw new Error('Recherche d\'adresse indisponible');
  return ((await r.json()).features || []).map(f => ({ label: f.properties.label, adresse: f.properties.name, cp: f.properties.postcode, ville: f.properties.city, score: f.properties.score, type: f.properties.type, lat: String(f.geometry.coordinates[1]), lon: String(f.geometry.coordinates[0]) }));
}
/* Position d'une adresse complète, ou null si l'adresse n'est pas sûre (mieux vaut « à placer » qu'un mauvais point) */
async function place(adresse, cp, ville) {
  try { const r = (await cherche(`${adresse} ${cp} ${ville}`, 1))[0]; return r && r.score > .7 && r.type !== 'municipality' && r.cp.slice(0, 2) === String(cp).slice(0, 2) ? r : null; } catch { return null; }
}
const aPos = p => p && p.lat !== '' && p.lon !== '' && p.lat != null && isFinite(p.lat) && isFinite(p.lon);
function km(a, b) { const R = Math.PI / 180, x = (b.lon - a.lon) * R * Math.cos((+a.lat + +b.lat) / 2 * R), y = (b.lat - a.lat) * R; return 6371 * Math.hypot(x, y); }

/* Meilleur ordre. pts : [{t,id,lat,lon}]. Respecte « enlèvement avant livraison » pour un même colis. */
function optimise(dep, pts, retour) {
  const ok = pts.filter(aPos), sans = pts.filter(p => !aPos(p)); if (ok.length < 2) return [...ok, ...sans];
  const cout = o => { let s = 0, p = dep; for (const x of o) { if (p) s += km(p, x); p = x; } return retour && dep ? s + km(p, dep) : s; };
  const valide = o => { const vu = {}; for (let i = 0; i < o.length; i++) vu[o[i].t + o[i].id] = i; return o.every((x, i) => x.t !== 'L' || vu['E' + x.id] === undefined || vu['E' + x.id] < i); };
  const reste = [...ok], o = []; let p = dep || reste[0];
  while (reste.length) { let b = -1, bd = 1e9; reste.forEach((x, i) => { if (x.t === 'L' && reste.some(y => y.t === 'E' && y.id === x.id)) return; const d = km(p, x); if (d < bd) { bd = d; b = i; } }); p = reste.splice(b, 1)[0]; o.push(p); }
  let best = o, c = cout(o), mieux = true, fin = Date.now() + 1500;
  while (mieux && Date.now() < fin) {
    mieux = false;
    const essai = n => { const k = cout(n); if (k < c - 1e-6 && valide(n)) { best = n; c = k; mieux = true; } };
    for (let i = 0; i < best.length; i++) for (let j = 0; j < best.length; j++) {
      if (i < j) essai([...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)]);
      if (i !== j) { const n = [...best], [x] = n.splice(i, 1); n.splice(j, 0, x); essai(n); }
    }
  }
  return [...best, ...sans];
}
/* Trajet réel par la route. Renvoie { min:[durée de chaque tronçon], km, trace, estime } */
let _dernier = 0;
async function trajet(pts) {
  const R = { min: [], km: 0, trace: [], estime: false };
  for (let i = 0; i < pts.length - 1; i += 15) {
    const g = pts.slice(i, i + 16); if (g.length < 2) break;
    try {
      const att = _dernier + 1100 - Date.now(); if (att > 0) await dors(att); _dernier = Date.now();
      const s = g.map(p => (+p.lon).toFixed(6) + ',' + (+p.lat).toFixed(6)), via = s.slice(1, -1).join('%7C');
      const r = await fetch(`${IGN}/navigation/itineraire?resource=bdtopo-osrm&start=${s[0]}&end=${s.at(-1)}${via ? '&intermediates=' + via : ''}&profile=car&optimization=fastest&getSteps=false&geometryFormat=geojson&distanceUnit=kilometer&timeUnit=minute`);
      if (!r.ok) throw 0; const d = await r.json(); if (d.portions.length !== g.length - 1) throw 0;
      d.portions.forEach(p => R.min.push(p.duration)); R.km += d.distance; R.trace.push(...d.geometry.coordinates.map(c => [c[1], c[0]]));
    } catch { R.estime = true; for (let k = 0; k < g.length - 1; k++) { const d = km(g[k], g[k + 1]) * 1.35; R.km += d; R.min.push(d / 35 * 60); } R.trace.push(...g.map(p => [+p.lat, +p.lon])); }
  }
  return R;
}
