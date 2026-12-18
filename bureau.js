/* Interface bureau : accueil, colis, réception, tournées, réglages. */
let BD = null, ED = null, SEL = new Set(), F = { q: '', s: 'actifs' }, RECEP = [];
const tri = (k, d = 1) => (a, b) => (a[k] < b[k] ? -d : a[k] > b[k] ? d : 0);
const arr = t => { try { return JSON.parse(t.arrets || '[]').map(a => ({ ...a, c: BD.colis.find(c => c.id === a.id) })).filter(a => a.c); } catch { return []; } };
const colis = id => BD.colis.find(c => c.id === id), chauf = id => BD.chauffeurs.find(c => c.id === id)?.nom || '';
const prisDans = (id, type) => BD.tournees.find(t => t.statut !== 'terminee' && arr(t).some(a => a.id === id && a.t === type && !a.f));
const aPlanifier = () => BD.colis.filter(c => ['recu', 'echec'].includes(c.statut) && !prisDans(c.id, 'L'));
const aEnlever = () => BD.colis.filter(c => c.statut === 'cree' && !prisDans(c.id, 'E'));

async function fais(action, data, msg) {
  const r = await api(action, data);
  for (const t in r.maj || {}) { if (!BD[t]) continue; for (const x of r.maj[t]) { const i = BD[t].findIndex(y => y.id === x.id); i < 0 ? BD[t].push(x) : BD[t][i] = x; } }
  for (const t in r.suppr || {}) if (BD[t]) BD[t] = BD[t].filter(x => !r.suppr[t].includes(x.id));
  if (r.params) BD.params = r.params;
  if (msg) toast(msg); return r;
}
/* Exécute une action de bouton : bloque le bouton, affiche l'erreur s'il y en a une */
async function garde(btn, f) { if (btn) btn.disabled = true; try { return await f(); } catch (e) { toast(e.message, true); if (e.auth) cleEcran(); } finally { if (btn) btn.disabled = false; } }
async function recharge(silence) {
  $('#sync').textContent = 'Synchronisation…';
  try { BD = (await api('tout')).data; $('#sync').textContent = DEMO ? 'Mode démo' : 'À jour · ' + heureDe(new Date()); if (!silence || !enSaisie()) rendu(); }
  catch (e) { $('#sync').textContent = 'Hors ligne, réessayer'; if (e.auth) cleEcran(); else if (!BD) $('#vue').innerHTML = `<div class="avis mal">${h(e.message)}</div><p><button class="btn" data-a="sync">Réessayer</button></p>`; else if (!silence) toast(e.message, true); }
}
const enSaisie = () => $('#dlg').open || ED || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) || SEL.size;

function cleEcran() {
  $('#vue').innerHTML = `<form class="ent" id="fcle"><h1>Connexion</h1><p class="gris">Saisis la clé d'accès affichée par la fonction « installer » dans Apps Script.</p><label class="ch">Clé d'accès<input name="cle" type="password" required autocomplete="current-password"></label><p><button class="btn p gros">Entrer</button></p></form>`;
  $('#fcle').onsubmit = e => { e.preventDefault(); localStorage.setItem('ctl_cle', e.target.cle.value.trim()); recharge(); };
}

/* ---------- Navigation ---------- */
const VUES = { accueil: ['Accueil', vAccueil], colis: ['Colis', vColis], reception: ['Réception', vReception], tournees: ['Tournées', vTournees], reglages: ['Réglages', vReglages] };
const route = () => { const [v, id] = location.hash.slice(1).split('/'); return { v: v === 'tournee' || VUES[v] ? v : 'accueil', id }; };
function nav() { const { v } = route(), n = { colis: aPlanifier().length }; $('#nav').innerHTML = Object.entries(VUES).map(([k, [l]]) => `<a href="#${k}" ${v === k || (v === 'tournee' && k === 'tournees') ? 'aria-current="page"' : ''}>${l}${n[k] ? `<b aria-label="${n[k]} à planifier">${n[k]}</b>` : ''}</a>`).join(''); }
function rendu() { if (!BD) return; const { v, id } = route(); nav(); if (v !== 'tournee') ED = null; (v === 'tournee' ? () => vTournee(id) : VUES[v][1])(); }
let _hash = location.hash;
addEventListener('hashchange', () => { if (ED?.modif && !location.hash.startsWith('#tournee/' + (ED.id || 'x')) && !confirm('Quitter sans enregistrer la tournée ?')) { history.replaceState(null, '', _hash); nav(); return; } _hash = location.hash; ED = null; SEL.clear(); rendu(); scrollTo(0, 0); });
addEventListener('beforeunload', e => { if (ED?.modif) e.preventDefault(); });
const vide = (t, d, b = '') => `<div class="boite vide"><b>${t}</b>${d}${b ? '<br>' + b : ''}</div>`;

/* ---------- Accueil ---------- */
function carteTour(t) {
  const a = arr(t), ok = a.filter(x => x.f === 'ok').length, k = a.filter(x => x.f && x.f !== 'ok').length, n = a.length || 1;
  return `<a class="tour" href="#tournee/${h(t.id)}"><div class="t"><h2>${h(t.nom)}</h2>${pill(t.statut)}<span class="num">${t.statut === 'prevue' ? `Départ ${h(t.depart)}` : `${ok + k} sur ${a.length} faits`}</span></div><div class="gris pt">${h(fJour(t.date))} · ${h(chauf(t.chauffeur_id) || 'Chauffeur à choisir')} · ${a.length} arrêt${a.length > 1 ? 's' : ''}${t.distance ? ` · ${h(t.distance)} km` : ''}</div>${t.statut !== 'prevue' ? `<div class="jauge" aria-hidden="true"><i style="width:${ok / n * 100}%"></i><i class="k" style="width:${k / n * 100}%"></i></div>` : ''}</a>`;
}
function vAccueil() {
  const j = AUJ(), ts = BD.tournees.filter(t => t.date === j || t.statut === 'en_cours' || (t.statut === 'prevue' && t.date < j)).sort(tri('depart')), pl = aPlanifier(), ech = pl.filter(c => c.statut === 'echec'), enl = aEnlever(), sans = BD.colis.filter(c => ['cree', 'recu', 'echec'].includes(c.statut) && !aPos(c));
  const f = [[ech.length, 'à reprogrammer après un échec', 'echec'], [pl.length - ech.length, 'au dépôt, à mettre dans une tournée', 'aplanifier'], [enl.length, 'à enlever chez l\'expéditeur ou à réceptionner', 'cree'], [sans.length, 'avec une adresse à vérifier', 'sansadr']].filter(x => x[0]);
  $('#vue').innerHTML = `<div class="tete"><h1>${h(fJour(j).replace(/^./, x => x.toUpperCase()))}</h1><div class="d"><button class="btn" data-a="tourneeNeuve">Nouvelle tournée</button><button class="btn p" data-a="colisNeuf">Nouveau colis</button></div></div>
  ${DEMO ? '<p class="avis info">Mode démo : les colis sont fictifs et restent dans ce navigateur. Le guide LISEZ-MOI explique comment brancher ta Google Sheet.</p>' : ''}
  <section class="boite" style="background:none;border:0;padding:0"><h2>Tournées du jour</h2>${ts.map(carteTour).join('') || vide('Aucune tournée aujourd\'hui', 'Regroupe les colis au dépôt et calcule le meilleur trajet.', '<button class="btn p" data-a="tourneeNeuve">Créer une tournée</button>')}</section>
  <section><h2 style="margin-bottom:12px">À faire</h2><div class="faire">${f.map(x => `<a href="#colis" data-a="filtre" data-s="${x[2]}"><b class="num">${x[0]}</b><span>colis ${x[1]}</span><span aria-hidden="true" style="flex:none">→</span></a>`).join('') || '<div class="avis ok">Rien en attente.</div>'}</div></section>`;
}

