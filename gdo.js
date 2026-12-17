/* GDO Rural — painel de indicadores (tela cheia) + controle de visitas tranquilizadoras.
   Os fatos vêm da planilha "Controle de Visitas" (via API getGdo); o
   lançamento da visita pelo militar vai para a base do site
   (salvarVisitaGdo) e vale junto do que estiver na planilha.
   O painel ocupa a tela; as visitas abrem pelo botão no topo do painel. */
(function () {
  var iniciado = false;
  var fatos = [];
  var militaresPorGp = {};
  var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  var visitaAtual = null;
  var escopo = { admin: false, gpUsuario: '' };
  var GPS_GDO = ['Curvelo', 'Buenópolis', 'Três Marias', 'São Romão', 'Pirapora'];
  var vista = 'painel';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dois(n) { return ('0' + n).slice(-2); }
  function hojeTxt() { var d = new Date(); return dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function hojeISO() { var d = new Date(); return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate()); }
  function isoParaTxt(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
  }

  window.iniciarGdo = function () {
    if (!iniciado) {
      iniciado = true;
      document.addEventListener('click', function (e) {
        var m = document.getElementById('gdoMsg');
        if (m) {
          var t = e.target;
          m.textContent = 'CLIQUE em: ' + (t.tagName || '?') + ' id=' + (t.id || '-') + ' class=' + (t.className || '-');
        }
      }, true);
      window.addEventListener('error', function (e) {
        var m = document.getElementById('gdoMsg');
        if (m) m.textContent = 'ERRO JS: ' + e.message;
      });
      var selAno = document.getElementById('gdoAno');
      var agora = new Date();
      [2025, 2026, 2027].forEach(function (a) {
        var o = document.createElement('option');
        o.value = a; o.textContent = a;
        if (a === agora.getFullYear()) o.selected = true;
        selAno.appendChild(o);
      });
      var selMes = document.getElementById('gdoMes');
      MESES.forEach(function (m, i) {
        var o = document.createElement('option');
        o.value = i + 1; o.textContent = m;
        if (i === agora.getMonth()) o.selected = true;
        selMes.appendChild(o);
      });
      selAno.addEventListener('change', carregarGdo);
      selMes.addEventListener('change', carregarGdo);
      document.getElementById('gdoBusca').addEventListener('input', desenharLista);
      document.getElementById('gdoStatus').addEventListener('change', desenharLista);
      document.getElementById('btnFecharVisita').addEventListener('click', fecharVisita);
      document.getElementById('btnVoltarVisita').addEventListener('click', fecharVisita);
      document.getElementById('gdoBtnVisitas').addEventListener('click', function () {
        mostrarVista(vista === 'painel' ? 'visitas' : 'painel');
      });
      document.getElementById('gdoBtnNova').addEventListener('click', abrirNovaVisita);
    }
    carregarGdo();
  };

  function mostrarVista(v) {
    vista = v;
    document.getElementById('gdoDash').style.display = v === 'painel' ? '' : 'none';
    document.getElementById('gdoControle').style.display = v === 'visitas' ? '' : 'none';
    document.getElementById('gdoBtnVisitas').textContent = v === 'painel' ? '🚔 VISITAS TRANQUILIZADORAS' : '📊 VOLTAR AO PAINEL';
    var painel = document.querySelector('.gdo-painel');
    if (painel) painel.style.minHeight = v === 'visitas' ? 'auto' : '';
    if (v === 'visitas') {
      var c = document.getElementById('gdoControle');
      if (c && c.scrollIntoView) c.scrollIntoView({ block: 'start' });
    }
  }

  function carregarGdo() {
    var ano = document.getElementById('gdoAno').value;
    var mes = document.getElementById('gdoMes').value;
    document.getElementById('gdoMsg').textContent = 'Carregando...';
    p4Chamar('getGdo', [P4_TOKEN, ano, mes], function (r) {
      document.getElementById('gdoMsg').textContent = '';
      fatos = (r && r.fatos) || [];
      militaresPorGp = (r && r.militaresPorGp) || {};
      escopo = { admin: !!(r && r.admin), gpUsuario: (r && r.gpUsuario) || '' };
      montarEscopo();
      desenharPainel(r, Number(ano), Number(mes));
      desenharLista();
    }, function () {
      document.getElementById('gdoMsg').textContent = 'Falha ao carregar o GDO. Toque de novo na aba GDO para tentar outra vez.';
    });
  }

  function desenharPainel(r, ano, mes) {
    var ind = (r && r.indicadores) || { mv: 0, cvpa: 0, cvpe: 0, visitasFurto: 0, visitasCV: 0 };
    document.getElementById('gdoMv').textContent = dois(ind.mv);
    document.getElementById('gdoCvpa').textContent = dois(ind.cvpa);
    document.getElementById('gdoCvpe').textContent = dois(ind.cvpe);
    document.getElementById('gdoVisFurto').textContent = dois(ind.visitasFurto);
    document.getElementById('gdoVisCv').textContent = dois(ind.visitasCV);
    document.getElementById('gdoDetTitulo').textContent = 'DETALHAMENTO: CRIMES VIOLENTOS - ' + MESES[mes - 1].toUpperCase() + ' ' + ano;
    var tb = document.getElementById('gdoDetCorpo');
    var crimes = (r && r.crimesViolentos) || [];
    tb.innerHTML = crimes.length ? crimes.map(function (c) {
      return '<tr><td>' + esc(c.data) + '</td><td>' + esc(c.natureza) + '</td><td>' + esc(c.municipio) + '</td></tr>';
    }).join('') : '<tr><td colspan="3" class="gdo-vazio">Nenhum crime violento no mês.</td></tr>';
    var lista = (r && r.furtosPorMunicipio) || [];
    var total = lista.reduce(function (s, x) { return s + x.qtd; }, 0);
    document.getElementById('gdoFurtosTitulo').textContent = 'FURTOS POR MUNICÍPIO (TOTAL: ' + total + ')';
    var max = lista.length ? lista[0].qtd : 0;
    document.getElementById('gdoFurtos').innerHTML = lista.length ? lista.map(function (x) {
      var pct = max ? Math.max(8, Math.round(x.qtd / max * 100)) : 0;
      return '<div class="gdo-barra"><span class="gdo-barra-nome">' + esc(x.municipio) + '</span>' +
        '<div class="gdo-barra-trilha"><div class="gdo-barra-fill" style="width:' + pct + '%"><span>' + dois(x.qtd) + '</span></div></div></div>';
    }).join('') : '<p class="gdo-vazio">Nenhum furto no mês.</p>';
    var d = new Date();
    document.getElementById('gdoAtual').textContent = 'Atualização: ' + hojeTxt() + ' ' + dois(d.getHours()) + ':' + dois(d.getMinutes());
  }

  function atendida(f) { return !!String(f.dataAtendimento || '').trim() || !!f.realizada; }

  function montarEscopo() {
    var sel = document.getElementById('gdoGp');
    var txt = document.getElementById('gdoEscopo');
    if (escopo.admin) {
      if (!sel.options.length) {
        sel.innerHTML = '<option value="">Todos os GPs</option>' + GPS_GDO.map(function (g) {
          return '<option value="' + g + '">' + g + '</option>';
        }).join('');
        sel.addEventListener('change', desenharLista);
      }
      sel.style.display = '';
      txt.textContent = '';
    } else {
      sel.style.display = 'none';
      txt.textContent = escopo.gpUsuario ? 'Mostrando só as visitas do GP ' + escopo.gpUsuario + '.' : '';
    }
  }

  function desenharLista() {
    var busca = (document.getElementById('gdoBusca').value || '').toUpperCase();
    var status = document.getElementById('gdoStatus').value;
    var div = document.getElementById('gdoLista');
    var gpSel = escopo.admin ? (document.getElementById('gdoGp').value || '') : '';
    var lista = fatos.filter(function (f) {
      if (gpSel && f.gp !== gpSel) return false;
      if (status === 'pendentes' && atendida(f)) return false;
      if (status === 'atendidas' && !atendida(f)) return false;
      if (busca) {
        var t = (f.reds + ' ' + f.municipio + ' ' + f.endereco + ' ' + f.natureza).toUpperCase();
        if (t.indexOf(busca) < 0) return false;
      }
      return true;
    });
    if (!lista.length) {
      div.innerHTML = '<p class="gdo-vazio2">Nenhuma visita encontrada.</p>';
      return;
    }
    var totalLista = lista.length;
    if (lista.length > 150) lista = lista.slice(0, 150);
    div.innerHTML = lista.map(function (f) {
      var at = atendida(f);
      return '<div class="gdo-item' + (at ? ' ok' : '') + '" data-reds="' + esc(f.reds) + '">' +
        '<div class="gdo-item-topo"><b>' + esc(f.natureza) + '</b>' +
        '<span class="gdo-selo ' + (at ? 'ok' : 'pend') + '">' + (at ? 'VISITADA' : 'PENDENTE') + '</span></div>' +
        '<div class="gdo-item-sub">' + esc(f.municipio) + (f.endereco ? ' · ' + esc(f.endereco) : '') + '</div>' +
        '<div class="gdo-item-sub">Fato: ' + esc(f.dataHora) + ' · REDS ' + esc(f.reds) + (f.dataAtendimento ? ' · Visita: ' + esc(f.dataAtendimento) + (f.hora ? ' ' + esc(f.hora) : '') : (f.realizada ? ' · Operação realizada' : '')) + '</div>' +
        '</div>';
    }).join('') + (totalLista > lista.length ? '<p class="gdo-vazio2">Mostrando ' + lista.length + ' de ' + totalLista + ' — refine pela busca.</p>' : '');
    div.querySelectorAll('.gdo-item').forEach(function (el) {
      el.addEventListener('click', function () {
        el.style.background = '#fff59d';
        var f = fatos.filter(function (x) { return x.reds === el.getAttribute('data-reds'); })[0];
        if (f) {
          try { abrirVisita(f); }
          catch (e) { el.style.background = '#ffcdd2'; el.querySelector('.gdo-item-sub').textContent = 'ERRO AO ABRIR: ' + e.message; }
        }
      });
    });
  }

  function campo(nome, valor) {
    if (!valor) return '';
    return '<div class="det-campo"><b>' + nome + '</b>' + esc(valor) + '</div>';
  }

  function formVisitaHTML(f) {
    var mils = militaresPorGp[f.gp] || [];
    var opts = '<option value="">Selecione...</option>' + mils.map(function (m) {
      return '<option' + (f.militar === m ? ' selected' : '') + '>' + esc(m) + '</option>';
    }).join('');
    return '<div class="det-campo"><b>Data do atendimento</b>' +
      '<input type="date" id="visData" value="' + hojeISO() + '"></div>' +
      '<div class="det-campo"><b>Hora</b>' +
      '<input type="time" id="visHora"></div>' +
      '<div class="det-campo"><b>Militar que atendeu</b>' +
      '<select id="visMilitar">' + opts + '</select></div>' +
      '<div class="det-campo"><b>Endereço</b>' +
      '<input type="text" id="visEndereco" value="' + esc(f.endereco || '') + '"></div>' +
      '<div class="det-campo"><b>Nº do BOS da visita (operação gerada)</b>' +
      '<input type="text" id="visBos" placeholder="Ex.: 2026-000000000-001"></div>' +
      '<p class="gdo-erro" id="visErro"></p>';
  }

  function abrirVisita(f) {
    visitaAtual = f;
    document.getElementById('visTitulo').textContent = f.natureza;
    var at = atendida(f);
    var html = campo('Município', f.municipio) + campo('Endereço', f.endereco) +
      campo('Data/hora do fato', f.dataHora) + campo('REDS do fato', f.reds) +
      campo('Unidade do fato', f.unidade);
    if (at && f.realizada && !f.dataAtendimento) {
      html += campo('Situação', 'Operação realizada') + campo('Resposta', f.bos) +
        '<p class="gdo-ok-msg">Visita consta como realizada na planilha, sem data de atendimento.</p>';
    } else if (at) {
      html += campo('Data do atendimento', f.dataAtendimento) + campo('Hora', f.hora) +
        campo('Militar que atendeu', f.militar) +
        campo('Nº do BOS da visita', f.bos) +
        campo('Responsável pelo lançamento', f.responsavel) +
        '<p class="gdo-ok-msg">Visita já lançada' + (f.origem === 'SITE' ? ' pelo site' : ' na planilha') + '.</p>';
    } else {
      html += formVisitaHTML(f);
    }
    document.getElementById('visCorpo').innerHTML = html;
    var ac = document.getElementById('visAcoes');
    ac.innerHTML = '';
    if (!at) {
      var b1 = document.createElement('button');
      b1.textContent = 'Lançar visita';
      b1.addEventListener('click', salvarVisita);
      ac.appendChild(b1);
    }
    var b2 = document.createElement('button');
    b2.textContent = 'Adicionar ao cartão programa';
    b2.addEventListener('click', visitaParaCartao);
    ac.appendChild(b2);
    var detV = document.getElementById('detalheVisita');
    detV.classList.add('aberto');
    detV.style.setProperty('transform', 'none', 'important');
  }

  function abrirNovaVisita() {
    var pend = fatos.filter(function (f) { return !atendida(f); });
    var gpSel = escopo.admin ? (document.getElementById('gdoGp').value || '') : '';
    if (gpSel) pend = pend.filter(function (f) { return f.gp === gpSel; });
    if (!pend.length) { alert('Nenhuma visita pendente para lançar.'); return; }
    visitaAtual = pend[0];
    document.getElementById('visTitulo').textContent = 'Lançar visita tranquilizadora';
    var opts = pend.map(function (f, i) {
      return '<option value="' + i + '">' + esc(f.reds) + ' — ' + esc(f.natureza) + ' — ' + esc(f.municipio) + '</option>';
    }).join('');
    document.getElementById('visCorpo').innerHTML =
      '<div class="det-campo"><b>REDS do fato (pendentes)</b>' +
      '<select id="nvReds">' + opts + '</select></div><div id="nvForm"></div>';
    var monta = function () {
      var f = pend[Number(document.getElementById('nvReds').value)] || pend[0];
      visitaAtual = f;
      document.getElementById('nvForm').innerHTML =
        campo('Município', f.municipio) + campo('Data/hora do fato', f.dataHora) + formVisitaHTML(f);
    };
    document.getElementById('nvReds').addEventListener('change', monta);
    monta();
    var ac = document.getElementById('visAcoes');
    ac.innerHTML = '';
    var b1 = document.createElement('button');
    b1.textContent = 'Lançar visita';
    b1.addEventListener('click', salvarVisita);
    ac.appendChild(b1);
    document.getElementById('detalheVisita').classList.add('aberto');
  }

  function fecharVisita() {
    var detV = document.getElementById('detalheVisita');
    detV.classList.remove('aberto');
    detV.style.removeProperty('transform');
    visitaAtual = null;
  }

  function salvarVisita() {
    if (!visitaAtual) return;
    var dataISO = document.getElementById('visData').value;
    var erro = document.getElementById('visErro');
    if (!dataISO) { erro.textContent = 'Informe a data do atendimento.'; return; }
    erro.textContent = '';
    var dados = {
      reds: visitaAtual.reds,
      dataAtendimento: isoParaTxt(dataISO),
      hora: document.getElementById('visHora').value || '',
      militar: document.getElementById('visMilitar').value || '',
      endereco: document.getElementById('visEndereco').value.trim(),
      bos: document.getElementById('visBos').value.trim()
    };
    p4Chamar('salvarVisitaGdo', [P4_TOKEN, dados], function () {
      fecharVisita();
      carregarGdo();
      alert('Visita lançada: ' + dados.reds + ' em ' + dados.dataAtendimento + '.');
    }, function () {
      erro.textContent = 'Falha ao salvar. Confira a conexão e tente de novo.';
    });
  }

  function visitaParaCartao() {
    if (!visitaAtual) return;
    var f = visitaAtual;
    var texto = 'VISITA TRANQUILIZADORA - ' + f.natureza + ' - ' + f.municipio + (f.endereco ? ' - ' + f.endereco : '') + ' - REDS ' + f.reds;
    var item = { fonte: 'VISITA', codigo: f.reds, texto: texto, minutos: 60 };
    if (typeof window.P4_adicionarAoCartao === 'function') {
      var ok = window.P4_adicionarAoCartao(item, hojeISO());
      if (!ok) { alert('Essa visita já está no Cartão Programa nesse dia.'); return; }
      var cData = document.getElementById('cData');
      if (cData) cData.value = hojeISO();
      fecharVisita();
      mostrarPagina('gestao');
      var btn = document.querySelector('.abas button[data-aba="cartao"]');
      if (btn) btn.click();
    } else {
      alert('Não foi possível adicionar agora. Recarregue a página e tente de novo.');
    }
  }
})();
