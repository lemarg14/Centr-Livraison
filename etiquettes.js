/* Étiquettes 10×15 cm (thermique) ou 4 par feuille A4, et feuille de route A4. */
/* Les consignes (code portail…) ne sont jamais imprimées : tout le monde peut lire une étiquette. */
function etiquette(c, piece, P) {
  const n = Number(c.pieces) || 1, code = n > 1 ? `${c.id}-${piece}` : c.id, dep = c.dest_cp.slice(0, 2);
  return `<section class="etq"><header><b>${h(P.entreprise)}</b><span>${h(P.tel)}</span></header>
  <div class="e-exp"><small>Expéditeur</small>${h(c.exp_nom)}${c.exp_adresse ? ' · ' + h(c.exp_adresse) : ''}${c.exp_cp ? `, ${h(c.exp_cp)} ${h(c.exp_ville)}` : ''}</div>
  <div class="e-dest ${[c.dest_nom, c.dest_societe, c.dest_adresse, c.dest_complement].join('').length > 70 ? 'long' : ''}"><small>Destinataire</small><b>${h(c.dest_nom)}</b>${c.dest_societe ? `<div>${h(c.dest_societe)}</div>` : ''}<div>${h(c.dest_adresse)}</div>${c.dest_complement ? `<div>${h(c.dest_complement)}</div>` : ''}<div class="e-ville"><strong>${h(c.dest_cp)}</strong> ${h(c.dest_ville)}</div>${c.dest_tel ? `<div>Tél. ${h(c.dest_tel)}</div>` : ''}</div>
  <div class="e-ins">${c.instructions ? 'Consignes de livraison : voir l\'application chauffeur' : ''}</div>
  <div class="e-inf"><div class="e-tri">${h(dep)}</div><div><small>Pièce</small><b>${piece}/${n}</b></div><div><small>Poids</small><b>${c.poids ? h(c.poids) + ' kg' : '—'}</b></div><div><small>Réf.</small><b>${h(c.ref || '—')}</b></div></div>
  <div class="e-codes"><div class="e-qr">${qrSvg(lienSuivi(c.id, P))}</div><div class="e-mot"><b>Suivre le colis</b>Scannez ce code ou saisissez le numéro ci-dessous.${c.signature === 'oui' ? '<em>SIGNATURE OBLIGATOIRE</em>' : ''}</div></div>
  <div class="e-bar">${code128(code)}</div><div class="e-num">${h(fNum(c.id))}${n > 1 ? ' - ' + piece : ''}</div></section>`;
}
function imprime(html, page, classe) {
  let s = $('#papier'); if (!s) { s = document.createElement('style'); s.id = 'papier'; document.head.append(s); }
  s.textContent = `@page{size:${page};margin:${classe === 'route' ? '12mm' : 0}}`;
  const p = $('#print'); p.className = classe; p.innerHTML = html;
  return new Promise(f => requestAnimationFrame(() => setTimeout(() => { window.print(); f(); }, 80)));
}
async function imprimeEtiquettes(colis, P) {
  await charge('qr');
  const l = colis.flatMap(c => Array.from({ length: Number(c.pieces) || 1 }, (_, i) => etiquette(c, i + 1, P)));
  if (P.format === 'a4') { let t = ''; for (let i = 0; i < l.length; i += 4) t += `<div class="feuille">${l.slice(i, i + 4).join('')}</div>`; return imprime(t, 'A4 portrait', 'a4'); }
  return imprime(l.join(''), '100mm 150mm', 'th');
}
function imprimeRoute(t, arr, chauffeur, P) {
  return imprime(`<h1>${h(t.nom)}</h1><p>${h(fJour(t.date))} · départ ${h(t.depart)} · ${h(chauffeur || 'chauffeur à définir')}${t.vehicule ? ' · ' + h(t.vehicule) : ''}${t.distance ? ` · ${h(t.distance)} km` : ''}</p>
  <table><thead><tr><th>N°</th><th>Heure</th><th>Arrêt</th><th>Adresse</th><th>Colis</th><th>Fait</th></tr></thead><tbody>${arr.map((a, i) => { const p = lieu(a), c = a.c; return `<tr><td><b>${i + 1}</b></td><td>${h(a.eta)}</td><td><b>${h(p.nom)}</b><br>${a.t === 'E' ? 'Enlèvement' : 'Livraison'}${p.tel ? '<br>' + h(p.tel) : ''}</td><td>${h(p.adresse)}<br>${h(p.cp)} ${h(p.ville)}${a.t === 'L' && c.instructions ? `<br><i>${h(c.instructions)}</i>` : ''}</td><td>${h(fNum(c.id))}<br>${h(c.pieces)} pièce(s)${c.poids ? ' · ' + h(c.poids) + ' kg' : ''}${c.signature === 'oui' ? '<br><b>Signature</b>' : ''}</td><td class="case"></td></tr>`; }).join('')}</tbody></table><p>${h(P.entreprise)}${P.tel ? ' · ' + h(P.tel) : ''}</p>`, 'A4 portrait', 'route');
}
/* Où aller pour un arrêt : chez l'expéditeur (E) ou chez le destinataire (L) */
function lieu(a) { const c = a.c; return a.t === 'E' ? { nom: c.exp_nom || 'Expéditeur', adresse: c.exp_adresse, cp: c.exp_cp, ville: c.exp_ville, tel: c.exp_tel, lat: c.exp_lat, lon: c.exp_lon } : { nom: c.dest_nom, adresse: c.dest_adresse, cp: c.dest_cp, ville: c.dest_ville, tel: c.dest_tel, lat: c.lat, lon: c.lon }; }