/* ---------- Colis ---------- */
const FIL = { actifs: ['En cours', c => !['livre', 'retour', 'annule'].includes(c.statut)], aplanifier: ['À planifier', c => ['recu', 'echec'].includes(c.statut) && !prisDans(c.id, 'L')], cree: ['Pas encore reçus', c => c.statut === 'cree'], en_livraison: ['En livraison', c => c.statut === 'en_livraison'], echec: ['Échecs', c => c.statut === 'echec'], livre: ['Livrés', c => c.statut === 'livre'], sansadr: ['Adresse à vérifier', c => ['cree', 'recu', 'echec'].includes(c.statut) && !aPos(c)], tous: ['Tous', () => true] };
function listeColis() { const q = F.q.toLowerCase().replace(/\s/g, ''); return BD.colis.filter(c => q ? [c.id, c.ref, c.dest_nom, c.dest_societe, c.dest_ville, c.dest_cp, c.dest_tel, c.exp_nom].join('|').toLowerCase().replace(/\s/g, '').includes(q) : FIL[F.s][1](c)).sort(tri('created', -1)); }
function vColis() {
  $('#vue').innerHTML = `<div class="tete"><h1>Colis</h1><div class="d"><button class="btn" data-a="importer">Importer un CSV</button><button class="btn p" data-a="colisNeuf">Nouveau colis</button></div></div>
  <div class="filtres"><input class="saisie" id="q" type="search" aria-label="Rechercher un colis" placeholder="N°, nom, ville, référence…" value="${h(F.q)}">${Object.entries(FIL).map(([k, [l]]) => `<button class="puce" data-a="filtre" data-s="${k}" aria-pressed="${F.s === k && !F.q}">${l}</button>`).join('')}</div><div id="lc"></div>`;
  $('#q').oninput = e => { F.q = e.target.value; SEL.clear(); lignesColis(); }; lignesColis();
}
function lignesColis() {
  const l = listeColis(), v = l.slice(0, 200);
  $('#lc').innerHTML = (v.length ? `<table class="l"><thead><tr><th><input type="checkbox" data-a="toutSel" aria-label="Tout sélectionner" ${v.every(c => SEL.has(c.id)) ? 'checked' : ''}></th><th>Destinataire</th><th>Statut</th><th>Numéro</th><th>Expéditeur</th><th>Prévu</th></tr></thead><tbody>${v.map(c => { const t = prisDans(c.id, 'L'); return `<tr><td><input type="checkbox" data-a="sel" data-id="${c.id}" aria-label="Sélectionner ${h(c.dest_nom)}" ${SEL.has(c.id) ? 'checked' : ''}></td><td><button class="lien" data-a="fiche" data-id="${c.id}">${h(c.dest_nom)}</button><div class="pt gris">${h(c.dest_cp)} ${h(c.dest_ville)}${!aPos(c) && !['livre', 'annule', 'retour'].includes(c.statut) ? ' · <b style="color:var(--mal)">adresse à vérifier</b>' : ''}</div></td><td>${pill(c.statut)}</td><td class="num pt">${h(fNum(c.id))}<div class="gris">${h(c.ref)}</div></td><td class="pt">${h(c.exp_nom)}</td><td class="pt">${t ? h(t.nom) + ' · ' + h(fJour(t.date, { day: 'numeric', month: 'short' })) : h(fJour(c.date_prevue, { day: 'numeric', month: 'short' }))}</td></tr>`; }).join('')}</tbody></table>${l.length > 200 ? `<p class="gris">200 premiers affichés sur ${l.length}. Affine la recherche pour voir les autres.</p>` : ''}` : vide('Aucun colis ici', F.q ? 'Aucun résultat pour cette recherche.' : 'Crée un colis ou change de filtre.'))
    + (SEL.size ? `<div class="lot"><b>${SEL.size} sélectionné${SEL.size > 1 ? 's' : ''}</b><button class="btn s p" data-a="impr">Imprimer les étiquettes</button><button class="btn s" data-a="selTournee">Créer une tournée</button><button class="btn s" data-a="selRecu">Marquer au dépôt</button><button class="btn s" data-a="selVide">Annuler</button></div>` : '');
}
const ouvre = html => { const d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; };
const ferme = () => $('#dlg').close();
const tete = t => `<div class="dt"><h1>${t}</h1><button class="btn s x" type="button" data-a="ferme">Fermer</button></div>`;
const chp = (l, n, v = '', x = '', cl = '') => `<label class="ch ${cl}">${l}<input name="${n}" value="${h(v)}" ${x}></label>`;

/* Champ adresse avec propositions : choisir une proposition donne une position exacte */
function brancheAdresse(form, pre, lat, lon) {
  const i = form.elements[pre + 'adresse'], w = i.closest('.sug'); let t, n = 0;
  const efface = () => { $('ul', w)?.remove(); };
  ['adresse', 'cp', 'ville'].forEach(k => form.elements[pre + k].addEventListener('input', () => { form.elements[lat].value = form.elements[lon].value = ''; }));
  i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { const k = ++n, r = await cherche(i.value + ' ' + form.elements[pre + 'ville'].value).catch(() => []); if (k !== n || document.activeElement !== i) return; efface(); if (!r.length) return; const u = document.createElement('ul'); u.innerHTML = r.map((a, j) => `<li><button type="button" data-j="${j}">${h(a.label)}</button></li>`).join(''); u.onclick = e => { const a = r[e.target.dataset.j]; if (!a) return; i.value = a.adresse; form.elements[pre + 'cp'].value = a.cp; form.elements[pre + 'ville'].value = a.ville; form.elements[lat].value = a.lat; form.elements[lon].value = a.lon; efface(); }; w.append(u); }, 300); });
  w.addEventListener('focusout', () => setTimeout(() => { if (!w.contains(document.activeElement)) efface(); }, 150));
}
const chAdr = (pre, v, lat, lon) => `<div class="sug tt">${chp('Adresse', pre + 'adresse', v[pre + 'adresse'], 'required autocomplete="off" placeholder="Commence à taper, puis choisis"')}</div>${chp('Code postal', pre + 'cp', v[pre + 'cp'], 'required inputmode="numeric"')}${chp('Ville', pre + 'ville', v[pre + 'ville'], 'required')}<input type="hidden" name="${lat}" value="${h(v[lat])}"><input type="hidden" name="${lon}" value="${h(v[lon])}">`;
const optExp = id => `<option value="">Saisir un expéditeur</option>` + BD.expediteurs.map(e => `<option value="${h(e.id)}" ${e.id === id ? 'selected' : ''}>${h(e.nom)}</option>`).join('');
const champsForm = f => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()]));

