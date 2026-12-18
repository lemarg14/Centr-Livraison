/**
 * CENTR LIVRAISON — serveur Google Sheets (fichier généré : ne pas modifier ici, voir moteur.js et outils/)
 * 1. Google Sheet vide > Extensions > Apps Script, colle tout ce fichier, enregistre.
 * 2. Choisis la fonction « installer », Exécuter, autorise. La CLÉ D'ACCÈS s'affiche dans le journal.
 * 3. Déployer > Nouveau déploiement > Application Web > Exécuter en tant que : Moi ; Accès : Tout le monde.
 * 4. Colle l'URL /exec dans config.js.
 * Après chaque modification : Déployer > Gérer les déploiements > Modifier > Nouvelle version.
 */
function installer() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach(function (t) { feuille_(ss, t); });
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', cleNeuve_());
  DriveApp.getRootFolder(); MailApp.getRemainingDailyQuota(); // demande les autorisations photos + emails
  Logger.log('CLÉ D\'ACCÈS (à garder secrète) : ' + p.getProperty('TOKEN'));
}
/** Si la clé a fuité : exécute cette fonction, puis saisis la nouvelle clé dans l'app. */
function nouvelleCle() { const k = cleNeuve_(); PropertiesService.getScriptProperties().setProperty('TOKEN', k); Logger.log('Nouvelle clé : ' + k); }
function cleNeuve_() { return Utilities.getUuid().replace(/-/g, ''); }

function feuille_(ss, t) {
  let sh = ss.getSheetByName(t); if (!sh) { sh = ss.insertSheet(t); sh.setFrozenRows(1); }
  const cur = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  const manque = TABLES[t].filter(function (h) { return cur.indexOf(h) < 0; });
  if (manque.length) {
    const fin = cur.length + manque.length;
    if (sh.getMaxColumns() < fin) sh.insertColumnsAfter(sh.getMaxColumns(), fin - sh.getMaxColumns());
    sh.getRange(1, cur.length + 1, 1, manque.length).setValues([manque]).setFontWeight('bold').setBackground('#D5F53E');
  }
  return sh;
}

