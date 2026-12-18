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
