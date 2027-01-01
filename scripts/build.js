// Baut eine einzige, offline lauffähige HTML-Datei aus
//   src/index.html (Gerüst), src/styles.css, src/js/ (ES-Module, Einstieg src/js/app.js)
// und den eingebetteten Bibliotheken SheetJS und Chart.js. Die Module bündelt esbuild.
// Aufruf: npm install && npm run build
'use strict';
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const OUT = path.join(root, 'Fakultaetsmanagement.html');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const safe = s => s.replace(/<\/script/gi, '<\\/script');

function put(text, marker, content, where) {
  if (marker instanceof RegExp ? !marker.test(text) : !text.includes(marker)) throw new Error(`Platzhalter ${marker} fehlt in ${where}`);
  return text.replace(marker, () => content);
}

/** Module mit esbuild zu einem Skript bündeln. Gemeinsame Einstellungen für Build und Tests. */
function bundle(options) {
  return esbuild.buildSync(Object.assign({
    bundle: true, write: false, format: 'iife', charset: 'utf8', legalComments: 'none', logLevel: 'silent', target: 'es2020'
  }, options)).outputFiles[0].text;
}

/** Adresse des Feedback-Dienstes aus feedback.config.json; die Umgebungsvariable FEEDBACK_URL hat Vorrang (nur für Tests).
 *  Leer = kein Dienst, die Anwendung bleibt ganz ohne Netzwerkzugriff. Erlaubt ist https, http nur für den eigenen Rechner. */
function feedbackUrl() {
  const url = String(process.env.FEEDBACK_URL ?? JSON.parse(read('feedback.config.json')).url ?? '').trim();
  if (!url) return '';
  const u = new URL(url);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))) throw new Error('Die Feedback-Adresse muss mit https:// beginnen: ' + url);
  return u.href;
}

function buildHtml() {
  const demo = n => `'${fs.readFileSync(path.join(root, 'testdaten', n)).toString('base64')}'`;
  let app = bundle({entryPoints: [path.join(root, 'src/js/app.js')]});
  app = put(app, /(['"])\/\*DEMO_XLSX_B64\*\/\1/, demo('Testdaten_Raumplanung.xlsx'), 'src/js/main.js');
  app = put(app, /(['"])\/\*DEMO_PERSONAL_B64\*\/\1/, demo('Testdaten_Personalliste.xlsx'), 'src/js/main.js');
  app = put(app, /(['"])\/\*DEMO_BEDARF_B64\*\/\1/, demo('Testdaten_Lehrbedarf.xlsx'), 'src/js/main.js');
  const fb = feedbackUrl();
  app = put(app, /(['"])\/\*FEEDBACK_URL\*\/\1/, JSON.stringify(fb), 'src/js/kern/feedback.js');
  let html = read('src/index.html');
  if (fb) html = put(html, /connect-src 'none'(?=; form-action)/, 'connect-src ' + new URL(fb).origin, 'src/index.html');
  html = put(html, '<style>/*CSS*/</style>', `<style>\n${read('src/styles.css')}</style>`, 'src/index.html');
  html = put(html, '<script>/*XLSX*/</script>', `<script>${safe(read('node_modules/xlsx/dist/xlsx.core.min.js'))}</script>`, 'src/index.html');
  html = put(html, '<script>/*CHARTJS*/</script>', `<script>${safe(read('node_modules/chart.js/dist/chart.umd.js'))}</script>`, 'src/index.html');
  return put(html, '<script>/*APP*/</script>', `<script>\n${safe(app)}</script>`, 'src/index.html');
}

if (require.main === module) {
  const html = buildHtml();
  fs.writeFileSync(OUT, html);
  console.log('Fakultaetsmanagement.html geschrieben,', (html.length / 1024).toFixed(0), 'KB');
}
module.exports = {buildHtml, bundle, OUT};