function stockage_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = 'Europe/Paris', F = {}, aEcrire = {}, aSuppr = {};
  function charge(t) {
    if (F[t]) return F[t];
    const sh = feuille_(ss, t), n = sh.getLastRow(), v = sh.getRange(1, 1, Math.max(n, 1), sh.getLastColumn()).getValues();
    const hdr = v.shift().map(String), ligne = {}, rows = [];
    v.forEach(function (r, i) {
      const o = {}; hdr.forEach(function (h, k) { if (h) o[h] = r[k] instanceof Date ? Utilities.formatDate(r[k], tz, h === 'depart' ? 'HH:mm' : 'yyyy-MM-dd') : String(r[k]); });
      if (o.id) { ligne[o.id] = i + 2; rows.push(o); }
    });
    return (F[t] = { sh: sh, hdr: hdr, ligne: ligne, rows: rows, fin: Math.max(n, 1) });
  }
  // apostrophe = texte forcé : garde les 0 des codes postaux / téléphones et neutralise les formules
  function txt(x) { x = String(x === undefined || x === null ? '' : x); return x === '' ? '' : "'" + x; }
  return {
    read: function (t) { return charge(t).rows.map(function (r) { return Object.assign({}, r); }); },
    save: function (t, r) { charge(t); (aEcrire[t] = aEcrire[t] || {})[r.id] = r; },
    remove: function (t, id) { charge(t); (aSuppr[t] = aSuppr[t] || []).push(id); if (aEcrire[t]) delete aEcrire[t][id]; },
    uuid: function () { return Utilities.getUuid(); },
    jeton: function () { return PropertiesService.getScriptProperties().getProperty('TOKEN'); },
    jour: function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); },
    heure: function (d) { return Utilities.formatDate(d, tz, 'HH:mm'); },
    fichier: function (nom, b64) {
      b64 = String(b64).replace(/^data:[^,]*,/, '');
      const p = PropertiesService.getScriptProperties(); let d = null;
      try { d = DriveApp.getFolderById(p.getProperty('DOSSIER')); if (d.isTrashed()) d = null; } catch (e) { d = null; }
      if (!d) { d = DriveApp.createFolder('Centr Livraison — Preuves'); p.setProperty('DOSSIER', d.getId()); }
      return d.createFile(Utilities.newBlob(Utilities.base64Decode(b64), /png$/.test(nom) ? 'image/png' : 'image/jpeg', nom)).getUrl();
    },
    mail: function (a, sujet, texte, nom) { MailApp.sendEmail({ to: a, subject: sujet, body: texte, name: nom }); },
    // tout est écrit à la fin, d'un coup : une erreur en route n'écrit rien
    valide: function () {
      Object.keys(aEcrire).forEach(function (t) {
        const f = F[t], neufs = [];
        Object.keys(aEcrire[t]).forEach(function (id) {
          const v = f.hdr.map(function (h) { return txt(aEcrire[t][id][h]); });
          if (f.ligne[id]) f.sh.getRange(f.ligne[id], 1, 1, v.length).setValues([v]); else neufs.push(v);
        });
        if (neufs.length) {
          const fin = f.fin + neufs.length; if (f.sh.getMaxRows() < fin) f.sh.insertRowsAfter(f.sh.getMaxRows(), fin - f.sh.getMaxRows());
          f.sh.getRange(f.fin + 1, 1, neufs.length, f.hdr.length).setValues(neufs);
        }
      });
      Object.keys(aSuppr).forEach(function (t) { aSuppr[t].map(function (id) { return F[t].ligne[id]; }).filter(Boolean).sort(function (a, b) { return b - a; }).forEach(function (n) { F[t].sh.deleteRow(n); }); });
      SpreadsheetApp.flush();
    }
  };
}
function doGet() { return sortie_({ ok: true, service: 'Centr Livraison' }); }
function doPost(e) {
  let req; try { req = JSON.parse(e.postData.contents); } catch (x) { return sortie_({ ok: false, error: 'Requête invalide' }); }
  if (['suivi', 'tout', 'ping', 'colis.detail', 'colis.chercher', 'ch.vue'].indexOf(req.action) >= 0) return sortie_(moteur(stockage_(), req));
  const l = LockService.getScriptLock();
  try { l.waitLock(30000); } catch (x) { return sortie_({ ok: false, error: 'Serveur occupé, réessaie dans un instant' }); }
  try { return sortie_(moteur(stockage_(), req)); } finally { l.releaseLock(); }
}
function sortie_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* MOTEUR — toutes les règles métier (colis, tournées, chauffeurs, suivi public).
 * Ce fichier tourne à deux endroits : dans le navigateur (mode démo) et dans Google Apps Script (copié dans Code.gs).
 * Après une modification : `node outils/assembler.mjs` régénère Code.gs, puis redéployer Apps Script.
 * S = stockage : read(table), save(table,row), remove(table,id), uuid(), fichier(nom,base64), mail(a,sujet,texte), jour(date), heure(date), jeton()
 */
