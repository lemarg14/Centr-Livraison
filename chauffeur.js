/* Application chauffeur. Fonctionne sans réseau : chaque action est gardée sur le téléphone puis envoyée dès que possible. */
let CLE = location.hash.slice(1); if (CLE) try { localStorage.setItem('ctl_ch', CLE); } catch {} else CLE = localStorage.getItem('ctl_ch') || '';
let V = null, Q = [], envoi = false, OUVERT = null, ERR = [];
const lisJ = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const kV = 'ctl_vue_' + CLE.slice(-8), kC = 'ctl_charge_' + CLE.slice(-8); let CH = lisJ(kC, {});

/* File d'attente dans IndexedDB (les photos sont trop lourdes pour localStorage) */
const base = new Promise((ok, ko) => { const r = indexedDB.open('ctl', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const idb = async (mode, f) => { const d = await base; return new Promise((ok, ko) => { const t = d.transaction('q', mode), r = f(t.objectStore('q')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ko(t.error); }); };

async function demarre() {
  if (!CLE) { $('#v').innerHTML = '<div class="carte"><b>Lien incomplet.</b><br>Ouvrez le lien envoyé par le bureau.</div>'; return; }
  V = lisJ(kV, null); try { Q = (await idb('readonly', s => s.getAll())).filter(o => o.cle === CLE); } catch {}
  if (V) { Q.forEach(applique); rendu(); } await synchro();
}
function etat() { const e = $('#etat'); e.className = Q.length ? 'att' : ''; e.textContent = Q.length ? `${Q.length} action${Q.length > 1 ? 's' : ''} à envoyer${navigator.onLine ? '' : ', en attente de réseau'}` : V ? (DEMO ? 'Mode démo' : 'Tout est envoyé') : ''; }
async function synchro() {
  if (envoi) return; envoi = true; let panne = false; const b = $('#maj'); b.disabled = true;
  try {
    let r;
    while (Q.length) {
      const o = Q[0];
      try { r = await api(o.action, { ...o.d, cle: CLE, quand: o.quand }); }
      catch (e) { if (!e.metier) throw e; ERR.push(e.message); } // refus définitif du serveur : affiché, pas renvoyé en boucle
      await idb('readwrite', s => s.delete(o.k)).catch(() => {}); Q.shift(); etat();
    }
    if (!r) r = await api('ch.vue', { cle: CLE });
    if (!Q.length) { V = r; localStorage.setItem(kV, JSON.stringify(V)); }
    if (!$('#dlg').open) rendu();
  } catch (e) { panne = true; if (e.metier) { V = null; $('#v').innerHTML = `<div class="carte avis mal">${h(e.message)}</div>`; } else if (!V) $('#v').innerHTML = `<div class="carte"><b>${h(e.message)}</b></div>`; }
  finally { envoi = false; b.disabled = false; etat(); if (Q.length && !panne) synchro(); } // une action ajoutée pendant l'envoi part tout de suite
}
/* Effet immédiat à l'écran, avant la réponse du serveur */
function applique(o) {
  const t = V?.tournees.find(t => t.id === o.d.tournee); if (!t) return; const A = JSON.parse(t.arrets || '[]');
  if (o.action === 'ch.demarrer' && t.statut === 'prevue') { t.statut = 'en_cours'; A.forEach(a => { if (a.t === 'L' && !a.f && !o.d.charges.includes(a.id) && !A.some(b => b.t === 'E' && b.id === a.id)) a.f = 'absent'; }); }
  if (o.action === 'ch.arret') { const a = A.find(a => a.t === o.d.t && a.id === o.d.id); if (a && !a.f) { a.f = o.d.resultat === 'ok' ? 'ok' : 'echec'; a.h = o.quand; if (a.t === 'E' && a.f === 'echec') { const l = A.find(b => b.t === 'L' && b.id === a.id); if (l) l.f = 'absent'; } } }
  if (o.action === 'ch.terminer') { t.statut = 'terminee'; A.forEach(a => { if (!a.f) a.f = 'absent'; }); }
  t.arrets = JSON.stringify(A);
}
async function agir(action, d) {
  const o = { k: Date.now() + '-' + Math.random().toString(36).slice(2), cle: CLE, action, d, quand: new Date().toISOString() };
  try { await idb('readwrite', s => s.add(o)); } catch { toast('Téléphone plein ou navigation privée : garde cette page ouverte jusqu\'à l\'envoi', true); }
  Q.push(o); applique(o); try { localStorage.setItem(kV, JSON.stringify(V)); } catch {} etat(); rendu(); synchro();
}
const A = t => JSON.parse(t.arrets || '[]').map(a => ({ ...a, c: V.colis.find(c => c.id === a.id) })).filter(a => a.c);
const lieu = a => { const c = a.c, E = a.t === 'E'; return E ? { nom: c.exp_nom || 'Expéditeur', adr: c.exp_adresse, cp: c.exp_cp, ville: c.exp_ville, tel: c.exp_tel, lat: c.exp_lat, lon: c.exp_lon } : { nom: c.dest_nom, adr: c.dest_adresse, cp: c.dest_cp, ville: c.dest_ville, tel: c.dest_tel, lat: c.lat, lon: c.lon }; };
const nbP = c => Number(c.pieces) || 1, aCharger = t => { const l = A(t), e = new Set(l.filter(a => a.t === 'E').map(a => a.id)); return l.filter(a => a.t === 'L' && !e.has(a.id)); };
const charges = id => CH[id] || [], complet = c => charges(c.id).length >= nbP(c);

function rendu() {
  if (!V) return; $('#qui').textContent = V.chauffeur; etat();
  const t = V.tournees.find(t => t.id === OUVERT) || V.tournees.find(t => t.statut === 'en_cours') || null, er = ERR.map(e => `<div class="avis mal" style="margin-bottom:10px">Action refusée : ${h(e)}</div>`).join('') + (ERR.length ? '<button class="btn" data-a="vu" style="margin-bottom:12px">J\'ai compris</button>' : '');
  if (!t) { $('#v').innerHTML = er + (V.tournees.length ? '<h1 style="margin:4px 0 14px">Mes tournées</h1>' + V.tournees.map(t => `<button class="ar" data-a="ouvre" data-id="${h(t.id)}"><div><b>${h(t.nom)}</b><br><span class="gris">${h(fJour(t.date))} · départ ${h(t.depart)} · ${A(t).length} arrêts</span></div>${pill(t.statut)}</button>`).join('') : '<div class="carte"><b>Aucune tournée pour le moment.</b><br>Elle apparaîtra ici dès que le bureau vous en attribue une.</div>'); return; }
  const l = A(t), reste = l.filter(a => !a.f), fait = l.length - reste.length, ret = V.tournees.length > 1 ? '<button class="lien" data-a="liste" style="margin-bottom:12px">← Mes tournées</button>' : '';
  if (t.statut === 'prevue') {
    const c = aCharger(t), n = c.filter(a => complet(a.c)).length, e = l.filter(a => a.t === 'E');
    $('#v').innerHTML = `${er}${ret}<div class="carte"><h1>${h(t.nom)}</h1><div class="gris">${h(fJour(t.date))} · départ ${h(t.depart)}${t.distance ? ` · ${h(t.distance)} km` : ''}${t.vehicule ? ' · ' + h(t.vehicule) : ''}</div></div>
    ${c.length ? `<div class="ligne"><h2>Chargement : ${n} sur ${c.length}</h2></div><button class="btn n gros" data-a="scanCh" data-t="${h(t.id)}" style="margin-bottom:12px">Scanner les colis</button>${[...c].reverse().map(a => `<label class="ar"><input type="checkbox" data-a="coche" data-id="${a.id}" ${complet(a.c) ? 'checked' : ''}><div><b>${h(a.c.dest_nom)}</b><br><span class="gris pt">${h(a.c.dest_ville)} · ${nbP(a.c) > 1 ? `${charges(a.id).length}/${nbP(a.c)} pièces` : '1 pièce'}${a.c.poids ? ' · ' + h(a.c.poids) + ' kg' : ''}</span></div></label>`).join('')}<p class="gris pt">Liste dans l'ordre de chargement : le dernier livré en premier.</p>` : ''}
    ${e.length ? `<p class="avis info">${e.length} colis à enlever pendant la tournée.</p>` : ''}<button class="btn p gros" data-a="depart" data-t="${h(t.id)}" ${l.length ? '' : 'disabled'}>Démarrer la tournée</button>`; return;
  }
  const s = reste[0], li = (a, i) => { const p = lieu(a); return `<button class="ar ${a.f ? 'f' : ''}" data-a="arret" data-t="${h(t.id)}" data-k="${a.t + a.id}" ${a.f ? 'disabled' : ''}><span class="n ${a.f === 'ok' ? 'ok' : a.f ? 'ko' : a.t}">${a.f === 'ok' ? '✓' : a.f ? '×' : i + 1}</span><div><b>${h(p.nom)}</b><br><span class="gris pt">${a.t === 'E' ? 'Enlèvement · ' : ''}${h(p.ville)}${a.f === 'absent' ? ' · non fait' : a.f === 'echec' ? ' · échec' : ''}</span></div><span class="num">${h(a.f ? (a.h ? heureDe(new Date(a.h)) : '') : a.eta || '')}</span></button>`; };
  $('#v').innerHTML = `${er}${ret}<div class="ligne" style="margin-top:0"><b>${h(t.nom)}</b><span class="num">${fait} sur ${l.length}</span></div><div class="jauge" aria-hidden="true"><i style="width:${l.length ? fait / l.length * 100 : 0}%"></i></div>${s && t.statut === 'en_cours' ? detail(t, s) : `<div class="carte"><h1>${t.statut === 'terminee' ? 'Tournée terminée' : 'Tous les arrêts sont faits'}</h1><p>${l.filter(a => a.f === 'ok').length} réussis, ${l.filter(a => a.f && a.f !== 'ok').length} non aboutis.</p>${t.statut === 'en_cours' ? `<button class="btn p gros" data-a="fin" data-t="${h(t.id)}">Terminer la tournée</button>` : ''}</div>`}<h2 style="margin:20px 0 10px">Tous les arrêts</h2>${l.map(li).join('')}${s && t.statut === 'en_cours' ? `<button class="btn mal gros" data-a="fin" data-t="${h(t.id)}" style="margin-top:12px">Arrêter la tournée maintenant</button>` : ''}`;
}
function detail(t, a, dlg) {
  const p = lieu(a), c = a.c, adr = `${p.adr}, ${p.cp} ${p.ville}`, dest = p.lat ? `${p.lat},${p.lon}` : adr, k = `data-t="${h(t.id)}" data-k="${a.t + a.id}"`;
  return `<section class="carte suiv"><div class="gris num">${dlg ? '' : 'Prochain arrêt · '}${a.t === 'E' ? 'Enlèvement' : 'Livraison'}${a.eta ? ' · prévu ' + h(a.eta) : ''}</div><h1>${h(p.nom)}</h1>${a.t === 'L' && c.dest_societe ? `<b>${h(c.dest_societe)}</b>` : ''}<div class="adr">${h(p.adr)}<br>${a.t === 'L' && c.dest_complement ? h(c.dest_complement) + '<br>' : ''}${h(p.cp)} ${h(p.ville)}</div>
  ${a.t === 'L' && c.instructions ? `<div class="cons">${h(c.instructions)}</div>` : ''}<p class="num">${h(fNum(c.id))}${c.ref ? ' · ' + h(c.ref) : ''}<br>${nbP(c)} pièce${nbP(c) > 1 ? 's' : ''}${c.poids ? ' · ' + h(c.poids) + ' kg' : ''}${a.t === 'L' && c.signature === 'oui' ? ' · <b>signature obligatoire</b>' : ''}${a.t === 'E' ? `<br>Pour ${h(c.dest_nom)}, ${h(c.dest_ville)}` : ''}</p>
  <div class="b2"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(dest)}">Maps</a><a class="btn" target="_blank" rel="noopener" href="https://waze.com/ul?navigate=yes&${p.lat ? 'll=' + encodeURIComponent(dest) : 'q=' + encodeURIComponent(adr)}">Waze</a>${p.tel ? `<a class="btn" href="tel:${h(p.tel.replace(/[^\d+]/g, ''))}">Appeler</a>` : ''}</div>
  <button class="btn p gros" data-a="${a.t === 'E' ? 'enleve' : 'livrer'}" ${k}>${a.t === 'E' ? 'Colis récupéré' : 'Livrer'}</button><button class="btn mal gros" data-a="echec" ${k} style="margin-top:8px">Impossible</button>${dlg ? '<button class="btn gros" data-a="ferme" style="margin-top:8px">Fermer</button>' : ''}</section>`;
}
const trouve = d => { const t = V.tournees.find(t => t.id === d.t); return { t, a: A(t).find(a => a.t + a.id === d.k) }; };
const ouvre = x => { const d = $('#dlg'); d.innerHTML = x; if (!d.open) d.showModal(); d.scrollTop = 0; }, ferme = () => $('#dlg').close();
$('#dlg').addEventListener('close', () => { camStop(); rendu(); });

/* ---------- Preuve de livraison ---------- */
let _pos = null; const position = () => { _pos = null; navigator.geolocation?.getCurrentPosition(p => _pos = p.coords, () => {}, { timeout: 8000, maximumAge: 60000, enableHighAccuracy: true }); };
async function reduit(f) { const u = URL.createObjectURL(f); try { const i = new Image(); i.src = u; await i.decode(); const r = Math.min(1, 1100 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * r; c.height = i.height * r; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .62); } finally { URL.revokeObjectURL(u); } }
function livrer(t, a) {
  let photo = '', signe = false; position(); const so = a.c.signature === 'oui';
  ouvre(`<form id="fl"><h1>Livrer à ${h(a.c.dest_nom)}</h1>${nbP(a.c) > 1 ? `<p class="cons">${nbP(a.c)} pièces à remettre</p>` : ''}<label class="ch" style="margin-top:12px">Remis à<input name="r" value="${h(a.c.dest_nom)}" required></label>
  <div class="ligne"><h2>Photo${so ? ' (facultative)' : ''}</h2></div><label class="btn gros">Prendre une photo<input type="file" accept="image/*" capture="environment" style="position:absolute;opacity:0;width:1px;height:1px"></label><img id="apercu" alt="Photo du colis livré" hidden>
  <div class="ligne"><h2>Signature${so ? ' obligatoire' : ''}</h2><button type="button" class="lien" id="eff">Effacer</button></div><canvas id="sig" aria-label="Zone de signature"></canvas>
  <p id="fe" class="avis mal" role="alert" hidden></p><button class="btn p gros" style="margin-top:14px">Valider la livraison</button><button type="button" class="btn gros" data-a="ferme" style="margin-top:8px">Retour</button></form>`);
  const c = $('#sig'), x = c.getContext('2d'), z = Math.min(devicePixelRatio || 1, 2); c.width = c.clientWidth * z; c.height = c.clientHeight * z; x.scale(z, z); x.lineWidth = 2.6; x.lineCap = x.lineJoin = 'round'; let pts = 0;
  const xy = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...xy(e)); c.onpointermove = e => { x.lineTo(...xy(e)); x.stroke(); if (++pts > 8) signe = true; }; }; c.onpointerup = c.onpointercancel = () => c.onpointermove = null;
  $('#eff').onclick = () => { x.clearRect(0, 0, c.width, c.height); signe = false; pts = 0; };
  $('#fl input[type=file]').onchange = async e => { if (!e.target.files[0]) return; try { photo = await reduit(e.target.files[0]); $('#apercu').src = photo; $('#apercu').hidden = false; } catch { toast('Photo illisible, reprends-la', true); } };
  $('#fl').onsubmit = e => { e.preventDefault(); const m = so && !signe ? 'Signature obligatoire pour ce colis.' : !photo && !signe ? 'Il faut une photo ou une signature.' : ''; if (m) { $('#fe').textContent = m; $('#fe').hidden = false; return; }
    const d = { tournee: t.id, t: 'L', id: a.id, resultat: 'ok', remis_a: e.target.r.value.trim(), photo, signature: signe ? c.toDataURL('image/png') : '', lat: _pos?.latitude || '', lon: _pos?.longitude || '' }; ferme(); agir('ch.arret', d); toast('Livraison validée'); };
}
function echec(t, a) {
  let photo = ''; position();
  ouvre(`<form id="fl"><h1>Que s'est-il passé ?</h1><div class="mot">${V.motifs.map(m => `<label><input type="radio" name="m" value="${h(m)}" required>${h(m)}</label>`).join('')}</div><label class="ch">Précision pour le bureau (facultatif)<textarea name="n"></textarea></label>${a.t === 'L' ? '<label class="btn gros" style="margin-top:10px">Ajouter une photo<input type="file" accept="image/*" capture="environment" style="position:absolute;opacity:0;width:1px;height:1px"></label><img id="apercu" alt="Photo" hidden>' : ''}<button class="btn n gros" style="margin-top:14px">Confirmer</button><button type="button" class="btn gros" data-a="ferme" style="margin-top:8px">Retour</button></form>`);
  const i = $('#fl input[type=file]'); if (i) i.onchange = async e => { try { photo = await reduit(e.target.files[0]); $('#apercu').src = photo; $('#apercu').hidden = false; } catch {} };
  $('#fl').onsubmit = e => { e.preventDefault(); const d = { tournee: t.id, t: a.t, id: a.id, resultat: 'echec', motif: e.target.m.value, note: e.target.n.value.trim(), photo, lat: _pos?.latitude || '', lon: _pos?.longitude || '' }; ferme(); agir('ch.arret', d); };
}

/* ---------- Scan au chargement ---------- */
let flux = null, boucle = 0; const camStop = () => { clearTimeout(boucle); flux?.getTracks().forEach(t => t.stop()); flux = null; };
function pointe(t, txt) {
  const l = lireCode(txt); if (!l) return ['Ce n\'est pas une étiquette de colis', 'mal']; const a = aCharger(t).find(a => a.id === l.id); if (!a) return ['Ce colis n\'est pas dans cette tournée', 'mal'];
  const n = nbP(a.c), s = new Set(charges(a.id)); if (n > 1 && !l.piece) return [`${a.c.dest_nom} : ${n} pièces, scanne le code-barres ou coche la liste`, '']; const p = l.piece || 1; if (p > n) return ['Numéro de pièce inconnu', 'mal'];
  const dj = s.has(p); s.add(p); CH[a.id] = [...s]; localStorage.setItem(kC, JSON.stringify(CH)); navigator.vibrate?.(60); const c = aCharger(t);
  return [`${a.c.dest_nom}${n > 1 ? ` : ${s.size}/${n} pièces` : ''}${dj ? ' (déjà scanné)' : ''} · ${c.filter(a => complet(a.c)).length} colis sur ${c.length}`, 'ok'];
}
async function scan(t) {
  ouvre(`<h1>Scanner les colis</h1><div id="cam" style="margin:12px 0"><video playsinline muted></video></div><p id="sm" class="avis info" role="status" aria-live="assertive">Vise le QR code ou le code-barres de l'étiquette.</p><form id="sf" style="display:flex;gap:8px"><input class="saisie" name="n" placeholder="Ou tape le numéro CTR…" aria-label="Numéro du colis" autocomplete="off"><button class="btn n">OK</button></form><button class="btn p gros" data-a="ferme" style="margin-top:12px">Terminé</button>`);
  const dit = r => { const s = $('#sm'); if (s) { s.textContent = r[0]; s.className = 'avis ' + r[1]; } }; $('#sf').onsubmit = e => { e.preventDefault(); dit(pointe(t, e.target.n.value)); e.target.reset(); };
  const v = $('#cam video'); let der = '', quand = 0, det = null;
  try { const f = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); if (!v.isConnected || !$('#dlg').open) return f.getTracks().forEach(t => t.stop()); flux = f; v.srcObject = flux; await v.play(); } catch { $('#cam')?.remove(); return dit(['Caméra indisponible : tape le numéro ou coche la liste.', '']); }
  try { if (window.BarcodeDetector && (await BarcodeDetector.getSupportedFormats()).includes('code_128')) det = new BarcodeDetector({ formats: ['qr_code', 'code_128'] }); } catch {}
  if (!det) try { await charge('jsqr'); } catch { return dit(['Scan indisponible sans réseau : tape le numéro ou coche la liste.', '']); }
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  (async function tour() { if (!flux) return; let txt = ''; try { if (det) { const r = await det.detect(v), k = r.map(b => b.rawValue); txt = k.find(z => lireCode(z)?.piece) || k.find(lireCode) || ''; } else { c.width = 640; c.height = 640 * v.videoHeight / v.videoWidth || 480; x.drawImage(v, 0, 0, c.width, c.height); txt = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data || ''; } } catch {} if (txt && (txt !== der || Date.now() - quand > 2500)) { der = txt; quand = Date.now(); dit(pointe(t, txt)); } boucle = setTimeout(tour, 150); })();
}
const ACT = {
  vu: () => { ERR = []; rendu(); }, ouvre: d => { OUVERT = d.id; rendu(); scrollTo(0, 0); }, liste: () => { OUVERT = null; const t = V.tournees.find(t => t.statut === 'en_cours'); if (t) { $('#v').innerHTML = V.tournees.map(t => `<button class="ar" data-a="ouvre" data-id="${h(t.id)}"><div><b>${h(t.nom)}</b><br><span class="gris">${h(fJour(t.date))}</span></div>${pill(t.statut)}</button>`).join(''); } else rendu(); }, ferme,
  coche: (d, b) => { const c = V.colis.find(c => c.id === d.id); CH[d.id] = b.checked ? Array.from({ length: nbP(c) }, (_, i) => i + 1) : []; localStorage.setItem(kC, JSON.stringify(CH)); rendu(); },
  scanCh: d => scan(V.tournees.find(t => t.id === d.t)),
  depart: d => { const t = V.tournees.find(t => t.id === d.t), c = aCharger(t), m = c.filter(a => !complet(a.c)), autre = V.tournees.find(x => x.statut === 'en_cours'); if (autre) return toast('Termine d\'abord la tournée « ' + autre.nom + ' »', true); if (c.length && m.length === c.length && !A(t).some(a => a.t === 'E')) return toast('Scanne ou coche d\'abord les colis chargés', true); if (!confirm(m.length ? `${m.length} colis non chargé(s) :\n${m.slice(0, 8).map(a => '- ' + a.c.dest_nom).join('\n')}\n\nIls seront retirés de la tournée. Démarrer ?` : 'Tout est chargé. Démarrer la tournée ?')) return; OUVERT = t.id; const ids = c.filter(a => complet(a.c)).map(a => a.id); ids.forEach(i => delete CH[i]); localStorage.setItem(kC, JSON.stringify(CH)); agir('ch.demarrer', { tournee: t.id, charges: ids }); scrollTo(0, 0); },
  arret: d => { const { t, a } = trouve(d); if (t.statut === 'en_cours') ouvre(detail(t, a, true)); },
  livrer: d => { const { t, a } = trouve(d); if (A(t).some(b => b.t === 'E' && b.id === a.id && !b.f)) return toast('Ce colis doit d\'abord être enlevé', true); livrer(t, a); },
  enleve: d => { const { t, a } = trouve(d); if (!confirm(`${nbP(a.c)} pièce(s) récupérée(s) chez ${a.c.exp_nom || 'l\'expéditeur'} ?`)) return; if ($('#dlg').open) ferme(); agir('ch.arret', { tournee: t.id, t: 'E', id: a.id, resultat: 'ok' }); },
  echec: d => { const { t, a } = trouve(d); echec(t, a); },
  fin: d => { const t = V.tournees.find(t => t.id === d.t), n = A(t).filter(a => !a.f).length; if (confirm(n ? `${n} arrêt(s) pas encore fait(s). Les colis repasseront au dépôt. Arrêter la tournée ?` : 'Terminer la tournée ?')) agir('ch.terminer', { tournee: t.id }); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](b.dataset, b); });
$('#maj').onclick = synchro; addEventListener('online', synchro); addEventListener('offline', etat);
document.addEventListener('visibilitychange', () => { if (!document.hidden) synchro(); }); setInterval(() => { if (!document.hidden && (Q.length || !$('#dlg').open)) synchro(); }, 45000);
if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
demarre();
