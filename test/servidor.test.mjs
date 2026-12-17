// Testes simulados do servidor (Code.gs) com serviços Google falsos.
// Correr com: node --test   (Node 20 ou mais recente, sem dependências)
// Só dados fictícios (A01, A02, T99...). Não fazem nenhum pedido à rede.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import vm from 'node:vm';

const CODIGO = readFileSync(new URL('../Code.gs', import.meta.url), 'utf8');

function folha(linhas) {
  const d = linhas.map((r) => r.slice());
  const intervalo = (r, c, nr = 1, nc = 1) => ({
    setValue(v) { while (d.length < r) d.push([]); d[r - 1][c - 1] = v; return this; },
    setValues(v) { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { while (d.length < r + i) d.push([]); d[r - 1 + i][c - 1 + j] = v[i][j]; } return this; },
    getValues() { return d.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc)); },
    insertCheckboxes() { return this; }
  });
  return {
    dados: d,
    getDataRange() { return {getValues: () => d.map((r) => r.slice())}; },
    getRange: intervalo,
    appendRow(r) { d.push(r.slice()); }
  };
}

function ambiente() {
  let agora = 0;
  const cacheMap = new Map(), avisos = [], toasts = [];
  const cab = (n) => [Array(n).fill('cab')];
  const folhas = {
    Alunos: folha([['Código', 'Nome', 'Turma', 'PIN provisório', 'Email (opcional)', 'PIN do aluno (protegido)'],
      ['A01', 'Aluno fictício 1', 'TURMA X', '4821', '', ''],
      ['A02', 'Aluno fictício 2', 'TURMA X', '', '', ''],
      ['T99', 'Registo de teste', 'TURMA X', '', 'teste@example.invalid', '']]),
    Unidades: folha([['Turma', 'Disciplina', 'Unidade', 'Registos abertos', 'Autoavaliação final aberta'], ['TURMA X', 'Disc', 'UFCD 0000', true, true]]),
    Registos: folha(cab(14)), Final: folha(cab(15)), Professor: folha(cab(13))
  };
  const props = new Map();
  const ss = {getSheetByName: (n) => folhas[n] || null, toast: (m) => toasts.push(m), getId: () => 'x'};
  let locks = 0;
  const ctx = {
    console: {warn: (m) => avisos.push(m), log() {}},
    SpreadsheetApp: {getActive: () => ss, flush() {}},
    LockService: {getScriptLock: () => ({waitLock() { locks++; }, releaseLock() {}})},
    PropertiesService: {getScriptProperties: () => ({getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v)})},
    CacheService: {getScriptCache: () => ({
      get(k) { const e = cacheMap.get(k); return e && e.ate > agora ? e.v : null; },
      put(k, v, s) { cacheMap.set(k, {v: String(v), ate: agora + s * 1000}); },
      remove(k) { cacheMap.delete(k); },
      removeAll(ks) { ks.forEach((k) => cacheMap.delete(k)); }
    })},
    Utilities: {
      DigestAlgorithm: {SHA_256: 'sha256'}, Charset: {UTF_8: 'utf8'},
      computeDigest: (alg, s) => createHash('sha256').update(s, 'utf8').digest(),
      base64Encode: (b) => Buffer.from(b).toString('base64'),
      getUuid: () => randomUUID(),
      formatDate: () => '2026-12-17'
    },
    Session: {getScriptTimeZone: () => 'Europe/Lisbon'},
    ContentService: {MimeType: {JSON: 'json'}, createTextOutput: (t) => ({setMimeType: () => t})},
    MailApp: {sendEmail() { throw new Error('Não deve enviar e-mail.'); }}
  };
  vm.createContext(ctx);
  vm.runInContext(CODIGO, ctx);
  const api = (fn, ...args) => JSON.parse(ctx.doPost({postData: {contents: JSON.stringify({fn, args})}}));
  const ok = (fn, ...args) => { const r = api(fn, ...args); assert.ok(r.ok, `${fn}: ${r.erro}`); return r.dados; };
  const erro = (fn, ...args) => { const r = api(fn, ...args); assert.equal(r.ok, false, `${fn} devia falhar`); return r.erro; };
  return {ctx, folhas, api, ok, erro, avisos, toasts, avancar: (s) => { agora += s * 1000; }, locks: () => locks};
}

const ID = 'Disc||UFCD 0000';

test('a API já não expõe recuperarPin nem envia e-mails', () => {
  const t = ambiente();
  assert.equal(t.erro('recuperarPin', 'T99'), 'Pedido inválido.');
  assert.equal(t.folhas.Alunos.dados[3][4], 'teste@example.invalid');
  assert.equal(typeof t.ctx.recuperarPin, 'undefined');
});

test('entrar com PIN provisório obriga a trocar e não devolve email', () => {
  const t = ambiente();
  const r = t.ok('entrar', 'a01', '4821');
  assert.equal(r.trocarPin, true);
  assert.equal('email' in r, false);
  assert.match(t.erro('dados', 'A01', '4821', ID), /Escolhe primeiro um PIN novo/);
  assert.match(t.erro('guardar', 'A01', '4821', ID, {exercicio: 'abc', niveis: [1, null, null, null, null, null]}), /Escolhe primeiro/);
});