var TABLES = {
  colis: ['id','ref','expediteur_id','exp_nom','exp_adresse','exp_cp','exp_ville','exp_tel','exp_lat','exp_lon','dest_nom','dest_societe','dest_adresse','dest_complement','dest_cp','dest_ville','dest_tel','dest_email','lat','lon','instructions','pieces','poids','contenu','signature','date_prevue','statut','remis_a','preuve_photo','preuve_signature','created','updated'],
  evenements: ['id','colis_id','date','statut','public','note','auteur'],
  tournees: ['id','nom','date','depart','chauffeur_id','vehicule','arrets','distance','duree','statut','demarree','terminee','created','updated'],
  chauffeurs: ['id','nom','tel','cle','actif','created','updated'],
  expediteurs: ['id','nom','adresse','cp','ville','tel','email','lat','lon','created','updated'],
  parametres: ['id','valeur','updated']
};
var STATUTS = {
  cree: 'Étiquette créée', recu: 'Pris en charge', en_livraison: 'En cours de livraison',
  livre: 'Livré', echec: 'Livraison non aboutie', retour: 'Retourné à l\'expéditeur', annule: 'Envoi annulé'
};
var MOTIFS = ['Destinataire absent', 'Adresse introuvable', 'Accès impossible', 'Colis refusé', 'Colis endommagé', 'Reporté à la demande du destinataire'];
var PARAM_DEFAUT = { entreprise: 'Centr.', tel: '', email: '', adresse: '', cp: '', ville: '', lat: '', lon: '', site: '', service: '5', marge: '30', retour_depot: 'oui', mails: 'non', format: 'th' };

/* Numéro de suivi : CTR + 9 chiffres au hasard (non devinables) + 1 clé de contrôle (Luhn) */
function cleLuhn(s) {
  var t = 0;
  for (var i = 0; i < s.length; i++) { var d = Number(s.charAt(s.length - 1 - i)); if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; } t += d; }
  return String((10 - t % 10) % 10);
}
function numeroValide(n) { return /^CTR\d{10}$/.test(n) && cleLuhn(n.slice(3, 12)) === n.slice(12); }
/* Lit un code scanné ou tapé : numéro seul, numéro-pièce, ou lien de suivi complet */
function lireCode(txt) {
  var m = /CTR[\s.]*((?:\d[\s.]*){10})(?:-(\d{1,3}))?/i.exec(String(txt || ''));
  if (!m) return null;
  var n = 'CTR' + m[1].replace(/\D/g, '');
  return numeroValide(n) ? { id: n, piece: m[2] ? Number(m[2]) : 0 } : null;
}

