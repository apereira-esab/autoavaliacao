/**
 * TechLab · Autoavaliação diária — v2
 * Script ligado à Google Sheet do professor (Extensões › Apps Script).
 * O aluno entra com código + PIN; os registos ficam nesta folha de cálculo.
 */

const F = {unidades: 'Unidades', alunos: 'Alunos', registos: 'Registos', final: 'Final', professor: 'Professor', sintese: 'Síntese'};
const CRITERIOS = ['Conhecimentos (D1)', 'Resolução de problemas (D2)', 'Autonomia', 'Participação', 'Empenho', 'Respeito'];
const PESOS = [0.4, 0.4, 0.05, 0.05, 0.05, 0.05];
const VALORES = [6, 10, 14, 18];

const CABECALHOS = {};
CABECALHOS[F.unidades] = ['Turma', 'Disciplina', 'Unidade', 'Registos abertos', 'Autoavaliação final aberta'];
CABECALHOS[F.alunos] = ['Código', 'Nome', 'Turma', 'PIN provisório', 'Email (opcional)', 'PIN do aluno (protegido)'];
CABECALHOS[F.registos] = ['Carimbo', 'Data', 'Código', 'Turma', 'Disciplina', 'Unidade', 'Hoje trabalhei em'].concat(CRITERIOS, ['Próximo passo']);
CABECALHOS[F.final] = ['Carimbo', 'Código', 'Turma', 'Disciplina', 'Unidade'].concat(CRITERIOS, ['Aprendi melhor', 'Ainda me custa', 'Vou fazer', 'Classificação que espera']);
CABECALHOS[F.professor] = ['Código', 'Turma', 'Disciplina', 'Unidade'].concat(CRITERIOS, ['Classificação', 'Comentário', 'Mostrar ao aluno']);

/* ---------- Página do aluno ---------- */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Aluno')
    .setTitle('A minha aula · TechLab')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- API para a página alojada fora da Google (GitHub Pages) ---------- */

/* A recuperação do PIN por e-mail foi retirada: o PIN só é reposto pelo professor (apagar D e F e «Gerar PIN em falta»). */
const API_FUNCOES = {entrar: entrar, dados: dados, guardar: guardar, guardarFinal: guardarFinal, alterarPin: alterarPin};

function doPost(e) {
  let out;
  try {
    const pedido = JSON.parse(e && e.postData ? e.postData.contents : '{}');
    const fn = API_FUNCOES[pedido.fn];
    if (!fn) throw new Error('Pedido inválido.');
    out = {ok: true, dados: fn.apply(null, Array.isArray(pedido.args) ? pedido.args : [])};
  } catch (err) {
    out = {ok: false, erro: err && err.message ? err.message : String(err)};
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Menu do professor ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('TechLab')
    .addItem('1. Preparar folhas', 'preparar')
    .addItem('2. Gerar PIN em falta', 'gerarPins')
    .addItem('3. Criar linhas do professor', 'criarLinhasProfessor')
    .addItem('4. Gerar cartões de acesso', 'gerarCartoes')
    .addItem('5. Fichas individuais (PDF)', 'abrirFichas')
    .addSeparator()
    .addItem('Atualizar síntese', 'atualizarSintese')
    .addToUi();
}

function preparar() {
  const ss = SpreadsheetApp.getActive();
  const novas = {};
  Object.keys(CABECALHOS).forEach(function (nome) {
    const sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
    const cab = CABECALHOS[nome];
    novas[nome] = sh.getLastRow() === 0;
    if (novas[nome]) sh.getRange(1, 1, 1, cab.length).setValues([cab]);
    sh.getRange(1, 1, 1, cab.length).setFontWeight('bold').setBackground('#e4efe9');
    sh.setFrozenRows(1);
  });
  if (novas[F.unidades]) {
    const u = ss.getSheetByName(F.unidades);
    u.getRange('D2:E40').insertCheckboxes();
    u.getRange(2, 1, 1, 5).setValues([['1.º TEA', 'Sistemas Digitais', 'UFCD 6024', true, false]]);
  }
  const al = ss.getSheetByName(F.alunos);
  al.getRange('D:D').setNumberFormat('@');
  if (novas[F.alunos]) al.getRange(2, 1, 1, 3).setValues([['A01', 'Nome do aluno', '1.º TEA']]);
  al.getRange('F:F').setFontColor('#8a9a93');
  ss.getSheetByName(F.registos).getRange('B:B').setNumberFormat('@');
  const pr = ss.getSheetByName(F.professor);
  pr.getRange('E2:J1000').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireNumberBetween(0, 20).setAllowInvalid(false)
    .setHelpText('Valor de 0 a 20 (referências: 6, 10, 14, 18).').build());
  pr.getRange('K2:K1000').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireNumberBetween(0, 20).setAllowInvalid(false).build());
  ss.toast('Folhas preparadas. Preenche Unidades e Alunos.');
}

function gerarPins() {
  const sh = folha_(F.alunos), v = sh.getDataRange().getValues();
  const usados = new Set(v.slice(1).map(function (r) { return txt_(r[3]); }).filter(String));
  let n = 0;
  for (let i = 1; i < v.length; i++) {
    if (txt_(v[i][0]) && !txt_(v[i][3]) && !txt_(v[i][5])) {
      let p;
      do { p = pinAleatorio_(); } while (usados.has(p));
      usados.add(p);
      sh.getRange(i + 1, 4).setValue(p);
      limparTentativas_(cod_(v[i][0]));
      n++;
    }
  }
  SpreadsheetApp.getActive().toast(n ? n + ' PIN provisórios gerados.' : 'Todos os alunos já têm PIN. Para repor um PIN, apaga as colunas D e F desse aluno e volta a gerar.');
}

