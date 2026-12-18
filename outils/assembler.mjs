// Régénère Code.gs (à coller dans Apps Script) à partir du serveur Sheets + du moteur.
import { readFileSync, writeFileSync } from 'node:fs';
const d = new URL('..', import.meta.url), lis = f => readFileSync(new URL(f, d), 'utf8');
writeFileSync(new URL('Code.gs', d), lis('outils/serveur-sheets.gs') + '\n' + lis('moteur.js'));
console.log('Code.gs régénéré');