function moteur(S, req) {
  var maj = {}, suppr = {}, cache = {}, mails = [];
  function err(m) { var e = new Error(m); e.metier = true; throw e; }
  function T(t) { return cache[t] || (cache[t] = S.read(t)); }
  function un(t, id) { id = String(id || ''); return T(t).filter(function (r) { return r.id === id; })[0]; }
  function dois(t, id, quoi) { return un(t, id) || err(quoi + ' introuvable'); }
  function maintenant() {
    // une action faite hors connexion garde son heure réelle (jamais dans le futur, 48 h max en arrière)
    var n = Date.now(), q = Date.parse(req.quand || '');
    return new Date(!isNaN(q) && q < n && q > n - 1728e5 ? q : n).toISOString();
  }
  function sauve(t, r) {
    var n = new Date().toISOString(), l = T(t);
    if (!r.created && TABLES[t].indexOf('created') >= 0) r.created = n;
    if (TABLES[t].indexOf('updated') >= 0) r.updated = n;
    var o = {}; TABLES[t].forEach(function (k) { o[k] = r[k] === undefined || r[k] === null ? '' : String(r[k]); });
    var i = -1; l.forEach(function (x, j) { if (x.id === o.id) i = j; });
    if (i < 0) l.push(o); else l[i] = o;
    S.save(t, o);
    maj[t] = (maj[t] || []).filter(function (x) { return x.id !== o.id; }).concat([o]);
    return o;
  }
  function retire(t, id) { cache[t] = T(t).filter(function (r) { return r.id !== id; }); S.remove(t, id); (suppr[t] = suppr[t] || []).push(id); }
  function champs(src, ok) { var o = {}; ok.forEach(function (k) { if (src && src[k] !== undefined) o[k] = String(src[k] === null ? '' : src[k]).trim().slice(0, 500); }); return o; }
  function params() { var p = {}; for (var k in PARAM_DEFAUT) p[k] = PARAM_DEFAUT[k]; T('parametres').forEach(function (r) { if (r.id in PARAM_DEFAUT) p[r.id] = r.valeur; }); return p; }
  function arrets(t) { try { return JSON.parse(t.arrets || '[]'); } catch (e) { return []; } }

  function evt(c, statut, pub, note, auteur, id) {
    sauve('evenements', { id: id || S.uuid(), colis_id: c.id, date: maintenant(), statut: statut, public: pub, note: note || '', auteur: auteur });
  }
  function statut(c, s, pub, note, auteur) {
    c.statut = s; c = sauve('colis', c); evt(c, s, pub || STATUTS[s], note, auteur);
    if (s === 'en_livraison' || s === 'livre') mails.push([c, s]);
    return c;
  }
  function envoieMails() {
    var p = params(); if (p.mails !== 'oui' || !p.site) return;
    mails.forEach(function (m) {
      var c = m[0]; if (!/^\S+@\S+\.\S+$/.test(c.dest_email)) return;
      var lien = p.site.replace(/\/+$/, '') + '/suivi?n=' + c.id;
      try {
        S.mail(c.dest_email, m[1] === 'livre' ? 'Votre colis ' + c.id + ' est livré' : 'Votre colis ' + c.id + ' arrive aujourd\'hui',
          'Bonjour ' + c.dest_nom + ',\n\n' + (m[1] === 'livre' ? 'Votre colis' + (c.exp_nom ? ' envoyé par ' + c.exp_nom : '') + ' vient d\'être livré.' : 'Votre colis' + (c.exp_nom ? ' envoyé par ' + c.exp_nom : '') + ' est en cours de livraison.') + '\n\nSuivi : ' + lien + '\n\n' + p.entreprise + (p.tel ? '\n' + p.tel : ''), p.entreprise);
      } catch (e) { /* un email qui ne part pas ne bloque jamais une livraison */ }
    });
  }
  /* Retire un colis des arrêts non faits. types : 'L' livraison, 'E' enlèvement */
  function sortDesTournees(id, types, fait) {
    T('tournees').slice().forEach(function (t) {
      if (t.statut === 'terminee') return;
      var a = arrets(t), touche = false, b = [];
      a.forEach(function (x) {
        if (x.id === id && !x.f && types.indexOf(x.t) >= 0) { touche = true; if (fait) { x.f = fait; x.h = maintenant(); b.push(x); } } else b.push(x);
      });
      if (touche) { t.arrets = JSON.stringify(b); sauve('tournees', t); }
    });
  }
  function dansAutreTournee(id, type, saufId) {
    return T('tournees').filter(function (t) { return t.id !== saufId && t.statut !== 'terminee' && arrets(t).some(function (x) { return x.id === id && x.t === type && !x.f; }); })[0];
  }
  function cloture(t, auteur) {
    if (t.statut !== 'en_cours') err('Cette tournée n\'est pas en cours');
    var a = arrets(t);
    a.forEach(function (x) {
      if (x.f) return;
      x.f = 'absent'; x.h = maintenant();
      var c = un('colis', x.id);
      if (x.t === 'L' && c && c.statut === 'en_livraison') statut(c, 'recu', 'Livraison reportée, colis de retour au dépôt', 'Non livré en fin de tournée', auteur);
    });
    t.arrets = JSON.stringify(a); t.statut = 'terminee'; t.terminee = maintenant(); sauve('tournees', t);
  }
  var CH_COLIS = ['ref','expediteur_id','exp_nom','exp_adresse','exp_cp','exp_ville','exp_tel','exp_lat','exp_lon','dest_nom','dest_societe','dest_adresse','dest_complement','dest_cp','dest_ville','dest_tel','dest_email','lat','lon','instructions','pieces','poids','contenu','signature','date_prevue'];
  function verifColis(c) {
    [['dest_nom','le nom du destinataire'],['dest_adresse','l\'adresse'],['dest_cp','le code postal'],['dest_ville','la ville']].forEach(function (k) { if (!c[k[0]]) err('Il manque ' + k[1]); });
    var n = Math.floor(Number(c.pieces || 1)); if (!(n >= 1 && n <= 99)) err('Nombre de pièces : entre 1 et 99');
    c.pieces = n;
  }

  /* ---------- Suivi public : aucune donnée personnelle (ni nom, ni adresse, ni téléphone) ---------- */
  function suivi() {
    var l = lireCode(req.n), c = l && un('colis', l.id);
    if (!c) err('Aucun colis avec ce numéro. Vérifiez les 10 chiffres après CTR.');
    var p = params(), t = T('tournees').filter(function (t) { return t.statut !== 'terminee' && arrets(t).some(function (x) { return x.t === 'L' && x.id === c.id && !x.f; }); })[0];
    var ar = t && arrets(t).filter(function (x) { return x.t === 'L' && x.id === c.id; })[0], fini = ['livre', 'retour', 'annule'].indexOf(c.statut) >= 0;
    return { suivi: { id: c.id, statut: c.statut, pieces: c.pieces, expediteur: c.exp_nom, ville: c.dest_ville, cp: c.dest_cp,
      jour: fini ? '' : (t ? t.date : c.date_prevue), eta: !fini && c.statut === 'en_livraison' && ar ? ar.eta || '' : '', marge: p.marge,
      evenements: T('evenements').filter(function (e) { return e.colis_id === c.id && e.public; }).map(function (e) { return { date: e.date, statut: e.statut, texte: e.public }; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }) },
      entreprise: { nom: p.entreprise, tel: p.tel, email: p.email } };
  }

  /* ---------- Bureau ---------- */
  var ADMIN = {
    'ping': function () { return {}; },
    'tout': function () {
      var lim = S.jour(new Date(Date.now() - 90 * 864e5)), fini = { livre: 1, retour: 1, annule: 1 };
      return { data: { colis: T('colis').filter(function (c) { return !fini[c.statut] || c.updated >= lim; }), tournees: T('tournees').filter(function (t) { return t.date >= lim || t.statut !== 'terminee'; }), chauffeurs: T('chauffeurs'), expediteurs: T('expediteurs'), params: params() } };
    },
    'colis.detail': function () { var id = String(req.id); return { evenements: T('evenements').filter(function (e) { return e.colis_id === id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }) }; },
    'colis.chercher': function () { var l = lireCode(req.n), c = l && un('colis', l.id); return { colis: c || null }; },
    'colis.creer': function () {
      var l = req.colis || [], ids = [];
      if (!l.length || l.length > 300) err('Entre 1 et 300 colis à la fois');
      l = l.map(function (x, i) { var c = champs(x, CH_COLIS); try { verifColis(c); } catch (e) { err((l.length > 1 ? 'Ligne ' + (i + 1) + ' : ' : '') + e.message); } return c; });
      l.forEach(function (c) {
        do { var n = String(parseInt(S.uuid().replace(/-/g, '').slice(0, 12), 16) % 1e9); while (n.length < 9) n = '0' + n; c.id = 'CTR' + n + cleLuhn(n); } while (un('colis', c.id));
        statut(c, 'cree', 'Étiquette créée, en attente de prise en charge', '', 'Bureau'); ids.push(c.id);
      });
      return { ids: ids };
    },
    'colis.modifier': function () {
      var c = dois('colis', req.id, 'Colis'); if (['livre', 'annule', 'retour'].indexOf(c.statut) >= 0) err('Ce colis est terminé, il n\'est plus modifiable');
      var n = champs(req.colis, CH_COLIS); for (var k in n) c[k] = n[k];
      verifColis(c); sauve('colis', c); return {};
    },
    'colis.statut': function () {
      if (!STATUTS[req.statut]) err('Statut inconnu');
      var ids = req.ids || [], s = req.statut;
      ids.map(function (id) { return dois('colis', id, 'Colis ' + id); }).forEach(function (c) {
        if (c.statut === s) return;
        if (s === 'en_livraison' && !dansAutreTournee(c.id, 'L', '')) err('Pour passer en livraison, mets le colis dans une tournée');
        sortDesTournees(c.id, s === 'recu' ? ['E'] : ['E', 'L'], s === 'livre' ? 'ok' : s === 'echec' ? 'echec' : '');
        if (s === 'recu' && c.statut === 'en_livraison') sortDesTournees(c.id, ['L'], '');
        statut(c, s, '', req.note, 'Bureau');
      });
      return {};
    },
    'colis.reception': function () {
      var l = lireCode(req.n), c = l && un('colis', l.id); if (!c) err('Numéro inconnu');
      if (c.statut !== 'cree') return { colis: c, deja: true };
      sortDesTournees(c.id, ['E'], ''); return { colis: statut(c, 'recu', 'Colis reçu à notre dépôt', '', 'Réception') };
    },
    'tournee.enregistrer': function () {
      var src = req.tournee || {}, t = src.id ? dois('tournees', src.id, 'Tournée') : { id: S.uuid(), statut: 'prevue' };
      if (t.statut === 'terminee') err('Cette tournée est terminée');
      var cours = t.statut === 'en_cours', avant = arrets(t), vus = {}, neuf = [];
      var n = champs(src, ['nom','date','depart','chauffeur_id','vehicule','distance','duree']); for (var k in n) t[k] = n[k];
      if (!/^\d{4}-\d\d-\d\d$/.test(t.date)) err('Choisis une date'); if (!/^\d\d:\d\d$/.test(t.depart)) err('Choisis une heure de départ');
      if (t.chauffeur_id) dois('chauffeurs', t.chauffeur_id, 'Chauffeur');
      (src.arrets || []).forEach(function (x) {
        var cle = x.t + x.id; if ((x.t !== 'L' && x.t !== 'E') || vus[cle]) err('Arrêt en double ou invalide'); vus[cle] = 1;
        var c = dois('colis', x.id, 'Colis ' + x.id), old = avant.filter(function (a) { return a.t === x.t && a.id === x.id; })[0];
        var a = old || { t: x.t, id: x.id }; if (!a.f) a.eta = /^\d\d:\d\d$/.test(x.eta || '') ? x.eta : '';
        if (!a.f) {
          var autre = dansAutreTournee(c.id, x.t, t.id); if (autre) err(c.id + ' est déjà dans la tournée « ' + autre.nom + ' »');
          if (x.t === 'E' ? c.statut !== 'cree' : ['cree', 'recu', 'echec', 'en_livraison'].indexOf(c.statut) < 0) err(c.id + ' ne peut pas être ajouté (' + STATUTS[c.statut] + ')');
          if (x.t === 'E' && vus['L' + x.id]) err(c.id + ' : l\'enlèvement doit passer avant la livraison');
          if (cours && !old && x.t === 'L' && !vus['E' + x.id]) err('Le chauffeur est déjà parti : seul un enlèvement peut être ajouté, ou une livraison dont l\'enlèvement est dans la tournée');
        }
        neuf.push(a);
      });
      if (cours) avant.forEach(function (a) {
        if (vus[a.t + a.id]) return; if (a.f) err('Un arrêt déjà fait ne peut pas être retiré');
        var c = un('colis', a.id); if (a.t === 'L' && c && c.statut === 'en_livraison') statut(c, 'recu', 'Livraison reportée', '', 'Bureau');
      });
      t.arrets = JSON.stringify(neuf); t = sauve('tournees', t); return { id: t.id };
    },
    'tournee.supprimer': function () { var t = dois('tournees', req.id, 'Tournée'); if (t.statut !== 'prevue') err('Seule une tournée pas encore partie peut être supprimée'); retire('tournees', t.id); return {}; },
    'tournee.cloturer': function () { cloture(dois('tournees', req.id, 'Tournée'), 'Bureau'); return {}; },
    'chauffeur.enregistrer': function () {
      var c = req.chauffeur.id ? dois('chauffeurs', req.chauffeur.id, 'Chauffeur') : { id: S.uuid(), cle: S.uuid().replace(/-/g, ''), actif: 'oui' };
      var n = champs(req.chauffeur, ['nom','tel','actif']); for (var k in n) c[k] = n[k]; if (!c.nom) err('Il manque le nom');
      if (req.nouvelleCle) c.cle = S.uuid().replace(/-/g, '');
      sauve('chauffeurs', c); return { id: c.id };
    },
    'expediteur.enregistrer': function () {
      var e = req.expediteur.id ? dois('expediteurs', req.expediteur.id, 'Expéditeur') : { id: S.uuid() };
      var n = champs(req.expediteur, ['nom','adresse','cp','ville','tel','email','lat','lon']); for (var k in n) e[k] = n[k];
      if (!e.nom || !e.adresse || !e.cp || !e.ville) err('Nom et adresse complète obligatoires'); sauve('expediteurs', e); return { id: e.id };
    },
    'expediteur.supprimer': function () { dois('expediteurs', req.id, 'Expéditeur'); retire('expediteurs', req.id); return {}; },
    'params': function () { var n = champs(req.params, Object.keys(PARAM_DEFAUT)); for (var k in n) sauve('parametres', { id: k, valeur: n[k] }); return { params: params() }; }
  };

  /* ---------- Chauffeur (lien personnel, ne voit que ses tournées) ---------- */
  function chauffeur() {
    var k = String(req.cle || ''), ch = k.length >= 20 && T('chauffeurs').filter(function (c) { return c.cle === k && c.actif !== 'non'; })[0];
    if (!ch) err('Ce lien chauffeur n\'est plus valide. Demandez-en un nouveau au bureau.');
    function vue() {
      var j = S.jour(new Date()), hier = S.jour(new Date(Date.now() - 864e5)), p = params();
      var ts = T('tournees').filter(function (t) { return t.chauffeur_id === ch.id && (t.statut === 'en_cours' || (t.statut === 'prevue' && t.date >= hier) || (t.statut === 'terminee' && t.date === j)); })
        .sort(function (a, b) { return a.date + a.depart < b.date + b.depart ? -1 : 1; });
      var ids = {}; ts.forEach(function (t) { arrets(t).forEach(function (a) { ids[a.id] = 1; }); });
      return { chauffeur: ch.nom, entreprise: { nom: p.entreprise, tel: p.tel, site: p.site }, motifs: MOTIFS, tournees: ts,
        colis: T('colis').filter(function (c) { return ids[c.id]; }).map(function (c) { var o = {}; ['id','ref','exp_nom','exp_adresse','exp_cp','exp_ville','exp_tel','exp_lat','exp_lon','dest_nom','dest_societe','dest_adresse','dest_complement','dest_cp','dest_ville','dest_tel','lat','lon','instructions','pieces','poids','contenu','signature','statut'].forEach(function (k) { o[k] = c[k]; }); return o; }) };
    }
    if (req.action === 'ch.vue') return vue();
    var t = un('tournees', req.tournee); if (!t || t.chauffeur_id !== ch.id) err('Cette tournée ne vous est plus attribuée');
    var a = arrets(t);
    function garde() { t.arrets = JSON.stringify(a); t = sauve('tournees', t); }
    if (req.action === 'ch.demarrer') {
      if (t.statut !== 'prevue') return vue(); // renvoi après coupure réseau : déjà pris en compte
      var charges = req.charges || [], enl = {}, q = maintenant();
      var pl = t.depart.split(':'), re = S.heure(new Date(q)).split(':'), dec = (Number(re[0]) * 60 + Number(re[1])) - (Number(pl[0]) * 60 + Number(pl[1]));
      a.forEach(function (x) {
        if (x.t === 'E') enl[x.id] = 1;
        if (x.eta) { var m = x.eta.split(':'), v = Math.max(0, Math.min(1439, Number(m[0]) * 60 + Number(m[1]) + dec)); x.eta = ('0' + Math.floor(v / 60)).slice(-2) + ':' + ('0' + v % 60).slice(-2); }
      });
      a.forEach(function (x) {
        if (x.t !== 'L' || x.f || enl[x.id]) return; var c = un('colis', x.id);
        if (c && charges.indexOf(x.id) >= 0 && ['cree', 'recu', 'echec'].indexOf(c.statut) >= 0) statut(c, 'en_livraison', 'Colis en cours de livraison', '', ch.nom);
        else { x.f = 'absent'; x.h = q; if (c) evt(c, c.statut, '', 'Pas chargé au départ de la tournée ' + t.nom, ch.nom); }
      });
      t.statut = 'en_cours'; t.demarree = q; garde(); return vue();
    }
    if (req.action === 'ch.arret') {
      var x = a.filter(function (x) { return x.t === req.t && x.id === req.id; })[0]; if (!x) err('Cet arrêt n\'est plus dans la tournée');
      if (x.f) return vue();
      if (t.statut !== 'en_cours') err('La tournée n\'est pas démarrée');
      var c = dois('colis', x.id, 'Colis'), ok = req.resultat === 'ok';
      if (!ok && MOTIFS.indexOf(req.motif) < 0) err('Choisis un motif');
      if (x.t === 'L') {
        if (ok && c.signature === 'oui' && !req.signature) err('Signature obligatoire pour ce colis');
        if (ok && !req.signature && !req.photo) err('Il faut une photo ou une signature');
        if (req.photo) c.preuve_photo = S.fichier(c.id + '_photo.jpg', req.photo);
        if (req.signature) c.preuve_signature = S.fichier(c.id + '_signature.png', req.signature);
        if (ok) c.remis_a = String(req.remis_a || '').slice(0, 80);
        var pos = req.lat ? 'Position ' + Number(req.lat).toFixed(5) + ', ' + Number(req.lon).toFixed(5) : '', note = [String(req.note || '').slice(0, 300), pos].filter(String).join(' · ');
        x.f = ok ? 'ok' : 'echec'; x.h = maintenant(); garde();
        statut(c, ok ? 'livre' : 'echec', ok ? 'Colis livré' : 'Livraison non aboutie : ' + req.motif.toLowerCase(), note, ch.nom);
      } else {
        x.f = ok ? 'ok' : 'echec'; x.h = maintenant();
        var liv = a.filter(function (y) { return y.t === 'L' && y.id === x.id && !y.f; })[0];
        if (ok) { c = statut(c, 'recu', 'Colis pris en charge chez l\'expéditeur', req.note, ch.nom); if (liv) statut(c, 'en_livraison', 'Colis en cours de livraison', '', ch.nom); }
        else { evt(c, c.statut, '', 'Enlèvement non fait : ' + req.motif + (req.note ? ' · ' + req.note : ''), ch.nom); if (liv) { liv.f = 'absent'; liv.h = maintenant(); } }
        garde();
      }
      return vue();
    }
    if (req.action === 'ch.terminer') { if (t.statut === 'en_cours') cloture(t, ch.nom); return vue(); }
    err('Action inconnue');
  }

  try {
    var a = String(req.action || ''), r;
    if (a === 'suivi') r = suivi();
    else if (a.indexOf('ch.') === 0) r = chauffeur();
    else {
      var j = S.jeton(); if (!j || req.token !== j) return { ok: false, error: 'Clé d\'accès invalide', auth: true };
      if (!Object.prototype.hasOwnProperty.call(ADMIN, a)) err('Action inconnue');
      r = ADMIN[a](); r.maj = maj; r.suppr = suppr;
    }
    if (S.valide) S.valide();
    envoieMails();
    r.ok = true; return r;
  } catch (e) { return { ok: false, error: e.message || String(e), metier: !!e.metier }; }
}
