  var COR_PENDENTE = '#d32f2f';
  var COR_ATENDIDO = '#2e7d32';
  var GRUPAMENTOS = ['Curvelo', 'Buenópolis', 'Três Marias', 'São Romão', 'Pirapora'];

  /* --------------------- acesso (código / e-mail) --------------------- */

  TOKEN = P4_TOKEN;
  var iniciado = false;

  function falhaAcesso(erro) {
    var m = erro ? String(erro.message || '') : '';
    if (m.indexOf('NAO_AUTORIZADO') >= 0 || m.indexOf('ACESSO_NEGADO') >= 0) {
      p4SessaoExpirou();
      return true;
    }
    return false;
  }

  function guardarToken(t) {
    TOKEN = t || '';
    p4SalvarToken(TOKEN);
  }

  /* ------------------------------ mapa ------------------------------ */

  var mapa = L.map('mapa', { renderer: L.canvas(), preferCanvas: true })
              .setView([-18.4, -44.6], 8);
  var fundos = {
    mapa: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap'
    }),
    satelite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics'
    }),
    relevo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17, attribution: '&copy; OpenTopoMap (CC-BY-SA)'
    })
  };
  var fundoAtual = fundos.mapa.addTo(mapa);

  document.querySelectorAll('input[name="fundo"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var novo = fundos[this.value];
      if (!novo || novo === fundoAtual) return;
      mapa.removeLayer(fundoAtual);
      fundoAtual = novo;
      fundoAtual.addTo(mapa);
      fundoAtual.bringToBack();
    });
  });

  var camadaPontos = L.layerGroup().addTo(mapa);
  var camadaBalcao = L.layerGroup().addTo(mapa);
  var marcadoresBalcao = {};
  var balcaoItens = [];
  var camadaPoligonal = L.layerGroup().addTo(mapa);
  var camadaLimites = null;
  var camadaNomes = L.layerGroup();
  var pontos = [];          // todos os pontos recebidos
  var marcadores = {};      // geocod (maiúsculas) -> marker (dos pontos exibidos)
  var grupSelecionado = null; // null = nada carregado no mapa ainda
  var dadosProntos = false;

  /* ------------------------------ menu ------------------------------ */

  var menu = document.getElementById('menu');
  var btnMenu = document.getElementById('btnMenu');

  function abrirMenu() {
    menu.classList.remove('fechado');
    btnMenu.style.display = 'none';
  }
  function fecharMenu() {
    menu.classList.add('fechado');
    btnMenu.style.display = 'block';
  }
  document.getElementById('btnFecharMenu').addEventListener('click', fecharMenu);
  btnMenu.addEventListener('click', abrirMenu);
  if (window.innerWidth < 700) fecharMenu(); else abrirMenu();

  function montarListaGrupamentos() {
    var div = document.getElementById('listaGrupamentos');
    div.innerHTML = '';
    var cont = {};
    pontos.forEach(function (p) { cont[p.grupamento] = (cont[p.grupamento] || 0) + 1; });

    function item(nome, valor, qtd) {
      var b = document.createElement('button');
      b.className = 'gp-item' + (grupSelecionado === valor ? ' ativo' : '');
      b.innerHTML = '<span>' + esc(nome) + '</span><span class="qtd">' +
                    (dadosProntos ? qtd : '...') + '</span>';
      b.addEventListener('click', function () { selecionarGrupamento(valor, true); });
      div.appendChild(b);
    }
    item('Todos os grupamentos', 'TODOS', pontos.length);
    GRUPAMENTOS.forEach(function (g) { item(g, g, cont[g] || 0); });
  }

  function selecionarGrupamento(valor, ajustarMapa) {
    grupSelecionado = valor;
    montarListaGrupamentos();
    desenhar(ajustarMapa);
    document.getElementById('dica').style.display = 'none';
    if (window.innerWidth < 700) fecharMenu();
  }

  /* ------------------------------ anos ------------------------------ */

  function montarListaAnos() {
    var div = document.getElementById('listaAnos');
    div.innerHTML = '';
    var cont = {};
    pontos.forEach(function (p) {
      var a = p.ano || '';
      cont[a] = (cont[a] || 0) + 1;
    });
    var anos = Object.keys(cont).sort(function (a, b) {
      if (a === '') return 1;
      if (b === '') return -1;
      return b.localeCompare(a);
    });
    if (!anos.length) {
      div.innerHTML = '<span style="font-size:13px;color:#777">Carregando...</span>';
      return;
    }
    anos.forEach(function (a) {
      var lab = document.createElement('label');
      lab.className = 'sit-item';
      var chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'chk-ano';
      chk.value = a;
      chk.checked = true;
      chk.addEventListener('change', function () { if (grupSelecionado) desenhar(false); });
      lab.appendChild(chk);
      lab.appendChild(document.createTextNode(' ' + (a || 'Sem ano') + ' (' + cont[a] + ')'));
      div.appendChild(lab);
    });
  }

  function anosSelecionados() {
    var sel = {};
    document.querySelectorAll('.chk-ano').forEach(function (c) {
      if (c.checked) sel[c.value] = true;
    });
    return sel;
  }

  /* ------------------------------ pontos ------------------------------ */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function situacaoFiltro() {
    var r = document.querySelector('input[name="sit"]:checked');
    return r ? r.value : '';
  }

  function desenhar(ajustarMapa) {
    camadaPontos.clearLayers();
    camadaPoligonal.clearLayers();
    marcadores = {};
    desenharBalcao();
    if (!grupSelecionado) return;

    var sit = situacaoFiltro();
    var anosSel = anosSelecionados();
    var nPend = 0, nAtend = 0;
    var exibidos = [];

    pontos.forEach(function (p) {
      if (grupSelecionado !== 'TODOS' && p.grupamento !== grupSelecionado) return;
      if (!anosSel[p.ano || '']) return;
      if (sit === 'pendentes' && p.atendido) return;
      if (sit === 'atendidos' && !p.atendido) return;
      if (p.atendido) nAtend++; else nPend++;
      exibidos.push(p);

      var m = L.circleMarker([p.lat, p.lng], {
        radius: 6,
        color: '#ffffff',
        weight: 1.5,
        fillColor: p.atendido ? COR_ATENDIDO : COR_PENDENTE,
        fillOpacity: 0.9
      });
      m._ponto = p;
      if (p.geocod) {
        m.bindTooltip(p.geocod, {
          permanent: true, direction: 'top', offset: [0, -6],
          className: 'rotulo-mc'
        });
        marcadores[p.geocod.toUpperCase()] = m;
      }
      m.bindPopup(htmlPopup(p), { maxWidth: 320 });
      m.addTo(camadaPontos);
    });

    document.getElementById('contador').innerHTML =
      'pendentes <span class="pend">' + nPend + '</span> · atendidos ' +
      '<span class="atend">' + nAtend + '</span>';

    if (ajustarMapa && exibidos.length) {
      var bounds = L.latLngBounds(exibidos.map(function (p) { return [p.lat, p.lng]; }));
      mapa.fitBounds(bounds.pad(0.05));
    }
    atualizarRotulos();
  }

  function atualizarRotulos() {
    var el = document.getElementById('mapa');
    if (mapa.getZoom() >= 12) el.classList.remove('sem-rotulos');
    else el.classList.add('sem-rotulos');
  }
  mapa.on('zoomend', function () { atualizarRotulos(); atualizarNomes(); });

  /* Nomes dos municípios: visíveis com zoom >= 8 e a caixa marcada */
  function atualizarNomes() {
    var quer = document.getElementById('chkNomes').checked && mapa.getZoom() >= 8;
    if (quer) {
      if (!mapa.hasLayer(camadaNomes)) camadaNomes.addTo(mapa);
    } else if (mapa.hasLayer(camadaNomes)) {
      mapa.removeLayer(camadaNomes);
    }
  }

  /* ------------------------------ popup ------------------------------ */

  function htmlPopup(p) {
    var linhas = '';
    function linha(rot, val) {
      if (val) linhas += '<tr><td class="rot">' + rot + '</td><td>' + esc(val) + '</td></tr>';
    }
    linha('Município', p.municipio);
    linha('Grupamento', p.grupamento);
    linhas += '<tr><td class="rot">Situação</td><td class="' +
      (p.atendido ? 'situacao-atend' : 'situacao-pend') + '">' +
      (p.atendido ? 'Atendido' : 'Pendente') + '</td></tr>';
    linha('Vencimento', p.vencimento);
    linha('Hectares', p.hectares);
    linha('Data atendimento', p.dataAtendimento);
    linha('REDS', p.reds);
    linha('Auto de infração', p.ai);
    return '<div class="popup-mc"><b class="geocod">' + esc(p.geocod || '(sem GEOCOD)') +
           '</b><table>' + linhas + '</table>' +
           '<div style="margin-top:7px"><a href="https://www.google.com/maps/dir/?api=1&destination=' +
           p.lat + ',' + p.lng + '" target="_blank" rel="noopener"><b>Traçar rota até o ponto</b></a></div>' +
           '<div class="docs" id="docs-' + esc(p.geocod) + '">' +
           '<span class="carregando-docs">Carregando espelho e poligonal...</span></div></div>';
  }

  function poligonosDoKml(kml) {
    var polys = [];
    var blocos = String(kml || '').match(/<Polygon[\s\S]*?<\/Polygon>/g) || [];
    blocos.forEach(function (b) {
      var m = b.match(/<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/);
      if (!m) m = b.match(/<coordinates>([\s\S]*?)<\/coordinates>/);
      if (!m) return;
      var pts = m[1].trim().split(/\s+/).map(function (par) {
        var c = par.split(',');
        var lng = parseFloat(c[0]), lat = parseFloat(c[1]);
        return (isFinite(lat) && isFinite(lng)) ? [lat, lng] : null;
      }).filter(function (x) { return x !== null; });
      if (pts.length > 2) polys.push(pts);
    });
    return polys;
  }

  function carregarDocs(p) {
    var alvo = document.getElementById('docs-' + p.geocod);
    if (!alvo) return;
    var htmlEspelhos = null, htmlPoligonal = null;

    function montar() {
      if (htmlEspelhos === null || htmlPoligonal === null) return;
      var el = document.getElementById('docs-' + p.geocod);
      if (el) el.innerHTML = htmlEspelhos + htmlPoligonal;
    }

    google.script.run
      .withSuccessHandler(function (lista) {
        if (!lista || !lista.length) {
          htmlEspelhos = '<div>Espelho: não localizado.</div>';
        } else {
          var h = '<div><b>Espelhos (PDF):</b><br>';
          lista.slice(0, 6).forEach(function (e, idx) {
            var rotulo = idx === 0 ? 'Mais recente' : e.nome.replace(/\.pdf$/i, '');
            h += '<a href="' + esc(e.url) + '" target="_blank" rel="noopener">' +
                 esc(rotulo) + '</a><br>';
          });
          if (lista.length > 6) h += '<span>+ ' + (lista.length - 6) + ' mais antigos na pasta</span>';
          htmlEspelhos = h + '</div>';
        }
        montar();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        htmlEspelhos = '<div>Espelho: erro ao consultar a pasta.</div>';
        montar();
      })
      .getEspelhos(p.geocod, TOKEN);

    google.script.run
      .withSuccessHandler(function (lista) {
        camadaPoligonal.clearLayers();
        if (!lista || !lista.length) {
          htmlPoligonal = '<div>Poligonal: não localizada.</div>';
        } else {
          var desenhadas = 0;
          lista.forEach(function (item) {
            poligonosDoKml(item.kml).forEach(function (pts) {
              L.polygon(pts, {
                color: '#f9a825', weight: 2, opacity: 1,
                fillColor: '#f9a825', fillOpacity: 0.15
              }).addTo(camadaPoligonal);
              desenhadas++;
            });
          });
          htmlPoligonal = '<div>Poligonal: ' +
            (desenhadas ? 'desenhada no mapa (contorno amarelo). ' : 'não foi possível desenhar. ') +
            '<a href="' + esc(lista[0].url) + '" target="_blank" rel="noopener">Baixar KML</a></div>';
        }
        montar();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        htmlPoligonal = '<div>Poligonal: erro ao consultar a pasta.</div>';
        montar();
      })
      .getPoligonal(p.geocod, TOKEN);
  }

  mapa.on('popupopen', function (e) {
    var m = e.popup._source;
    if (m && m._ponto) carregarDocs(m._ponto);
  });
  mapa.on('popupclose', function () {
    camadaPoligonal.clearLayers();
  });

  /* ------------------------------ busca ------------------------------ */

  function buscar() {
    var termo = document.getElementById('busca').value.trim().toUpperCase();
    var aviso = document.getElementById('aviso');
    aviso.style.display = 'none';
    if (!termo) return;

    if (!grupSelecionado) selecionarGrupamento('TODOS', false);

    var alvo = marcadores[termo] || null;
    if (!alvo) {
      for (var k in marcadores) {
        if (k.indexOf(termo) === 0) { alvo = marcadores[k]; break; }
      }
    }
    if (!alvo) {
      aviso.textContent = 'GEOCOD não encontrado nos municípios do 4 PEL';
      aviso.style.display = 'block';
      setTimeout(function () { aviso.style.display = 'none'; }, 4000);
      return;
    }
    var ll = alvo.getLatLng();
    mapa.flyTo(ll, 14);
    setTimeout(function () { alvo.openPopup(); }, 600);
  }

  document.getElementById('btnBuscar').addEventListener('click', buscar);
  document.getElementById('busca').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') buscar();
  });
  document.querySelectorAll('input[name="sit"]').forEach(function (r) {
    r.addEventListener('change', function () { if (grupSelecionado) desenhar(false); });
  });
  document.getElementById('chkLimites').addEventListener('change', function () {
    if (!camadaLimites) return;
    if (this.checked) camadaLimites.addTo(mapa);
    else mapa.removeLayer(camadaLimites);
  });
  document.getElementById('chkNomes').addEventListener('change', atualizarNomes);
  document.getElementById('chkPontos').addEventListener('change', function () {
    if (this.checked) camadaPontos.addTo(mapa);
    else mapa.removeLayer(camadaPontos);
  });
  document.getElementById('chkBalcao').addEventListener('change', function () {
    if (this.checked) camadaBalcao.addTo(mapa);
    else mapa.removeLayer(camadaBalcao);
  });

  /* --------------------- denúncias de balcão --------------------- */

  function htmlPopupBalcao(b) {
    var h = '<div style="font-size:13px; line-height:1.45">';
    h += '<b>' + esc(b.protocolo) + '</b> — ' + esc(b.assunto) + '<br>';
    h += esc(b.municipio) + ' · GP ' + esc(b.gp) + '<br>';
    if (b.data) h += 'Recebida em ' + esc(b.data) + '<br>';
    if (b.endereco) h += '<b>Local:</b> ' + esc(b.endereco) + '<br>';
    if (b.denunciado) h += '<b>Denunciado:</b> ' + esc(b.denunciado) + '<br>';
    if (b.sintese) h += '<b>Síntese:</b> ' + esc(b.sintese) + '<br>';
    h += '<b>Status:</b> ' + esc(b.status || 'Recebida') + '<br>';
    if (b.pdf) h += '<a href="' + esc(b.pdf) + '" target="_blank" rel="noopener">Abrir PDF da denúncia</a><br>';
    if (b.lat !== null && b.lng !== null) {
      h += '<a href="https://www.google.com/maps/dir/?api=1&destination=' + b.lat + ',' + b.lng +
        '" target="_blank" rel="noopener">Traçar rota até o local</a>';
    }
    h += '</div>';
    return h;
  }

  function carregarBalcao() {
    google.script.run
      .withSuccessHandler(function (lista) {
        balcaoItens = lista || [];
        desenharBalcao();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        document.getElementById('listaBalcao').innerHTML =
          '<span class="nada">Erro ao carregar as denúncias de balcão.</span>';
      })
      .getBalcao(TOKEN);
  }

  function desenharBalcao() {
    camadaBalcao.clearLayers();
    marcadoresBalcao = {};
    var div = document.getElementById('listaBalcao');
    div.innerHTML = '';
    if (!grupSelecionado) {
      div.innerHTML = '<span class="nada">Selecione um grupamento para ver as denúncias de balcão.</span>';
      return;
    }
    var itens = balcaoItens.filter(function (b) {
      return grupSelecionado === 'TODOS' || b.gp === grupSelecionado;
    });
    if (!itens.length) {
      div.innerHTML = '<span class="nada">Nenhuma denúncia de balcão neste grupamento.</span>';
      return;
    }
    itens.forEach(function (b) {
          if (b.lat !== null && b.lng !== null) {
            var m = L.circleMarker([b.lat, b.lng], {
              radius: 7, color: '#ffffff', weight: 1.5,
              fillColor: '#6a1b9a', fillOpacity: 0.9
            });
            m.bindPopup(htmlPopupBalcao(b), { maxWidth: 320 });
            m.addTo(camadaBalcao);
            marcadoresBalcao[b.protocolo] = m;
          }
          var btn = document.createElement('button');
          btn.className = 'balcao-item';
          btn.innerHTML = '<b>' + esc(b.protocolo) + '</b> — ' + esc(b.assunto) +
            '<br>' + esc(b.municipio) + ' · GP ' + esc(b.gp) +
            ' · <span class="st">' + esc(b.status || 'Recebida') + '</span>' +
            (b.lat === null ? '<br><span class="st">sem local marcado no mapa</span>' : '');
          btn.addEventListener('click', function () {
            var mk = marcadoresBalcao[b.protocolo];
            if (mk) {
              mapa.setView(mk.getLatLng(), Math.max(mapa.getZoom(), 14));
              mk.openPopup();
            }
          });
          div.appendChild(btn);
    });
  }

  /* ------------------------- carregamento ------------------------- */

  function iniciar() {
    if (iniciado) return;
    iniciado = true;
    montarListaGrupamentos();
    document.getElementById('carregando').style.display = 'block';
    document.getElementById('carregando').textContent = 'Carregando dados...';

    google.script.run
      .withSuccessHandler(function (lista) {
        pontos = lista || [];
        dadosProntos = true;
        document.getElementById('carregando').style.display = 'none';
        document.getElementById('rodape').textContent =
          pontos.length + ' pontos na base (4 PEL). Os pontos só aparecem no mapa ao selecionar um grupamento.';
        montarListaGrupamentos();
        montarListaAnos();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        document.getElementById('carregando').textContent =
          'Erro ao carregar os dados: ' + erro.message;
        document.getElementById('rodape').textContent = 'Erro ao carregar os dados da planilha.';
      })
      .getPontos(TOKEN);

    google.script.run
      .withSuccessHandler(function (texto) {
        try {
          var gj = JSON.parse(texto);
          camadaLimites = L.geoJSON(gj, {
            style: {
              color: '#0d47a1', weight: 2, opacity: 0.9,
              fillColor: '#0d47a1', fillOpacity: 0.05
            },
            onEachFeature: function (feature, layer) {
              if (feature.properties && feature.properties.nome) {
                layer.bindPopup('<b>' + esc(feature.properties.nome) + '</b>');
              }
            }
          });
          if (document.getElementById('chkLimites').checked) camadaLimites.addTo(mapa);
          camadaLimites.eachLayer(function (l) {
            if (l.feature && l.feature.properties && l.feature.properties.nome) {
              var c = l.getBounds().getCenter();
              L.marker(c, {
                interactive: false,
                icon: L.divIcon({ className: 'rotulo-municipio', html: esc(l.feature.properties.nome) })
              }).addTo(camadaNomes);
            }
          });
          atualizarNomes();
          mapa.fitBounds(camadaLimites.getBounds().pad(0.02));
        } catch (e) { /* limites são opcionais; o mapa segue sem eles */ }
      })
      .withFailureHandler(function (erro) { falhaAcesso(erro); })
      .getLimites(TOKEN);

    carregarBalcao();
  }

  function ligarToggle(btnId, corpoId) {
    var btn = document.getElementById(btnId);
    var corpo = document.getElementById(corpoId);
    if (!btn || !corpo) return;
    btn.addEventListener('click', function () {
      var aberto = corpo.style.display !== 'none';
      corpo.style.display = aberto ? 'none' : 'block';
      var seta = btn.querySelector('.seta');
      if (seta) seta.textContent = aberto ? '▸' : '▾';
    });
  }
  ligarToggle('btnDemandas', 'corpoDemandas');
  ligarToggle('btnFiltros', 'corpoFiltros');

  /* --------------------- MP/PJ (ofícios) --------------------- */
  var oficioMapaEditando = null;
  function dataISO_(br) {
    var p = String(br || '').split('/');
    return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : '';
  }
  function dataBR_(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
  }
  function gpOficiosMapa() {
    return (grupSelecionado && grupSelecionado !== 'TODOS') ? grupSelecionado : '';
  }
  document.getElementById('linkMpPj').addEventListener('click', function (e) {
    e.preventDefault();
    document.getElementById('mpGpNome').textContent = gpOficiosMapa() || 'Todos';
    document.getElementById('painelMpPj').style.display = 'block';
    carregarOficiosMapa();
  });
  document.getElementById('btnFecharMpPj').addEventListener('click', function () {
    document.getElementById('painelMpPj').style.display = 'none';
  });
  function carregarOficiosMapa() {
    var div = document.getElementById('listaOficiosMapa');
    div.innerHTML = '<span style="color:#777; font-size:13px;">Carregando...</span>';
    google.script.run
      .withSuccessHandler(function (lista) {
        var status = document.getElementById('mpFiltroStatus').value;
        div.innerHTML = '';
        var itens = (lista || []).filter(function (o) { return !status || o.status === status; });
        if (!itens.length) {
          div.innerHTML = '<span style="color:#777; font-size:13px;">Nenhum ofício neste grupamento/status.</span>';
          return;
        }
        itens.forEach(function (o) {
          var b = document.createElement('div');
          b.className = 'oficio-item';
          b.innerHTML = '<b>' + esc(o.orgao) + ' ' + esc(o.numero) + '</b> · ' + esc(o.status) +
            '<br><span class="sub2">Entrada: ' + esc(o.dataEntrada) +
            (o.prazo ? ' · Prazo: ' + esc(o.prazo) : '') + ' · ' + esc(o.sintese) + '</span>' +
            (o.anexo ? '<br><a href="' + esc(o.anexo) + '" target="_blank" rel="noopener">📁 Abrir pasta do ofício</a>' : '');
          b.addEventListener('click', function () { abrirOficioMapa(o); });
          b.querySelectorAll('a').forEach(function (a) {
            a.addEventListener('click', function (e) { e.stopPropagation(); });
          });
          div.appendChild(b);
        });
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        div.innerHTML = '<span style="color:#b71c1c; font-size:13px;">Erro ao carregar: ' + esc(erro.message) + '</span>';
      })
      .getOficiosMapa(TOKEN, gpOficiosMapa());
  }
  document.getElementById('mpFiltroStatus').addEventListener('change', carregarOficiosMapa);
  function abrirOficioMapa(o) {
    oficioMapaEditando = o || null;
    document.getElementById('editorOficioMapaTitulo').textContent =
      o ? 'Ofício ' + o.orgao + ' ' + o.numero : 'Novo ofício';
    var v = function (id, val) { document.getElementById(id).value = val || ''; };
    v('mpOrgao', o && o.orgao); v('mpNumero', o && o.numero);
    document.getElementById('mpGpOficio').value = o ? o.gp : (gpOficiosMapa() || 'Curvelo');
    document.getElementById('mpEntrada').value = o ? dataISO_(o.dataEntrada) : '';
    v('mpPrazo', o && o.prazo); v('mpSintese', o && o.sintese);
    document.getElementById('mpStatus').value = o ? o.status : 'A atender';
    document.getElementById('mpDataAtendimento').value = o ? dataISO_(o.dataAtendimento) : '';
    v('mpReds', o && o.reds); v('mpResponsavel', o && o.responsavel);
    v('mpResposta', o && o.textoResposta);
    document.getElementById('mpDataResposta').value = o ? dataISO_(o.dataResposta) : '';
    var box = document.getElementById('mpAnexoBox');
    if (o && o.anexo) {
      box.innerHTML = 'Anexos: <a href="' + esc(o.anexo) + '" target="_blank" rel="noopener">📁 Abrir a pasta do ofício</a>';
      box.style.display = 'block';
    } else {
      box.innerHTML = '';
      box.style.display = 'none';
    }
    document.getElementById('msgMpOficio').textContent = '';
    document.getElementById('erroMpOficio').textContent = '';
    document.getElementById('editorOficioMapa').style.display = 'block';
  }
  document.getElementById('btnNovoOficioMapa').addEventListener('click', function () { abrirOficioMapa(null); });
  document.getElementById('btnMpFecharEditor').addEventListener('click', function () {
    document.getElementById('editorOficioMapa').style.display = 'none';
  });
  function oficioMapaDoForm() {
    return {
      linha: oficioMapaEditando ? oficioMapaEditando.linha : null,
      id: oficioMapaEditando ? oficioMapaEditando.id : '',
      orgao: document.getElementById('mpOrgao').value,
      numero: document.getElementById('mpNumero').value.trim(),
      gp: document.getElementById('mpGpOficio').value,
      dataEntrada: dataBR_(document.getElementById('mpEntrada').value),
      sintese: document.getElementById('mpSintese').value.trim(),
      prazo: document.getElementById('mpPrazo').value.trim(),
      status: document.getElementById('mpStatus').value,
      dataAtendimento: dataBR_(document.getElementById('mpDataAtendimento').value),
      reds: document.getElementById('mpReds').value.trim(),
      responsavel: document.getElementById('mpResponsavel').value.trim(),
      textoResposta: document.getElementById('mpResposta').value,
      dataResposta: dataBR_(document.getElementById('mpDataResposta').value),
      anexo: oficioMapaEditando ? (oficioMapaEditando.anexo || '') : ''
    };
  }
  document.getElementById('btnMpGerarResposta').addEventListener('click', function () {
    google.script.run
      .withSuccessHandler(function (r) {
        document.getElementById('mpResposta').value = r.texto;
      })
      .withFailureHandler(function (erro) { falhaAcesso(erro); })
      .gerarRespostaOficioMapa(TOKEN, oficioMapaDoForm());
  });
  document.getElementById('btnImportarOficios').addEventListener('click', function () {
    var msg = document.getElementById('msgImportar');
    msg.textContent = 'Importando do e-mail... (pode levar alguns segundos)';
    google.script.run
      .withSuccessHandler(function (r) {
        msg.textContent = r.importados
          ? r.importados + ' ofício(s) importado(s) do e-mail.'
          : 'Nenhum ofício novo no e-mail.';
        carregarOficiosMapa();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        msg.textContent = 'Erro na importação: ' + erro.message;
      })
      .importarOficiosAgora(TOKEN);
  });
  document.getElementById('btnMpSalvar').addEventListener('click', function () {
    var o = oficioMapaDoForm();
    if (!o.numero) {
      document.getElementById('erroMpOficio').textContent = 'Informe o número do ofício.';
      return;
    }
    google.script.run
      .withSuccessHandler(function () {
        document.getElementById('msgMpOficio').textContent = 'Ofício salvo.';
        document.getElementById('editorOficioMapa').style.display = 'none';
        carregarOficiosMapa();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        document.getElementById('erroMpOficio').textContent = erro.message;
      })
      .salvarOficioMapa(TOKEN, o);
  });

  var mapaIniciado = false;
  function iniciarMapa() {
    TOKEN = P4_TOKEN;
    montarListaGrupamentos();
    montarListaAnos();
    iniciar();
    mapaIniciado = true;
  }