function formColis(c) {
  const neuf = !c, dern = localStorage.getItem('ctl_exp') || ''; c = c || { pieces: 1, signature: 'non', expediteur_id: BD.expediteurs.some(e => e.id === dern) ? dern : '' };
  if (neuf && c.expediteur_id) remplitExp(c, c.expediteur_id);
  ouvre(`<form id="fc">${tete(neuf ? 'Nouveau colis' : 'Modifier ' + h(fNum(c.id)))}<div class="dc">
  <fieldset><legend>Destinataire</legend><div class="grille">${chp('Nom', 'dest_nom', c.dest_nom, 'required')}${chp('Société (facultatif)', 'dest_societe', c.dest_societe)}${chAdr('dest_', c, 'lat', 'lon')}${chp('Complément (bâtiment, étage…)', 'dest_complement', c.dest_complement, '', 'tt')}${chp('Téléphone', 'dest_tel', c.dest_tel, 'type="tel"')}${chp('Email', 'dest_email', c.dest_email, 'type="email"')}${chp('Consignes pour le chauffeur', 'instructions', c.instructions, 'placeholder="Code portail, horaires…"', 'tt')}</div></fieldset>
  <fieldset><legend>Colis</legend><div class="grille">${chp('Nombre de pièces', 'pieces', c.pieces, 'type="number" min="1" max="99" required')}${chp('Poids total (kg)', 'poids', c.poids, 'inputmode="decimal"')}${chp('Ta référence', 'ref', c.ref, 'placeholder="N° de commande"')}${chp('Livraison souhaitée le', 'date_prevue', c.date_prevue, 'type="date"')}${chp('Contenu (facultatif)', 'contenu', c.contenu, '', 'tt')}<label class="cocher tt"><input type="checkbox" name="signature" value="oui" ${c.signature === 'oui' ? 'checked' : ''}>Signature obligatoire à la livraison</label></div></fieldset>
  <fieldset><legend>Expéditeur</legend><div class="grille"><label class="ch tt">Expéditeur enregistré<select name="expediteur_id">${optExp(c.expediteur_id)}</select></label>${chp('Nom', 'exp_nom', c.exp_nom, 'required')}${chp('Téléphone', 'exp_tel', c.exp_tel, 'type="tel"')}${chAdr('exp_', c, 'exp_lat', 'exp_lon')}</div></fieldset>
  <p id="ferr" class="avis mal" role="alert" hidden></p></div>
  <div class="dp">${neuf ? '<button class="btn" name="go" value="seul">Créer</button><button class="btn p" name="go" value="impr">Créer et imprimer l\'étiquette</button>' : '<button class="btn p">Enregistrer</button>'}</div></form>`);
  const f = $('#fc'); brancheAdresse(f, 'dest_', 'lat', 'lon'); brancheAdresse(f, 'exp_', 'exp_lat', 'exp_lon');
  f.elements.expediteur_id.onchange = e => { const o = {}; remplitExp(o, e.target.value); for (const k in o) f.elements[k].value = o[k]; };
  f.onsubmit = async e => {
    e.preventDefault(); const b = e.submitter, v = champsForm(f); v.signature = v.signature || 'non'; b.disabled = true; $('#ferr').hidden = true;
    try {
      if (!v.lat) { const p = await place(v.dest_adresse, v.dest_cp, v.dest_ville); if (p) { v.lat = p.lat; v.lon = p.lon; } }
      if (!v.exp_lat) { const p = await place(v.exp_adresse, v.exp_cp, v.exp_ville); if (p) { v.exp_lat = p.lat; v.exp_lon = p.lon; } }
      if (neuf) { localStorage.setItem('ctl_exp', v.expediteur_id); const r = await fais('colis.creer', { colis: [v] }, 'Colis créé'); ferme(); rendu(); if (!v.lat) toast('Colis créé, mais adresse introuvable sur la carte : vérifie-la', true); if (b.value === 'impr') await imprimeEtiquettes([colis(r.ids[0])], BD.params); else fiche(r.ids[0]); }
      else { await fais('colis.modifier', { id: c.id, colis: v }, 'Colis modifié'); rendu(); fiche(c.id); }
    } catch (x) { $('#ferr').textContent = x.message; $('#ferr').hidden = false; $('#ferr').scrollIntoView({ block: 'nearest' }); } finally { b.disabled = false; }
  };
}
function remplitExp(o, id) { const e = BD.expediteurs.find(x => x.id === id) || {}; Object.assign(o, { exp_nom: e.nom || '', exp_adresse: e.adresse || '', exp_cp: e.cp || '', exp_ville: e.ville || '', exp_tel: e.tel || '', exp_lat: e.lat || '', exp_lon: e.lon || '' }); }

