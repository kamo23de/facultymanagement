// Weiterleitungsdienst für Rückmeldungen (feedback-worker/worker.js). Den Dialog prüft feedback.test.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const workerMod = () => import(path.join(__dirname, '..', 'feedback-worker', 'worker.js'));
const env = {GITHUB_TOKEN: 'geheim', GITHUB_REPO: 'kamo23de/iui_planung_feedback', ALLOWED_ORIGINS: 'https://kamo23de.github.io,null'};
const req = (body, {origin = 'https://kamo23de.github.io', ip = '1.2.3.4', method = 'POST'} = {}) =>
  new Request('https://iui-feedback.example.workers.dev/', {method, headers: {Origin: origin, 'CF-Connecting-IP': ip, 'Content-Type': 'text/plain'},
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined});
const good = {category: 'fehler', title: 'Forecast', text: 'Der Forecast zeigt @alle Abgänge doppelt.', name: 'Karsten', context: {view: 'Forecast', browser: 'Safari'}};

function mockGitHub(responses) {
  const calls = [], orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({url, init, body: JSON.parse(init.body)});
    const r = responses.shift() || {status: 201, json: {number: 42}};
    return new Response(JSON.stringify(r.json || {}), {status: r.status});
  };
  return {calls, restore: () => { globalThis.fetch = orig; }};
}

test('Dienst: legt Issue mit Kategorie, Name und Labels an; Schlüssel nur im Header', async () => {
  const w = await workerMod(); w.resetRateLimit();
  const gh = mockGitHub([]);
  try {
    const res = await w.default.fetch(req(good), env);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {ok: true, number: 42});
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    const c = gh.calls[0];
    assert.equal(c.url, 'https://api.github.com/repos/kamo23de/iui_planung_feedback/issues');
    assert.equal(c.init.headers.Authorization, 'Bearer geheim');
    assert.equal(c.body.title, '[Fehler] Forecast');
    assert.deepEqual(c.body.labels, ['bug', 'feedback']);
    assert.match(c.body.body, /\*\*Von:\*\* Karsten/);
    assert.match(c.body.body, /\*\*Ansicht:\*\* Forecast/);
    assert.match(c.body.body, /@​alle/, '@-Erwähnungen entschärft');
    assert.doesNotMatch(JSON.stringify(c.body), /geheim/);
  } finally { gh.restore(); }
});

test('Dienst: ohne Namen „ohne Namen“, Titel aus Text, Labels je Kategorie, Wiederholung ohne Labels bei 422', async () => {
  const w = await workerMod(); w.resetRateLimit();
  const gh = mockGitHub([{status: 422, json: {message: 'label'}}, {status: 201, json: {number: 7}}]);
  try {
    const res = await w.default.fetch(req({category: 'verbesserung', text: 'Bitte eine Exportfunktion für die Tabellen ergänzen.'}), env);
    assert.deepEqual(await res.json(), {ok: true, number: 7});
    assert.deepEqual(gh.calls[0].body.labels, ['enhancement', 'feedback']);
    assert.equal(gh.calls[1].body.labels, undefined);
    assert.equal(gh.calls[0].body.title, '[Verbesserung] Bitte eine Exportfunktion für die Tabellen ergänzen.');
    assert.match(gh.calls[0].body.body, /_ohne Namen_/);
    assert.deepEqual(w.buildIssue({category: 'allgemein', text: 'Alles gut so weit, danke!'}).labels, ['feedback']);
  } finally { gh.restore(); }
});

test('Dienst: lehnt ab – falsche Herkunft, ungültige Eingaben, zu groß, Bots, zu viele Anfragen, nicht eingerichtet', async () => {
  const w = await workerMod(); w.resetRateLimit();
  const gh = mockGitHub([]);
  try {
    const st = async (r, e = env) => (await w.default.fetch(r, e)).status;
    assert.equal(await st(req(good, {origin: 'https://boese.example'})), 403);
    assert.equal(await st(req(good, {origin: 'null', ip: '9.9.9.9'})), 200, 'lokal geöffnete Datei');
    assert.equal(await st(req('{kaputt', {ip: '5.5.5.5'})), 400);
    assert.equal(await st(req({...good, category: 'x'}, {ip: '5.5.5.5'})), 400);
    assert.equal(await st(req({...good, text: 'kurz'}, {ip: '5.5.5.5'})), 400);
    assert.equal(await st(req('x'.repeat(20000), {ip: '5.5.5.5'})), 413);
    const before = gh.calls.length;
    const bot = await w.default.fetch(req({...good, website: 'spam.example'}, {ip: '6.6.6.6'}), env);
    assert.equal(bot.status, 200); assert.equal(gh.calls.length, before, 'Lockfeld: kein Issue');
    assert.equal(await st(req(good, {method: 'OPTIONS'})), 204);
    assert.equal(await st(req(good, {method: 'GET'})), 200);
    assert.equal(await st(req(good, {ip: '8.8.8.8'}), {GITHUB_REPO: 'a/b'}), 500);
    for (let i = 0; i < 5; i++) assert.equal(await st(req(good, {ip: '7.7.7.7'})), 200);
    assert.equal(await st(req(good, {ip: '7.7.7.7'})), 429);
  } finally { gh.restore(); }
});

test('Dienst: GitHub-Fehler werden ohne Details weitergegeben', async () => {
  const w = await workerMod(); w.resetRateLimit();
  const gh = mockGitHub([{status: 401, json: {message: 'Bad credentials'}}]);
  try {
    const res = await w.default.fetch(req(good), env);
    assert.equal(res.status, 502);
    const t = await res.text();
    assert.doesNotMatch(t, /credentials|geheim/);
  } finally { gh.restore(); }
});