test('alterarPin exige 6 algarismos, recusa PIN óbvios e recusa email', () => {
  const t = ambiente();
  assert.match(t.erro('alterarPin', 'A01', '4821', '4822', ''), /6 algarismos/);
  assert.match(t.erro('alterarPin', 'A01', '4821', '1234567', ''), /6 algarismos/);
  for (const p of ['123456', '654321', '111111', '121212', '123123', '112233', '456789'])
    assert.match(t.erro('alterarPin', 'A01', '4821', p, ''), /demasiado fácil/, p);
  assert.match(t.erro('alterarPin', 'A01', '4821', '583920', 'x@example.invalid'), /email deixou de ser usado/);
  assert.equal(t.folhas.Alunos.dados[1][4], '');
  t.ok('alterarPin', 'A01', '4821', '583920', '');
  assert.equal(t.folhas.Alunos.dados[1][3], '');
  assert.match(t.folhas.Alunos.dados[1][5], /^h:/);
  assert.equal(t.erro('entrar', 'A01', '4821'), 'Código ou PIN incorretos.');
  const r = t.ok('entrar', 'A01', '583920');
  assert.equal(r.trocarPin, false);
  assert.deepEqual(t.ok('dados', 'A01', '583920', ID).registos, []);
});

test('PIN definitivo antigo com 4 algarismos obriga a trocar', () => {
  const t = ambiente();
  t.folhas.Alunos.dados[2][5] = t.ctx.hashPin_('A02', '5937');
  assert.equal(t.ok('entrar', 'A02', '5937').trocarPin, true);
  assert.match(t.erro('dados', 'A02', '5937', ID), /Escolhe primeiro/);
  t.ok('alterarPin', 'A02', '5937', '582047', '');
  assert.equal(t.ok('entrar', 'A02', '582047').trocarPin, false);
});

test('5 falhas em 10 minutos bloqueiam, mesmo com o PIN certo', () => {
  const t = ambiente();
  for (let i = 0; i < 5; i++) assert.equal(t.erro('entrar', 'A01', '000' + i), 'Código ou PIN incorretos.');
  assert.match(t.erro('entrar', 'A01', '4821'), /Espera 10 minutos/);
  assert.ok(t.avisos.some((m) => m.includes('A01')));
  t.avancar(601);
  assert.equal(t.ok('entrar', 'A01', '4821').codigo, 'A01');
});

test('10 falhas em 6 horas bloqueiam até o professor repor o PIN ou passarem 6 horas', () => {
  const t = ambiente();
  for (let i = 0; i < 5; i++) t.erro('entrar', 'A01', '100' + i);
  t.avancar(601);
  for (let i = 0; i < 5; i++) assert.equal(t.erro('entrar', 'A01', '200' + i), 'Código ou PIN incorretos.');
  t.avancar(601);
  assert.match(t.erro('entrar', 'A01', '4821'), /Fala com o professor/);
  t.avancar(6 * 3600 + 1);
  assert.equal(t.ok('entrar', 'A01', '4821').codigo, 'A01');
});

test('pedidos certos não contam como falhas e cada pedido usa o bloqueio', () => {
  const t = ambiente();
  const antes = t.locks();
  for (let i = 0; i < 30; i++) t.ok('entrar', 'A01', '4821');
  assert.ok(t.locks() - antes >= 60);
  for (let i = 0; i < 4; i++) t.erro('entrar', 'A01', '999' + i);
  t.ok('entrar', 'A01', '4821');
  t.erro('entrar', 'A01', '9995');
  assert.match(t.erro('entrar', 'A01', '4821'), /Espera 10 minutos/);
});

test('o bloqueio de um código não afeta outro', () => {
  const t = ambiente();
  for (let i = 0; i < 5; i++) t.erro('entrar', 'A02', '000' + i);
  assert.equal(t.ok('entrar', 'A01', '4821').codigo, 'A01');
});

test('Gerar PIN em falta cria PIN de 6 algarismos, únicos e não óbvios, e desbloqueia o aluno', () => {
  const t = ambiente();
  for (let i = 0; i < 5; i++) t.erro('entrar', 'A02', '000' + i);
  t.ctx.gerarPins();
  const a02 = t.folhas.Alunos.dados[2][3], t99 = t.folhas.Alunos.dados[3][3];
  assert.match(a02, /^[1-9][0-9]{5}$/);
  assert.match(t99, /^[1-9][0-9]{5}$/);
  assert.notEqual(a02, t99);
  assert.equal(t.folhas.Alunos.dados[1][3], '4821');
  assert.equal(t.ok('entrar', 'A02', a02).trocarPin, true);
  for (let i = 0; i < 200; i++) assert.equal(t.ctx.pinFraco_(t.ctx.pinAleatorio_()), false);
});

test('um aluno só recebe os seus próprios registos', () => {
  const t = ambiente();
  t.ok('alterarPin', 'A01', '4821', '583920', '');
  t.folhas.Alunos.dados[2][5] = t.ctx.hashPin_('A02', '702918');
  t.ok('guardar', 'A01', '583920', ID, {exercicio: 'Registo do A01', niveis: [3, 3, null, null, null, null]});
  t.ok('guardar', 'A02', '702918', ID, {exercicio: 'Registo do A02', niveis: [2, 2, null, null, null, null]});
  const r = t.ok('dados', 'A02', '702918', ID).registos;
  assert.equal(r.length, 1);
  assert.equal(r[0].exercicio, 'Registo do A02');
});
