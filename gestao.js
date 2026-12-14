
  TOKEN = P4_TOKEN;
  var GP = 'Curvelo';
  var efetivoCache = [];
  var viaturasCache = [];
  var diaEditando = null;   // {matricula, nome, dia}
  var militarEditando = null;
  var demandasCartao = [];
  var manuaisCartao = [];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function gp() { return document.getElementById('selGp').value; }
  function falhaAcesso(erro) {
    if (erro && String(erro.message).indexOf('ACESSO_NEGADO') >= 0) {
      p4SessaoExpirou();
      return true;
    }
    return false;
  }
  function fmtNum(n) {
    return String(Math.round(n * 100) / 100).replace('.', ',');
  }
  function fmtSaldo(v) {
    v = Number(v) || 0;
    var cor = v > 0 ? '#2e7d32' : (v < 0 ? '#b71c1c' : 'inherit');
    var sinal = v > 0 ? '+' : '';
    return '<span style="color:' + cor + ';font-weight:bold;">' + sinal + fmtNum(v) + '</span>';
  }
  function dataBR(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso;
  }
  function dataISO(br) {
    if (!br) return '';
    var p = br.split('/');
    return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : '';
  }

  /* ---------------- login ---------------- */

  function mostrarApp() {
    var hoje = new Date();
    document.getElementById('mesHoras').value =
      hoje.getFullYear() + '-' + ('0' + (hoje.getMonth() + 1)).slice(-2);
    document.getElementById('cData').value = hoje.toISOString().slice(0, 10);
    carregarHoras();
    carregarEfetivo(function () {});
    carregarViaturas();
  }

  /* ---------------- navegação ---------------- */
  document.querySelectorAll('.abas button').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.abas button').forEach(function (x) { x.classList.remove('ativa'); });
      document.querySelectorAll('.aba').forEach(function (x) { x.classList.remove('ativa'); });
      b.classList.add('ativa');
      document.getElementById('aba-' + b.getAttribute('data-aba')).classList.add('ativa');
      var aba = b.getAttribute('data-aba');
      if (aba === 'viaturas') carregarViaturas();
      if (aba === 'efetivo') carregarEfetivo(function () {});
      if (aba === 'cartao') prepararCartao();
    });
  });
  document.getElementById('selGp').addEventListener('change', function () {
    GP = this.value;
    carregarHoras();
    carregarViaturas();
    carregarEfetivo(function () {});
    prepararCartao();
  });

  /* ---------------- carga horária ---------------- */
  var ABREV = { FERIAS: 'FER', LICENCA: 'LIC', FOLGA: 'FOL', ATESTADO: 'ATE', CURSO: 'CUR', VIAGEM: 'VIA', OUTRO: 'OUT' };

  function carregarHoras() {
    var anoMes = document.getElementById('mesHoras').value;
    if (!anoMes) return;
    var msg = document.getElementById('msgHoras');
    msg.textContent = 'Carregando...';
    google.script.run
      .withSuccessHandler(function (r) {
        msg.textContent = '';
        desenharGrade(r);
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        msg.textContent = 'Erro: ' + e.message;
      })
      .getHoras(TOKEN, gp(), anoMes);
  }
  document.getElementById('btnCarregarHoras').addEventListener('click', carregarHoras);
  document.getElementById('mesHoras').addEventListener('change', carregarHoras);

  function desenharGrade(r) {
    var t = document.getElementById('gradeHoras');
    var h = '<tr><th class="nome">Militar</th>';
    for (var d = 1; d <= r.diasNoMes; d++) h += '<th>' + d + '</th>';
    h += '<th>DV</th><th>Saldo ant.</th><th>Total</th><th>Prev.</th><th>Sit.</th><th>Saldo reman.</th></tr>';
    r.militares.forEach(function (m) {
      h += '<tr><td class="nome">' + esc(m.pg) + ' ' + esc(m.nome.split(' ').slice(0, 2).join(' ')) + '</td>';
      for (var d = 1; d <= r.diasNoMes; d++) {
        var e = m.dias[d];
        var cls = 'dia';
        var txt = '';
        if (e) {
          if (e.tipo === 'SERVICO') txt = fmtNum(e.horas);
          else if (e.tipo === 'EXTRA') { txt = fmtNum(e.horas); cls += ' extra'; }
          else { txt = ABREV[e.tipo] || 'OUT'; cls += ' codigo'; }
        }
        h += '<td class="' + cls + '" data-mat="' + esc(m.matricula) + '" data-nome="' +
          esc(m.pg + ' ' + m.nome) + '" data-dia="' + d + '">' + txt + '</td>';
      }
      h += '<td>' + m.diasValidos + '</td><td>' + fmtSaldo(m.saldoAnterior) +
        '</td><td class="resumo">' + fmtNum(m.total) +
        '</td><td>' + fmtNum(m.previsao) + '</td><td class="' + m.situacao + '">' +
        m.situacao + '</td><td class="resumo">' + fmtSaldo(m.saldo) + '</td></tr>';
    });
    t.innerHTML = h;
    t.querySelectorAll('td.dia').forEach(function (td) {
      td.addEventListener('click', function () {
        abrirEditorDia(td.getAttribute('data-mat'), td.getAttribute('data-nome'),
          Number(td.getAttribute('data-dia')), r);
      });
    });
  }

  function abrirEditorDia(matricula, nome, dia, grade) {
    diaEditando = { matricula: matricula, nome: nome, dia: dia };
    var anoMes = document.getElementById('mesHoras').value;
    document.getElementById('editorDiaTitulo').textContent =
      nome + ' — dia ' + dia + '/' + anoMes.split('-')[1] + '/' + anoMes.split('-')[0];
    var atual = null;
    grade.militares.forEach(function (m) { if (m.matricula === matricula) atual = m.dias[dia]; });
    document.getElementById('diaTipo').value = atual ? atual.tipo : 'SERVICO';
    document.getElementById('diaInicio').value = atual && atual.inicio ? atual.inicio : '07:00';
    document.getElementById('diaFim').value = atual && atual.fim ? atual.fim : '17:00';
    document.getElementById('diaAjuste').value = atual ? atual.ajuste : 0;
    document.getElementById('diaObs').value = atual ? atual.obs : '';
    document.getElementById('erroDia').textContent = '';
    atualizarBlocoHorario();
    document.getElementById('editorDia').style.display = 'block';
  }
  function atualizarBlocoHorario() {
    var tipo = document.getElementById('diaTipo').value;
    var ehHora = tipo === 'SERVICO' || tipo === 'EXTRA';
    document.getElementById('blocoHorario').style.display = ehHora ? 'block' : 'none';
    if (ehHora) {
      var ini = document.getElementById('diaInicio').value;
      var fim = document.getElementById('diaFim').value;
      var aj = Number(document.getElementById('diaAjuste').value) || 0;
      var a = ini.split(':'), b = fim.split(':');
      var min = (Number(b[0]) * 60 + Number(b[1])) - (Number(a[0]) * 60 + Number(a[1]));
      if (min < 0) min += 1440;
      document.getElementById('diaTotalPrev').textContent =
        'Total do dia: ' + fmtNum(min / 60 + aj) + ' h';
    }
  }
  ['diaTipo', 'diaInicio', 'diaFim', 'diaAjuste'].forEach(function (id) {
    document.getElementById(id).addEventListener('change', atualizarBlocoHorario);
    document.getElementById(id).addEventListener('input', atualizarBlocoHorario);
  });
  document.getElementById('btnSalvarDia').addEventListener('click', function () {
    if (!diaEditando) return;
    var e = {
      anoMes: document.getElementById('mesHoras').value,
      gp: gp(),
      matricula: diaEditando.matricula,
      dia: diaEditando.dia,
      tipo: document.getElementById('diaTipo').value,
      inicio: document.getElementById('diaInicio').value,
      fim: document.getElementById('diaFim').value,
      ajuste: Number(document.getElementById('diaAjuste').value) || 0,
      obs: document.getElementById('diaObs').value.trim()
    };
    google.script.run
      .withSuccessHandler(function () {
        document.getElementById('editorDia').style.display = 'none';
        carregarHoras();
      })
      .withFailureHandler(function (err) {
        if (falhaAcesso(err)) return;
        document.getElementById('erroDia').textContent = err.message;
      })
      .salvarDia(TOKEN, e);
  });
  document.getElementById('btnApagarDia').addEventListener('click', function () {
    if (!diaEditando) return;
    google.script.run
      .withSuccessHandler(function () {
        document.getElementById('editorDia').style.display = 'none';
        carregarHoras();
      })
      .withFailureHandler(function (err) { if (falhaAcesso(err)) return; })
      .apagarDia(TOKEN, document.getElementById('mesHoras').value, diaEditando.matricula, diaEditando.dia);
  });
  document.getElementById('btnFecharDia').addEventListener('click', function () {
    document.getElementById('editorDia').style.display = 'none';
  });


  /* ---------------- viaturas (controle de revisão por km) ---------------- */
  var vtrEditandoLinha = null;
  function fmtKm(n) { return n ? Number(n).toLocaleString('pt-BR') : '—'; }
  function carregarViaturas() {
    google.script.run
      .withSuccessHandler(function (lista) {
        viaturasCache = lista || [];
        var div = document.getElementById('listaViaturas');
        div.innerHTML = '';
        var selC = document.getElementById('cViatura');
        selC.innerHTML = '';
        if (!viaturasCache.length) {
          div.innerHTML = '<p class="sub">Nenhuma viatura neste grupamento.</p>';
        }
        viaturasCache.forEach(function (v) {
          var d = document.createElement('div');
          d.className = 'cartao-vtr';
          var h = '<b>' + esc(v.prefixo) + '</b> — ' + esc(v.modelo) +
            (v.placa ? ' · ' + esc(v.placa) : '') +
            '<br><span class="sub">Odômetro atual: ' + fmtKm(v.odoAtual) + ' km' +
            ' · Última revisão: ' + fmtKm(v.kmUltimaRev) + ' km' +
            ' · Próxima revisão: ' + fmtKm(v.kmProximaRev) + ' km</span>';
          if (v.kmProximaRev) {
            var faltam = v.kmProximaRev - (v.odoAtual || 0);
            if (faltam <= 0) {
              h += '<br><span style="color:#b71c1c;font-weight:bold;">⚠ REVISÃO VENCIDA</span>';
            } else if (faltam <= 1000) {
              h += '<br><span style="color:#e65100;font-weight:bold;">Faltam ' + fmtKm(faltam) + ' km para a revisão</span>';
            } else {
              h += '<br><span class="sub">Faltam ' + fmtKm(faltam) + ' km para a revisão</span>';
            }
          } else {
            h += '<br><span class="sub">Próxima revisão não informada</span>';
          }
          d.innerHTML = h;
          var btn = document.createElement('button');
          btn.className = 'btn sec';
          btn.style.marginTop = '6px';
          btn.textContent = 'Editar / atualizar km';
          btn.addEventListener('click', function () { editarViatura(v); });
          d.appendChild(document.createElement('br'));
          d.appendChild(btn);
          div.appendChild(d);
          var op = document.createElement('option');
          op.value = v.prefixo;
          op.textContent = v.prefixo + ' — ' + v.modelo + (v.placa ? ' (' + v.placa + ')' : '');
          selC.appendChild(op);
        });
      })
      .withFailureHandler(function (e) { falhaAcesso(e); })
      .getViaturas(TOKEN, gp());
  }
  function editarViatura(v) {
    vtrEditandoLinha = v.linha;
    document.getElementById('vtrTitulo').textContent = 'Editar viatura ' + v.prefixo;
    document.getElementById('vtrPrefixo').value = v.prefixo || '';
    document.getElementById('vtrPlaca').value = v.placa || '';
    document.getElementById('vtrModelo').value = v.modelo || '';
    document.getElementById('vtrOdoAtual').value = v.odoAtual || '';
    document.getElementById('vtrKmUltRev').value = v.kmUltimaRev || '';
    document.getElementById('vtrKmProxRev').value = v.kmProximaRev || '';
    document.getElementById('btnVtr').textContent = 'Salvar alterações';
    document.getElementById('btnVtrCancelar').style.display = '';
    document.getElementById('msgVtr').textContent = '';
    document.getElementById('vtrPrefixo').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function limparFormViatura() {
    vtrEditandoLinha = null;
    document.getElementById('vtrTitulo').textContent = 'Nova viatura';
    ['vtrPrefixo', 'vtrPlaca', 'vtrModelo', 'vtrOdoAtual', 'vtrKmUltRev', 'vtrKmProxRev']
      .forEach(function (id) { document.getElementById(id).value = ''; });
    document.getElementById('btnVtr').textContent = 'Adicionar viatura';
    document.getElementById('btnVtrCancelar').style.display = 'none';
  }
  document.getElementById('btnVtrCancelar').addEventListener('click', limparFormViatura);
  document.getElementById('btnVtr').addEventListener('click', function () {
    var v = {
      linha: vtrEditandoLinha || undefined,
      prefixo: document.getElementById('vtrPrefixo').value.trim(),
      placa: document.getElementById('vtrPlaca').value.trim(),
      modelo: document.getElementById('vtrModelo').value.trim(),
      odoAtual: document.getElementById('vtrOdoAtual').value,
      kmUltimaRev: document.getElementById('vtrKmUltRev').value,
      kmProximaRev: document.getElementById('vtrKmProxRev').value,
      gp: gp(), ativa: true
    };
    if (!v.prefixo) { document.getElementById('msgVtr').textContent = 'Informe o prefixo.'; return; }
    google.script.run
      .withSuccessHandler(function () {
        document.getElementById('msgVtr').textContent = 'Viatura salva.';
        limparFormViatura();
        carregarViaturas();
      })
      .withFailureHandler(function (e) { falhaAcesso(e); })
      .salvarViatura(TOKEN, v);
  });

  /* ---------------- efetivo ---------------- */
  function carregarEfetivo(depois) {
    google.script.run
      .withSuccessHandler(function (lista) {
        efetivoCache = lista || [];
        var div = document.getElementById('listaEfetivo');
        div.innerHTML = '';
        var doGp = efetivoCache.filter(function (m) { return m.gp === gp(); });
        if (!doGp.length) div.innerHTML = '<p class="sub">Nenhum militar neste grupamento.</p>';
        doGp.forEach(function (m) {
          var b = document.createElement('button');
          b.className = 'item compacto';
          b.innerHTML = '<span><b>' + esc(m.pg) + ' ' + esc(m.nome) + '</b>' +
            (m.ativo ? '' : ' (inativo)') + '</span>' +
            '<span class="sub">Matrícula ' + esc(m.matricula) +
            (m.telefone ? ' · ' + esc(m.telefone) : '') + '</span>';
          b.addEventListener('click', function () { abrirMilitar(m); });
          div.appendChild(b);
        });
        montarEquipeCartao();
        if (depois) depois();
      })
      .withFailureHandler(function (e) { falhaAcesso(e); })
      .getEfetivo(TOKEN, '');
  }
  function abrirMilitar(m) {
    militarEditando = m || null;
    document.getElementById('editorMilitarTitulo').textContent =
      m ? 'Ficha — ' + m.pg + ' ' + m.nome : 'Novo militar';
    var v = function (id, val) { document.getElementById(id).value = val || ''; };
    v('mMatricula', m && m.matricula); v('mPg', m && m.pg); v('mNome', m && m.nome);
    v('mTelefone', m && m.telefone); v('mCpf', m && m.cpf); v('mEndereco', m && m.endereco);
    v('mTpb', m && m.tpb); v('mApcaf', m && m.apcaf); v('mAfm', m && m.afm);
    v('mTcaf', m && m.tcaf); v('mFuzil', m && m.fuzil);
    v('mSispatriCod', m && m.sispatriCod); v('mSispatriNivel', m && m.sispatriNivel);
    v('mSispatriValidade', m && m.sispatriValidade); v('mCursos', m && m.cursos);
    document.getElementById('mRegime').value = m ? m.regime : 'OPERACIONAL';
    document.getElementById('mOrdem').value = (m && m.ordem && m.ordem !== 999) ? m.ordem : '';
    document.getElementById('mAtivo').checked = m ? m.ativo : true;
    document.getElementById('msgMilitar').textContent = '';
    document.getElementById('erroMilitar').textContent = '';
    document.getElementById('editorMilitar').style.display = 'block';
  }
  document.getElementById('btnNovoMilitar').addEventListener('click', function () { abrirMilitar(null); });
  document.getElementById('btnFecharMilitar').addEventListener('click', function () {
    document.getElementById('editorMilitar').style.display = 'none';
  });
  document.getElementById('btnSalvarMilitar').addEventListener('click', function () {
    var g = function (id) { return document.getElementById(id).value.trim(); };
    var m = {
      linha: militarEditando ? militarEditando.linha : null,
      matricula: g('mMatricula'), pg: g('mPg'), nome: g('mNome'), gp: gp(),
      telefone: g('mTelefone'), cpf: g('mCpf'), endereco: g('mEndereco'),
      tpb: g('mTpb'), apcaf: g('mApcaf'), afm: g('mAfm'), tcaf: g('mTcaf'),
      fuzil: g('mFuzil'), sispatriCod: g('mSispatriCod'),
      sispatriNivel: g('mSispatriNivel'), sispatriValidade: g('mSispatriValidade'),
      cursos: g('mCursos'), ordem: g('mOrdem'), regime: document.getElementById('mRegime').value,
      ativo: document.getElementById('mAtivo').checked
    };
    if (!m.matricula || !m.nome) {
      document.getElementById('erroMilitar').textContent = 'Informe matrícula e nome.';
      return;
    }
    google.script.run
      .withSuccessHandler(function () {
        document.getElementById('msgMilitar').textContent = 'Ficha salva.';
        document.getElementById('editorMilitar').style.display = 'none';
        carregarEfetivo(function () {});
        carregarHoras();
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        document.getElementById('erroMilitar').textContent = e.message;
      })
      .salvarMilitar(TOKEN, m);
  });

  /* ---------------- cartão programa ---------------- */
  function rankPg(pg) {
    pg = String(pg || '');
    if (pg.indexOf('Ten') >= 0) return 1;
    if (pg.indexOf('1º Sgt') >= 0) return 2;
    if (pg.indexOf('2º Sgt') >= 0) return 3;
    if (pg.indexOf('3º Sgt') >= 0) return 4;
    if (pg.indexOf('Cb') >= 0) return 5;
    if (pg.indexOf('Sd') >= 0) return 6;
    return 7;
  }
  function montarEquipeCartao() {
    var div = document.getElementById('cEquipe');
    if (!div) return;
    div.innerHTML = '';
    efetivoCache.filter(function (m) { return m.gp === gp() && m.ativo; })
      .forEach(function (m) {
        var lab = document.createElement('label');
        lab.style.fontWeight = 'normal';
        lab.innerHTML = '<input type="checkbox" class="c-membro" value="' +
          esc(m.pg + ' ' + m.nome) + '" data-rank="' + rankPg(m.pg) + '"> ' +
          esc(m.pg + ' ' + m.nome);
        div.appendChild(lab);
      });
    div.querySelectorAll('.c-membro').forEach(function (c) {
      c.addEventListener('change', atualizarFuncoes);
    });
  }
  function atualizarFuncoes() {
    var marcados = Array.prototype.slice.call(document.querySelectorAll('.c-membro:checked'));
    marcados.sort(function (a, b) {
      return Number(a.getAttribute('data-rank')) - Number(b.getAttribute('data-rank'));
    });
    var txt = '';
    if (marcados.length) {
      var nomes = marcados.map(function (c) { return c.value; });
      txt = 'Comandante: ' + nomes[0];
      if (nomes.length > 1) txt += ' · Motorista: ' + nomes[nomes.length - 1];
      if (nomes.length > 2) txt += ' · Patrulheiro: ' + nomes.slice(1, -1).join(', ');
    }
    document.getElementById('cFuncoes').textContent = txt;
    return marcados.map(function (c) { return c.value; });
  }
  var selecionadasCartao = [];
  var pendentesDoMapa = [];
  function dataCartaoAtual() {
    var el = document.getElementById('cData');
    return el ? el.value : '';
  }
  window.P4_adicionarAoCartao = function (item, dataISO) {
    item.data = dataISO || item.data || dataCartaoAtual();
    var tudo = pendentesDoMapa.concat(selecionadasCartao);
    var ja = tudo.some(function (x) { return x.fonte === item.fonte && x.codigo === item.codigo && (x.data || '') === (item.data || ''); });
    if (ja) return false;
    pendentesDoMapa.push(item);
    return true;
  };
  function prepararCartao() {
    montarEquipeCartao();
    if (pendentesDoMapa.length) {
      pendentesDoMapa.forEach(function (d) {
        var ja = selecionadasCartao.some(function (x) { return x.fonte === d.fonte && x.codigo === d.codigo && (x.data || '') === (d.data || ''); });
        if (!ja) selecionadasCartao.push(d);
      });
      pendentesDoMapa = [];
    }
    manuaisCartao = [];
    var r = document.getElementById('cResultadosBusca');
    if (r) r.innerHTML = '';
    var m = document.getElementById('msgBuscaDemanda');
    if (m) m.textContent = '';
    desenharSelecionadasCartao();
  }
  function guardarMinutosCartao() {
    document.querySelectorAll('.c-min').forEach(function (inp) {
      var i = Number(inp.getAttribute('data-i'));
      if (selecionadasCartao[i]) selecionadasCartao[i].minutos = Number(inp.value) || 60;
    });
  }
  function desenharSelecionadasCartao() {
    var div = document.getElementById('cDemandas');
    div.innerHTML = '';
    if (!selecionadasCartao.length) {
      div.innerHTML = '<p class="sub">Nenhuma demanda adicionada. Busque pelo protocolo/código acima ou adicione pelo mapa/agenda.</p>';
      return;
    }
    var dataSel = dataCartaoAtual();
    var visiveis = 0, outrosDias = 0;
    selecionadasCartao.forEach(function (d, i) {
      if (d.data && dataSel && d.data !== dataSel) { outrosDias++; return; }
      visiveis++;
      var el = document.createElement('div');
      el.className = 'demanda';
      el.innerHTML = '<b>' + esc(d.fonte) + (d.codigo ? ' ' + esc(d.codigo) : '') + '</b> — ' + esc(d.texto) +
        '<br>Minutos: <input type="number" class="c-min" data-i="' + i + '" value="' + (d.minutos || 60) + '">' +
        (d.fonte === 'MC' ? ' Código Y: <input type="text" class="c-y" data-i="' + i + '" placeholder="12.001">' : '') +
        ' <button class="btn sec c-rem" data-i="' + i + '" style="padding:4px 10px; margin-top:0;">Remover</button>';
      div.appendChild(el);
    });
    if (!visiveis) {
      div.innerHTML = '<p class="sub">Nenhuma demanda para a data escolhida. Troque a Data ou adicione demandas.</p>';
    }
    if (outrosDias) {
      var nota = document.createElement('p');
      nota.className = 'sub';
      nota.textContent = 'Há ' + outrosDias + ' demanda(s) marcada(s) para outro(s) dia(s) — troque a Data do cartão para vê-las.';
      div.appendChild(nota);
    }
    div.querySelectorAll('.c-rem').forEach(function (b) {
      b.addEventListener('click', function () {
        guardarMinutosCartao();
        selecionadasCartao.splice(Number(b.getAttribute('data-i')), 1);
        desenharSelecionadasCartao();
      });
    });
  }
  document.getElementById('btnBuscarDemanda').addEventListener('click', function () {
    var termo = document.getElementById('cBuscaProtocolo').value.trim();
    var msg = document.getElementById('msgBuscaDemanda');
    var res = document.getElementById('cResultadosBusca');
    res.innerHTML = '';
    if (!termo) { msg.textContent = 'Digite o protocolo ou código da demanda.'; return; }
    msg.textContent = 'Buscando...';
    google.script.run
      .withSuccessHandler(function (lista) {
        msg.textContent = '';
        if (!lista || !lista.length) {
          res.innerHTML = '<p class="sub">Nenhuma demanda pendente encontrada com esse protocolo/código neste grupamento.</p>';
          return;
        }
        lista.forEach(function (d) {
          var el = document.createElement('div');
          el.className = 'demanda';
          el.innerHTML = '<b>' + esc(d.fonte) + ' ' + esc(d.codigo) + '</b> — ' + esc(d.texto) + '<br>';
          var b = document.createElement('button');
          b.className = 'btn sec';
          b.style.padding = '4px 10px';
          b.style.marginTop = '6px';
          b.textContent = 'Adicionar ao cartão';
          b.addEventListener('click', function () {
            d.data = dataCartaoAtual();
            var ja = selecionadasCartao.some(function (x) { return x.fonte === d.fonte && x.codigo === d.codigo && (x.data || '') === (d.data || ''); });
            if (ja) { msg.textContent = 'Essa demanda já está no cartão desta data.'; return; }
            selecionadasCartao.push(d);
            desenharSelecionadasCartao();
            msg.textContent = 'Demanda adicionada ao cartão.';
          });
          el.appendChild(b);
          res.appendChild(el);
        });
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        msg.textContent = 'Erro na busca: ' + e.message;
      })
      .buscarDemandaCartao(TOKEN, gp(), termo);
  });
  document.getElementById('btnManual').addEventListener('click', function () {
    var texto = document.getElementById('cManualTexto').value.trim();
    if (!texto) return;
    selecionadasCartao.push({
      fonte: 'MANUAL', codigo: '', municipio: '', endereco: '', assunto: '',
      data: dataCartaoAtual(),
      texto: texto.toUpperCase(), minutos: Number(document.getElementById('cManualMin').value) || 60
    });
    document.getElementById('cManualTexto').value = '';
    desenharSelecionadasCartao();
  });
  document.getElementById('cData').addEventListener('change', function () {
    guardarMinutosCartao();
    desenharSelecionadasCartao();
  });
  document.getElementById('cTipo').addEventListener('change', function () {
    document.getElementById('blocoDeslocamento').style.display =
      this.value === 'EXTRAORDINARIA' ? 'block' : 'none';
  });
  document.getElementById('btnGerarCartao').addEventListener('click', function () {
    var erro = document.getElementById('erroCartao');
    erro.textContent = '';
    guardarMinutosCartao();
    var dataSel = dataCartaoAtual();
    var demandas = [];
    selecionadasCartao.forEach(function (d, i) {
      if (d.data && dataSel && d.data !== dataSel) return;
      var yEl = document.querySelector('.c-y[data-i="' + i + '"]');
      var texto = d.texto;
      if (yEl && yEl.value.trim()) texto += ' Y ' + yEl.value.trim();
      demandas.push({ texto: texto, minutos: d.minutos || 60 });
    });
    if (!demandas.length) { erro.textContent = 'Adicione ao menos uma demanda ao cartão nesta data.'; return; }
    var p = {
      tipo: document.getElementById('cTipo').value,
      inicio: document.getElementById('cInicio').value,
      fim: document.getElementById('cFim').value,
      demandas: demandas,
      deslocamento: null
    };
    if (p.tipo === 'EXTRAORDINARIA') {
      var dt = document.getElementById('cDeslocTexto').value.trim();
      if (dt) p.deslocamento = { texto: dt, minutos: Number(document.getElementById('cDeslocMin').value) || 60 };
    }
    google.script.run
      .withSuccessHandler(function (r) {
        document.getElementById('cSaida').value = r.texto;
        if (r.estourou) {
          erro.textContent = 'Atenção: as demandas passam do fim do turno (terminaria às ' + r.fimCalculado + '). Ajuste os minutos.';
        }
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        erro.textContent = e.message;
      })
      .gerarCartao(TOKEN, p);
  });
  document.getElementById('btnCopiarCartao').addEventListener('click', function () {
    var ta = document.getElementById('cSaida');
    ta.select();
    document.execCommand('copy');
  });

  /* ---------------- início ---------------- */
  function iniciarGestao() { TOKEN = P4_TOKEN; mostrarApp(); }
