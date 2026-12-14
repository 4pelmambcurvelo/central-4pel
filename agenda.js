  /* Agenda do 4 PEL: compromissos (ordens de serviço, apoios, ofícios)
     lançados a partir dos documentos da pasta Agenda do Drive (a Muse lê
     e lança) ou manualmente. Cada item pode ir para o Cartão Programa já
     com a sua data. Depende de: esc, dataISO_ e dataBR_ (mapa.js),
     falhaAcesso (mapa.js) e window.P4_adicionarAoCartao (gestao.js). */

  var agendaItens = [];

  function iniciarAgenda() {
    carregarAgenda();
  }

  function carregarAgenda() {
    var div = document.getElementById('listaAgenda');
    div.innerHTML = '<p class="ag-vazio">Carregando...</p>';
    google.script.run
      .withSuccessHandler(function (lista) {
        agendaItens = lista || [];
        desenharAgenda();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        div.innerHTML = '<p class="ag-vazio">Erro ao carregar a agenda: ' + esc(erro.message) + '</p>';
      })
      .getAgenda(P4_TOKEN);
  }

  function agIsoDeBR(br) {
    var p = String(br || '').split('/');
    return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : '';
  }

  function desenharAgenda() {
    var div = document.getElementById('listaAgenda');
    var gpFiltro = document.getElementById('agGpFiltro').value;
    div.innerHTML = '';
    var itens = agendaItens.filter(function (it) {
      return !gpFiltro || it.gp === gpFiltro;
    });
    itens.sort(function (a, b) {
      return agIsoDeBR(a.data).localeCompare(agIsoDeBR(b.data));
    });
    if (!itens.length) {
      div.innerHTML = '<p class="ag-vazio">Nenhum compromisso na agenda' + (gpFiltro ? ' neste grupamento' : '') + '.</p>';
      return;
    }
    var agora = new Date();
    var hojeIso = agora.getFullYear() + '-' + ('0' + (agora.getMonth() + 1)).slice(-2) + '-' + ('0' + agora.getDate()).slice(-2);
    var diasSemana = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
    itens.forEach(function (it) {
      var iso = agIsoDeBR(it.data);
      var d = iso ? new Date(iso + 'T12:00:00') : null;
      var quando = it.data + (d ? ' · ' + diasSemana[d.getDay()] : '');
      var atrasado = it.status === 'Pendente' && iso && iso < hojeIso;
      var el = document.createElement('div');
      el.className = 'ag-item' + (it.status === 'Concluído' ? ' concluido' : '') + (atrasado ? ' atrasado' : '');
      var h = '<span class="quando">' + esc(quando) + '</span>' +
        '<span class="tipo">' + esc(it.tipo) + '</span>' +
        (it.gp ? '<span class="tipo">GP ' + esc(it.gp) + '</span>' : '') +
        (atrasado ? '<span class="tipo" style="background:#ffebee;color:#b71c1c">ATRASADO</span>' : '') +
        '<h4>' + esc(it.titulo) + '</h4>';
      if (it.descricao) h += '<p>' + esc(it.descricao) + '</p>';
      h += '<p><b>Status:</b> ' + esc(it.status) + '</p>';
      h += '<div class="acoes">';
      if (it.doc) h += '<a class="ag-btn link" href="' + esc(it.doc) + '" target="_blank" rel="noopener">Abrir documento</a>';
      if (it.status !== 'Concluído') {
        h += '<button class="ag-btn" data-cartao="' + esc(it.id) + '">Adicionar ao cartão programa</button>';
        h += '<button class="ag-btn sec" data-concluir="' + esc(it.id) + '">Concluir</button>';
      } else {
        h += '<button class="ag-btn sec" data-reabrir="' + esc(it.id) + '">Reabrir</button>';
      }
      h += '</div>';
      el.innerHTML = h;
      div.appendChild(el);
    });
    div.querySelectorAll('[data-cartao]').forEach(function (b) {
      b.addEventListener('click', function () { agendaParaCartao(this.getAttribute('data-cartao')); });
    });
    div.querySelectorAll('[data-concluir]').forEach(function (b) {
      b.addEventListener('click', function () { agendaMudarStatus(this.getAttribute('data-concluir'), 'Concluído'); });
    });
    div.querySelectorAll('[data-reabrir]').forEach(function (b) {
      b.addEventListener('click', function () { agendaMudarStatus(this.getAttribute('data-reabrir'), 'Pendente'); });
    });
  }

  function agendaParaCartao(id) {
    var it = null;
    agendaItens.forEach(function (x) { if (x.id === id) it = x; });
    if (!it) return;
    if (typeof window.P4_adicionarAoCartao !== 'function') {
      alert('Não foi possível adicionar agora. Recarregue a página e tente de novo.');
      return;
    }
    var texto = String(it.titulo || '').toUpperCase();
    if (it.descricao) texto += ' — ' + String(it.descricao).toUpperCase();
    var isoAg = agIsoDeBR(it.data);
    var ok = window.P4_adicionarAoCartao({
      fonte: 'AGENDA', codigo: it.id, municipio: '', endereco: '',
      assunto: it.tipo || '', texto: texto, minutos: 60
    }, isoAg);
    if (ok) {
      var cData = document.getElementById('cData');
      if (cData && isoAg) cData.value = isoAg;
      mostrarPagina('gestao');
      var btnCartao = document.querySelector('.abas button[data-aba="cartao"]');
      if (btnCartao) btnCartao.click();
    } else {
      alert('Esse compromisso já está no Cartão Programa nesse dia.');
    }
  }

  function agendaMudarStatus(id, status) {
    google.script.run
      .withSuccessHandler(function () {
        agendaItens.forEach(function (x) { if (x.id === id) x.status = status; });
        desenharAgenda();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        alert('Erro: ' + erro.message);
      })
      .setStatusAgenda(P4_TOKEN, id, status);
  }

  document.getElementById('agGpFiltro').addEventListener('change', desenharAgenda);

  document.getElementById('btnAgSalvar').addEventListener('click', function () {
    var erro = document.getElementById('agErro');
    var msg = document.getElementById('agMsg');
    erro.textContent = '';
    msg.textContent = '';
    var item = {
      data: dataBR_(document.getElementById('agData').value),
      tipo: document.getElementById('agTipo').value,
      gp: document.getElementById('agGp').value,
      titulo: document.getElementById('agTitulo').value.trim(),
      descricao: document.getElementById('agDescricao').value.trim(),
      doc: document.getElementById('agDoc').value.trim()
    };
    if (!item.data) { erro.textContent = 'Informe a data do compromisso.'; return; }
    if (!item.titulo) { erro.textContent = 'Informe o título do compromisso.'; return; }
    google.script.run
      .withSuccessHandler(function () {
        msg.textContent = 'Compromisso adicionado à agenda.';
        document.getElementById('agTitulo').value = '';
        document.getElementById('agDescricao').value = '';
        document.getElementById('agDoc').value = '';
        carregarAgenda();
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        erro.textContent = e.message;
      })
      .salvarItemAgenda(P4_TOKEN, item);
  });
