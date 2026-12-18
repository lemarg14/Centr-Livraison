/* Socle commun aux 3 interfaces : appel du serveur, mode démo, petits outils. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DEMO = !window.CENTR_API;
const jourDe = d => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(d);
const heureDe = d => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const AUJ = () => jourDe(new Date());
const plusJ = (j, n) => { const d = new Date(j + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fJour = (j, o = { weekday: 'long', day: 'numeric', month: 'long' }) => { if (!/^\d{4}-\d\d-\d\d$/.test(j || '')) return ''; return new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(new Date(j + 'T12:00:00Z')); };
const fDate = iso => iso ? fJour(jourDe(new Date(iso)), { day: 'numeric', month: 'short' }) + ' à ' + heureDe(new Date(iso)) : '';
const fNum = id => String(id).replace(/^CTR(\d{3})(\d{3})(\d{4})$/, 'CTR $1 $2 $3');
const min = s => { const [a, b] = String(s).split(':').map(Number); return a * 60 + b; };
const hm = m => { m = Math.max(0, Math.min(1439, Math.round(m))); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const pill = s => `<span class="st ${h(s)}">${h(({ ...STATUTS, recu: 'Au dépôt', echec: 'Échec', retour: 'Retourné', annule: 'Annulé', en_livraison: 'En livraison', prevue: 'Prévue', en_cours: 'En cours', terminee: 'Terminée' })[s] || s)}</span>`;
let _tt; function toast(m, mal) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = m; t.className = 'on' + (mal ? ' mal' : ''); clearTimeout(_tt); _tt = setTimeout(() => t.className = mal ? 'mal' : '', mal ? 6000 : 3000); }
const JS = { leaflet: ['https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH'], qr: ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k'], jsqr: ['https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js', 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx'] };
const _js = {}; const charge = k => _js[k] ||= new Promise((ok, ko) => { const s = document.createElement('script'); [s.src, s.integrity] = JS[k]; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { delete _js[k]; ko(new Error('Connexion internet nécessaire')); }; document.head.append(s); });

/* ---------- Appel du serveur ---------- */
async function api(action, data = {}) {
  let r;
  if (DEMO) { await new Promise(f => setTimeout(f, 60)); r = moteur(stockDemo(), { token: 'demo', ...data, action }); r = JSON.parse(JSON.stringify(r)); }
  else {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
    try { const x = await fetch(window.CENTR_API, { method: 'POST', body: JSON.stringify({ token: localStorage.getItem('ctl_cle') || '', ...data, action }), signal: c.signal }); r = await x.json(); }
    catch { const e = new Error('Pas de connexion au serveur. Vérifie ta connexion et réessaie.'); e.reseau = true; throw e; }
    finally { clearTimeout(t); }
  }
  if (!r.ok) { const e = new Error(r.error || 'Erreur du serveur'); e.auth = r.auth; e.metier = r.metier; throw e; }
  return r;
}

