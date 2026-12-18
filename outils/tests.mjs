// Tests du moteur : node outils/tests.mjs
import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict'; import { randomUUID } from 'node:crypto';
// On teste Code.gs lui-même avec une fausse Google Sheet, donc exactement ce qui est collé dans Apps Script.
const feuilles = {}, props = {}, mails = [];
const feuille = n => feuilles[n] ||= (() => { const d = []; const s = { d, setFrozenRows() {}, getLastColumn: () => d[0]?.length || 0, getLastRow: () => d.length, getMaxColumns: () => 99, getMaxRows: () => 1e4, deleteRow: r => d.splice(r - 1, 1),
  getRange: (r, c, nr, nc) => { const o = { getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => d[r - 1 + i]?.[c - 1 + j] ?? '')), setValues: v => { assert.equal(v.length, nr); v.forEach((l, i) => { assert.equal(l.length, nc); d[r - 1 + i] ||= []; l.forEach((x, j) => d[r - 1 + i][c - 1 + j] = String(x).replace(/^'/, '')); }); return o; }, setFontWeight: () => o, setBackground: () => o }; return o; } }; return s; })();
const fmt = (d, tz, f) => f === 'HH:mm' ? new Intl.DateTimeFormat('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) : new Intl.DateTimeFormat('fr-CA', { timeZone: tz }).format(d);
const cx = vm.createContext({ console, Date, Logger: { log() {} }, SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => feuilles[n], insertSheet: feuille }), flush() {} }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => props[k] = v }) }, Utilities: { getUuid: randomUUID, formatDate: fmt, base64Decode: x => x, newBlob: () => ({}) }, DriveApp: { getRootFolder() {}, getFolderById() { throw 0; }, createFolder: () => ({ getId: () => 'D', isTrashed: () => false, createFile: () => ({ getUrl: () => 'https://drive/x' }) }) }, MailApp: { getRemainingDailyQuota() {}, sendEmail: m => mails.push(m) }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, ContentService: { MimeType: {}, createTextOutput: t => ({ t, setMimeType() { return this; } }) } });
vm.runInContext(readFileSync(new URL('../Code.gs', import.meta.url), 'utf8'), cx); cx.installer();
const brut = r => JSON.parse(cx.doPost({ postData: { contents: JSON.stringify(r) } }).t);
const B = (action, d = {}) => { const r = brut({ token: props.TOKEN, action, ...d }); assert.ok(r.ok, r.error); return r; };
const KO = (re, action, d = {}) => { const r = brut({ token: props.TOKEN, action, ...d }); assert.ok(!r.ok); assert.match(r.error, re); };
const C = (id) => B('colis.chercher', { n: id }).colis, j = fmt(new Date(), 'Europe/Paris', 'x');
const col = (n, x = {}) => ({ dest_nom: n, dest_adresse: '1 rue X', dest_cp: '06000', dest_ville: 'Nice', dest_tel: '0612345678', dest_email: 'a@exemple.fr', exp_nom: 'Exp', lat: '49.1', lon: '-0.3', ...x });

assert.ok(!brut({ action: 'tout' }).ok); assert.ok(!brut({ action: 'tout', token: 'x' }).ok); assert.ok(!brut({ token: props.TOKEN, action: 'constructor' }).ok);
KO(/code postal/, 'colis.creer', { colis: [col('a'), col('b', { dest_cp: '' })] }); assert.equal(B('tout').data.colis.length, 0, 'rien écrit si erreur');
const [a, b, c, d] = B('colis.creer', { colis: [col('=A1'), col('B', { signature: 'oui' }), col('C', { pieces: 3 }), col('D')] }).ids;
assert.equal(C(a).dest_cp, '06000'); assert.equal(C(a).dest_tel, '0612345678'); assert.equal(C(a).dest_nom, '=A1'); assert.match(a, /^CTR\d{10}$/);
assert.equal(cx.lireCode('https://x.fr/suivi?n=' + a).id, a); assert.equal(cx.lireCode(c + '-2').piece, 2); assert.equal(cx.lireCode(a.slice(0, 12) + ((+a[12] + 1) % 10)), null);
B('params', { params: { mails: 'oui', site: 'https://s.fr' } });
B('colis.reception', { n: a }); assert.ok(B('colis.reception', { n: a }).deja); B('colis.statut', { ids: [b, c], statut: 'recu' });
const ch = B('chauffeur.enregistrer', { chauffeur: { nom: 'Z' } }).id, cle = B('tout').data.chauffeurs[0].cle;
const T = { nom: 'T', date: j, depart: '09:00', chauffeur_id: ch, arrets: [{ t: 'L', id: a, eta: '09:10' }, { t: 'L', id: b, eta: '09:20' }, { t: 'L', id: c, eta: '09:30' }, { t: 'E', id: d, eta: '09:40' }, { t: 'L', id: d, eta: '09:50' }] };
KO(/avant la livraison/, 'tournee.enregistrer', { tournee: { ...T, arrets: [{ t: 'L', id: d }, { t: 'E', id: d }] } });
const t = B('tournee.enregistrer', { tournee: T }).id; KO(/déjà dans la tournée/, 'tournee.enregistrer', { tournee: { ...T } });
// suivi public : aucune donnée personnelle
const pub = JSON.stringify(brut({ action: 'suivi', n: b })); assert.doesNotMatch(pub, /0612345678|1 rue X|exemple\.fr|"dest_/); assert.ok(!brut({ action: 'suivi', n: 'CTR0000000000' }).ok);
// chauffeur
const H = (action, x = {}) => brut({ action, cle, tournee: t, ...x }); assert.ok(!brut({ action: 'ch.vue', cle: '' }).ok); assert.equal(H('ch.vue').colis.length, 4); assert.doesNotMatch(JSON.stringify(H('ch.vue')), /dest_email|"cle"/);
assert.ok(!H('ch.arret', { t: 'L', id: a, resultat: 'ok', photo: 'x' }).ok, 'pas avant le départ');
assert.ok(H('ch.demarrer', { charges: [a, b] }).ok); assert.equal(C(a).statut, 'en_livraison'); assert.equal(C(c).statut, 'recu', 'non chargé reste au dépôt'); assert.equal(C(d).statut, 'cree');
assert.match(H('ch.arret', { t: 'L', id: b, resultat: 'ok', photo: 'x' }).error, /Signature/); assert.match(H('ch.arret', { t: 'L', id: a, resultat: 'ok' }).error, /photo ou une signature/);
const ok = { t: 'L', id: a, resultat: 'ok', photo: 'data:image/jpeg;base64,AA', remis_a: 'Voisin' }; H('ch.arret', ok); H('ch.arret', ok); assert.equal(C(a).statut, 'livre'); assert.equal(B('colis.detail', { id: a }).evenements.filter(e => e.statut === 'livre').length, 1, 'renvoi sans doublon');
H('ch.arret', { t: 'L', id: b, resultat: 'echec', motif: 'Destinataire absent' }); assert.equal(C(b).statut, 'echec'); assert.match(JSON.stringify(brut({ action: 'suivi', n: b })), /destinataire absent/);
H('ch.arret', { t: 'E', id: d, resultat: 'ok' }); assert.equal(C(d).statut, 'en_livraison'); KO(/ne peut pas être retiré/, 'tournee.enregistrer', { tournee: { ...T, id: t, arrets: [] } });
H('ch.terminer'); assert.equal(C(d).statut, 'recu', 'non livré revient au dépôt'); assert.ok(H('ch.terminer').ok);
// second passage possible, modification interdite après livraison
const t2 = B('tournee.enregistrer', { tournee: { ...T, nom: 'T2', arrets: [{ t: 'L', id: b }] } }).id; B('tournee.supprimer', { id: t2 }); assert.equal(B('tout').data.tournees.length, 1);
KO(/terminé/, 'colis.modifier', { id: a, colis: { dest_nom: 'Z' } }); B('chauffeur.enregistrer', { chauffeur: { id: ch, actif: 'non' } }); assert.ok(!H('ch.vue').ok, 'lien désactivé');
assert.equal(mails.length, 4); assert.match(mails[0].body, /s\.fr\/suivi\?n=CTR/);
console.log('Tous les tests passent');