async function fiche(id) {
  const c = colis(id); if (!c) return; const fini = ['livre', 'retour', 'annule'].includes(c.statut), url = lienSuivi(id, BD.params), t = prisDans(id, 'L') || prisDans(id, 'E');
  const msg = `Bonjour ${c.dest_nom}, voici le suivi de votre colis${c.exp_nom ? ' envoyé par ' + c.exp_nom : ''} : ${url}`;
  ouvre(`${tete(h(c.dest_nom))}<div class="dc"><p style="margin-top:0">${pill(c.statut)} <b class="num">${h(fNum(id))}</b> ${h(c.ref)}</p>
  <div class="grille"><div class="boite" style="margin:0"><h3>Destinataire</h3>${h(c.dest_societe)}${c.dest_societe ? '<br>' : ''}${h(c.dest_adresse)}<br>${c.dest_complement ? h(c.dest_complement) + '<br>' : ''}${h(c.dest_cp)} ${h(c.dest_ville)}<br>${h(c.dest_tel)} ${h(c.dest_email)}${c.instructions ? `<p style="margin-bottom:0"><b>${h(c.instructions)}</b></p>` : ''}${!fini && !aPos(c) ? '<p class="avis mal" style="margin-bottom:0">Adresse non trouvée sur la carte. Modifie-la et choisis une proposition.</p>' : ''}</div>
  <div class="boite" style="margin:0"><h3>Colis</h3>${h(c.pieces)} pièce(s)${c.poids ? ' · ' + h(c.poids) + ' kg' : ''}<br>${h(c.contenu)}${c.contenu ? '<br>' : ''}Expéditeur : ${h(c.exp_nom)}<br>${c.signature === 'oui' ? '<b>Signature obligatoire</b><br>' : ''}${t ? `Tournée : <a href="#tournee/${h(t.id)}" data-a="ferme"><b>${h(t.nom)}</b></a>` : ''}</div></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0"><button class="btn p" data-a="impr1" data-id="${id}">Imprimer l'étiquette</button><a class="btn" href="${h(url)}" target="_blank" rel="noopener">Page de suivi</a><button class="btn" data-a="copie" data-t="${h(url)}">Copier le lien</button>${c.dest_tel ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${telInt(c.dest_tel)}?text=${encodeURIComponent(msg)}">WhatsApp</a>` : ''}</div>
  ${c.remis_a || c.preuve_photo || c.preuve_signature ? `<div class="boite"><h3>Preuve de livraison</h3>${c.remis_a ? `<p>Remis à ${h(c.remis_a)}</p>` : ''}${[['preuve_photo', 'Photo'], ['preuve_signature', 'Signature']].filter(x => c[x[0]]).map(([k, l]) => /^data:image/.test(c[k]) ? `<img src="${h(c[k])}" alt="${l}" style="max-height:150px;max-width:100%;border:1px solid var(--trait);border-radius:8px;margin-right:8px">` : `<a class="btn s" href="${h(c[k])}" target="_blank" rel="noopener">${l}</a> `).join('')}</div>` : ''}
  <div class="boite"><h3 style="margin-bottom:10px">Historique</h3><div id="hist" class="gris">Chargement…</div></div></div>
  ${fini ? '' : `<div class="dp"><button class="btn mal g" data-a="statut" data-id="${id}" data-s="annule">Annuler l'envoi</button>${c.statut !== 'cree' ? `<button class="btn" data-a="statut" data-id="${id}" data-s="retour">Retour expéditeur</button>` : `<button class="btn" data-a="statut" data-id="${id}" data-s="recu">Marquer au dépôt</button>`}<button class="btn" data-a="statut" data-id="${id}" data-s="livre">Marquer livré</button><button class="btn n" data-a="modif" data-id="${id}">Modifier</button></div>`}`);
  try { const e = (await api('colis.detail', { id })).evenements; if ($('#hist')) $('#hist').outerHTML = `<ol class="fil">${e.map(x => `<li><b>${h(x.public || 'Note interne')}</b><div class="pt gris">${h(fDate(x.date))} · ${h(x.auteur)}</div>${x.note ? `<div class="pt">${h(x.note)}</div>` : ''}</li>`).join('')}</ol>`; } catch (e) { if ($('#hist')) $('#hist').textContent = e.message; }
}

/* ---------- Import CSV (export Shopify ou tableau maison) ---------- */
const COLS = { ref: ['name', 'reference', 'ref', 'commande', 'numero'], dest_nom: ['shippingname', 'nom', 'destinataire'], dest_societe: ['shippingcompany', 'societe', 'entreprise'], dest_adresse: ['shippingaddress1', 'shippingstreet', 'adresse'], dest_complement: ['shippingaddress2', 'complement'], dest_cp: ['shippingzip', 'codepostal', 'cp'], dest_ville: ['shippingcity', 'ville'], dest_tel: ['shippingphone', 'telephone', 'tel', 'phone'], dest_email: ['email', 'mail'], instructions: ['notes', 'consignes', 'instructions'], poids: ['poids', 'poidskg'], pieces: ['pieces', 'nbpieces', 'nbcolis'] };
const sansAcc = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function lisCsv(t) {
  t = t.replace(/^\uFEFF/, ''); const l1 = t.split('\n')[0], sep = [';', ',', '\t'].sort((a, b) => l1.split(b).length - l1.split(a).length)[0], R = []; let r = [], c = '', g = false;
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (g) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else g = false; } else c += x; } else if (x === '"') g = true; else if (x === sep) { r.push(c); c = ''; } else if (x === '\n') { r.push(c); R.push(r); r = []; c = ''; } else if (x !== '\r') c += x; }
  if (c || r.length) { r.push(c); R.push(r); }
  const hd = (R.shift() || []).map(sansAcc), ix = {}; for (const k in COLS) { const a = COLS[k].find(a => hd.includes(a)); if (a) ix[k] = hd.indexOf(a); }
  if (ix.dest_nom === undefined || ix.dest_adresse === undefined || ix.dest_cp === undefined) throw new Error('Colonnes introuvables. Il faut au moins : nom, adresse, code postal, ville.');
  const vus = new Set(), out = [];
  for (const l of R) { const o = {}; for (const k in ix) o[k] = (l[ix[k]] || '').trim().replace(/^'/, ''); if (!o.dest_adresse) continue; /* lignes d'articles Shopify sans adresse */ if (o.ref && vus.has(o.ref)) continue; vus.add(o.ref); if (/^\d{4}$/.test(o.dest_cp)) o.dest_cp = '0' + o.dest_cp; /* Excel mange le 0 de 06000 */ o.poids = (o.poids || '').replace(',', '.'); o.pieces = o.pieces || '1'; out.push(o); }
  return out;
}
function formImport() {
  let L = [];
  ouvre(`<form id="fi">${tete('Importer un CSV')}<div class="dc"><p>Export de commandes Shopify, ou tableau avec les colonnes : <b>ref, nom, adresse, complement, cp, ville, tel, email, consignes, poids, pieces</b>.</p><div class="grille"><label class="ch tt">Fichier CSV<input type="file" accept=".csv,text/csv" required></label><label class="ch tt">Expéditeur de tous ces colis<select name="e" required>${optExp(localStorage.getItem('ctl_exp')).replace('Saisir un expéditeur', 'Choisir…')}</select></label></div><div id="ires" style="margin-top:12px"></div></div><div class="dp"><button class="btn p" disabled>Importer</button></div></form>`);
  const f = $('#fi'), b = $('.dp .btn', f);
  $('input', f).onchange = async e => { b.disabled = true; try { const t = lisCsv(await e.target.files[0].text()), ko = t.filter(c => !c.dest_nom || !c.dest_cp || !c.dest_ville), ok = t.filter(c => !ko.includes(c)), dj = ok.filter(c => c.ref && BD.colis.some(x => x.ref === c.ref && x.statut !== 'annule')); L = ok.filter(c => !dj.includes(c)); $('#ires').innerHTML = `<p class="avis ${L.length ? 'ok' : ''}">${L.length} colis à importer${dj.length ? ` · ${dj.length} déjà présents, ignorés` : ''}${ko.length ? ` · ${ko.length} incomplets, ignorés (${h(ko.slice(0, 5).map(c => c.ref || c.dest_nom || '?').join(', '))})` : ''}</p>${L.slice(0, 5).map(c => `<div class="pt">${h(c.ref)} · ${h(c.dest_nom)} · ${h(c.dest_adresse)}, ${h(c.dest_cp)} ${h(c.dest_ville)}</div>`).join('')}${L.length > 5 ? '<div class="pt gris">…</div>' : ''}`; b.disabled = !L.length; b.textContent = `Importer ${L.length} colis`; if (L.length > 300) { b.disabled = true; $('#ires').innerHTML += '<p class="avis mal">300 colis maximum par fichier : coupe-le en plusieurs.</p>'; } } catch (x) { $('#ires').innerHTML = `<p class="avis mal">${h(x.message)}</p>`; } };
  f.onsubmit = e => { e.preventDefault(); garde(b, async () => { const id = f.elements.e.value, n = L.length; let fait = 0; for (let i = 0; i < n; i += 5) { await Promise.all(L.slice(i, i + 5).map(async c => { c.expediteur_id = id; remplitExp(c, id); c.signature = 'non'; const p = await place(c.dest_adresse, c.dest_cp, c.dest_ville); if (p) { c.lat = p.lat; c.lon = p.lon; } b.textContent = `Adresses ${++fait}/${n}`; })); } const r = await fais('colis.creer', { colis: L }, n + ' colis importés'); ferme(); F = { q: '', s: 'cree' }; SEL = new Set(r.ids); location.hash === '#colis' ? rendu() : location.hash = '#colis'; }); };
}

/* ---------- Réception au scan ---------- */
function vReception() {
  $('#vue').innerHTML = `<div class="tete"><h1>Réception au dépôt</h1></div><div class="boite"><form id="fr"><label class="ch">Scanne l'étiquette avec la douchette, ou tape le numéro<input class="recep" name="n" autocomplete="off" autocapitalize="characters" placeholder="CTR…"></label></form><p id="rr" role="status" aria-live="assertive"></p></div><h2 style="margin-bottom:10px">Reçus dans cette session : ${RECEP.length}</h2>${RECEP.map(c => `<div class="bloc"><div class="m"><b>${h(c.dest_nom)}</b> · ${h(c.dest_cp)} ${h(c.dest_ville)}<div class="pt gris num">${h(fNum(c.id))} · ${h(c.pieces)} pièce(s)</div></div></div>`).join('') || '<p class="gris">Chaque colis scanné passe « Au dépôt » et devient prêt à planifier.</p>'}`;
  const i = $('#fr').n; if (innerWidth > 760) i.focus();
  $('#fr').onsubmit = async e => { e.preventDefault(); const n = i.value, l = lireCode(n); i.value = ''; i.focus(); const dit = (m, c) => { $('#rr').className = 'avis ' + c; $('#rr').textContent = m; };
    if (!l) return dit('Ce code n\'est pas un numéro de colis : ' + n, 'mal');
    try { const r = await fais('colis.reception', { n: l.id }); if (r.deja) return dit(`${r.colis.dest_nom} : déjà enregistré (${STATUTS[r.colis.statut]})`, ''); RECEP.unshift(r.colis); vReception(); nav(); $('#rr').className = 'avis ok'; $('#rr').textContent = `${r.colis.dest_nom}, ${r.colis.dest_ville} : reçu${r.colis.pieces > 1 ? `. Vérifie qu'il y a bien ${r.colis.pieces} pièces` : ''}`; } catch (x) { dit(x.message + ' : ' + n, 'mal'); } };
}

/* ---------- Tournées ---------- */
function vTournees() { const a = BD.tournees.filter(t => t.statut !== 'terminee').sort(tri('date')), f = BD.tournees.filter(t => t.statut === 'terminee').sort(tri('date', -1)); $('#vue').innerHTML = `<div class="tete"><h1>Tournées</h1><div class="d"><button class="btn p" data-a="tourneeNeuve">Nouvelle tournée</button></div></div>${a.map(carteTour).join('') || vide('Aucune tournée prévue', 'Crée une tournée pour organiser tes livraisons.')}${f.length ? `<h2 style="margin:24px 0 12px">Terminées</h2>${f.slice(0, 40).map(carteTour).join('')}` : ''}`; }
let _pre = null;
function vTournee(id) {
  if (!ED) {
    if (id === 'nouvelle') { const j = AUJ(), d = heureDe(new Date()) > '17:00' ? plusJ(j, 1) : j; ED = { nom: 'Tournée ' + fJour(d, { weekday: 'long', day: 'numeric' }), date: d, depart: '09:00', chauffeur_id: BD.chauffeurs.filter(c => c.actif !== 'non').length === 1 ? BD.chauffeurs.find(c => c.actif !== 'non').id : '', vehicule: localStorage.getItem('ctl_veh') || '', statut: 'prevue', A: [], modif: false }; if (_pre) { _pre.forEach(i => ajoute(i, colis(i).statut === 'cree' ? 'E' : 'L', true)); _pre = null; } }
    else { const t = BD.tournees.find(t => t.id === id); if (!t) { $('#vue').innerHTML = vide('Tournée introuvable', 'Elle a peut-être été supprimée.', '<a class="btn" href="#tournees">Toutes les tournées</a>'); return; } ED = { ...t, A: arr(t).map(({ c, ...a }) => a), modif: false }; }
    setTimeout(() => calcule(), 0);
  }
  const E_ = ED, fige = E_.statut === 'terminee', act = BD.chauffeurs.filter(c => c.actif !== 'non' || c.id === E_.chauffeur_id), ch = BD.chauffeurs.find(c => c.id === E_.chauffeur_id);
  $('#vue').innerHTML = `<div class="tete"><a href="#tournees" class="btn s">← Tournées</a><h1>${h(E_.nom)}</h1>${pill(E_.statut)}<div class="d">${E_.statut === 'prevue' && E_.id ? '<button class="btn mal" data-a="tSuppr">Supprimer</button>' : ''}${E_.statut === 'en_cours' ? '<button class="btn" data-a="tClot">Clôturer</button>' : ''}<button class="btn" data-a="tImpr">Feuille de route</button>${ch && E_.id ? '<button class="btn" data-a="tLien">Envoyer au chauffeur</button>' : ''}${fige ? '' : '<button class="btn p" data-a="tSauve">Enregistrer</button>'}</div></div>
  <div class="boite"><div class="grille" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${chp('Nom', 't_nom', E_.nom, fige ? 'disabled' : '')}${chp('Date', 't_date', E_.date, 'type="date" ' + (E_.statut !== 'prevue' ? 'disabled' : ''))}${chp('Départ du dépôt', 't_depart', E_.depart, 'type="time" ' + (E_.statut !== 'prevue' ? 'disabled' : ''))}<label class="ch">Chauffeur<select name="t_chauffeur_id" ${fige ? 'disabled' : ''}><option value="">À choisir</option>${act.map(c => `<option value="${h(c.id)}" ${c.id === E_.chauffeur_id ? 'selected' : ''}>${h(c.nom)}</option>`).join('')}</select></label>${chp('Véhicule', 't_vehicule', E_.vehicule, fige ? 'disabled' : '')}</div>${act.length ? '' : '<p class="avis" style="margin-bottom:0">Ajoute d\'abord un chauffeur dans <a href="#reglages">Réglages</a>.</p>'}</div>
  <div class="edt"><section class="boite c1"><h2 style="margin-bottom:10px">Colis disponibles</h2><div class="defile" id="dispo"></div></section><section class="boite c2"><div id="resume"></div><div class="defile" id="arrets"></div></section><section class="boite c3"><div id="carte" role="region" aria-label="Carte de la tournée"></div></section></div>`;
  $$('[name^=t_]').forEach(i => i.oninput = () => { ED[i.name.slice(2)] = i.value; ED.modif = true; if (i.name === 't_depart') { calcEta(); dessArrets(); } });
  CARTE = null; dessDispo(); dessArrets(); dessCarte();
}
const dansED = (id, t) => ED.A.some(a => a.id === id && a.t === t && !a.f);
function dessDispo() {
  if (ED.statut === 'terminee') { $('.c1').hidden = true; $('.edt').style.gridTemplateColumns = window.innerWidth > 760 ? '1fr 1.3fr' : ''; return; }
  const autre = (id, t) => BD.tournees.some(x => x.id !== ED.id && x.statut !== 'terminee' && arr(x).some(a => a.id === id && a.t === t && !a.f)), cours = ED.statut === 'en_cours';
  const liv = cours ? [] : BD.colis.filter(c => ['recu', 'echec'].includes(c.statut) && !dansED(c.id, 'L') && !autre(c.id, 'L')).sort((a, b) => (a.date_prevue || '9') < (b.date_prevue || '9') ? -1 : 1);
  const enl = BD.colis.filter(c => c.statut === 'cree' && !dansED(c.id, 'E') && !autre(c.id, 'E')), suite = BD.colis.filter(c => c.statut === 'cree' && dansED(c.id, 'E') && !dansED(c.id, 'L') && !autre(c.id, 'L'));
  const li = (c, t) => `<button class="bloc" data-a="tAjout" data-id="${c.id}" data-t="${t}"><span class="m"><b>${h(t === 'E' ? c.exp_nom : c.dest_nom)}</b><br><span class="pt gris">${t === 'E' ? `${h(c.exp_ville)} · pour ${h(c.dest_nom)}` : `${h(c.dest_cp)} ${h(c.dest_ville)}`}${c.statut === 'echec' ? ' · 2e passage' : ''}${c.date_prevue ? ' · le ' + h(fJour(c.date_prevue, { day: 'numeric', month: 'short' })) : ''}</span></span><b aria-hidden="true">+</b></button>`;
  const bl = (t, l, k, tout) => l.length ? `<div style="display:flex;justify-content:space-between;margin:10px 0 6px"><h3>${t} (${l.length})</h3>${tout && l.length > 1 ? `<button class="lien pt" data-a="tTout" data-t="${k}">Tout ajouter</button>` : ''}</div>${l.map(c => li(c, k)).join('')}` : '';
  $('#dispo').innerHTML = bl('À livrer', liv, 'L', 1) + bl('À livrer après enlèvement', suite, 'L', 1) + bl('À enlever', enl, 'E', 1) || `<p class="gris">${cours ? 'Le chauffeur est parti : seuls des enlèvements peuvent être ajoutés.' : 'Aucun colis en attente.'}</p>`;
}
function dessArrets() {
  const A = ED.A.map(a => ({ ...a, c: colis(a.id) })).filter(a => a.c), kg = A.filter(a => a.t === 'L').reduce((s, a) => s + (parseFloat(String(a.c.poids).replace(',', '.')) || 0), 0), sans = A.filter(a => !a.f && !aPos(lieu(a))).length;
  $('#resume').innerHTML = `<div class="tete" style="margin:0 0 10px"><h2>${A.length} arrêt${A.length > 1 ? 's' : ''}</h2><div class="d">${ED.statut !== 'terminee' && A.filter(a => !a.f).length > 1 ? '<button class="btn s n" data-a="tOpti">Optimiser le trajet</button>' : ''}</div></div>${A.length ? `<div class="res num"><span><b>${ED.calc ? '…' : ED.distance ? h(ED.distance) + ' km' : '—'}</b>distance</span><span><b>${ED.calc ? '…' : ED.duree ? `${Math.floor(ED.duree / 60)} h ${String(ED.duree % 60).padStart(2, '0')}` : '—'}</b>durée</span><span><b>${kg ? Math.round(kg * 10) / 10 + ' kg' : '—'}</b>à livrer</span></div>` : ''}${ED.estime ? '<p class="avis pt">Trajet estimé à vol d\'oiseau : le calcul par la route ne répond pas.</p>' : ''}${sans ? `<p class="avis mal pt">${sans} adresse(s) introuvable(s) sur la carte : heures calculées sans elles.</p>` : ''}${!aPos(BD.params) ? '<p class="avis pt">Renseigne l\'adresse du dépôt dans <a href="#reglages">Réglages</a> pour calculer le trajet complet.</p>' : ''}`;
  $('#arrets').innerHTML = A.map((a, i) => { const p = lieu(a), f = a.f || ED.statut === 'terminee'; return `<div class="bloc ${a.f ? 'fait' : ''}" data-i="${i}" ${f ? '' : 'draggable="true"'}><span class="n ${a.t}">${i + 1}</span><div class="m"><button class="lien" data-a="fiche" data-id="${a.id}">${h(p.nom)}</button> <b class="num">${h(a.f && a.h ? heureDe(new Date(a.h)) : ED.calc ? '…' : a.eta || '')}</b><div class="pt gris">${a.t === 'E' ? 'Enlèvement · ' : ''}${h(p.adresse)}, ${h(p.ville)}${a.c.pieces > 1 ? ` · ${h(a.c.pieces)} pièces` : ''}</div>${a.f ? `<b class="pt">${{ ok: 'Fait', echec: 'Échec', absent: 'Non fait' }[a.f]}</b>` : ''}</div>${f ? '' : `<div class="fl"><button data-a="tHaut" data-i="${i}" aria-label="Monter ${h(p.nom)}" ${i && !ED.A[i - 1].f ? '' : 'disabled'}>↑</button><button data-a="tBas" data-i="${i}" aria-label="Descendre ${h(p.nom)}" ${i < A.length - 1 ? '' : 'disabled'}>↓</button><button data-a="tRet" data-i="${i}" aria-label="Retirer ${h(p.nom)}">×</button></div>`}</div>`; }).join('') || '<p class="gris">Clique sur un colis disponible pour l\'ajouter ici.</p>';
}
function ajoute(id, t, muet) { if (dansED(id, t)) return; ED.A = ED.A.filter(a => !(a.id === id && a.t === t)).concat([{ t, id, eta: '' }]); ED.modif = true; if (!muet) change(); }
const ordreOk = A => A.every((a, i) => a.t !== 'L' || !A.some((b, j) => b.t === 'E' && b.id === a.id && j > i));
function bouge(i, j) { const A = [...ED.A], [x] = A.splice(i, 1); A.splice(j, 0, x); if (!ordreOk(A)) return toast('L\'enlèvement doit passer avant la livraison', true); ED.A = A; change(); }
let _tc; function change() { ED.modif = true; dessDispo(); dessArrets(); dessCarte(); clearTimeout(_tc); _tc = setTimeout(calcule, 600); }
/* Points du trajet restant : départ (dépôt ou dernier arrêt fait), arrêts placés, retour */
function pointsTrajet() { const reste = ED.A.filter(a => !a.f).map(a => ({ a, ...lieu({ ...a, c: colis(a.id) }) })).filter(aPos), fait = ED.A.filter(a => a.f === 'ok' || a.f === 'echec').sort(tri('h')).map(a => lieu({ ...a, c: colis(a.id) })).filter(aPos).at(-1), D = aPos(BD.params) ? BD.params : null; return { dep: ED.statut === 'en_cours' && fait || D, reste, ret: BD.params.retour_depot === 'oui' ? D : null }; }
let _nc = 0, _enCalc = null;
function calcule() { clearTimeout(_tc); return _enCalc = (async () => {
  if (!ED || ED.statut === 'terminee') return; const me = ED, n = ++_nc, { dep, reste, ret } = pointsTrajet(), pts = [dep, ...reste, reste.length ? ret : null].filter(Boolean);
  if (!reste.length) { ED.distance = ED.duree = ''; ED.trace = []; ED.calc = false; if ($('#arrets')) { dessArrets(); dessCarte(); } return; }
  ED.calc = true; if ($('#arrets')) dessArrets(); const R = await trajet(pts); if (n !== _nc || ED !== me) return;
  ED.calc = false; ED.estime = R.estime; ED.trace = R.trace; ED.tr = { min: R.min, reste: reste.map(x => x.a), dep: !!dep }; ED.distance = String(Math.round(R.km)); calcEta(); if ($('#arrets')) { dessArrets(); dessCarte(); }
})(); }
function calcEta() {
  if (!ED.tr) return; const sv = Number(BD.params.service) || 5; let m = min(ED.depart || '09:00'); const d0 = m; if (ED.statut === 'en_cours') m = Math.max(min(heureDe(new Date())), 0);
  ED.tr.reste.forEach((a, i) => { const k = ED.tr.dep ? i : i - 1; m += k >= 0 ? ED.tr.min[k] || 0 : 0; const v = ED.A.find(x => x.t === a.t && x.id === a.id); if (v) v.eta = hm(m); m += sv; });
  if (ED.tr.min.length > ED.tr.reste.length - (ED.tr.dep ? 0 : 1)) m += ED.tr.min.at(-1); ED.duree = String(Math.round(ED.statut === 'en_cours' ? m - min(heureDe(new Date())) : m - d0));
}
let CARTE = null;
async function dessCarte() {
  const el = $('#carte'); if (!el) return; try { await charge('leaflet'); } catch { el.innerHTML = '<p class="gris" style="padding:16px">Carte indisponible hors connexion.</p>'; return; }
  if (!el.isConnected || !ED) return;
  if (!CARTE || CARTE.el !== el) { const m = L.map(el, { scrollWheelZoom: false }).setView([49.18, -.36], 11); L.tileLayer('https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}', { maxZoom: 18, attribution: '© IGN' }).addTo(m); CARTE = { el, m, g: L.layerGroup().addTo(m), cle: '' }; }
  const { m, g } = CARTE, B = []; g.clearLayers(); if (ED.trace?.length) L.polyline(ED.trace, { color: '#0C0E0C', weight: 4, opacity: .75 }).addTo(g);
  const pin = (p, t, c, ti) => { B.push([+p.lat, +p.lon]); L.marker([+p.lat, +p.lon], { title: ti, alt: ti, icon: L.divIcon({ className: 'pin ' + c, html: t, iconSize: [28, 28] }) }).bindPopup(h(ti)).addTo(g); };
  if (aPos(BD.params)) pin(BD.params, 'D', 'D', 'Dépôt'); ED.A.forEach((a, i) => { const p = lieu({ ...a, c: colis(a.id) }); if (aPos(p)) pin(p, i + 1, a.t, `${i + 1}. ${p.nom}`); });
  const cle = B.map(String).sort().join(); if (B.length && cle !== CARTE.cle) { m.fitBounds(B, { padding: [30, 30], maxZoom: 14, animate: false }); CARTE.cle = cle; }
}
async function sauveT() {
  if (!ED.A.length) throw new Error('Ajoute au moins un arrêt'); clearTimeout(_tc); if (ED.modif || !ED.tr) await calcule(); while (ED.calc) await _enCalc;
  const { id, nom, date, depart, chauffeur_id, vehicule, distance, duree } = ED; localStorage.setItem('ctl_veh', vehicule);
  const r = await fais('tournee.enregistrer', { tournee: { id, nom, date, depart, chauffeur_id, vehicule, distance, duree, arrets: ED.A.map(({ t, id, eta }) => ({ t, id, eta })) } }, 'Tournée enregistrée'); ED.modif = false;
  if (!id) { ED = null; location.hash = '#tournee/' + r.id; } else { ED = null; rendu(); }
}

/* ---------- Réglages ---------- */
const lienCh = c => `${siteUrl(BD.params)}/chauffeur${BD.params.site ? '' : EXT}#${c.cle}`;
function vReglages() {
  const P = BD.params, o = (v, l, k) => `<option value="${v}" ${P[k] === v ? 'selected' : ''}>${l}</option>`;
  $('#vue').innerHTML = `<div class="tete"><h1>Réglages</h1></div>
  <form class="boite" id="fp"><h2>Entreprise et dépôt</h2><div class="grille">${chp('Nom affiché sur les étiquettes et le suivi', 'entreprise', P.entreprise, 'required')}${chp('Téléphone', 'tel', P.tel, 'type="tel"')}${chp('Email', 'email', P.email, 'type="email"')}${chp('Adresse du site', 'site', P.site, 'type="url" placeholder="https://livraison.centrsupply.com"')}${chAdr('', P, 'lat', 'lon')}${chp('Temps par arrêt (minutes)', 'service', P.service, 'type="number" min="0" max="60"')}${chp('Marge annoncée au client (± minutes)', 'marge', P.marge, 'type="number" min="10" max="180" step="5"')}
  <label class="ch">Imprimante<select name="format">${o('th', 'Thermique 10×15 cm', 'format')}${o('a4', 'A4, 4 étiquettes par feuille', 'format')}</select></label><label class="ch">Fin de tournée<select name="retour_depot">${o('oui', 'Retour au dépôt', 'retour_depot')}${o('non', 'Au dernier arrêt', 'retour_depot')}</select></label><label class="ch tt">Emails au destinataire (départ en livraison, puis livré)<select name="mails">${o('non', 'Ne pas envoyer', 'mails')}${o('oui', 'Envoyer automatiquement depuis ton compte Google', 'mails')}</select><small>Il faut l'adresse du site ci-dessus. Google limite à environ 100 emails par jour sur un compte gratuit.</small></label></div><p style="margin-bottom:0"><button class="btn p">Enregistrer</button></p></form>
  <section class="boite"><div class="tete" style="margin-bottom:12px"><h2>Chauffeurs</h2><div class="d"><button class="btn s" data-a="chNeuf">Ajouter</button></div></div>${BD.chauffeurs.map(c => `<div class="bloc"><div class="m"><b>${h(c.nom)}</b>${c.actif === 'non' ? ' (désactivé)' : ''}<div class="pt gris">${h(c.tel)}</div></div><button class="btn s" data-a="copie" data-t="${h(lienCh(c))}">Copier son lien</button><button class="btn s" data-a="chMod" data-id="${h(c.id)}">Modifier</button></div>`).join('') || '<p class="gris">Chaque chauffeur reçoit un lien personnel à ouvrir sur son téléphone, sans mot de passe.</p>'}</section>
  <section class="boite"><div class="tete" style="margin-bottom:12px"><h2>Expéditeurs enregistrés</h2><div class="d"><button class="btn s" data-a="exNeuf">Ajouter</button></div></div>${BD.expediteurs.map(e => `<div class="bloc"><div class="m"><b>${h(e.nom)}</b><div class="pt gris">${h(e.adresse)}, ${h(e.cp)} ${h(e.ville)}</div></div><button class="btn s" data-a="exMod" data-id="${h(e.id)}">Modifier</button></div>`).join('') || '<p class="gris">Enregistre tes clients réguliers pour ne pas ressaisir leur adresse.</p>'}</section>
  <section class="boite">${DEMO ? '<h2>Démo</h2><button class="btn mal" data-a="demoZero">Remettre la démo à zéro</button>' : '<h2>Cet appareil</h2><button class="btn" data-a="sortir">Se déconnecter</button>'}</section>`;
  const f = $('#fp'); brancheAdresse(f, '', 'lat', 'lon');
  f.onsubmit = e => { e.preventDefault(); garde(e.submitter, async () => { const v = champsForm(f); if (!v.lat) { const p = await place(v.adresse, v.cp, v.ville); if (p) { v.lat = p.lat; v.lon = p.lon; } } await fais('params', { params: v }, v.lat ? 'Réglages enregistrés' : ''); if (!v.lat) toast('Enregistré, mais adresse du dépôt introuvable sur la carte', true); vReglages(); }); };
}
function formCh(c = {}) { ouvre(`<form id="fx">${tete(c.id ? 'Modifier le chauffeur' : 'Nouveau chauffeur')}<div class="dc"><div class="grille">${chp('Nom', 'nom', c.nom, 'required')}${chp('Téléphone', 'tel', c.tel, 'type="tel"')}${c.id ? `<label class="ch tt">Accès<select name="actif"><option value="oui">Actif</option><option value="non" ${c.actif === 'non' ? 'selected' : ''}>Désactivé (son lien ne marche plus)</option></select></label><label class="cocher tt"><input type="checkbox" name="nv" value="1">Créer un nouveau lien (téléphone perdu, lien partagé)</label>` : ''}</div></div><div class="dp"><button class="btn p">Enregistrer</button></div></form>`); $('#fx').onsubmit = e => { e.preventDefault(); const v = champsForm(e.target); garde(e.submitter, async () => { await fais('chauffeur.enregistrer', { chauffeur: { id: c.id, nom: v.nom, tel: v.tel, actif: v.actif }, nouvelleCle: !!v.nv }, 'Chauffeur enregistré'); ferme(); rendu(); }); }; }
function formEx(x = {}) { ouvre(`<form id="fx">${tete(x.id ? 'Modifier l\'expéditeur' : 'Nouvel expéditeur')}<div class="dc"><div class="grille">${chp('Nom', 'nom', x.nom, 'required', 'tt')}${chAdr('', x, 'lat', 'lon')}${chp('Téléphone', 'tel', x.tel, 'type="tel"')}${chp('Email', 'email', x.email, 'type="email"')}</div></div><div class="dp">${x.id ? `<button type="button" class="btn mal g" data-a="exSup" data-id="${h(x.id)}">Supprimer</button>` : ''}<button class="btn p">Enregistrer</button></div></form>`); const f = $('#fx'); brancheAdresse(f, '', 'lat', 'lon'); f.onsubmit = e => { e.preventDefault(); garde(e.submitter, async () => { const v = champsForm(f); if (!v.lat) { const p = await place(v.adresse, v.cp, v.ville); if (p) { v.lat = p.lat; v.lon = p.lon; } } await fais('expediteur.enregistrer', { expediteur: { ...v, id: x.id } }, 'Expéditeur enregistré'); ferme(); rendu(); }); }; }

/* ---------- Actions des boutons ---------- */
const ACT = {
  sync: () => recharge(), ferme, colisNeuf: () => formColis(), importer: formImport, fiche: d => fiche(d.id), modif: d => formColis(colis(d.id)),
  filtre: d => { F = { q: '', s: d.s }; SEL.clear(); if (route().v === 'colis') vColis(); },
  sel: (d, b) => { b.checked ? SEL.add(d.id) : SEL.delete(d.id); lignesColis(); }, toutSel: (d, b) => { listeColis().slice(0, 200).forEach(c => b.checked ? SEL.add(c.id) : SEL.delete(c.id)); lignesColis(); }, selVide: () => { SEL.clear(); lignesColis(); },
  impr: () => imprimeEtiquettes([...SEL].map(colis).filter(Boolean), BD.params), impr1: d => imprimeEtiquettes([colis(d.id)], BD.params),
  selRecu: async () => { const ids = [...SEL].filter(i => colis(i)?.statut === 'cree'); if (!ids.length) throw new Error('Ces colis sont déjà au dépôt ou partis'); await fais('colis.statut', { ids, statut: 'recu' }, ids.length + ' colis au dépôt'); SEL.clear(); rendu(); },
  selTournee: () => { const ok = [...SEL].filter(i => { const c = colis(i); return c && (c.statut === 'cree' ? !prisDans(i, 'E') : ['recu', 'echec'].includes(c.statut) && !prisDans(i, 'L')); }); if (!ok.length) throw new Error('Aucun de ces colis n\'est disponible pour une tournée'); if (ok.length < SEL.size) toast(`${SEL.size - ok.length} colis déjà planifiés ou terminés, non ajoutés`); _pre = ok; location.hash = '#tournee/nouvelle'; },
  copie: async d => { try { await navigator.clipboard.writeText(d.t); toast('Lien copié'); } catch { prompt('Copie ce lien :', d.t); } },
  statut: async d => { const q = { annule: 'Annuler cet envoi ?', retour: 'Marquer ce colis comme retourné à l\'expéditeur ?', livre: 'Marquer ce colis livré sans photo ni signature ?' }[d.s]; if (q && !confirm(q)) return; await fais('colis.statut', { ids: [d.id], statut: d.s }, 'Statut mis à jour'); if (ED) ED = null; rendu(); fiche(d.id); },
  tourneeNeuve: () => { location.hash = '#tournee/nouvelle'; },
  tAjout: d => ajoute(d.id, d.t), tTout: d => { $$(`#dispo [data-a=tAjout][data-t=${d.t}]`).forEach(b => ajoute(b.dataset.id, d.t, true)); change(); },
  tRet: d => { const x = ED.A[d.i]; ED.A = ED.A.filter((a, i) => i !== +d.i && !(x.t === 'E' && a.t === 'L' && a.id === x.id && !a.f && colis(a.id).statut === 'cree')); change(); }, tHaut: d => bouge(+d.i, +d.i - 1), tBas: d => bouge(+d.i, +d.i + 1),
  tOpti: async () => { const { dep, reste, ret } = pointsTrajet(), av = ED.A.filter(a => a.f), sans = ED.A.filter(a => !a.f && !reste.some(r => r.a === a)); const o = optimise(dep, reste.map(r => ({ ...r, t: r.a.t, id: r.a.id })), !!ret); ED.A = [...av, ...o.map(x => x.a), ...sans]; const km0 = Number(ED.distance); ED.modif = true; dessArrets(); dessCarte(); await calcule(); const g = km0 - Number(ED?.distance); toast(g > 0 ? `Trajet optimisé : ${g} km de moins` : 'Trajet optimisé'); },
  tSauve: sauveT, tImpr: () => imprimeRoute(ED, ED.A.map(a => ({ ...a, c: colis(a.id) })), chauf(ED.chauffeur_id), BD.params),
  tSuppr: async () => { if (!confirm('Supprimer cette tournée ? Les colis redeviennent disponibles.')) return; await fais('tournee.supprimer', { id: ED.id }, 'Tournée supprimée'); ED = null; location.hash = '#tournees'; },
  tClot: async () => { if (!confirm('Clôturer la tournée ? Les colis non livrés repassent au dépôt.')) return; await fais('tournee.cloturer', { id: ED.id }, 'Tournée clôturée'); ED = null; rendu(); },
  tLien: async () => { if (ED.modif) throw new Error('Enregistre d\'abord la tournée'); const c = BD.chauffeurs.find(c => c.id === ED.chauffeur_id), u = lienCh(c), m = `Bonjour ${c.nom}, ta tournée « ${ED.nom} » du ${fJour(ED.date)} (départ ${ED.depart}) : ${u}`; ouvre(`${tete('Envoyer au chauffeur')}<div class="dc"><p>Ce lien personnel ouvre ses tournées sur son téléphone. Il reste le même à chaque tournée : il ne doit pas être partagé.</p><p style="overflow-wrap:anywhere"><b>${h(u)}</b></p></div><div class="dp"><a class="btn" href="${h(u)}" target="_blank" rel="noopener">Ouvrir</a><button class="btn" data-a="copie" data-t="${h(u)}">Copier</button>${c.tel ? `<a class="btn p" target="_blank" rel="noopener" href="https://wa.me/${telInt(c.tel)}?text=${encodeURIComponent(m)}">WhatsApp</a>` : ''}</div>`); },
  chNeuf: () => formCh(), chMod: d => formCh(BD.chauffeurs.find(c => c.id === d.id)), exNeuf: () => formEx(), exMod: d => formEx(BD.expediteurs.find(c => c.id === d.id)),
  exSup: async d => { if (!confirm('Supprimer cet expéditeur ? Ses colis existants ne changent pas.')) return; await fais('expediteur.supprimer', { id: d.id }, 'Expéditeur supprimé'); ferme(); rendu(); },
  demoZero: () => { if (confirm('Effacer toutes les données de la démo ?')) { localStorage.removeItem('ctl_demo'); recharge(); } }, sortir: () => { localStorage.removeItem('ctl_cle'); BD = null; cleEcran(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && ACT[b.dataset.a]) garde(b.tagName === 'BUTTON' ? b : null, async () => ACT[b.dataset.a](b.dataset, b)); });
$('#sync').onclick = () => recharge();
let _dr = null; document.addEventListener('dragstart', e => { const b = e.target.closest?.('#arrets .bloc'); if (b) { _dr = +b.dataset.i; e.dataTransfer.effectAllowed = 'move'; } });
document.addEventListener('dragover', e => { const b = e.target.closest?.('#arrets .bloc'); if (_dr === null || !b) return; e.preventDefault(); $$('.vise').forEach(x => x.classList.remove('vise')); b.classList.add('vise'); });
document.addEventListener('drop', e => { const b = e.target.closest?.('#arrets .bloc'); if (_dr !== null && b && +b.dataset.i !== _dr) { e.preventDefault(); const j = +b.dataset.i; bouge(_dr, _dr < j ? j - 1 : j); } });
document.addEventListener('dragend', () => { _dr = null; $$('.vise').forEach(x => x.classList.remove('vise')); });
if (!DEMO && !localStorage.getItem('ctl_cle')) cleEcran(); else recharge();
setInterval(() => { if (!document.hidden && BD && !enSaisie()) recharge(true); }, 60000);