function criarLinhasProfessor() {
  const sh = folha_(F.professor);
  const existe = new Set(professores_().map(function (p) { return p.codigo + '|' + p.turma + '|' + p.id; }));
  const unidades = unidadesTodas_(), novas = [];
  alunosTodos_().forEach(function (a) {
    unidades.filter(function (u) { return u.turma === a.turma; }).forEach(function (u) {
      if (!existe.has(a.codigo + '|' + a.turma + '|' + u.id))
        novas.push([a.codigo, a.turma, u.disciplina, u.unidade, '', '', '', '', '', '', '', '', false]);
    });
  });
  if (!novas.length) { SpreadsheetApp.getActive().toast('Não há linhas novas a criar.'); return; }
  const inicio = ultimaLinha_(sh) + 1;
  sh.getRange(inicio, 1, novas.length, 13).setValues(novas);
  sh.getRange(inicio, 13, novas.length, 1).insertCheckboxes();
  SpreadsheetApp.getActive().toast(novas.length + ' linhas criadas.');
}

function atualizarSintese() {
  const ss = SpreadsheetApp.getActive();
  const regs = registos_(), fins = finais_(), profs = professores_(), unidades = unidadesTodas_();
  const cab = ['Turma', 'Disciplina', 'Unidade', 'Código', 'Nome', 'Aulas registadas', 'Último registo']
    .concat(CRITERIOS, ['Estimativa pelos registos', 'Autoavaliação final', 'Classificação que espera', 'Classificação final', 'Diferença (espera − final)']);
  const out = [cab];
  alunosTodos_().forEach(function (a) {
    unidades.filter(function (u) { return u.turma === a.turma; }).forEach(function (u) {
      const meu = function (x) { return x.codigo === a.codigo && x.turma === a.turma && x.id === u.id; };
      const rs = regs.filter(meu).sort(function (x, y) { return x.data.localeCompare(y.data); });
      const medias = CRITERIOS.map(function (_, i) {
        const v = rs.map(function (r) { return r.niveis[i]; }).filter(function (n) { return n !== null; }).slice(-3).map(valor_);
        return v.length ? arred_(v.reduce(function (s, x) { return s + x; }, 0) / v.length) : '';
      });
      const est = medias.every(function (m) { return m !== ''; }) ? arred_(ponderar_(medias)) : '';
      const f = fins.find(meu), p = profs.find(meu);
      const fv = f && f.niveis.every(function (n) { return n !== null; }) ? arred_(ponderar_(f.niveis.map(valor_))) : '';
      const espera = f && f.espero !== null ? f.espero : '';
      const cp = p && p.classificacao !== null ? p.classificacao : '';
      out.push([a.turma, u.disciplina, u.unidade, a.codigo, a.nome, rs.length, rs.length ? rs[rs.length - 1].data : '']
        .concat(medias, [est, fv, espera, cp, espera !== '' && cp !== '' ? espera - cp : '']));
    });
  });
  const sh = ss.getSheetByName(F.sintese) || ss.insertSheet(F.sintese);
  if (sh.getFilter()) sh.getFilter().remove();
  sh.clear();
  sh.getRange(1, 1, out.length, cab.length).setValues(out);
  sh.getRange(1, 1, 1, cab.length).setFontWeight('bold').setBackground('#e4efe9').setWrap(true);
  sh.setFrozenRows(1);
  sh.getRange(1, 8).setNote('Cada critério: média dos 3 registos mais recentes do aluno (escala 6–18).');
  if (out.length > 1) sh.getRange(1, 1, out.length, cab.length).createFilter();
  ss.toast('Síntese atualizada: ' + (out.length - 1) + ' linhas.');
}

