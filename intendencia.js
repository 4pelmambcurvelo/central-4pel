/* Intendência — 1 GP Curvelo (módulo da Gestão do site único).
   Banco de itens em intendencia-db.js (INT_DB); estado, controlados e
   empréstimos ficam na API (abas INT_* da planilha da Gestão). */
(function () {
  var LOCAIS = { COFRE: 'Cofre', INT42: 'Intendência 42', SALA: 'Sala GP', DEPOSITO: 'Depósito', SRAI: 'SRAI', FIXO: 'Armamento fixo' };
  var LOCAIS_FISICOS = ['COFRE', 'INT42', 'SALA', 'DEPOSITO', 'SRAI'];
  /* A base de itens NAO fica mais no site: vem da API (getIntendencia,
     so administrador). INT_EFETIVO e so rotulo->matricula do 1 GP. */
  var INT_DB = [];
  var INT_EFETIVO = [["Ten Fillipe", "1584812"], ["1º Sgt Gilberto", "1056522"], ["1º Sgt Sabino", "1147339"], ["2º Sgt Ferreira", "1508852"], ["2º Sgt Lima", "1543545"], ["2º Sgt Lucas Alves", "1304344"], ["2º Sgt Emerson", "1302827"], ["3º Sgt Adonis", "1357573"], ["3º Sgt Cássio", "1459098"], ["3º Sgt Arthur", "1466598"], ["3º Sgt Bárbara", "1465566"], ["3º Sgt Melo", "1484153"], ["Sd Matheus", "1790583"], ["3º Sgt Raimundo", "1469055"]];
  var POR_PAT = {};
  function aplicarBase_() {
    POR_PAT = {};
    INT_DB.forEach(function (i) { POR_PAT[i.pat] = i; });
  }
  var MAT_POR_ROTULO = {};
  INT_EFETIVO.forEach(function (m) { MAT_POR_ROTULO[m[0]] = m[1]; });
  var estado = null; // {itens:{pat:{local,militar,visivel}}, controlados:[], emprestimos:[]}
  var filtro = 'TODOS', carregado = false, reciboItem = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function run(fn, args, ok, erro) {
    var r = google.script.run.withSuccessHandler(ok).withFailureHandler(function (e) {
      if (window.p4SessaoExpirou && String(e && e.message).indexOf('ACESSO_NEGADO') >= 0) { p4SessaoExpirou(); return; }
      if (erro) erro(e);
    });
    r[fn].apply(r, [TOKEN].concat(args || []));
  }
  function est(pat) {
    if (estado && estado.itens[pat]) return estado.itens[pat];
    var i = POR_PAT[pat];
    return { local: i.local, militar: i.fixo || '', visivel: false };
  }
  function visiveis() {
    return INT_DB.filter(function (i) { return est(i.pat).visivel; });
  }
  function salvarItem(pat) {
    var s = est(pat);
    run('salvarIntItem', [pat, s.local, s.militar, s.visivel], function () { montarFixos(); });
  }
  function montarFixos() {
    var f = {}, c = {};
    INT_DB.forEach(function (i) {
      var s = est(i.pat);
      if (s.militar && MAT_POR_ROTULO[s.militar]) {
        var mat = MAT_POR_ROTULO[s.militar];
        var txt = i.desc + ' · Pat ' + i.pat + (i.serie ? ' · Série ' + i.serie : '');
        if (i.cat === 'ARMAMENTO') (f[mat] = f[mat] || []).push(txt);
        else if (i.cat === 'CONTROLADO') (c[mat] = c[mat] || []).push(txt);
      }
    });
    if (estado) {
      estado.controlados.forEach(function (ct) {
        if (ct.militar && MAT_POR_ROTULO[ct.militar]) {
          var mat = MAT_POR_ROTULO[ct.militar];
          (c[mat] = c[mat] || []).push(ct.nome + ' (' + ct.tipo + ') — ' + ct.qtd + ' un');
        }
      });
    }
    window.INT_FIXOS = f;
    window.INT_CAUTELAS = c;
  }
  function carregarEstado_(cb, erroCb) {
    if (carregado) { if (cb) cb(); return; }
    run('getIntendencia', [], function (r) {
      estado = r || { itens: {}, controlados: [], emprestimos: [] };
      INT_DB = (r && r.base) || [];
      aplicarBase_();
      carregado = true;
      montarFixos();
      if (cb) cb();
    }, erroCb || function () {});
  }
  window.carregarIntendencia = function () {
    if (carregado) { renderTudo(); return; }
    document.getElementById('intLista').innerHTML = '<div class="item">Carregando a intendência...</div>';
    carregarEstado_(function () { renderTudo(); }, function () {
      document.getElementById('intLista').innerHTML = '<div class="item">Erro ao carregar a intendência.</div>';
    });
  };
  /* Ficha do militar: admin ve os equipamentos de qualquer militar (via
     Intendencia); login comum so os DELE (via getMeusEquipamentos). */
  window.p4EquipamentosDaFicha = function (matricula, elF, elC) {
    function por(el, titulo, lista) {
      if (el) el.innerHTML = (lista && lista.length)
        ? '<br><span><b>' + titulo + '</b> ' + lista.map(esc).join('  ·  ') + '</span>' : '';
    }
    var u = window.P4_USER;
    if (u && u.admin) {
      carregarEstado_(function () {
        por(elF, 'Armamento fixo:', (window.INT_FIXOS || {})[matricula]);
        por(elC, 'Munição / cautela:', (window.INT_CAUTELAS || {})[matricula]);
      });
    } else if (u && String(u.matricula || '').replace(/\D/g, '') === matricula) {
      run('getMeusEquipamentos', [], function (r) {
        por(elF, 'Armamento fixo:', r && r.fixos);
        por(elC, 'Munição / cautela:', r && r.cautelas);
      }, function () {});
    }
  };

  /* ---------------- itens ---------------- */
  function cardItem(i, modo) {
    var s = est(i.pat);
    var h = '<div class="item" style="cursor:default"><b>' + esc(i.desc) + '</b>' +
      (i.cat !== 'GERAL' ? ' <span class="sub" style="color:#373435;font-weight:bold">' + i.cat + '</span>' : '') +
      ' <span class="sub">[' + (s.local === 'FIXO' ? 'Fixo: ' + esc(s.militar) : LOCAIS[s.local]) + ']</span>' +
      '<br><span class="sub">Patrimônio ' + i.pat + (i.serie ? ' · Série ' + esc(i.serie) : '') +
      ((i.marca || i.modelo) ? ' · ' + esc((i.marca + ' ' + i.modelo).trim()) : '') +
      (i.estado ? ' · ' + esc(i.estado) : '') + ' · ' + i.fonte + '</span>';
    if (modo === 'cand') {
      h += '<br><button class="btn" data-int-add="' + i.pat + '">Adicionar à intendência</button>';
    } else if (modo === 'lista') {
      var locOpts = LOCAIS_FISICOS.map(function (l) {
        return '<option value="' + l + '"' + (s.local === l ? ' selected' : '') + '>' + LOCAIS[l] + '</option>';
      }).join('');
      var milOpts = '<option value="">— sem fixo —</option>' + INT_EFETIVO.map(function (m) {
        return '<option value="' + esc(m[0]) + '"' + (s.militar === m[0] ? ' selected' : '') + '>' + esc(m[0]) + '</option>';
      }).join('');
      h += '<div class="fx-linha"><select data-int-local="' + i.pat + '">' + locOpts + '</select>' +
        ((i.cat === 'ARMAMENTO' || i.cat === 'CONTROLADO') ? '<select data-int-mil="' + i.pat + '">' + milOpts + '</select>' : '') +
        '<button class="btn sec" data-int-rem="' + i.pat + '">Ocultar</button></div>';
    }
    return h + '</div>';
  }
  function renderItens() {
    var v = visiveis();
    var c = { COFRE: 0, INT42: 0, SALA: 0, DEPOSITO: 0, SRAI: 0, FIXO: 0 };
    v.forEach(function (i) { c[est(i.pat).local]++; });
    document.getElementById('intChips').innerHTML =
      '<span class="sub">Na intendência <b>' + v.length + '</b> de ' + INT_DB.length +
      ' · Cofre <b>' + c.COFRE + '</b> · Intendência 42 <b>' + c.INT42 + '</b> · Sala GP <b>' + c.SALA +
      '</b> · Depósito <b>' + c.DEPOSITO + '</b> · SRAI <b>' + c.SRAI + '</b> · Armamento fixo <b>' + c.FIXO + '</b></span>';
    var fs = [['TODOS', 'Todos'], ['COFRE', 'Cofre'], ['INT42', 'Intendência 42'], ['SALA', 'Sala GP'],
      ['DEPOSITO', 'Depósito'], ['SRAI', 'SRAI'], ['FIXO', 'Armamento fixo'], ['ARMAMENTO', 'Armamento'],
      ['DRONE', 'Drones'], ['CONTROLADO', 'Controlados']];
    document.getElementById('intFiltros').innerHTML = fs.map(function (f) {
      return '<button class="btn' + (filtro === f[0] ? '' : ' sec') + '" data-int-f="' + f[0] + '">' + f[1] + '</button>';
    }).join(' ');
    var q = (document.getElementById('intBusca').value || '').toLowerCase();
    var lista = v.filter(function (i) {
      var s = est(i.pat);
      if (['ARMAMENTO', 'DRONE', 'CONTROLADO'].indexOf(filtro) >= 0 && i.cat !== filtro) return false;
      if (LOCAIS[filtro] && s.local !== filtro) return false;
      if (q) {
        var t = (i.desc + ' ' + i.pat + ' ' + i.serie + ' ' + i.marca + ' ' + i.modelo + ' ' + (s.militar || '')).toLowerCase();
        if (t.indexOf(q) < 0) return false;
      }
      return true;
    });
    var el = document.getElementById('intLista');
    if (!v.length) el.innerHTML = '<div class="item">Nenhum item adicionado ainda. Busque pelo nº de patrimônio acima para adicionar o primeiro.</div>';
    else if (!lista.length) el.innerHTML = '<div class="item">Nenhum item neste filtro.</div>';
    else el.innerHTML = lista.map(function (i) { return cardItem(i, 'lista'); }).join('');
    el.querySelectorAll('[data-int-local]').forEach(function (s) {
      s.addEventListener('change', function () {
        var p = s.getAttribute('data-int-local');
        estado.itens[p] = est(p); estado.itens[p].local = s.value; estado.itens[p].militar = '';
        salvarItem(p); renderTudo();
      });
    });
    el.querySelectorAll('[data-int-mil]').forEach(function (s) {
      s.addEventListener('change', function () {
        var p = s.getAttribute('data-int-mil');
        estado.itens[p] = est(p); estado.itens[p].militar = s.value;
        estado.itens[p].local = s.value ? 'FIXO' : 'COFRE';
        salvarItem(p); renderTudo();
      });
    });
    el.querySelectorAll('[data-int-rem]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-int-rem');
        estado.itens[p] = est(p); estado.itens[p].visivel = false;
        salvarItem(p); renderTudo();
      });
    });
    document.querySelectorAll('[data-int-f]').forEach(function (b) {
      b.addEventListener('click', function () { filtro = b.getAttribute('data-int-f'); renderItens(); });
    });
  }
  function buscarPat() {
    var q = document.getElementById('intPatBusca').value.replace(/\D/g, '');
    var box = document.getElementById('intCand');
    if (!q) { box.innerHTML = ''; return; }
    var achados = INT_DB.filter(function (i) { return i.pat.indexOf(q) >= 0 && !est(i.pat).visivel; }).slice(0, 8);
    if (!achados.length) { box.innerHTML = '<div class="item">Nenhum item encontrado com esse número (ou já foi adicionado).</div>'; return; }
    box.innerHTML = achados.map(function (i) { return cardItem(i, 'cand'); }).join('');
    box.querySelectorAll('[data-int-add]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-int-add');
        estado.itens[p] = est(p); estado.itens[p].visivel = true;
        salvarItem(p); box.innerHTML = ''; document.getElementById('intPatBusca').value = '';
        renderTudo();
      });
    });
  }

  /* ---------------- controlados ---------------- */
  function renderCtrl() {
    var patr = visiveis().filter(function (i) { return i.cat !== 'GERAL'; });
    document.getElementById('intChipsCtrl').innerHTML =
      '<span class="sub">Controlados patrimoniais (já adicionados) <b>' + patr.length +
      '</b> · Cadastrados manualmente <b>' + estado.controlados.length + '</b></span>';
    var h = patr.map(function (i) { return cardItem(i, 'ctrl'); }).join('');
    estado.controlados.forEach(function (ct) {
      var locOpts = LOCAIS_FISICOS.map(function (l) {
        return '<option value="' + l + '"' + (ct.local === l ? ' selected' : '') + '>' + LOCAIS[l] + '</option>';
      }).join('');
      var milOpts = '<option value="">— sem cautela —</option>' + INT_EFETIVO.map(function (m) {
        return '<option value="' + esc(m[0]) + '"' + (ct.militar === m[0] ? ' selected' : '') + '>' + esc(m[0]) + '</option>';
      }).join('');
      h += '<div class="item" style="cursor:default"><b>' + esc(ct.nome) + '</b> <span class="sub" style="color:#373435;font-weight:bold">' +
        esc(ct.tipo.toUpperCase()) + '</span> <span class="sub">[' + LOCAIS[ct.local] + ']</span>' +
        (ct.militar ? ' <span class="sub" style="color:#373435;font-weight:bold">Cautela: ' + esc(ct.militar) + '</span>' : '') +
        '<br><span class="sub">Material controlado cadastrado manualmente · Quantidade: <b>' + ct.qtd + '</b></span>' +
        '<div class="fx-linha"><input type="number" min="0" value="' + ct.qtd + '" data-int-cqtd="' + ct.id + '" style="max-width:90px">' +
        '<select data-int-clocal="' + ct.id + '">' + locOpts + '</select>' +
        '<select data-int-cmil="' + ct.id + '">' + milOpts + '</select>' +
        '<button class="btn sec" data-int-crem="' + ct.id + '">Remover</button></div></div>';
    });
    var el = document.getElementById('intListaCtrl');
    el.innerHTML = h || '<div class="item">Nenhum material controlado por aqui ainda.</div>';
    el.querySelectorAll('[data-int-cqtd]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var ct = estado.controlados.filter(function (x) { return x.id === inp.getAttribute('data-int-cqtd'); })[0];
        if (ct) { ct.qtd = +inp.value || 0; run('salvarIntControlado', [ct], function () { montarFixos(); }); }
      });
    });
    el.querySelectorAll('[data-int-clocal]').forEach(function (s) {
      s.addEventListener('change', function () {
        var ct = estado.controlados.filter(function (x) { return x.id === s.getAttribute('data-int-clocal'); })[0];
        if (ct) { ct.local = s.value; run('salvarIntControlado', [ct], function () { renderTudo(); }); }
      });
    });
    el.querySelectorAll('[data-int-cmil]').forEach(function (s) {
      s.addEventListener('change', function () {
        var ct = estado.controlados.filter(function (x) { return x.id === s.getAttribute('data-int-cmil'); })[0];
        if (ct) { ct.militar = s.value; run('salvarIntControlado', [ct], function () { montarFixos(); renderTudo(); }); }
      });
    });
    el.querySelectorAll('[data-int-crem]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-int-crem');
        run('removerIntControlado', [id], function () {
          estado.controlados = estado.controlados.filter(function (x) { return x.id !== id; });
          montarFixos();
          renderTudo();
        });
      });
    });
    var sel = document.getElementById('intRCtrl');
    var atual = sel.value;
    sel.innerHTML = '<option value="">— nenhum —</option>' + estado.controlados.map(function (ct) {
      return '<option value="' + ct.id + '">' + esc(ct.nome) + ' (qtd ' + ct.qtd + ')</option>';
    }).join('');
    sel.value = atual;
  }

  /* ---------------- recibos e empréstimos ---------------- */
  function fmtData(iso) {
    if (!iso) return '____/____/________';
    var p = String(iso).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso;
  }
  function nomeMil(rotulo) {
    return [rotulo, MAT_POR_ROTULO[rotulo] || ''];
  }
  function cabDoc() {
    return '<div style="display:flex;align-items:center;gap:10px;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:10px">' +
      '<img src="https://drive.google.com/thumbnail?id=1P8xQp3HdLbvhFRv3o9l9pdCFr8Ksd2GF&sz=w220" style="width:54px">' +
      '<div style="flex:1;text-align:center"><b style="font-size:14px">POLÍCIA MILITAR DE MINAS GERAIS</b><br>' +
      'Batalhão de Polícia Militar de Meio Ambiente<br>2ª Cia PM MAMB · 4º Pel · 1º GP — Curvelo/MG</div>' +
      '<img src="https://drive.google.com/thumbnail?id=18kXwZucj6Kp7zFo66kPoHt2TMlT0q3FJ&sz=w220" style="width:54px"></div>';
  }
  function abreDoc(titulo, corpo) {
    var w = window.open('', '_blank');
    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + titulo + '</title>' +
      '<style>body{font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#111;margin:24px}' +
      'h3{text-align:center;font-size:15px;letter-spacing:.5px}table{width:100%;border-collapse:collapse;margin:10px 0;font-size:12px}' +
      'th,td{border:1px solid #111;padding:4px 6px;text-align:left}th{background:#eee}' +
      '.assin{display:flex;gap:24px;margin-top:30px}.assin div{flex:1;text-align:center;border-top:1px solid #111;padding-top:4px;font-size:12px}</style></head><body>' +
      corpo + '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>';
    if (w) { w.document.write(html); w.document.close(); }
    else {
      var blob = new Blob([html], { type: 'text/html' });
      window.open(URL.createObjectURL(blob), '_blank');
    }
  }
  function gerarRecibo() {
    var tipo = document.getElementById('intRTipo').value;
    var ctrlId = document.getElementById('intRCtrl').value;
    var qtd = +document.getElementById('intRQtd').value || 1;
    var mat = null;
    if (ctrlId) {
      var ct = estado.controlados.filter(function (x) { return x.id === ctrlId; })[0];
      if (ct) mat = { desc: ct.nome, pat: '—', serie: '—', marca: '', modelo: '', local: LOCAIS[ct.local] };
    } else if (reciboItem) {
      mat = { desc: reciboItem.desc, pat: reciboItem.pat, serie: reciboItem.serie || '—',
        marca: reciboItem.marca, modelo: reciboItem.modelo, local: LOCAIS[est(reciboItem.pat).local] };
    }
    if (!mat) { alert('Busque o material pelo patrimônio ou escolha um controlado cadastrado.'); return; }
    var recebe = nomeMil(document.getElementById('intRRecebe').value);
    var entrega = nomeMil(document.getElementById('intREntrega').value);
    var dataISO = document.getElementById('intRData').value;
    var prazoISO = document.getElementById('intRPrazo').value;
    var data = fmtData(dataISO), prazo = fmtData(prazoISO);
    var fin = document.getElementById('intRFinalidade').value || '—';
    var obs = document.getElementById('intRObs').value;
    var titulo = tipo === 'DRONE' ? 'RECIBO DE EMPRÉSTIMO DE MATERIAL — DRONE (RPA)' : 'RECIBO DE EMPRÉSTIMO DE MATERIAL';
    var extras = '';
    if (tipo === 'DRONE') {
      extras = '<p><b>Acessórios entregues junto:</b> baterias: ' + document.getElementById('intRBat').value +
        ' · hélices reserva: ' + document.getElementById('intRHel').value +
        ' · cartões de memória: ' + document.getElementById('intRCart').value + ' · controle remoto e maleta de transporte.</p>' +
        '<p><b>Local do voo / área da operação:</b> ' + esc(document.getElementById('intRLocalVoo').value || '—') + '</p>' +
        '<p>O piloto responsável declara conhecer e cumprir as normas de operação de RPA e se responsabiliza pela aeronave e acessórios durante todo o período do empréstimo.</p>';
    }
    var corpo = cabDoc() + '<h3>' + titulo + '</h3>' +
      '<p>Recebi do 1º Grupamento de Polícia Militar de Meio Ambiente de Curvelo/MG (1 GP/4 PEL MAMB/2 CIA PM MAMB), a título de empréstimo, o material abaixo discriminado, pelo qual me responsabilizo pela guarda, conservação e devolução no prazo estipulado.</p>' +
      '<p><b>Material:</b> ' + esc(mat.desc) + '<br><b>Patrimônio:</b> ' + mat.pat + ' · <b>Nº de série:</b> ' + esc(mat.serie) +
      ((mat.marca || mat.modelo) ? ' · <b>Marca/Modelo:</b> ' + esc((mat.marca + ' ' + mat.modelo).trim()) : '') +
      '<br><b>Quantidade:</b> ' + qtd + ' · <b>Local de origem:</b> ' + mat.local + '</p>' +
      '<p><b>Finalidade:</b> ' + esc(fin) + '</p>' + extras +
      '<p><b>Data do empréstimo:</b> ' + data + ' · <b>Devolução prevista:</b> ' + prazo + '</p>' +
      (obs ? '<p><b>Observações:</b> ' + esc(obs) + '</p>' : '') +
      '<p style="text-align:right">Curvelo/MG, ' + data + '.</p>' +
      '<div class="assin"><div>' + esc(entrega[0]) + (entrega[1] ? '<br>Matrícula ' + entrega[1] : '') + '<br>Entregue por</div>' +
      '<div>' + esc(recebe[0]) + (recebe[1] ? '<br>Matrícula ' + recebe[1] : '') + '<br>Recebido por</div></div>';
    var emp = { tipo: tipo, desc: mat.desc, pat: mat.pat === '—' ? '' : mat.pat, qtd: qtd,
      recebe: recebe[0], entrega: entrega[0], data: data, prazo: prazo, prazoISO: prazoISO, finalidade: fin === '—' ? '' : fin };
    run('registrarIntEmprestimo', [emp], function (r) {
      emp.id = r && r.id; emp.status = 'ABERTO'; emp.dataDevolucao = ''; emp.obsDevolucao = '';
      estado.emprestimos.push(emp);
      renderEmprestimos();
      abreDoc(titulo, corpo);
    }, function () { abreDoc(titulo, corpo); });
  }
  function renderEmprestimos() {
    var hoje = new Date().toISOString().slice(0, 10);
    var abertos = estado.emprestimos.filter(function (e) { return e.status === 'ABERTO'; });
    var devolvidos = estado.emprestimos.filter(function (e) { return e.status === 'DEVOLVIDO'; });
    var atrasados = abertos.filter(function (e) { return e.prazoISO && e.prazoISO < hoje; });
    document.getElementById('intChipsEmp').innerHTML =
      '<span class="sub">Empréstimos em aberto <b>' + abertos.length + '</b> · Atrasados <b>' + atrasados.length +
      '</b> · Devolvidos <b>' + devolvidos.length + '</b></span>';
    var h = '';
    abertos.forEach(function (e) {
      var atras = e.prazoISO && e.prazoISO < hoje;
      h += '<div class="item" style="cursor:default"><b>' + esc(e.desc) + '</b>' +
        (e.tipo === 'DRONE' ? ' <span class="sub" style="color:#373435;font-weight:bold">DRONE</span>' : '') +
        (atras ? ' <span style="color:#B3261E;font-weight:bold">DEVOLUÇÃO ATRASADA</span>' : ' <span class="sub">[EM ABERTO]</span>') +
        '<br><span class="sub">Patrimônio ' + (e.pat || '—') + ' · Qtd ' + e.qtd + ' · Com <b>' + esc(e.recebe) +
        '</b> · Saiu em ' + e.data + ' · Devolver até ' + e.prazo + (e.finalidade ? ' · ' + esc(e.finalidade) : '') + '</span>' +
        '<div class="fx-linha"><input type="text" placeholder="Obs. da devolução (opcional)" data-int-eobs="' + e.id + '">' +
        '<button class="btn" data-int-baixa="' + e.id + '">Dar baixa — devolvido</button></div></div>';
    });
    devolvidos.forEach(function (e) {
      h += '<div class="item" style="cursor:default;opacity:.75"><b>' + esc(e.desc) + '</b> <span class="sub">[DEVOLVIDO]</span>' +
        '<br><span class="sub">Patrimônio ' + (e.pat || '—') + ' · Qtd ' + e.qtd + ' · Com ' + esc(e.recebe) +
        ' · Saiu em ' + e.data + ' · Devolvido em <b>' + e.dataDevolucao + '</b>' +
        (e.obsDevolucao ? ' · ' + esc(e.obsDevolucao) : '') + '</span></div>';
    });
    var el = document.getElementById('intEmp');
    el.innerHTML = h || '<div class="item">Nenhum empréstimo registrado ainda. Ao gerar um recibo, o empréstimo entra aqui automaticamente.</div>';
    el.querySelectorAll('[data-int-baixa]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-int-baixa');
        var obsEl = el.querySelector('[data-int-eobs="' + id + '"]');
        var hojeBR = fmtData(hoje);
        run('baixarIntEmprestimo', [id, hojeBR, obsEl ? obsEl.value : ''], function () {
          estado.emprestimos.forEach(function (e) {
            if (e.id === id) { e.status = 'DEVOLVIDO'; e.dataDevolucao = hojeBR; e.obsDevolucao = obsEl ? obsEl.value : ''; }
          });
          renderEmprestimos();
        });
      });
    });
  }

  /* ---------------- relatórios ---------------- */
  function tabelaItens(lista) {
    if (!lista.length) return '<p><i>Nenhum item neste local no momento.</i></p>';
    var h = '<table><tr><th style="width:32px">Nº</th><th>Material</th><th>Patrimônio</th><th>Nº de série</th><th>Marca/Modelo</th><th style="width:44px">Qtd</th></tr>';
    lista.forEach(function (x, idx) {
      h += '<tr><td>' + (idx + 1) + '</td><td>' + esc(x.desc) + '</td><td>' + x.pat + '</td><td>' +
        esc(x.serie || '—') + '</td><td>' + esc((x.marca + ' ' + x.modelo).trim() || '—') + '</td><td>' + (x.qtd || 1) + '</td></tr>';
    });
    return h + '</table>';
  }
  function itensDoLocal(local) {
    var lista = visiveis().filter(function (i) { return est(i.pat).local === local; }).map(function (i) {
      return { desc: i.desc, pat: i.pat, serie: i.serie, marca: i.marca, modelo: i.modelo, qtd: 1 };
    });
    estado.controlados.filter(function (ct) { return ct.local === local; }).forEach(function (ct) {
      lista.push({ desc: ct.nome + ' (' + ct.tipo + ')', pat: '—', serie: '—', marca: '', modelo: '', qtd: ct.qtd });
    });
    return lista;
  }
  function blocoAssinatura() {
    var m = nomeMil(document.getElementById('intRelAssina').value);
    var cargo = m[1] === '1056522' ? '<br>Comandante do 1 GP/4 PEL MAMB' : '';
    return '<div class="assin"><div>' + esc(m[0]) + (m[1] ? '<br>Matrícula ' + m[1] : '') + cargo + '</div></div>';
  }
  function gerarRel42() {
    var data = fmtData(document.getElementById('intRelData').value);
    var obs = document.getElementById('intRelObs').value;
    var lista = itensDoLocal('INT42');
    var corpo = cabDoc() + '<h3>RELAÇÃO DE MATERIAL CUSTODIADO NA INTENDÊNCIA DO 42º BPM</h3>' +
      '<p>Relação do material pertencente ao <b>1 GP/4 PEL MAMB/2 CIA PM MAMB</b> (Curvelo/MG) que se encontra custodiado na Intendência do 42º BPM, entregue para guarda e controle daquela unidade.</p>' +
      tabelaItens(lista) + '<p><b>Total de itens:</b> ' + lista.length + '</p>' +
      (obs ? '<p><b>Observações:</b> ' + esc(obs) + '</p>' : '') +
      '<p style="text-align:right">Curvelo/MG, ' + data + '.</p>' + blocoAssinatura() +
      '<div class="assin"><div>Nome / Posto / Matrícula<br>Recebido na Intendência do 42º BPM em ____/____/________</div></div>';
    abreDoc('Relatório — Intendência 42', corpo);
  }
  function gerarRelCofre() {
    var data = fmtData(document.getElementById('intRelData').value);
    var obs = document.getElementById('intRelObs').value;
    var lista = itensDoLocal('COFRE');
    var corpo = cabDoc() + '<h3>MATERIAL CUSTODIADO NO COFRE — 1 GP CURVELO</h3>' +
      '<p style="text-align:center">Relação para afixação no cofre · Atualizada em ' + data + '</p>' +
      tabelaItens(lista) + '<p><b>Total de itens:</b> ' + lista.length + '</p>' +
      (obs ? '<p><b>Observações:</b> ' + esc(obs) + '</p>' : '') + blocoAssinatura();
    abreDoc('Relatório — Cofre', corpo);
  }

  function renderTudo() { renderItens(); renderCtrl(); renderEmprestimos(); }

  /* ---------------- montagem ---------------- */
  function init() {
    var opts = INT_EFETIVO.map(function (m) { return '<option value="' + esc(m[0]) + '">' + esc(m[0]) + '</option>'; }).join('');
    document.getElementById('intRRecebe').innerHTML = opts;
    document.getElementById('intREntrega').innerHTML = opts;
    document.getElementById('intREntrega').value = '3º Sgt Raimundo';
    document.getElementById('intRelAssina').innerHTML = opts;
    document.getElementById('intRelAssina').value = '1º Sgt Gilberto';
    document.getElementById('intCLocal').innerHTML = LOCAIS_FISICOS.map(function (l) {
      return '<option value="' + l + '">' + LOCAIS[l] + '</option>';
    }).join('');
    document.getElementById('intCMilitar').innerHTML = '<option value="">— ninguém (só no local) —</option>' + opts;
    var hoje = new Date().toISOString().slice(0, 10);
    document.getElementById('intRData').value = hoje;
    document.getElementById('intRelData').value = hoje;
    document.querySelectorAll('[data-isub]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('[data-isub]').forEach(function (x) { x.classList.add('sec'); });
        b.classList.remove('sec');
        ['itens', 'controlados', 'recibos', 'relatorios'].forEach(function (p) {
          document.getElementById('int-pag-' + p).style.display = 'none';
        });
        document.getElementById('int-pag-' + b.getAttribute('data-isub')).style.display = 'block';
      });
    });
    document.getElementById('intBtnBuscar').addEventListener('click', buscarPat);
    document.getElementById('intPatBusca').addEventListener('keydown', function (e) { if (e.key === 'Enter') buscarPat(); });
    document.getElementById('intBusca').addEventListener('input', renderItens);
    document.getElementById('intBtnAddCtrl').addEventListener('click', function () {
      var nome = document.getElementById('intCNome').value.trim();
      if (!nome) { alert('Informe o nome do material.'); return; }
      var ct = { nome: nome, tipo: document.getElementById('intCTipo').value,
        qtd: +document.getElementById('intCQtd').value || 0, local: document.getElementById('intCLocal').value,
        militar: document.getElementById('intCMilitar').value || '' };
      run('salvarIntControlado', [ct], function (r) {
        ct.id = r && r.id; estado.controlados.push(ct);
        document.getElementById('intCNome').value = '';
        montarFixos();
        renderTudo();
      });
    });
    document.getElementById('intRTipo').addEventListener('change', function () {
      document.getElementById('intDroneCampos').style.display = this.value === 'DRONE' ? 'block' : 'none';
    });
    document.getElementById('intBtnRBuscar').addEventListener('click', function () {
      var q = document.getElementById('intRPat').value.replace(/\D/g, '');
      var achado = INT_DB.filter(function (i) { return i.pat.indexOf(q) >= 0; })[0];
      var box = document.getElementById('intRAchado');
      if (!q || !achado) { reciboItem = null; box.innerHTML = '<span class="sub">Nenhum item com esse patrimônio.</span>'; return; }
      reciboItem = achado;
      if (achado.cat === 'DRONE') {
        document.getElementById('intRTipo').value = 'DRONE';
        document.getElementById('intDroneCampos').style.display = 'block';
      }
      box.innerHTML = '<div class="item" style="cursor:default"><b>' + esc(achado.desc) + '</b><br><span class="sub">Patrimônio ' +
        achado.pat + (achado.serie ? ' · Série ' + esc(achado.serie) : '') + ' · ' + esc((achado.marca + ' ' + achado.modelo).trim()) + '</span></div>';
    });
    document.getElementById('intBtnRecibo').addEventListener('click', gerarRecibo);
    document.getElementById('intBtnRel42').addEventListener('click', gerarRel42);
    document.getElementById('intBtnRelCofre').addEventListener('click', gerarRelCofre);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