/* ---------- Mode démo : mêmes règles que le vrai serveur, données dans ce navigateur ---------- */
function stockDemo() {
  let D = JSON.parse(localStorage.getItem('ctl_demo') || 'null'); if (!D) { D = graine(); localStorage.setItem('ctl_demo', JSON.stringify(D)); }
  return {
    read: t => (D[t] ||= []).map(r => ({ ...r })),
    save: (t, r) => { const l = D[t] ||= [], i = l.findIndex(x => x.id === r.id); i < 0 ? l.push(r) : l[i] = r; },
    remove: (t, id) => { D[t] = D[t].filter(x => x.id !== id); },
    uuid: () => crypto.randomUUID(), jeton: () => 'demo', jour: jourDe, heure: heureDe,
    fichier: (n, b) => b, mail: () => {},
    valide: () => { try { localStorage.setItem('ctl_demo', JSON.stringify(D)); } catch { throw new Error('Mémoire de la démo pleine : remets la démo à zéro dans Réglages'); } }
  };
}
function graine() {
  const n = new Date().toISOString(), D = { colis: [], evenements: [], tournees: [], chauffeurs: [], expediteurs: [], parametres: [] };
  Object.entries({ entreprise: 'Centr.', tel: '02 00 00 00 00', email: 'livraison@exemple.fr', adresse: 'ZAC Lazzaro', cp: '14460', ville: 'Colombelles', lat: '49.2036', lon: '-0.2964' }).forEach(([id, valeur]) => D.parametres.push({ id, valeur, updated: n }));
  D.chauffeurs.push({ id: 'ch1', nom: 'Chauffeur démo', tel: '0600000000', cle: 'demochauffeurdemochauffeur', actif: 'oui', created: n, updated: n });
  const ex = [['ex1', 'Boutique Exemple', '12 rue Saint-Pierre', '14000', 'Caen', 49.18415, -0.36277], ['ex2', 'Atelier Démo', '5 rue de Geôle', '14000', 'Caen', 49.18567, -0.36162]];
  ex.forEach(e => D.expediteurs.push({ id: e[0], nom: e[1], adresse: e[2], cp: e[3], ville: e[4], tel: '0200000001', email: '', lat: String(e[5]), lon: String(e[6]), created: n, updated: n }));
  [['Alice Exemple', '25 avenue de la Mer', '14150', 'Ouistreham', 49.2829, -0.2537, 'recu', 1, 2.4, 'Code portail 1234'], ['Café Fictif', '8 place de la République', '14000', 'Caen', 49.1822, -0.3632, 'recu', 3, 14, 'Livrer avant le service de midi'], ['Bruno Modèle', '40 rue de Bayeux', '14000', 'Caen', 49.1846, -0.3795, 'recu', 1, 0.8, ''], ['Salon Témoin', '3 rue du Général de Gaulle', '14123', 'Ifs', 49.1391, -0.3509, 'recu', 2, 6, ''], ['Chloé Essai', '17 rue de la Mer', '14470', 'Courseulles-sur-Mer', 49.3323, -0.4568, 'recu', 1, 1.2, 'Laisser au gardien si absente'], ['David Test', '6 route de Caen', '14120', 'Mondeville', 49.1745, -0.3222, 'cree', 1, 3, ''], ['Emma Spécimen', '11 rue Pasteur', '14200', 'Hérouville-Saint-Clair', 49.2043, -0.3255, 'cree', 1, 0.5, '']].forEach((c, i) => {
    const b = String(104729311 * (i + 1) % 1e9).padStart(9, '0'), id = 'CTR' + b + cleLuhn(b), e = ex[i % 2];
    const o = Object.fromEntries(TABLES.colis.map(k => [k, '']));
    D.colis.push({ ...o, id, ref: '#D' + (1001 + i), expediteur_id: e[0], exp_nom: e[1], exp_adresse: e[2], exp_cp: e[3], exp_ville: e[4], exp_tel: '0200000001', exp_lat: String(e[5]), exp_lon: String(e[6]), dest_nom: c[0], dest_adresse: c[1], dest_cp: c[2], dest_ville: c[3], lat: String(c[4]), lon: String(c[5]), statut: c[6], pieces: String(c[7]), poids: String(c[8]), instructions: c[9], dest_tel: '0600000000', signature: i === 1 ? 'oui' : 'non', created: n, updated: n });
    D.evenements.push({ id: 'e' + i, colis_id: id, date: n, statut: 'cree', public: 'Étiquette créée, en attente de prise en charge', note: '', auteur: 'Bureau' });
    if (c[6] === 'recu') D.evenements.push({ id: 'r' + i, colis_id: id, date: n, statut: 'recu', public: 'Colis reçu à notre dépôt', note: '', auteur: 'Réception' });
  });
  return D;
}

/* ---------- Codes : Code 128 (douchettes) et QR (téléphones) ---------- */
const C128 = '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232'.match(/.{6}/g);
function code128(txt, haut = 60) {
  const v = [104]; let B = true, i = 0; // B = texte, C = paires de chiffres (plus court)
  while (i < txt.length) {
    const ch = /^\d+/.exec(txt.slice(i)), paire = ch && ch[0].length >= 4 && ch[0].length % 2 === 0;
    if (paire) { if (B) { v.push(99); B = false; } for (const p of ch[0].match(/../g)) v.push(Number(p)); i += ch[0].length; }
    else { if (!B) { v.push(100); B = true; } v.push(txt.charCodeAt(i++) - 32); }
  }
  v.push(v.reduce((s, x, k) => s + x * (k || 1), 0) % 103);
  let x = 10, r = ''; (v.map(k => C128[k]).join('') + '2331112').split('').forEach((w, k) => { w = +w; if (k % 2 === 0) r += `M${x} 0h${w}v${haut}h-${w}z`; x += w; });
  return `<svg viewBox="0 0 ${x + 10} ${haut}" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Code-barres ${h(txt)}"><path d="${r}"/></svg>`;
}
function qrSvg(txt) { const q = qrcode(0, 'M'); q.addData(txt); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code de suivi"><path d="${d}"/></svg>`; }
const siteUrl = p => (p && /^https?:\/\//.test(p.site) ? p.site.replace(/\/+$/, '') : location.href.replace(/[?#].*$/, '').replace(/\/[^/]*$/, ''));
const EXT = /\.html$|^(localhost|127\.0\.0\.1)$/.test(location.hostname) || location.protocol === 'file:' ? '.html' : '';
const lienSuivi = (id, p) => siteUrl(p) + '/suivi' + (p && p.site ? '' : EXT) + '?n=' + id;
const telInt = t => { let n = String(t || '').replace(/[^\d+]/g, ''); if (n.startsWith('+')) return n.slice(1); if (n.startsWith('00')) return n.slice(2); return n.startsWith('0') ? '33' + n.slice(1) : n; };