/** Cria um Google Doc com um cartão por aluno com PIN provisório (6 por página A4). */
function gerarCartoes() {
  const ui = SpreadsheetApp.getUi(), props = PropertiesService.getScriptProperties();
  let url = props.getProperty('URL_APP') || '';
  const r = ui.prompt('Cartões de acesso',
    'Cola o endereço da página dos alunos (por exemplo, o do GitHub Pages).' + (url ? '\nDeixa vazio para usar o último: ' + url : ''),
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  if (txt_(r.getResponseText())) url = txt_(r.getResponseText());
  if (!/^https:\/\/\S+$/.test(url)) {
    ui.alert('Endereço inválido: tem de começar por https://');
    return;
  }
  props.setProperty('URL_APP', url);
  const alunos = linhas_(F.alunos).map(function (x) { return x.r; })
    .filter(function (r) { return txt_(r[0]) && txt_(r[3]); })
    .map(function (r) { return {codigo: cod_(r[0]), nome: txt_(r[1]), turma: txt_(r[2]), pin: txt_(r[3])}; })
    .sort(function (a, b) { return a.turma.localeCompare(b.turma) || a.codigo.localeCompare(b.codigo, 'pt', {numeric: true}); });
  if (!alunos.length) { ui.alert('Nenhum aluno tem PIN provisório. Usa primeiro "Gerar PIN em falta".'); return; }
  try {
    gerarCartoesDoc_(ui, url, alunos);
  } catch (e) {
    ui.alert('Não foi possível criar os cartões: ' + e.message);
  }
}

function gerarCartoesDoc_(ui, url, alunos) {
  const qr = UrlFetchApp.fetch('https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=32&ecc=L&data=' + encodeURIComponent(url)).getBlob();
  const doc = DocumentApp.create('TechLab · Cartões de acesso · ' + hoje_() + ' (apagar depois de imprimir)');
  const body = doc.getBody();
  body.setMarginTop(36).setMarginBottom(36).setMarginLeft(40).setMarginRight(40);
  for (let p = 0; p < alunos.length; p += 6) {
    if (p) body.appendPageBreak();
    const pagina = alunos.slice(p, p + 6), vazio = [];
    for (let i = 0; i < pagina.length; i += 2) vazio.push([' ', ' ']);
    const t = body.appendTable(vazio);
    t.setBorderColor('#9aa9a2').setBorderWidth(1);
    pagina.forEach(function (a, i) { cartao_(t.getCell(Math.floor(i / 2), i % 2), a, qr); });
    for (let c = 0; c < 2; c++) t.getCell(0, c).setWidth(257);
  }
  doc.saveAndClose();
  let onde = 'no teu Google Drive';
  try {
    const pastas = DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getParents();
    if (pastas.hasNext()) {
      const pasta = pastas.next();
      DriveApp.getFileById(doc.getId()).moveTo(pasta);
      onde = 'na pasta "' + pasta.getName() + '"';
    }
  } catch (e) { onde = 'no teu Google Drive (não foi possível mover para a pasta da folha)'; }
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px">' +
    '<p>' + alunos.length + ' cartões criados ' + onde + '.</p>' +
    '<p><a href="' + doc.getUrl() + '" target="_blank">Abrir o documento</a></p>' +
    '<p style="color:#7a4f0e">O documento contém os PIN: apaga-o depois de imprimir.</p></div>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(380).setHeight(170), 'Cartões de acesso');
}

function cartao_(cell, a, qr) {
  cell.setPaddingTop(10).setPaddingBottom(10).setPaddingLeft(12).setPaddingRight(12);
  const linha = function (texto, tam, negrito, cor, primeira) {
    let p;
    if (primeira && cell.getNumChildren()) { p = cell.getChild(0).asParagraph(); p.setText(texto); }
    else p = cell.appendParagraph(texto);
    p.setSpacingBefore(0).setSpacingAfter(3);
    p.editAsText().setFontFamily('Arial').setFontSize(tam).setBold(negrito).setForegroundColor(cor || '#19352e');
    return p;
  };
  linha('TECHLAB · A MINHA AULA', 8, true, '#4f6b61', true);
  linha(a.nome || a.codigo, 12, true);
  linha('Turma: ' + a.turma, 9, false, '#4f6b61');
  linha('Código: ' + a.codigo + '     PIN: ' + a.pin, 13, true);
  cell.appendImage(qr.copyBlob()).setWidth(100).setHeight(100);
  linha('1. Lê o código QR (ou usa a ligação do Classroom).\n2. Entra com o código e o PIN.\n3. Escolhe um PIN só teu, com 6 algarismos: a partir daí, o PIN deste cartão deixa de funcionar.\nSe te esqueceres do PIN, fala com o professor.', 8, false, '#4f6b61');
}

/* ---------- Fichas individuais em PDF ---------- */

const NIVEIS_TXT = [
  ['Com erros', 'Essencial', 'Justifico', 'Transfiro'],
  ['Com erros', 'Resolvo o essencial', 'Verifico', 'Adapto e justifico'],
  ['Raramente', 'Por vezes', 'Frequentemente', 'Consistentemente']
];

function abrirFichas() {
  const ui = SpreadsheetApp.getUi();
  const unidades = unidadesTodas_(), alunos = alunosTodos_();
  if (!unidades.length || !alunos.length) { ui.alert('Preenche primeiro as folhas Unidades e Alunos.'); return; }
  const dados = JSON.stringify({u: unidades, a: alunos}).replace(/</g, '\\u003c');
  const html = '<style>body{font-family:Arial,sans-serif;font-size:14px;color:#19352e}label{font-weight:bold}' +
    'select,button{font:inherit;width:100%;padding:7px;margin:4px 0 14px}button{background:#175c4c;color:#fff;border:0;border-radius:6px;padding:10px;cursor:pointer}' +
    'button:disabled{opacity:.6}</style>' +
    '<label for="u">Unidade</label><select id="u"></select>' +
    '<label for="a">Aluno</label><select id="a"></select>' +
    '<label for="f">Formato</label><select id="f"><option value="um">Um PDF (resumo + registos)</option><option value="dois">Dois PDF (resumos e registos à parte)</option></select>' +
    '<button id="b">Gerar PDF</button><p id="m"></p>' +
    '<script>const D=' + dados + ';const u=document.getElementById("u"),a=document.getElementById("a"),f=document.getElementById("f"),b=document.getElementById("b"),m=document.getElementById("m");' +
    'D.u.forEach((x,i)=>u.add(new Option(x.turma+" · "+x.disciplina+" · "+x.unidade,i)));' +
    'function fill(){const x=D.u[u.value];a.length=0;a.add(new Option("Toda a turma",""));D.a.filter(s=>s.turma===x.turma).forEach(s=>a.add(new Option(s.codigo+" · "+s.nome,s.codigo)))}' +
    'u.onchange=fill;fill();' +
    'b.onclick=()=>{b.disabled=true;m.textContent="A gerar… pode demorar um minuto.";const x=D.u[u.value];' +
    'google.script.run.withSuccessHandler(r=>{m.textContent=r.n+(r.n===1?" aluno. ":" alunos. ");r.ficheiros.forEach(x=>{const l=document.createElement("a");l.href=x.url;l.target="_blank";l.textContent="Abrir "+x.rotulo;l.style.display="block";l.style.marginTop="6px";m.append(l)});b.disabled=false})' +
    '.withFailureHandler(e=>{m.textContent="Erro: "+e.message;b.disabled=false}).gerarFichas(x.turma,x.id,a.value,f.value)};</script>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(440).setHeight(380), 'Fichas individuais (PDF)');
}

function gerarFichas(turma, id, codigo, modo) {
  const u = unidadesTodas_().find(function (x) { return x.turma === turma && x.id === id; });
  if (!u) throw new Error('Unidade não encontrada.');
  let alunos = alunosTodos_().filter(function (a) { return a.turma === turma; });
  if (codigo) alunos = alunos.filter(function (a) { return a.codigo === cod_(codigo); });
  if (!alunos.length) throw new Error('Não há alunos para esta seleção.');
  const regs = registos_(), fins = finais_(), profs = professores_();
  const base = turma + ' · ' + u.unidade + (codigo ? ' · ' + cod_(codigo) : '') + ' · ' + hoje_();
  let pasta = null;
  try {
    const pastas = DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getParents();
    if (pastas.hasNext()) pasta = pastas.next();
  } catch (e) {}
  const criar = function (paginas, nome, rotulo) {
    const pdf = DriveApp.createFile(Utilities.newBlob(fichasHtml_(paginas), 'text/html', 'fichas.html').getAs(MimeType.PDF).setName(nome + '.pdf'));
    if (pasta) { try { pdf.moveTo(pasta); } catch (e) {} }
    return {url: pdf.getUrl(), nome: pdf.getName(), rotulo: rotulo};
  };
  const partes = alunos.map(function (a) { return fichaPartes_(a, u, regs, fins, profs); });
  let ficheiros;
  if (modo === 'dois') {
    ficheiros = [
      criar(partes.map(function (x) { return x.resumo; }), 'Resumos · ' + base, 'resumos'),
      criar(partes.map(function (x) { return x.registos; }), 'Registos · ' + base, 'registos')
    ];
  } else {
    const paginas = [];
    partes.forEach(function (x) { paginas.push(x.resumo, x.registos); });
    ficheiros = [criar(paginas, 'Fichas · ' + base, 'o PDF')];
  }
  return {ficheiros: ficheiros, n: alunos.length};
}

const COR_NIVEL = ['#e3efe9', '#a6d0bf', '#4e9b82', '#175c4c'];

function fichasHtml_(paginas) {
  return '<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8"><style>' +
    '@page{size:A4;margin:14mm 13mm}' +
    'body{font-family:Arial,Helvetica,sans-serif;color:#19352e;font-size:9.5pt;line-height:1.35;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    'table{border-collapse:collapse;width:100%}td,th{vertical-align:top;text-align:left}' +
    '.band td{background:#175c4c;color:#ffffff;padding:12pt 14pt}' +
    '.eyebrow{font-size:8pt;font-weight:bold;color:#bfe3d5;letter-spacing:.5pt}' +
    '.nome{font-size:20pt;font-weight:bold;margin:3pt 0 2pt}' +
    '.sub{font-size:9pt;color:#e3f2ec}' +
    '.kpi{margin-top:10pt}.kpi td{background:#e6f0eb;padding:8pt 10pt;width:25%;border-left:4pt solid #f3f5ef}' +
    '.kpi td.first{border-left:0}.kpi .v{font-size:18pt;font-weight:bold;color:#175c4c;line-height:1.1}' +
    '.kpi .v.esp{color:#a24f0f}.kpi .l{font-size:8pt;color:#4f6b61}' +
    'h2{font-size:11.5pt;color:#175c4c;margin:14pt 0 5pt;padding-bottom:3pt;border-bottom:1.5pt solid #175c4c}' +
    '.crit th{font-size:7.5pt;color:#4f6b61;font-weight:bold;padding:3pt 5pt;border-bottom:1pt solid #b9cbc2}' +
    '.crit td{padding:5pt;border-bottom:.75pt solid #d3dfd7}' +
    '.sq{border-collapse:separate;border-spacing:1.5pt 0;width:auto}.sq td{width:7pt;height:9pt;padding:0;border:0}' +
    '.badge{font-size:7.5pt;font-weight:bold;padding:1.5pt 5pt}' +
    '.eq{background:#e6f0eb;color:#175c4c}.up{background:#fdf0d8;color:#7a4f0e}.down{background:#e3eef8;color:#2a5680}.na{color:#8a9a93}' +
    '.box td{background:#f6f8f4;border:.75pt solid #d3dfd7;padding:7pt 9pt;width:33%}' +
    '.box .t{font-size:7.5pt;font-weight:bold;color:#a24f0f;margin-bottom:2pt}' +
    '.coment{background:#fff8ec;border-left:3pt solid #e07a2e;padding:7pt 10pt}' +
    '.regs th{font-size:7.5pt;color:#4f6b61;padding:3pt 4pt;border-bottom:1pt solid #b9cbc2}' +
    '.regs td{font-size:8pt;padding:4pt;border-bottom:.5pt solid #e1e9e3}' +
    '.regs tr.z td{background:#f6f8f4}.muted{color:#4f6b61}.small{font-size:8pt}' +
    '.pagina{page-break-after:always}.pagina.ultima{page-break-after:auto}' +
    '</style></head><body>' +
    paginas.map(function (p, i) { return '<div class="pagina' + (i === paginas.length - 1 ? ' ultima' : '') + '">' + p + '</div>'; }).join('') +
    '</body></html>';
}

function fichaPartes_(a, u, regs, fins, profs) {
  const meu = function (x) { return x.codigo === a.codigo && x.turma === a.turma && x.id === u.id; };
  const rs = regs.filter(meu).sort(function (x, y) { return x.data.localeCompare(y.data); });
  const f = fins.find(meu), p = profs.find(meu);
  const medias = [];
  let linhas = '';
  CRITERIOS.forEach(function (c, i) {
    const vals = rs.map(function (r) { return r.niveis[i]; }).filter(function (n) { return n !== null; });
    const rec = vals.slice(-3);
    const atual = rec.length ? Math.round(rec.reduce(function (s, x) { return s + x; }, 0) / rec.length) : null;
    medias.push(rec.length ? rec.map(valor_).reduce(function (s, x) { return s + x; }, 0) / rec.length : null);
    const quadrados = vals.length ? '<table class="sq"><tr>' + vals.slice(-14).map(function (n) {
      return '<td style="background:' + COR_NIVEL[n - 1] + (n === 1 ? ';border:.75pt solid #b5d1c4' : '') + '"></td>'; }).join('') + '</tr></table>' : '<span class="na">sem registos</span>';
    const eu = f ? f.niveis[i] : atual;
    const prof = p ? p.niveis[i] : null;
    let badge = '<span class="na">—</span>';
    if (eu && prof) badge = eu === prof ? '<span class="badge eq">Coincide</span>' : eu > prof ? '<span class="badge up">Acima</span>' : '<span class="badge down">Abaixo</span>';
    linhas += '<tr><td><b>' + esc_(c) + '</b><br><span class="small muted">' + vals.length + ' reg.</span></td>' +
      '<td>' + quadrados + '</td><td>' + esc_(palavra_(i, atual)) + '</td>' +
      '<td>' + (f ? '<b>' + esc_(palavra_(i, f.niveis[i])) + '</b>' : '<span class="na">—</span>') + '</td>' +
      '<td>' + (p && p.valores[i] !== null ? esc_(palavra_(i, prof)) + ' <span class="muted">· ' + fmt_(p.valores[i]) + '</span>' : '<span class="na">—</span>') + '</td>' +
      '<td>' + badge + '</td></tr>';
  });
  const est = medias.every(function (m) { return m !== null; }) ? fmt_(arred_(ponderar_(medias))) : '—';
  const espera = f && f.espero !== null ? fmt_(f.espero) : '—';
  const classFinal = p && p.classificacao !== null ? fmt_(p.classificacao) : '—';
  const periodo = rs.length ? ' · de ' + dataPt_(rs[0].data) + ' a ' + dataPt_(rs[rs.length - 1].data) : '';

  let h = '<table class="band"><tr><td><div class="eyebrow">TECHLAB · FICHA DE AUTOAVALIAÇÃO</div>' +
    '<div class="nome">' + esc_(a.nome || a.codigo) + '</div>' +
    '<div class="sub">' + esc_(a.codigo + ' · ' + a.turma + ' · ' + u.disciplina + ' · ' + u.unidade) + '</div></td>' +
    '<td style="text-align:right;vertical-align:bottom;width:28%"><div class="sub">Emitida a ' + dataPt_(hoje_()) + '</div></td></tr></table>';
  h += '<table class="kpi"><tr>' +
    '<td class="first"><div class="v">' + rs.length + '</div><div class="l">aulas registadas' + esc_(periodo) + '</div></td>' +
    '<td><div class="v">' + est + '</div><div class="l">estimativa pelos registos</div></td>' +
    '<td><div class="v esp">' + espera + '</div><div class="l">classificação que espera</div></td>' +
    '<td><div class="v">' + classFinal + '</div><div class="l">classificação final</div></td></tr></table>';
  h += '<h2>Por critério</h2><table class="crit"><tr><th style="width:22%">Critério</th><th style="width:20%">Percurso</th><th>Os registos sugerem</th><th>Autoavaliação final</th><th>Professor</th><th style="width:10%">Comparação</th></tr>' + linhas + '</table>';
  h += '<p class="small muted" style="margin:3pt 0 0">Percurso: um quadrado por registo, do mais claro (nível mais baixo) ao mais escuro (mais alto). “Os registos sugerem” usa os 3 registos mais recentes.</p>';
  if (f) {
    h += '<h2>Reflexão final do aluno <span class="small muted" style="font-weight:normal">· entregue a ' + dataPt_(f.entregue) + '</span></h2>' +
      '<table class="box" style="border-collapse:separate;border-spacing:4pt 0;margin-left:-4pt;width:auto"><tr>' +
      '<td><div class="t">O QUE APRENDI MELHOR</div>' + esc_(f.aprendi || '—') + '</td>' +
      '<td><div class="t">O QUE AINDA ME CUSTA</div>' + esc_(f.custa || '—') + '</td>' +
      '<td><div class="t">O QUE VOU FAZER</div>' + esc_(f.vou || '—') + '</td></tr></table>';
  }
  if (p && p.comentario) h += '<h2>Comentário do professor</h2><div class="coment">' + esc_(p.comentario) + '</div>';
  let r = '<table class="band"><tr><td style="padding:9pt 14pt"><div class="eyebrow">TECHLAB · REGISTO DAS AULAS</div>' +
    '<div class="nome" style="font-size:14pt">' + esc_(a.nome || a.codigo) + '</div>' +
    '<div class="sub">' + esc_(a.codigo + ' · ' + a.turma + ' · ' + u.disciplina + ' · ' + u.unidade) + '</div></td>' +
    '<td style="text-align:right;vertical-align:bottom;width:30%;padding:9pt 14pt"><div class="sub">' + rs.length + (rs.length === 1 ? ' aula registada' : ' aulas registadas') + esc_(periodo) + '</div></td></tr></table>';
  if (!rs.length) return {resumo: h, registos: r + '<p class="muted" style="margin-top:12pt">Sem registos nesta unidade.</p>'};
  r += '<table class="regs" style="margin-top:10pt"><tr><th style="width:11%">Data</th><th style="width:27%">Trabalhou em</th><th style="width:13%">Conhecimentos</th><th style="width:13%">Resolução</th><th style="width:18%">Atitudes</th><th>Próximo passo</th></tr>';
  rs.forEach(function (x, k) {
    const atitudes = [2, 3, 4, 5].filter(function (i) { return x.niveis[i] !== null; })
      .map(function (i) { return esc_(CRITERIOS[i]) + ': ' + esc_(palavra_(i, x.niveis[i])); }).join('<br>');
    r += '<tr' + (k % 2 ? ' class="z"' : '') + '><td>' + dataPt_(x.data) + '</td><td>' + esc_(x.exercicio || '—') + '</td>' +
      '<td>' + esc_(palavra_(0, x.niveis[0])) + '</td><td>' + esc_(palavra_(1, x.niveis[1])) + '</td>' +
      '<td>' + (atitudes || '—') + '</td><td>' + esc_(x.proximo || '—') + '</td></tr>';
  });
  return {resumo: h, registos: r + '</table>'};
}

function esc_(s) { return txt_(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function palavra_(i, l) { return l ? NIVEIS_TXT[Math.min(i, 2)][l - 1] : '—'; }
function dataPt_(iso) { return txt_(iso).split('-').reverse().join('/'); }
function fmt_(n) { return String(n).replace('.', ','); }

/* ---------- Funções chamadas pela página do aluno ---------- */

function entrar(codigo, pin) {
  const a = aluno_(codigo, pin);
  return {codigo: a.codigo, nome: a.nome, turma: a.turma, unidades: unidades_(a.turma), hoje: hoje_(), trocarPin: a.trocarPin};
}

function dados(codigo, pin, id) {
  const a = alunoComPinDefinitivo_(codigo, pin);
  unidade_(a.turma, id);
  return dados_(a, id);
}

function guardar(codigo, pin, id, reg) {
  const a = alunoComPinDefinitivo_(codigo, pin), u = unidade_(a.turma, id);
  if (!u.aberta) throw new Error('Os registos diários desta unidade estão fechados.');
  reg = reg || {};
  const exercicio = seguro_(reg.exercicio, 300);
  if (exercicio.replace(/^'/, '').length < 3) throw new Error('Escreve em que trabalhaste hoje.');
  const niveis = niveis_(reg.niveis, false);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const hoje = hoje_(), sh = folha_(F.registos);
    const atual = registos_().find(function (r) { return r.codigo === a.codigo && r.turma === a.turma && r.id === id && r.data === hoje; });
    const linha = [new Date(), hoje, a.codigo, a.turma, u.disciplina, u.unidade, exercicio]
      .concat(niveis.map(valor_), [seguro_(reg.proximo, 300)]);
    if (atual) sh.getRange(atual.linha, 1, 1, linha.length).setValues([linha]);
    else sh.appendRow(linha);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return dados_(a, id);
}

function guardarFinal(codigo, pin, id, f) {
  const a = alunoComPinDefinitivo_(codigo, pin), u = unidade_(a.turma, id);
  if (!u.final) throw new Error('A autoavaliação final desta unidade não está aberta.');
  f = f || {};
  const niveis = niveis_(f.niveis, true);
  let espero = '';
  if (f.espero !== null && f.espero !== undefined && f.espero !== '') {
    espero = Number(f.espero);
    if (!(espero >= 0 && espero <= 20 && espero === Math.round(espero))) throw new Error('A classificação deve ser um número inteiro de 0 a 20.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = folha_(F.final);
    const atual = finais_().find(function (x) { return x.codigo === a.codigo && x.turma === a.turma && x.id === id; });
    const linha = [new Date(), a.codigo, a.turma, u.disciplina, u.unidade]
      .concat(niveis.map(valor_), [seguro_(f.aprendi, 600), seguro_(f.custa, 600), seguro_(f.vou, 600), espero]);
    if (atual) sh.getRange(atual.linha, 1, 1, linha.length).setValues([linha]);
    else sh.appendRow(linha);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return dados_(a, id);
}

/**
 * Altera o PIN. O PIN novo tem exatamente 6 algarismos e não pode ser óbvio.
 * O 4.º argumento (email) existia na versão anterior: o email deixou de ser usado e é recusado.
 */
function alterarPin(codigo, pin, novo, email) {
  const a = aluno_(codigo, pin);
  novo = txt_(novo);
  if (txt_(email)) throw new Error('O email deixou de ser usado. Se te esqueceres do PIN, fala com o professor.');
  if (!novo) throw new Error('Escolhe um PIN novo.');
  if (!/^[0-9]{6}$/.test(novo)) throw new Error('O PIN deve ter 6 algarismos.');
  if (pinFraco_(novo)) throw new Error('Esse PIN é demasiado fácil. Escolhe outro.');
  if (novo === txt_(pin)) throw new Error('Escolhe um PIN diferente do atual.');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = folha_(F.alunos);
    sh.getRange(a.linha, 4).setValue('');
    sh.getRange(a.linha, 6).setValue(hashPin_(a.codigo, novo));
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return {ok: true};
}

/* ---------- Auxiliares ---------- */

/** PIN de 6 algarismos (100000–999999) a partir de Utilities.getUuid(), mais imprevisível do que Math.random. */
function pinAleatorio_() {
  let p;
  do {
    const n = parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16);
    p = String(100000 + n % 900000);
  } while (pinFraco_(p));
  return p;
}

const PINS_OBVIOS = ['112233', '123321', '102030', '147258', '159753', '147852', '258369', '123654', '010203'];

/** PIN fáceis de adivinhar: algarismo repetido, sequência, pares ou trios repetidos e uma lista curta de padrões comuns. */
function pinFraco_(p) {
  p = txt_(p);
  return /^(\d)\1+$/.test(p) || '01234567890'.indexOf(p) >= 0 || '09876543210'.indexOf(p) >= 0 ||
    /^(\d\d)\1+$/.test(p) || /^(\d{3})\1$/.test(p) || PINS_OBVIOS.indexOf(p) >= 0;
}

/*
 * Limite de tentativas por código: 5 falhas em 10 minutos e 10 falhas em 6 horas.
 * Cada pedido reserva uma tentativa ANTES de verificar o PIN, sob bloqueio, para que pedidos em paralelo
 * não ultrapassem o limite; se o PIN estiver certo, a reserva é devolvida.
 */
const LIMITES_TENTATIVAS = [
  {chave: 'falhas_', max: 5, segundos: 600, msg: 'Demasiadas tentativas erradas. Espera 10 minutos.'},
  {chave: 'falhas6h_', max: 10, segundos: 21600, msg: 'Demasiadas tentativas erradas. Fala com o professor.'}
];

function reservarTentativa_(c) {
  const cache = CacheService.getScriptCache(), lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    LIMITES_TENTATIVAS.forEach(function (l) {
      if (Number(cache.get(l.chave + c) || 0) >= l.max) throw new Error(l.msg);
    });
    LIMITES_TENTATIVAS.forEach(function (l) {
      const n = Number(cache.get(l.chave + c) || 0) + 1;
      cache.put(l.chave + c, String(n), l.segundos);
      if (n === l.max) console.warn('TechLab: código ' + c + ' bloqueado por tentativas erradas (' + l.chave + ').');
    });
  } finally { lock.releaseLock(); }
}

function devolverTentativa_(c) {
  const cache = CacheService.getScriptCache(), lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    LIMITES_TENTATIVAS.forEach(function (l) {
      const n = Number(cache.get(l.chave + c) || 0) - 1;
      if (n > 0) cache.put(l.chave + c, String(n), l.segundos); else cache.remove(l.chave + c);
    });
  } finally { lock.releaseLock(); }
}

/** Usado quando o professor repõe o PIN («Gerar PIN em falta»): o aluno deixa de estar bloqueado. */
function limparTentativas_(c) {
  CacheService.getScriptCache().removeAll(LIMITES_TENTATIVAS.map(function (l) { return l.chave + c; }));
}

function hashPin_(codigo, pin) {
  const props = PropertiesService.getScriptProperties();
  let sal = props.getProperty('SAL_PIN');
  if (!sal) { sal = Utilities.getUuid(); props.setProperty('SAL_PIN', sal); }
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + codigo + '|' + pin, Utilities.Charset.UTF_8);
  return 'h:' + Utilities.base64Encode(b);
}


function dados_(a, id) {
  const meu = function (x) { return x.codigo === a.codigo && x.turma === a.turma && x.id === id; };
  const registos = registos_().filter(meu).sort(function (x, y) { return x.data.localeCompare(y.data); })
    .map(function (x) { return {data: x.data, exercicio: x.exercicio, niveis: x.niveis, proximo: x.proximo}; });
  const f = finais_().find(meu);
  const p = professores_().find(function (x) { return meu(x) && x.mostrar; });
  return {
    hoje: hoje_(),
    registos: registos,
    final: f ? {entregue: f.entregue, niveis: f.niveis, aprendi: f.aprendi, custa: f.custa, vou: f.vou, espero: f.espero} : null,
    professor: p ? {niveis: p.niveis, valores: p.valores, classificacao: p.classificacao, comentario: p.comentario} : null
  };
}

function aluno_(codigo, pin) {
  const c = cod_(codigo), p = txt_(pin);
  if (!c || !p) throw new Error('Indica o código e o PIN.');
  reservarTentativa_(c);
  const x = linhas_(F.alunos).find(function (x) {
    const r = x.r;
    if (cod_(r[0]) !== c) return false;
    return txt_(r[5]) ? txt_(r[5]) === hashPin_(c, p) : txt_(r[3]) !== '' && txt_(r[3]) === p;
  });
  if (!x) throw new Error('Código ou PIN incorretos.');
  devolverTentativa_(c);
  const provisorio = !txt_(x.r[5]);
  /* PIN provisório ou com menos de 6 algarismos (versões anteriores aceitavam 4 a 6): o aluno tem de escolher um novo. */
  return {codigo: c, nome: txt_(x.r[1]), turma: txt_(x.r[2]), linha: x.linha, provisorio: provisorio, trocarPin: provisorio || p.length < 6};
}

/** Para ler e gravar registos é preciso um PIN definitivo de 6 algarismos. */
function alunoComPinDefinitivo_(codigo, pin) {
  const a = aluno_(codigo, pin);
  if (a.trocarPin) throw new Error('Escolhe primeiro um PIN novo, com 6 algarismos.');
  return a;
}

function alunosTodos_() {
  return linhas_(F.alunos).map(function (x) { return x.r; }).filter(function (r) { return txt_(r[0]); })
    .map(function (r) { return {codigo: cod_(r[0]), nome: txt_(r[1]), turma: txt_(r[2])}; });
}

function unidadesTodas_() {
  return linhas_(F.unidades).map(function (x) { return x.r; })
    .filter(function (r) { return txt_(r[0]) && txt_(r[2]); })
    .map(function (r) {
      return {turma: txt_(r[0]), id: idUnidade_(txt_(r[1]), txt_(r[2])), disciplina: txt_(r[1]), unidade: txt_(r[2]), aberta: sim_(r[3]), final: sim_(r[4])};
    });
}

function unidades_(turma) {
  return unidadesTodas_().filter(function (u) { return u.turma === turma && (u.aberta || u.final); })
    .map(function (u) { return {id: u.id, disciplina: u.disciplina, unidade: u.unidade, aberta: u.aberta, final: u.final}; });
}

function unidade_(turma, id) {
  const u = unidades_(turma).find(function (u) { return u.id === id; });
  if (!u) throw new Error('Esta unidade não está disponível.');
  return u;
}

function registos_() {
  return linhas_(F.registos).map(function (x) {
    const r = x.r;
    return {linha: x.linha, data: data_(r[1]), codigo: cod_(r[2]), turma: txt_(r[3]), id: idUnidade_(txt_(r[4]), txt_(r[5])),
      exercicio: txt_(r[6]), niveis: r.slice(7, 13).map(nivel_), proximo: txt_(r[13])};
  });
}

function finais_() {
  return linhas_(F.final).map(function (x) {
    const r = x.r;
    return {linha: x.linha, entregue: data_(r[0]), codigo: cod_(r[1]), turma: txt_(r[2]), id: idUnidade_(txt_(r[3]), txt_(r[4])),
      niveis: r.slice(5, 11).map(nivel_), aprendi: txt_(r[11]), custa: txt_(r[12]), vou: txt_(r[13]), espero: num_(r[14])};
  });
}

function professores_() {
  return linhas_(F.professor).map(function (x) {
    const r = x.r;
    return {linha: x.linha, codigo: cod_(r[0]), turma: txt_(r[1]), id: idUnidade_(txt_(r[2]), txt_(r[3])),
      niveis: r.slice(4, 10).map(nivelProf_), valores: r.slice(4, 10).map(num_), classificacao: num_(r[10]), comentario: txt_(r[11]), mostrar: sim_(r[12])};
  });
}

function niveis_(arr, todos) {
  if (!Array.isArray(arr) || arr.length !== 6) throw new Error('Registo inválido.');
  const n = arr.map(function (v) { return v === null || v === undefined || v === '' ? null : Number(v); });
  if (n.some(function (v) { return v !== null && [1, 2, 3, 4].indexOf(v) < 0; })) throw new Error('Registo inválido.');
  if (todos && n.some(function (v) { return v === null; })) throw new Error('Escolhe um nível em todos os critérios.');
  if (n.every(function (v) { return v === null; })) throw new Error('Escolhe pelo menos um nível.');
  return n;
}

function folha_(nome) {
  const sh = SpreadsheetApp.getActive().getSheetByName(nome);
  if (!sh) throw new Error('Falta a folha "' + nome + '". No menu TechLab, escolhe "Preparar folhas".');
  return sh;
}
function linhas_(nome) {
  return folha_(nome).getDataRange().getValues().slice(1).map(function (r, i) { return {r: r, linha: i + 2}; });
}
function ultimaLinha_(sh) {
  const v = sh.getRange('A:A').getValues();
  for (let i = v.length - 1; i >= 0; i--) if (txt_(v[i][0])) return i + 1;
  return 0;
}
function txt_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function cod_(v) { return txt_(v).toUpperCase(); }
function sim_(v) { return v === true || /^(sim|s|true|verdadeiro|x|1)$/i.test(txt_(v)); }
function num_(v) { if (v === '' || v === null || v === undefined) return null; const n = Number(v); return isFinite(n) ? n : null; }
function hoje_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function data_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : txt_(v); }
function nivel_(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  const i = VALORES.indexOf(n);
  if (i >= 0) return i + 1;
  return n >= 1 && n <= 4 && n === Math.round(n) ? n : null;
}
/** Avaliação do professor (0–20) → escalão 1–4: <8, <12, <16, ≥16. */
function nivelProf_(v) {
  const n = num_(v);
  if (n === null || n < 0 || n > 20) return null;
  return n < 8 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4;
}
function valor_(n) { return n ? VALORES[n - 1] : ''; }
function ponderar_(v) { return v.reduce(function (s, x, i) { return s + Number(x) * PESOS[i]; }, 0); }
function arred_(x) { return Math.round(x * 10) / 10; }
function idUnidade_(d, u) { return d + '||' + u; }
/** Impede que texto do aluno seja interpretado como fórmula. */
function seguro_(s, max) { s = txt_(s).slice(0, max || 300); return /^[=+\-@]/.test(s) ? "'" + s : s; }
