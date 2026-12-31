
  var COR_PENDENTE = '#d32f2f';
  var COR_ATENDIDO = '#2E7A4F';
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

  var mapa = L.map('mapa', { renderer: L.canvas(), preferCanvas: true, zoomControl: false })
              .setView([-18.4, -44.6], 8);
  L.control.zoom({ position: 'bottomright' }).addTo(mapa);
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

  document.getElementById('selFundo').addEventListener('change', function () {
    var novo = fundos[this.value];
    if (!novo || novo === fundoAtual) return;
    mapa.removeLayer(fundoAtual);
    fundoAtual = novo;
    fundoAtual.addTo(mapa);
    fundoAtual.bringToBack();
  });

  var camadaPontos = L.layerGroup().addTo(mapa);
  var camadaBalcao = L.layerGroup().addTo(mapa);
  var camadaMpPj = L.layerGroup().addTo(mapa);
  var camadaDenDdu = L.layerGroup().addTo(mapa);
  var marcadoresBalcao = {};
  var balcaoItens = [];
  var oficiosItens = [];
  var denDduItens = [];
  var marcadoresDenDdu = {};
  var oficioPorLinha = {};
  var SEDES = {
    'Curvelo': [-18.75240, -44.43387],
    'Buenópolis': [-17.87009, -44.17262],
    'Três Marias': [-18.23059, -45.24046],
    'São Romão': [-16.36850, -45.07058],
    'Pirapora': [-17.34219, -44.94501]
  };
  var cartaoDoMapa = {};
  var emAtendimento = {};
  var emHistorico = {};
  function emAnd_(chave) { return emAtendimento[chave] || null; }
  function balcaoSemLocal_(b) {
    return (b.lat === null || b.lat === undefined || b.lng === null || b.lng === undefined) || b.localOrigem === 'SEDE';
  }
  function oficioSemLocal_(o) {
    return o.lat === null || o.lat === undefined || o.lng === null || o.lng === undefined;
  }
  function denDduSemLocal_(d) {
    return d.lat === null || d.lat === undefined || d.lng === null || d.lng === undefined;
  }
  var semLocalSeq = 0;
  function marcadorArrastavel_(item, latBase, lngBase, fonte, chave, htmlPopupStr) {
    var i = semLocalSeq++;
    var lat = latBase + (i % 5) * 0.0035, lng = lngBase + Math.floor(i / 5) * 0.0035;
    var icone = L.divIcon({
      className: '',
      html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:#616161;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.5);color:#fff;font:bold 14px sans-serif;display:flex;align-items:center;justify-content:center;transform:rotate(-45deg)"><span style="transform:rotate(45deg)">?</span></div>',
      iconSize: [26, 26], iconAnchor: [13, 24]
    });
    var m = L.marker([lat, lng], { icon: icone, draggable: true });
    m.bindPopup(htmlPopupStr + '<div style="margin-top:5px"><b>Local não identificado.</b> Arraste o pino até o local correto — a posição é salva ao soltar.</div>', { maxWidth: 320 });
    m.on('dragend', function () {
      var ll = m.getLatLng();
      google.script.run
        .withSuccessHandler(function () {
          item.lat = ll.lat; item.lng = ll.lng;
          if (fonte === 'BALCAO') item.localOrigem = 'MANUAL';
          var av = document.getElementById('aviso');
          av.textContent = 'Posição salva: ' + chave;
          av.style.display = 'block';
          setTimeout(function () { av.style.display = 'none'; }, 3500);
          desenhar(false);
        })
        .withFailureHandler(function (erro) {
          if (falhaAcesso(erro)) return;
          var av = document.getElementById('aviso');
          av.textContent = 'Erro ao salvar a posição: ' + erro.message;
          av.style.display = 'block';
          setTimeout(function () { av.style.display = 'none'; }, 5000);
          desenhar(false);
        })
        .salvarLocalizacao(TOKEN, fonte, chave, ll.lat, ll.lng);
    });
    return m;
  }
  function marcadorFinalizadoSemLocal_(latBase, lngBase, htmlPopupStr) {
    var i = semLocalSeq++;
    var lat = latBase + (i % 5) * 0.0035, lng = lngBase + Math.floor(i / 5) * 0.0035;
    var m = L.circleMarker([lat, lng], {
      radius: 8, color: '#ffffff', weight: 1.5, fillColor: '#2E7A4F', fillOpacity: 0.9
    });
    m.bindPopup(htmlPopupStr + '<div style="margin-top:5px"><b>Finalizada e sem localização definida.</b></div>', { maxWidth: 320 });
    return m;
  }
  /* Finalizada sem local fica visível por 7 dias (regra de Titu,
     22/12/2026); depois some da visão sem local. Sem data legível,
     mostra — nada some em silêncio. */
  function finalizadaRecente_(str) {
    if (!str) return true;
    var t = String(str).trim();
    var m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    var dt = null;
    if (m) dt = new Date(+m[1], +m[2] - 1, +m[3]);
    else {
      m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (m) dt = new Date(+m[3], +m[2] - 1, +m[1]);
    }
    if (!dt || isNaN(dt.getTime())) return true;
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var dias = Math.round((hoje - dt) / 86400000);
    return dias >= 0 && dias <= 7;
  }
  /* Filtro do cartão programa (pedido de Titu, 22/12/2026; fluxo
     Militar → Data igual ao do app de campo em 23/12/2026): guarda
     data+comandante em window.P4_FILTRO_CARTAO; data '' = qualquer
     data e comandante '' = qualquer militar — o filtro está ativo
     quando o objeto existe e pelo menos um dos dois está preenchido.
     O mapa passa a mostrar só as demandas que casam — vindas dos
     cartões salvos (EM_ATENDIMENTO, sem corte de data: o filtro não
     expira) ou da lista em montagem no painel
     (window.P4_CARTAO_EM_CURSO). Ligado pelo menu do mapa (select
     Militar + painel de data) ou pelo painel do cartão (Gestão),
     sincronizados. Desde a v47 o militar do filtro pode ser
     qualquer membro da equipe do cartão, não só o comandante.
     Desde a v48 o select lista TODOS os militares do EFETIVO dos
     GPs (getEfetivo), com valor = matrícula; o filtro guarda
     também matricula e nome, sem remover o campo comandante (o
     painel de Gestão só manda {data, comandante} — nesse caso a
     matrícula é resolvida pelo efetivo via nome normalizado).
     Sem o efetivo (falha ou vazio na carga), o select cai pro
     modo da v47: união de comandantes e membros dos cartões,
     valor = nome — o filtro não quebra.
     Desde a v49 um select de GP (#selCartaoGp) acima do de
     militar amarra a LISTA ao GP, igual ao app: GP escolhido =
     só os militares dele; "Todos os GPs" = a lista completa.
     Sem o efetivo, a linha do GP fica escondida (modo v47). */
  /* Normalização de nome pro casamento deste filtro: maiúsculas,
     sem acentos e sem os tokens de graduação/patente (o nome do
     efetivo é limpo; o do cartão/escala vem como "2º Sgt PM NOME"
     ou "2 SGT NOME"). Usada em TODOS os casamentos por nome daqui. */
  function normNomeMilitar_(s) {
    var t = String(s || '').toUpperCase();
    try { t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
    var DROP = { TEN: 1, CEL: 1, MAJ: 1, CAP: 1, SGT: 1, CB: 1, SD: 1, PM: 1, QPR: 1, QPM: 1 };
    var toks = t.split(/[^A-Z0-9]+/);
    var bons = [];
    for (var i = 0; i < toks.length; i++) {
      var tk = toks[i];
      if (!tk || DROP[tk]) continue;
      if (/^\d{1,2}$/.test(tk)) continue;
      bons.push(tk);
    }
    return bons.join(' ');
  }
  /* Efetivo carregado pro filtro (getEfetivo com gp '': o admin
     recebe todos os GPs; o não-admin é travado no próprio GP pelo
     servidor) e as opções atuais do select, na ordem dos <option>. */
  var p4EfetivoFiltro = [];
  var p4OpcoesMilitarFiltro = [];
  function carregarEfetivoFiltro_() {
    p4Chamar('getEfetivo', [TOKEN, ''], function (lista) {
      p4EfetivoFiltro = (lista || []).filter(function (m) {
        return m && m.ativo !== false && String(m.nome || '').trim();
      }).map(function (m) {
        return { matricula: String(m.matricula || ''), nome: String(m.nome || '').trim(),
          pg: String(m.pg || ''), gp: String(m.gp || '') };
      });
      montarFiltroCartao_();
    }, function () { /* sem efetivo: o select fica no modo cartões (v47) */ });
  }
  /* v49: o select de GP (#selCartaoGp) governa a LISTA do select
     de militar, igual ao app: com um GP escolhido, a lista é só
     dos militares daquele GP; com "Todos os GPs", é a completa.
     O GP não entra no casamento do filtro — cada militar é de um
     GP só e os cartões dele são desse GP. Sem o efetivo (modo de
     cartões da v47), a linha do select de GP fica escondida. */
  function gpsDoEfetivoFiltro_() {
    var vistos = {};
    p4EfetivoFiltro.forEach(function (m) {
      var g = String(m.gp || '');
      if (g) vistos[g] = true;
    });
    return Object.keys(vistos).sort();
  }
  function gpCartaoSelecionado_() {
    var el = document.getElementById('selCartaoGp');
    return el ? String(el.value || '') : '';
  }
  /* (Re)monta o select de GP: "Todos os GPs" + os GPs do efetivo
     (A–Z), preservando a escolha se ela ainda existe. A linha só
     aparece com o efetivo carregado; no modo de cartões (v47) ela
     fica escondida e o comportamento é o de antes. */
  function montarSelectGpCartao_() {
    var cont = document.getElementById('linhaCartaoGp');
    var sel = document.getElementById('selCartaoGp');
    if (!sel) return;
    if (!p4EfetivoFiltro.length) {
      if (cont) cont.style.display = 'none';
      return;
    }
    if (cont) cont.style.display = '';
    var atual = sel.value || '';
    var gps = gpsDoEfetivoFiltro_();
    sel.innerHTML = '';
    var op0 = document.createElement('option');
    op0.value = '';
    op0.textContent = 'Todos os GPs';
    sel.appendChild(op0);
    gps.forEach(function (g) {
      var op = document.createElement('option');
      op.value = g;
      op.textContent = g;
      sel.appendChild(op);
    });
    sel.value = (atual && gps.indexOf(atual) >= 0) ? atual : '';
  }
  /* GP do militar do filtro, pelo efetivo: primeiro pela
     matrícula; sem ela (ou sem casamento), pelo nome normalizado.
     '' = militar fora do efetivo (ou sem GP cadastrado). */
  function gpDoMilitarFiltro_(sel) {
    if (!sel) return '';
    var i, m;
    if (sel.matricula) {
      for (i = 0; i < p4EfetivoFiltro.length; i++) {
        m = p4EfetivoFiltro[i];
        if (String(m.matricula || '') === String(sel.matricula)) return String(m.gp || '');
      }
    }
    var alvo = normNomeMilitar_(sel.nome || '');
    if (alvo) {
      for (i = 0; i < p4EfetivoFiltro.length; i++) {
        m = p4EfetivoFiltro[i];
        if (normNomeMilitar_(m.nome) === alvo) return String(m.gp || '');
      }
    }
    return '';
  }
  /* Militar selecionado no filtro, como {matricula, nome}: vem dos
     campos matricula/nome do P4_FILTRO_CARTAO; quando o filtro veio
     do painel de Gestão (só {data, comandante}), a matrícula é
     resolvida pelo efetivo via nome normalizado — sem casamento no
     efetivo, segue só com o nome (casamento por nome, como na v47). */
  function selMilitarFiltro_() {
    var f = window.P4_FILTRO_CARTAO;
    if (!f) return null;
    var mat = String(f.matricula || '').trim();
    var nome = String(f.nome || f.comandante || '').trim();
    var i, m;
    if (mat) {
      for (i = 0; i < p4EfetivoFiltro.length; i++) {
        m = p4EfetivoFiltro[i];
        if (String(m.matricula || '') === mat) { nome = m.nome || nome; break; }
      }
      return { matricula: mat, nome: nome };
    }
    if (!nome) return null;
    var alvo = normNomeMilitar_(nome);
    if (alvo) {
      for (i = 0; i < p4EfetivoFiltro.length; i++) {
        m = p4EfetivoFiltro[i];
        if (normNomeMilitar_(m.nome) === alvo) {
          return { matricula: String(m.matricula || ''), nome: m.nome };
        }
      }
    }
    return { matricula: '', nome: nome };
  }
  /* Rótulo do militar selecionado pra barra laranja: o do efetivo
     (pg + nome, sem o sufixo de GP); fora do efetivo, o nome cru. */
  function rotuloMilitarFiltro_(sel) {
    if (!sel) return '';
    var i, m;
    if (sel.matricula) {
      for (i = 0; i < p4EfetivoFiltro.length; i++) {
        m = p4EfetivoFiltro[i];
        if (String(m.matricula || '') === String(sel.matricula)) {
          return (String(m.pg || '') + ' ' + m.nome).trim();
        }
      }
    }
    var alvo = normNomeMilitar_(sel.nome || '');
    if (alvo) {
      for (i = 0; i < p4EfetivoFiltro.length; i++) {
        m = p4EfetivoFiltro[i];
        if (normNomeMilitar_(m.nome) === alvo) {
          return (String(m.pg || '') + ' ' + m.nome).trim();
        }
      }
    }
    return String(sel.nome || '');
  }
  /* O militar casa com a entrada do cartão se: (a) algum membro
     tem a matrícula dele (as duas não-vazias); ou (b) o nome
     normalizado dele casa com o comandante (equipe sem o prefixo
     "Comandante:") ou com o nome de algum membro. Os membros são
     objetos {nome, matricula} desde a API v68 (na carga, string do
     formato antigo já vira objeto com matricula ''). */
  function militarCasaCartao_(r, sel) {
    if (!sel) return false;
    var mb = r.membros || [];
    var i, m;
    var mat = String(sel.matricula || '').trim();
    if (mat) {
      for (i = 0; i < mb.length; i++) {
        m = mb[i];
        if (m && String(m.matricula || '').trim() === mat) return true;
      }
    }
    var alvo = normNomeMilitar_(sel.nome || '');
    if (!alvo) return false;
    var eq = String(r.equipe || '').replace(/^Comandante:\s*/i, '');
    if (normNomeMilitar_(eq) === alvo) return true;
    for (i = 0; i < mb.length; i++) {
      m = mb[i];
      var nm = (m && typeof m === 'object') ? m.nome : m;
      if (normNomeMilitar_(nm) === alvo) return true;
    }
    return false;
  }
  function passaFiltroCartao_(chave) {
    var f = window.P4_FILTRO_CARTAO;
    if (!f) return true;
    var sel = selMilitarFiltro_();
    var dataAlvo = f.data || '';
    if (!sel && !dataAlvo) return true;
    var hist = emHistorico[chave] || [];
    for (var i = 0; i < hist.length; i++) {
      if ((!dataAlvo || hist[i].data === dataAlvo) &&
          (!sel || militarCasaCartao_(hist[i], sel))) return true;
    }
    var curso = window.P4_CARTAO_EM_CURSO || [];
    for (var j = 0; j < curso.length; j++) {
      var it = curso[j];
      if ((it.fonte + ':' + it.codigo) !== chave) continue;
      /* Cartão em montagem não tem membros: casa só pelo nome
         normalizado do comandante do item. */
      if ((!dataAlvo || it.data === dataAlvo) &&
          (!sel || normNomeMilitar_(it.comandante) === normNomeMilitar_(sel.nome))) return true;
    }
    return false;
  }
  function atualizarBarraFiltroCartao_() {
    var bar = document.getElementById('filtroCartaoBar');
    if (!bar) return;
    var f = window.P4_FILTRO_CARTAO;
    if (!f || (!f.data && !f.comandante && !f.matricula)) { bar.style.display = 'none'; bar.innerHTML = ''; return; }
    bar.style.display = 'block';
    var nomeMil = rotuloMilitarFiltro_(selMilitarFiltro_());
    var texto;
    if (f.data && nomeMil) {
      texto = esc(dataBR_(f.data)) + ' · ' + esc(nomeMil) +
        ' — o mapa mostra só as demandas dele.';
    } else if (nomeMil) {
      texto = esc(nomeMil) + ' (todas as datas)' +
        ' — o mapa mostra só as demandas dele.';
    } else {
      texto = esc(dataBR_(f.data)) + ' (todos os militares)' +
        ' — o mapa mostra só as demandas dessa data.';
    }
    bar.innerHTML = '<b>Filtro do cartão programa ativo:</b> ' + texto +
      ' <button class="acao" onclick="p4DesligarFiltroCartao()">Desligar filtro</button>';
  }
  window.p4DesligarFiltroCartao = function () {
    window.P4_FILTRO_CARTAO = null;
    var sg = document.getElementById('selCartaoGp');
    if (sg) sg.value = '';
    /* Com o GP de volta a "Todos os GPs", a lista de militares é
       remontada completa e sem seleção — senão ficaria a lista
       estreita do GP que estava escolhido. */
    montarSelectMilitarCartao_(null);
    var inpD = document.getElementById('inpCartaoData');
    if (inpD) inpD.value = '';
    atualizarAvisoCartaoData_();
    if (window.P4_sincronizarBotaoFiltroCartao) window.P4_sincronizarBotaoFiltroCartao();
    desenhar(false);
  };
  /* Seletores do filtro de cartão no menu do mapa (pedido de Titu,
     22/12/2026; fluxo GP → Militar → Data igual ao app em
     23/12/2026): select de GP (desde a v49: amarra a lista de
     militares ao GP, igual ao app) + select do militar (desde a
     v48, TODOS os militares do efetivo dos GPs — não só quem já
     participou de cartão) + painel de data (input date — a lista
     de datas cresceria o ano todo, decisão de 23/12/2026). Os
     cartões vêm dos salvos (EM_ATENDIMENTO, sem corte de data) e
     o filtro é o mesmo do painel de Gestão — os dois lugares
     ficam sincronizados. */
  function nomeCartaoFiltro_(comandante) {
    var t = String(comandante || '').split(/\s+/).filter(Boolean);
    var iPm = t.indexOf('PM');
    var pg = iPm >= 0 ? t.slice(0, iPm) : [];
    var nome = iPm >= 0 ? t.slice(iPm + 1) : t;
    var abrev = pg.filter(function (x) { return x !== 'PM' && !/º/.test(x); })
      .map(function (x) { return x.toUpperCase(); }).join(' ');
    return 'CMD ' + (abrev ? abrev + ' ' : '') + nome.join(' ').toUpperCase();
  }
  function rotuloCartaoFiltro_(data, comandante) {
    var p = String(data || '').split('-');
    var dm = p.length === 3 ? p[2] + '-' + p[1] : String(data || '');
    return nomeCartaoFiltro_(comandante) + ' ' + dm;
  }
  /* Opções do select de militar. Com o efetivo carregado (v48):
     TODOS os militares dos GPs visíveis, em ordem alfabética pelo
     nome; o valor da opção é a MATRÍCULA e o rótulo é "pg nome"
     como cadastrado no efetivo (sem prefixo "CMD", sem inventar
     nada). Nome que existe em mais de um GP ganha o sufixo
     " • GP" no rótulo, pra desambiguar as opções.
     Sem o efetivo (falha ou vazio na carga), volta o modo da v47:
     união de comandantes e membros dos cartões, valor = nome;
     rótulo do comandante no padrão "CMD SGT NOME"
     (nomeCartaoFiltro_) e o dos demais militares como veio, em
     maiúsculas. A seleção é preservada por matrícula; sem
     matrícula (filtro vindo do painel, só com o nome), pelo nome
     normalizado.
     Desde a v49, com um GP escolhido no #selCartaoGp, as opções
     são só os militares daquele GP e o sufixo " • GP" some (sem
     ambiguidade dentro de um GP só); com "Todos os GPs", vale o
     comportamento da v48. */
  function montarSelectMilitarCartao_(selDes) {
    var sel = document.getElementById('selCartaoMilitar');
    if (!sel) return;
    var opcoes = [];
    if (p4EfetivoFiltro.length) {
      var gpsPorNome = {};
      p4EfetivoFiltro.forEach(function (m) {
        var k = normNomeMilitar_(m.nome);
        if (!gpsPorNome[k]) gpsPorNome[k] = {};
        gpsPorNome[k][String(m.gp || '')] = true;
      });
      /* v49: com um GP escolhido no #selCartaoGp, a base é só o
         efetivo daquele GP; com "Todos os GPs", a base é o
         efetivo inteiro e o homônimo ganha o sufixo " • GP"
         (com o GP escolhido, o sufixo é desnecessário). */
      var gpSel = gpCartaoSelecionado_();
      var baseEf = gpSel ? p4EfetivoFiltro.filter(function (m) {
        return String(m.gp || '') === gpSel;
      }) : p4EfetivoFiltro;
      baseEf.forEach(function (m) {
        var rotulo = (String(m.pg || '') + ' ' + m.nome).trim();
        if (!gpSel && Object.keys(gpsPorNome[normNomeMilitar_(m.nome)] || {}).length > 1) {
          rotulo += ' • ' + String(m.gp || '');
        }
        var mat = String(m.matricula || '');
        opcoes.push({ valor: mat || ('#' + normNomeMilitar_(m.nome)), matricula: mat,
          nome: m.nome, rotulo: rotulo });
      });
    } else {
      var cmds = {};
      Object.keys(emHistorico).forEach(function (ch) {
        (emHistorico[ch] || []).forEach(function (r) {
          var cmd = String(r.equipe || '').replace(/^Comandante:\s*/i, '').trim();
          if (cmd) cmds[normNomeMilitar_(cmd)] = cmd;
        });
      });
      var vistos = {};
      Object.keys(emHistorico).forEach(function (ch) {
        (emHistorico[ch] || []).forEach(function (r) {
          var cmd = String(r.equipe || '').replace(/^Comandante:\s*/i, '').trim();
          if (cmd) {
            var kc = normNomeMilitar_(cmd);
            if (!vistos[kc]) vistos[kc] = { valor: cmd, matricula: '', nome: cmd, rotulo: nomeCartaoFiltro_(cmd) };
          }
          (r.membros || []).forEach(function (m) {
            var nome = String((m && typeof m === 'object') ? (m.nome || '') : (m || '')).trim();
            if (!nome) return;
            var km = normNomeMilitar_(nome);
            if (!km || vistos[km]) return;
            if (cmds[km]) vistos[km] = { valor: cmds[km], matricula: '', nome: cmds[km], rotulo: nomeCartaoFiltro_(cmds[km]) };
            else vistos[km] = { valor: nome, matricula: '', nome: nome, rotulo: nome.toUpperCase() };
          });
        });
      });
      opcoes = Object.keys(vistos).map(function (k) { return vistos[k]; });
    }
    opcoes.sort(function (a, b) {
      var x = String(a.nome || '').toUpperCase(), y = String(b.nome || '').toUpperCase();
      return x < y ? -1 : (x > y ? 1 : 0);
    });
    p4OpcoesMilitarFiltro = opcoes;
    sel.innerHTML = '';
    var op0 = document.createElement('option');
    op0.value = '';
    op0.textContent = 'Todos os militares';
    sel.appendChild(op0);
    opcoes.forEach(function (it) {
      var op = document.createElement('option');
      op.value = it.valor;
      op.textContent = it.rotulo;
      sel.appendChild(op);
    });
    /* Preserva a seleção: por matrícula quando ela existe; o
       nome normalizado só é usado quando NÃO há matrícula —
       com matrícula, cair no nome poderia parar num homônimo de
       outro GP (v49). */
    var valorSel = '';
    if (selDes) {
      if (selDes.matricula) {
        for (var i = 0; i < opcoes.length; i++) {
          if (opcoes[i].matricula && opcoes[i].matricula === String(selDes.matricula)) { valorSel = opcoes[i].valor; break; }
        }
      }
      if (!valorSel && !selDes.matricula && selDes.nome) {
        var alvo = normNomeMilitar_(selDes.nome);
        if (alvo) {
          for (var j = 0; j < opcoes.length; j++) {
            if (normNomeMilitar_(opcoes[j].nome) === alvo) { valorSel = opcoes[j].valor; break; }
          }
        }
      }
    }
    sel.value = valorSel;
  }
  /* Militar escolhido no select do menu, como {matricula, nome}
     (null = "Todos os militares"). No modo efetivo o valor da
     opção é a matrícula; no modo cartões (v47), é o nome. */
  function selMilitarDoSelect_() {
    var sm = document.getElementById('selCartaoMilitar');
    if (!sm || !sm.value) return null;
    for (var i = 0; i < p4OpcoesMilitarFiltro.length; i++) {
      if (p4OpcoesMilitarFiltro[i].valor === sm.value) {
        var op = p4OpcoesMilitarFiltro[i];
        return { matricula: op.matricula || '', nome: op.nome || '' };
      }
    }
    return { matricula: '', nome: sm.value };
  }
  /* Aviso "sem cartão": com data escolhida no painel, confere se
     existe cartão (salvo no EM_ATENDIMENTO ou em montagem no
     painel) naquela data — e daquele militar, se um estiver
     escolhido. Sem cartão, mostra o aviso explicando o mapa vazio;
     o filtro aplica mesmo assim (a escolha é explícita). */
  function atualizarAvisoCartaoData_() {
    var div = document.getElementById('cartaoDataAviso');
    if (!div) return;
    var inp = document.getElementById('inpCartaoData');
    var sel = selMilitarDoSelect_();
    var dat = inp ? (inp.value || '') : '';
    var mostrar = '';
    if (dat) {
      var achou = false;
      Object.keys(emHistorico).forEach(function (ch) {
        if (achou) return;
        (emHistorico[ch] || []).forEach(function (r) {
          if (achou || r.data !== dat) return;
          if (!sel || militarCasaCartao_(r, sel)) achou = true;
        });
      });
      if (!achou) {
        (window.P4_CARTAO_EM_CURSO || []).forEach(function (it) {
          if (achou || it.data !== dat) return;
          if (!sel || normNomeMilitar_(it.comandante) === normNomeMilitar_(sel.nome)) achou = true;
        });
      }
      if (!achou) mostrar = sel ? 'Sem cartão dele nessa data.' : 'Sem cartão nessa data.';
    }
    div.textContent = mostrar;
    div.style.display = mostrar ? 'block' : 'none';
  }
  /* Remonta o menu do filtro refletindo o window.P4_FILTRO_CARTAO
     atual: o select de GP é remontado (preservando a escolha), o
     select do militar preserva a seleção (por matrícula; filtro
     vindo do painel, só com o nome, resolve pelo efetivo) e o
     painel de data recebe a data do filtro ('' = sem data).
     Sincronização com o painel (v49): se o militar do filtro é de
     um GP e o select de GP está em "Todos os GPs", o select de GP
     vai pro GP dele (a lista passa a mostrar o GP dele, com ele
     selecionado); se o select de GP já está em OUTRO GP, o GP
     escolhido manda e vale a regra da troca de GP — aí, e só aí,
     o filtro é reescrito pelos controles (aplicarFiltroCartaoMenu_:
     militar limpo, data mantida). Fora esse caso, o filtro em si
     não é tocado aqui — quem muda o filtro é o change dos
     controles, o painel de Gestão ou o p4DesligarFiltroCartao. */
  function montarFiltroCartao_() {
    montarSelectGpCartao_();
    var f = window.P4_FILTRO_CARTAO;
    var selDes = f ? selMilitarFiltro_() : null;
    if (selDes && p4EfetivoFiltro.length) {
      var elGp = document.getElementById('selCartaoGp');
      var gpMil = gpDoMilitarFiltro_(selDes);
      if (elGp && gpMil && !elGp.value) elGp.value = gpMil;
    }
    montarSelectMilitarCartao_(selDes);
    var inp = document.getElementById('inpCartaoData');
    if (inp) inp.value = f ? (f.data || '') : '';
    if (selDes && p4EfetivoFiltro.length) {
      var elGp2 = document.getElementById('selCartaoGp');
      var gpMil2 = gpDoMilitarFiltro_(selDes);
      if (elGp2 && gpMil2 && elGp2.value && elGp2.value !== gpMil2) {
        aplicarFiltroCartaoMenu_();
      }
    }
    atualizarAvisoCartaoData_();
  }
  window.P4_sincronizarFiltroCartaoMenu = function () { montarFiltroCartao_(); };
  function historicoHtml_(chave) {
    var hs = emHistorico[chave] || [];
    if (!hs.length) return '';
    if (hs.length === 1 && emAnd_(chave)) return '';
    var partes = hs.map(function (r) {
      var eq = String(r.equipe || '').replace(/^Comandante:\s*/, '');
      return dataBR_(r.data) + (eq ? ' (' + esc(eq) + ')' : '');
    });
    return '<b>Histórico no cartão:</b> ' + partes.join(' · ') + '<br>';
  }
  function dataBR_(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
  }
  window.p4RecarregarEmAtendimento = function () { carregarEmAtendimento(); };
  function carregarEmAtendimento() {
    google.script.run
      .withSuccessHandler(function (lista) {
        emAtendimento = {};
        emHistorico = {};
        (lista || []).forEach(function (r) {
          if (r.fonte && r.codigo) {
            var ch = r.fonte + ':' + r.codigo;
            if (!emHistorico[ch]) emHistorico[ch] = [];
            /* Membros da equipe do cartão: desde a API v68,
               r.membros é um array de objetos {nome, matricula}
               com todos os militares da equipe, comandante
               incluído. No formato antigo (v67, strings), cada
               string vira {nome, matricula: ''} — o casamento por
               matrícula só acende com a v68 no ar. Sem o campo ou
               com a lista vazia, a entrada guarda só o comandante
               e o filtro por militar funciona como antes. */
            var cmdR = String(r.equipe || '').replace(/^Comandante:\s*/i, '').trim();
            var mb = [];
            if (Array.isArray(r.membros)) {
              r.membros.forEach(function (m) {
                if (m && typeof m === 'object') {
                  var nm = String(m.nome || '').trim();
                  if (nm) mb.push({ nome: nm, matricula: String(m.matricula || '').trim() });
                } else {
                  var ns = String(m || '').trim();
                  if (ns) mb.push({ nome: ns, matricula: '' });
                }
              });
            }
            if (!mb.length && cmdR) mb = [{ nome: cmdR, matricula: '' }];
            r.membros = mb;
            emHistorico[ch].push(r);
          }
        });
        Object.keys(emHistorico).forEach(function (ch) {
          emHistorico[ch].sort(function (a, b) { return String(a.data) < String(b.data) ? -1 : 1; });
          emAtendimento[ch] = emHistorico[ch][emHistorico[ch].length - 1];
        });
        montarFiltroCartao_();
        if (grupSelecionado) desenhar(false);
      })
      .withFailureHandler(function () {})
      .getEmAtendimento(TOKEN);
  }
  function registrarCartaoMapa(chave, item) { cartaoDoMapa[chave] = item; }
  var cartaoChavePendente = null;
  var efetivoPorGpCache = {};
  function rankPg_(pg) {
    pg = String(pg || '');
    if (pg.indexOf('Ten') >= 0) return 1;
    if (pg.indexOf('1º Sgt') >= 0) return 2;
    if (pg.indexOf('2º Sgt') >= 0) return 3;
    if (pg.indexOf('3º Sgt') >= 0) return 4;
    if (pg.indexOf('Cb') >= 0) return 5;
    if (pg.indexOf('Sd') >= 0) return 6;
    return 7;
  }
  function preencherComandanteCartao(gpNome) {
    var sel = document.getElementById('cartaoComandante');
    if (!sel) return;
    sel.innerHTML = '';
    var op0 = document.createElement('option');
    op0.value = '';
    op0.textContent = 'Definir no cartão programa';
    sel.appendChild(op0);
    var lista = efetivoPorGpCache[gpNome];
    if (!lista) {
      google.script.run
        .withSuccessHandler(function (todos) {
          var l = (todos || []).filter(function (m) { return m.gp === gpNome && m.ativo; })
            .sort(function (a, b) { return rankPg_(a.pg) - rankPg_(b.pg); })
            .map(function (m) { return m.pg + ' ' + m.nome; });
          efetivoPorGpCache[gpNome] = l;
          if (cartaoChavePendente && cartaoDoMapa[cartaoChavePendente] &&
              cartaoDoMapa[cartaoChavePendente].gp === gpNome) preencherComandanteCartao(gpNome);
        })
        .withFailureHandler(function () {})
        .getEfetivo(TOKEN, '');
      return;
    }
    lista.forEach(function (nome) {
      var op = document.createElement('option');
      op.value = nome;
      op.textContent = nome;
      sel.appendChild(op);
    });
  }
  function adicionarCartaoDoMapa(chave) {
    if (!cartaoDoMapa[chave]) return;
    cartaoChavePendente = chave;
    preencherComandanteCartao(cartaoDoMapa[chave].gp || grupSelecionado || '');
    montarDiasCartao();
    document.getElementById('modalDataCartao').style.display = 'flex';
  }
  function montarDiasCartao() {
    var div = document.getElementById('diasCartao');
    div.innerHTML = '';
    var diasSemana = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
    for (var i = 0; i <= 7; i++) {
      var d = new Date();
      d.setDate(d.getDate() + i);
      var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      var br = ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
      var b = document.createElement('button');
      b.className = 'dia-cartao';
      b.innerHTML = '<b>' + (i === 0 ? 'Hoje' : diasSemana[d.getDay()]) + '</b><span>' + br + '</span>';
      b.setAttribute('data-iso', iso);
      b.addEventListener('click', function () { escolherDiaCartao(this.getAttribute('data-iso')); });
      div.appendChild(b);
    }
  }
  function escolherDiaCartao(iso) {
    var item = cartaoDoMapa[cartaoChavePendente];
    document.getElementById('modalDataCartao').style.display = 'none';
    if (!item) return;
    var selCmd = document.getElementById('cartaoComandante');
    item.comandante = selCmd ? selCmd.value : '';
    if (typeof window.P4_adicionarAoCartao === 'function') {
      var ok = window.P4_adicionarAoCartao(item, iso);
      if (ok) {
        var cData = document.getElementById('cData');
        if (cData) cData.value = iso;
        mostrarPagina('gestao');
        var btnCartao = document.querySelector('.abas button[data-aba="cartao"]');
        if (btnCartao) btnCartao.click();
      } else {
        alert('Essa demanda já está no Cartão Programa nesse dia.');
      }
    } else {
      alert('Não foi possível adicionar agora. Recarregue a página e tente de novo.');
    }
  }
  document.getElementById('btnCancelarDiaCartao').addEventListener('click', function () {
    document.getElementById('modalDataCartao').style.display = 'none';
  });
  var camadaPoligonal = L.layerGroup().addTo(mapa);
  var camadaPoligonalEnviada = L.layerGroup().addTo(mapa);
  var camadaPoligonalAuto = L.layerGroup().addTo(mapa);
  var camadaLimites = null;
  var camadaNomes = L.layerGroup();
  var pontos = [];          // todos os pontos recebidos
  var marcadores = {};      // geocod (maiúsculas) -> marker (dos pontos exibidos)
  var grupSelecionado = null; // null = nada carregado no mapa ainda
  var dadosProntos = false;

  /* ------------------------------ menu ------------------------------ */

  var menu = document.getElementById('menu');
  var btnMenu = document.getElementById('btnMenu');
  var menuFundo = document.getElementById('menuFundo');

  function sincronizarFundoMenu_() {
    if (menuFundo) menuFundo.style.display = (!menu.classList.contains('fechado') && window.innerWidth <= 820) ? 'block' : 'none';
  }
  function abrirMenu() {
    menu.classList.remove('fechado');
    btnMenu.style.display = 'none';
    sincronizarFundoMenu_();
  }
  function fecharMenu() {
    menu.classList.add('fechado');
    btnMenu.style.display = 'block';
    sincronizarFundoMenu_();
  }
  btnMenu.addEventListener('click', abrirMenu);
  var btnFecharMenu = document.getElementById('btnFecharMenu');
  if (btnFecharMenu) btnFecharMenu.addEventListener('click', fecharMenu);
  if (menuFundo) menuFundo.addEventListener('click', fecharMenu);
  window.addEventListener('resize', sincronizarFundoMenu_);
  if (window.innerWidth < 900) fecharMenu(); else abrirMenu();

  function montarListaGrupamentos() {
    var trava = window.P4_TRAVA_GP || null;
    if (trava) grupSelecionado = trava;
    var div = document.getElementById('listaGrupamentos');
    div.innerHTML = '';
    var cont = {};
    pontos.forEach(function (p) { cont[p.grupamento] = (cont[p.grupamento] || 0) + 1; });
    var sel = document.createElement('select');
    sel.id = 'selGpMapa';
    function opcao(nome, valor, qtd) {
      var o = document.createElement('option');
      o.value = valor;
      o.textContent = nome + ' (' + (dadosProntos ? qtd : '...') + ')';
      sel.appendChild(o);
    }
    if (!trava) {
      if (!grupSelecionado) {
        var ph = document.createElement('option');
        ph.value = ''; ph.textContent = 'Selecione o grupamento...';
        ph.disabled = true; ph.selected = true;
        sel.appendChild(ph);
      }
      opcao('Todos os grupamentos', 'TODOS', pontos.length);
    }
    GRUPAMENTOS.forEach(function (g) { if (!trava || g === trava) opcao(g, g, cont[g] || 0); });
    if (grupSelecionado) sel.value = grupSelecionado;
    if (trava) sel.disabled = true;
    sel.addEventListener('change', function () { if (sel.value) selecionarGrupamento(sel.value, true); });
    div.appendChild(sel);
  }
  window.p4AplicarTravaMapa = function () {
    if (!window.P4_TRAVA_GP) return;
    if (grupSelecionado !== window.P4_TRAVA_GP) selecionarGrupamento(window.P4_TRAVA_GP, false);
    else montarListaGrupamentos();
  };

  function selecionarGrupamento(valor, ajustarMapa) {
    grupSelecionado = valor;
    montarListaGrupamentos();
    desenhar(ajustarMapa);
    var selD0 = document.getElementById('selDemandas');
    var dica0 = document.getElementById('dica');
    if (dica0 && selD0 && selD0.value === '') { dica0.innerHTML = 'Selecione a <b>demanda</b> no menu lateral<br>para carregar os pontos no mapa.'; dica0.style.display = 'block'; }
    else if (dica0) dica0.style.display = 'none';
    if (window.innerWidth < 900) fecharMenu();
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
    var selA = document.createElement('select');
    selA.id = 'selAnos';
    selA.className = 'sel-lista';
    var opT = document.createElement('option');
    opT.value = '';
    opT.textContent = 'Todos os anos';
    selA.appendChild(opT);
    anos.forEach(function (a) {
      var op = document.createElement('option');
      op.value = a;
      op.textContent = (a || 'Sem ano') + ' (' + cont[a] + ')';
      selA.appendChild(op);
    });
    selA.addEventListener('change', function () { if (grupSelecionado) desenhar(false); });
    div.appendChild(selA);
  }

  function anosSelecionados() {
    var sel = {};
    var elA = document.getElementById('selAnos');
    var v = elA ? elA.value : '';
    pontos.forEach(function (p) {
      if (!v || (p.ano || '') === v) sel[p.ano || ''] = true;
    });
    return sel;
  }

  function situacaoFiltro() {
    var el = document.getElementById('selSituacao');
    return el ? el.value : '';
  }

  /* ----- agrupamento: várias demandas na mesma coordenada ----- */
  var grupoSeq = 0;
  var grupoMarkers = {};
  function agrupar_(lista) {
    var grupos = {}, ordem = [];
    lista.forEach(function (it) {
      var k = it.lat.toFixed(5) + ',' + it.lng.toFixed(5);
      if (!grupos[k]) { grupos[k] = []; ordem.push(k); }
      grupos[k].push(it);
    });
    return ordem.map(function (k) { return grupos[k]; });
  }
  function classeSelo_(cor) {
    return 'rotulo-mc selo-pino ' + (cor === '#ef6c00' ? 'selo-laranja' : (cor === '#2E7A4F' ? 'selo-verde' : 'selo-vermelho'));
  }
  function selo_(marcador, texto, cor) {
    marcador.bindTooltip(texto, { permanent: true, direction: 'top', offset: [0, -7], className: classeSelo_(cor) });
  }
  function marcadorGrupo_(itens, lat, lng, corTipo) {
    var cor = corTipo;
    if (itens.some(function (i) { return i.andamento; })) cor = '#ef6c00';
    else if (itens.some(function (i) { return i.pendente; })) cor = '#d32f2f';
    else cor = '#2E7A4F';
    var gid = 'g' + (++grupoSeq);
    var icone = L.divIcon({
      className: '',
      html: '<div style="width:26px;height:26px;border-radius:50%;background:' + cor + ';border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45);color:#fff;font:bold 13px sans-serif;display:flex;align-items:center;justify-content:center">' + itens.length + '</div>',
      iconSize: [26, 26], iconAnchor: [13, 13]
    });
    var m = L.marker([lat, lng], { icon: icone });
    m._grupo = { id: gid, itens: itens };
    grupoMarkers[gid] = m;
    var h = '<div style="font-size:13px;line-height:1.5;max-height:300px;overflow-y:auto"><b>' + itens.length + ' demandas neste local</b>';
    itens.forEach(function (it, ix) {
      h += '<div style="margin-top:6px">' + esc(it.rotulo) + '<br><button class="acao" onclick="p4GrupoAbrir(\'' + gid + '\',' + ix + ')">Abrir esta demanda</button></div>';
    });
    h += '</div>';
    m._grupoHtml = h;
    m.bindPopup(h, { maxWidth: 320, closeOnClick: false });
    return m;
  }
  window.p4GrupoAbrir = function (gid, ix) {
    var m = grupoMarkers[gid];
    if (!m || !m._grupo || !m._grupo.itens[ix]) return;
    var it = m._grupo.itens[ix];
    if (it.ponto) { m._ponto = it.ponto; carregarDocs(it.ponto); }
    m.getPopup().setContent(it.html + '<div style="margin-top:6px"><button class="acao" onclick="p4GrupoVoltar(\'' + gid + '\')">← Voltar à lista do local</button></div>');
    setTimeout(function () { if (!m.isPopupOpen()) m.openPopup(); }, 80);
  };
  window.p4GrupoVoltar = function (gid) {
    var m = grupoMarkers[gid];
    if (!m) return;
    if (m._grupo.itens[0] && m._grupo.itens[0].ponto) m._ponto = m._grupo.itens[0].ponto;
    m.getPopup().setContent(m._grupoHtml);
    setTimeout(function () { if (!m.isPopupOpen()) m.openPopup(); }, 80);
  };
  function idxGrupoChave_(m, chave) {
    if (!m._grupo) return -1;
    var ix = -1;
    m._grupo.itens.forEach(function (it, i) {
      if (ix < 0 && chave && (it.chave === chave || it.chave.indexOf(chave) === 0)) ix = i;
    });
    return ix;
  }

  function desenhar(ajustarMapa) {
    atualizarBarraFiltroCartao_();
    mapa.invalidateSize();
    camadaPontos.clearLayers();
    camadaPoligonal.clearLayers();
    grupoMarkers = {};
    semLocalSeq = 0;
    marcadores = {};
    desenharBalcao();
    desenharMpPj();
    desenharDenDdu();
    if (!grupSelecionado) return;

    var sit = situacaoFiltro();
    var anosSel = anosSelecionados();
    var nPend = 0, nAtend = 0;
    var exibidos = [];
    var paraMapaMc = [];

    pontos.forEach(function (p) {
      if (sit === 'semlocal') return;
      if (grupSelecionado !== 'TODOS' && p.grupamento !== grupSelecionado) return;
      if (!anosSel[p.ano || '']) return;
      if (!passaFiltroCartao_('MC:' + p.geocod)) return;
      var eaMc = emAnd_('MC:' + p.geocod);
      if (sit === 'pendentes' && (p.atendido || eaMc)) return;
      if (sit === 'andamento' && (p.atendido || !eaMc)) return;
      if (sit === 'atendidos' && !p.atendido) return;
      if (p.atendido) nAtend++; else nPend++;
      exibidos.push(p);

      if (!p.atendido) {
        registrarCartaoMapa('MC:' + p.geocod, {
          fonte: 'MC', codigo: p.geocod, gp: p.grupamento || '', municipio: p.municipio || '', endereco: '', assunto: '',
          texto: 'ATENDIMENTO DE MONITORAMENTO AMBIENTAL MC ' + p.geocod + ', ' + String(p.municipio || '').toUpperCase(),
          minutos: 60
        });
      }
      paraMapaMc.push({
        tipo: 'MC', chave: String(p.geocod || '').toUpperCase(),
        lat: p.lat, lng: p.lng, ponto: p,
        rotulo: 'MC ' + (p.geocod || '') + ' — ' + (p.atendido ? 'Atendido' : (eaMc ? 'Em atendimento' : 'Pendente')) + (p.municipio ? ' · ' + p.municipio : ''),
        html: htmlPopup(p),
        pendente: !p.atendido && !eaMc, andamento: !!eaMc && !p.atendido
      });
    });

    agrupar_(paraMapaMc).forEach(function (g) {
      if (g.length === 1) {
        var it0 = g[0], p0 = it0.ponto;
        var corMc = p0.atendido ? COR_ATENDIDO : (emAnd_('MC:' + p0.geocod) ? '#ef6c00' : COR_PENDENTE);
        var m = L.circleMarker([p0.lat, p0.lng], {
          radius: 6, color: '#ffffff', weight: 1.5,
          fillColor: corMc,
          fillOpacity: 0.9
        });
        m._ponto = p0;
        if (p0.geocod) {
          selo_(m, 'MC ' + p0.geocod, corMc);
          marcadores[p0.geocod.toUpperCase()] = m;
        }
        m.bindPopup(it0.html, { maxWidth: 320 });
        m.addTo(camadaPontos);
      } else {
        var mg = marcadorGrupo_(g, g[0].lat, g[0].lng, COR_PENDENTE);
        mg._ponto = g[0].ponto;
        g.forEach(function (it) { if (it.chave) marcadores[it.chave] = mg; });
        mg.addTo(camadaPontos);
      }
    });

    var nAndTot = 0;
    pontos.forEach(function (p) {
      if ((grupSelecionado === 'TODOS' || p.grupamento === grupSelecionado) && !p.atendido && emAnd_('MC:' + p.geocod)) nAndTot++;
    });
    balcaoItens.forEach(function (b) {
      if ((grupSelecionado === 'TODOS' || b.gp === grupSelecionado) && b.status !== 'Atendida' && emAnd_('BALCÃO:' + b.protocolo)) nAndTot++;
    });
    oficiosItens.forEach(function (o) {
      if ((grupSelecionado === 'TODOS' || o.gp === grupSelecionado) && o.status !== 'Concluído' && emAnd_('OFÍCIO:' + o.numero)) nAndTot++;
    });
    denDduItens.forEach(function (d) {
      if ((grupSelecionado === 'TODOS' || d.gp === grupSelecionado) && d.status !== 'FINALIZADA' && emAnd_(d.tipo + ':' + d.codigo)) nAndTot++;
    });
    document.getElementById('contador').innerHTML =
      'pendentes <span class="pend">' + nPend + '</span> · em atendimento ' +
      '<span style="color:#ef6c00">' + nAndTot + '</span> · atendidos ' +
      '<span class="atend">' + nAtend + '</span>';
    if (sit === 'semlocal') {
      var nSem = 0;
      var vDem = (document.getElementById('selDemandas') || {}).value || '';
      var contaB = (vDem === '' || vDem === 'todas' || vDem === 'balcao');
      var contaO = (vDem === '' || vDem === 'todas' || vDem === 'mppj');
      var contaD = (vDem === '' || vDem === 'todas' || vDem === 'denddu');
      if (contaB) balcaoItens.forEach(function (b) { if ((grupSelecionado === 'TODOS' || b.gp === grupSelecionado) && balcaoSemLocal_(b) && (b.status !== 'Atendida' || finalizadaRecente_(b.dataAtendimento))) nSem++; });
      if (contaO) oficiosItens.forEach(function (o) { if ((grupSelecionado === 'TODOS' || o.gp === grupSelecionado) && oficioSemLocal_(o) && o.status !== 'Concluído') nSem++; });
      if (contaD) denDduItens.forEach(function (d) { if ((grupSelecionado === 'TODOS' || d.gp === grupSelecionado) && denDduSemLocal_(d) && (d.status !== 'FINALIZADA' || finalizadaRecente_(d.finalizadaEm))) nSem++; });
      document.getElementById('contador').innerHTML =
        '<span style="color:#616161"><b>' + nSem + ' demandas sem localização</b></span> — pinos cinza: arraste para o local certo · pinos verdes: finalizadas';
    }

    if (ajustarMapa && exibidos.length) {
      var bounds = L.latLngBounds(exibidos.map(function (p) { return [p.lat, p.lng]; }));
      mapa.fitBounds(bounds.pad(0.05));
    }
    atualizarRotulos();
    agendarPoligonaisAuto_();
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

  /* ---------------- poligonal enviada (KML/KMZ) ---------------- */
  var poliContexto = null;

  function htmlPoligonalEnviada() {
    return '<div class="poligonal-env" id="poligonal-env" style="margin-top:7px">' +
      '<span class="carregando-docs">Carregando poligonal enviada...</span></div>';
  }

  function inputPoligonal_() {
    var inp = document.getElementById('arquivo-poligonal-global');
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file';
      inp.id = 'arquivo-poligonal-global';
      inp.accept = '.kml,.kmz';
      inp.style.display = 'none';
      inp.addEventListener('change', enviarArquivoPoligonal_);
      document.body.appendChild(inp);
    }
    return inp;
  }

  window.enviarPoligonalClique = function () { inputPoligonal_().click(); };

  window.removerPoligonalClique = function () {
    if (!poliContexto) return;
    if (!confirm('Remover a poligonal enviada desta demanda? (O arquivo continua guardado no Drive.)')) return;
    google.script.run
      .withSuccessHandler(function () {
        carregarPoligonalEnviada(poliContexto.tipo, poliContexto.chave, poliContexto.gp);
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        alert('Não foi possível remover: ' + String((erro && erro.message) || erro));
      })
      .removerPoligonalEnviada(TOKEN, poliContexto.tipo, poliContexto.chave);
  };

  function carregarPoligonalEnviada(tipo, chave, gp) {
    poliContexto = { tipo: tipo, chave: String(chave), gp: gp || '' };
    var alvo = document.getElementById('poligonal-env');
    if (!alvo) return;
    google.script.run
      .withSuccessHandler(function (r) {
        var el = document.getElementById('poligonal-env');
        if (!el) return;
        camadaPoligonalEnviada.clearLayers();
        if (r && r.tem) {
          if (r.coords && r.coords.length === 2) {
            L.polyline(r.coords, { color: '#29b6f6', weight: 3, opacity: 1 }).addTo(camadaPoligonalEnviada);
          } else if (r.coords && r.coords.length > 2) {
            L.polygon(r.coords, { color: '#29b6f6', weight: 2.5, opacity: 1, fillColor: '#29b6f6', fillOpacity: 0.18 }).addTo(camadaPoligonalEnviada);
          }
          el.innerHTML = '<b>Poligonal enviada:</b> ' + esc(r.data || '') +
            (r.autor ? ' por ' + esc(r.autor) : '') + ' (contorno azul claro)<br>' +
            '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">Baixar arquivo</a> · ' +
            '<a href="#" onclick="enviarPoligonalClique();return false;">Substituir</a> · ' +
            '<a href="#" onclick="removerPoligonalClique();return false;">Remover</a>';
        } else {
          el.innerHTML = '<b>Poligonal enviada:</b> nenhuma.<br>' +
            '<button class="acao" onclick="enviarPoligonalClique()">Enviar poligonal (KML/KMZ)</button>';
        }
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        var el = document.getElementById('poligonal-env');
        if (el) el.innerHTML = '<b>Poligonal enviada:</b> erro ao consultar.';
      })
      .getPoligonalEnviada(TOKEN, tipo, String(chave));
  }

  function enviarArquivoPoligonal_(ev) {
    var arq = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!arq || !poliContexto) return;
    if (!/\.(kml|kmz)$/i.test(arq.name)) { alert('Envie um arquivo .kml ou .kmz.'); return; }
    if (arq.size > 5 * 1024 * 1024) { alert('Arquivo muito grande (máx. 5 MB).'); return; }
    var el = document.getElementById('poligonal-env');
    if (el) el.innerHTML = '<b>Poligonal:</b> enviando ' + esc(arq.name) + '...';
    var leitor = new FileReader();
    leitor.onload = function () {
      var base64 = String(leitor.result || '').split(',')[1] || '';
      fetch(P4_API, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ fn: 'enviarPoligonal', token: TOKEN,
          tipo: poliContexto.tipo, chave: poliContexto.chave, gp: poliContexto.gp,
          nome: arq.name, base64: base64 })
      }).then(function () { aguardarPoligonal_(arq.name, 0); },
              function () { aguardarPoligonal_(arq.name, 0); });
    };
    leitor.readAsDataURL(arq);
  }

  function aguardarPoligonal_(nome, tent) {
    if (!poliContexto) return;
    if (tent > 10) {
      var el = document.getElementById('poligonal-env');
      if (el) el.innerHTML = '<b>Poligonal:</b> o envio não confirmou. Feche e reabra o cartão para conferir.';
      return;
    }
    var ctx = poliContexto;
    setTimeout(function () {
      google.script.run
        .withSuccessHandler(function (r) {
          if (r && r.tem && r.nome === nome) {
            carregarPoligonalEnviada(ctx.tipo, ctx.chave, ctx.gp);
          } else aguardarPoligonal_(nome, tent + 1);
        })
        .withFailureHandler(function () { aguardarPoligonal_(nome, tent + 1); })
        .getPoligonalEnviada(TOKEN, ctx.tipo, ctx.chave);
    }, 3000);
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
    var eaP = emAnd_('MC:' + p.geocod);
    if (eaP && !p.atendido) linha('Em atendimento', 'Cartão programa de ' + dataBR_(eaP.data) + (eaP.equipe ? ' — Equipe: ' + eaP.equipe : ''));
    var histP = historicoHtml_('MC:' + p.geocod);
    return '<div class="popup-mc"><b class="geocod">' + esc(p.geocod || '(sem GEOCOD)') +
           '</b><table>' + linhas + '</table>' + (histP ? '<div style="margin-top:4px">' + histP + '</div>' : '') +
           '<div style="margin-top:7px"><a href="https://www.google.com/maps/dir/?api=1&destination=' +
           p.lat + ',' + p.lng + '" target="_blank" rel="noopener"><b>Traçar rota até o ponto</b></a></div>' +
           (p.atendido ? '' : '<a class="acao" style="display:inline-block;text-decoration:none;margin:0 6px 6px 0" href="https://script.google.com/macros/s/AKfycbyre24YANXKGXg304Lu0O_LAyVIatTXY0q8Kjo3xpphGXPGcE8kVqVWmF9jHv0VAyXHdQ/exec?geocod=' + encodeURIComponent(p.geocod || '') + '" target="_blank" rel="noopener">Responder MC</a>' +
           '<button class="acao" onclick="adicionarCartaoDoMapa(\'MC:' + esc(p.geocod) + '\')">Adicionar ao cartão programa</button>') +
           '<div class="docs" id="docs-' + esc(p.geocod) + '">' +
           '<span class="carregando-docs">Carregando espelho e poligonal...</span></div>' + htmlPoligonalEnviada() + '</div>';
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
    carregarPoligonalEnviada('MC', p.geocod, p.grupamento);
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
    else if (m && m._demanda) carregarPoligonalEnviada(m._demanda.tipo, m._demanda.chave, m._demanda.gp);
  });
  mapa.on('popupclose', function () {
    camadaPoligonal.clearLayers();
    camadaPoligonalEnviada.clearLayers();
  });

  /* ------------- poligonais automáticas (zoom >= 15) ------------- */
  var ZOOM_POLIGONAL_AUTO = 15;
  var TETO_POLIGONAL_AUTO = 20;
  var cachePoligonalAuto = {};   // chave da demanda -> {orig, env, pronto, buscando, origOk, envOk}
  var timerPoligonalAuto = null;

  function demandaItemGrupoAuto_(it) {
    if (it.ponto) {
      var g = String(it.ponto.geocod || '');
      if (!g) return null;
      return { tipo: 'MC', chave: g, geocod: it.ponto.geocod, ck: 'MC:' + g.toUpperCase() };
    }
    if (it.tipo && it.chave) {
      return { tipo: it.tipo, chave: String(it.chave), geocod: null, ck: it.tipo + ':' + String(it.chave) };
    }
    return null;
  }

  function candidatosPoligonalAuto_() {
    if (mapa.getZoom() < ZOOM_POLIGONAL_AUTO) return [];
    var bounds = mapa.getBounds();
    var lista = [], vistos = {};
    function add(d) {
      if (!d || vistos[d.ck] || lista.length >= TETO_POLIGONAL_AUTO) return;
      vistos[d.ck] = true;
      lista.push(d);
    }
    function dentro(m) {
      if (!m || typeof m.getLatLng !== 'function') return false;
      var ll = m.getLatLng();
      return !!ll && bounds.contains(ll);
    }
    [camadaPontos, camadaBalcao, camadaMpPj, camadaDenDdu].forEach(function (cg) {
      if (!cg || typeof cg.eachLayer !== 'function') return;
      cg.eachLayer(function (m) {
        if (!dentro(m)) return;
        if (m._grupo && m._grupo.itens) {
          m._grupo.itens.forEach(function (it) { add(demandaItemGrupoAuto_(it)); });
        } else if (m._ponto) {
          var g = String(m._ponto.geocod || '');
          if (g) add({ tipo: 'MC', chave: g, geocod: m._ponto.geocod, ck: 'MC:' + g.toUpperCase() });
        } else if (m._demanda && m._demanda.tipo !== 'GRUPO' && m._demanda.chave) {
          add({ tipo: m._demanda.tipo, chave: String(m._demanda.chave), geocod: null, ck: m._demanda.tipo + ':' + String(m._demanda.chave) });
        }
      });
    });
    return lista;
  }

  function desenharPoligonalAuto_() {
    camadaPoligonalAuto.clearLayers();
    if (mapa.getZoom() < ZOOM_POLIGONAL_AUTO) return;
    candidatosPoligonalAuto_().forEach(function (d) {
      var e = cachePoligonalAuto[d.ck];
      if (!e) return;
      if (e.orig) {
        e.orig.forEach(function (pts) {
          L.polygon(pts, {
            color: '#f9a825', weight: 2, opacity: 1,
            fillColor: '#f9a825', fillOpacity: 0.15
          }).addTo(camadaPoligonalAuto);
        });
      }
      if (e.env) {
        if (e.env.length === 2) {
          L.polyline(e.env, { color: '#29b6f6', weight: 3, opacity: 1 }).addTo(camadaPoligonalAuto);
        } else if (e.env.length > 2) {
          L.polygon(e.env, {
            color: '#29b6f6', weight: 2.5, opacity: 1,
            fillColor: '#29b6f6', fillOpacity: 0.18
          }).addTo(camadaPoligonalAuto);
        }
      }
    });
  }

  function buscarPoligonalAuto_(d) {
    var e = cachePoligonalAuto[d.ck];
    if (!e) {
      e = cachePoligonalAuto[d.ck] = {
        orig: null, env: null, pronto: false, buscando: false,
        origOk: d.tipo !== 'MC', envOk: false
      };
    }
    if (e.pronto || e.buscando) return;
    e.buscando = true;
    function concluir() {
      if (e.origOk && e.envOk) { e.pronto = true; e.buscando = false; }
      desenharPoligonalAuto_();
    }
    if (!e.origOk) {
      google.script.run
        .withSuccessHandler(function (lista) {
          var polys = [];
          (lista || []).forEach(function (item) {
            poligonosDoKml(item.kml).forEach(function (pts) { polys.push(pts); });
          });
          e.orig = polys.length ? polys : null;
          e.origOk = true;
          concluir();
        })
        .withFailureHandler(function (erro) {
          falhaAcesso(erro);
          e.origOk = true;   // tentada: não retenta em loop
          concluir();
        })
        .getPoligonal(d.geocod, TOKEN);
    }
    if (!e.envOk) {
      google.script.run
        .withSuccessHandler(function (r) {
          e.env = (r && r.tem && r.coords && r.coords.length >= 2) ? r.coords : null;
          e.envOk = true;
          concluir();
        })
        .withFailureHandler(function (erro) {
          falhaAcesso(erro);
          e.envOk = true;   // tentada: não retenta em loop
          concluir();
        })
        .getPoligonalEnviada(TOKEN, d.tipo, String(d.chave));
    }
  }

  function atualizarPoligonaisAuto_() {
    if (mapa.getZoom() < ZOOM_POLIGONAL_AUTO) {
      camadaPoligonalAuto.clearLayers();
      return;
    }
    candidatosPoligonalAuto_().forEach(function (d) { buscarPoligonalAuto_(d); });
    desenharPoligonalAuto_();
  }

  function agendarPoligonaisAuto_() {
    if (timerPoligonalAuto) clearTimeout(timerPoligonalAuto);
    timerPoligonalAuto = setTimeout(function () {
      timerPoligonalAuto = null;
      atualizarPoligonaisAuto_();
    }, 400);
  }
  mapa.on('zoomend', agendarPoligonaisAuto_);
  mapa.on('moveend', agendarPoligonaisAuto_);

  /* ------------------------------ busca ------------------------------ */

  var buscarTentativas = 0;
  function buscar() {
    var pgD = document.getElementById('pg-demandas');
    if (pgD && !pgD.classList.contains('ativa')) mostrarPagina('demandas');
    if (!pontos.length && !balcaoItens.length && !oficiosItens.length && !denDduItens.length && buscarTentativas < 6) {
      buscarTentativas++;
      setTimeout(buscar, 700);
      return;
    }
    buscarTentativas = 0;
    var termo = document.getElementById('busca').value.trim().toUpperCase();
    var termoDig = termo.replace(/\D/g, '');
    var aviso = document.getElementById('aviso');
    aviso.style.display = 'none';
    if (!termo) return;

    if (!grupSelecionado) selecionarGrupamento('TODOS', false);

    function irAoMarcador(m) {
      var ll = m.getLatLng();
      mapa.flyTo(ll, 14);
      setTimeout(function () { m.openPopup(); }, 600);
    }
    function naoAchou() {
      aviso.textContent = 'Código não encontrado nas demandas do 4 PEL';
      aviso.style.display = 'block';
      setTimeout(function () { aviso.style.display = 'none'; }, 4000);
    }

    /* MC — por GEOCOD */
    var alvo = marcadores[termo] || null;
    if (!alvo) {
      for (var k in marcadores) {
        if (k.indexOf(termo) === 0) { alvo = marcadores[k]; break; }
      }
    }
    if (alvo) {
      var selDM = document.getElementById('selDemandas');
      if (selDM && selDM.value !== 'todas' && selDM.value !== 'mc') { selDM.value = 'mc'; aplicarTipoDemanda(); }
      irAoMarcador(alvo);
      if (alvo._grupo) {
        var ixA = idxGrupoChave_(alvo, termo);
        if (ixA >= 0) setTimeout(function () { p4GrupoAbrir(alvo._grupo.id, ixA); }, 1400);
      }
      return;
    }

    /* Balcão — por protocolo */
    var bAch = null;
    balcaoItens.forEach(function (x) {
      if (!bAch && x.protocolo && x.protocolo.toUpperCase().indexOf(termo) >= 0) bAch = x;
    });
    if (bAch) {
      var selD = document.getElementById('selDemandas');
      if (selD && selD.value !== 'todas' && selD.value !== 'balcao') { selD.value = 'balcao'; aplicarTipoDemanda(); }
      if (grupSelecionado !== 'TODOS' && bAch.gp !== grupSelecionado) selecionarGrupamento(bAch.gp, false);
      if (balcaoSemLocal_(bAch) && situacaoFiltro() !== 'semlocal') {
        document.getElementById('selSituacao').value = 'semlocal';
        desenhar(false);
      }
      var mb = marcadoresBalcao[bAch.protocolo];
      if (mb) {
        irAoMarcador(mb);
        if (mb._grupo) {
          var ixB = idxGrupoChave_(mb, bAch.protocolo);
          if (ixB >= 0) setTimeout(function () { p4GrupoAbrir(mb._grupo.id, ixB); }, 1400);
        }
        return;
      }
    }

    /* Ofícios MP/PJ — por número */
    var oAch = null, oScore = -1;
    oficiosItens.forEach(function (x) {
      if (!x.numero) return;
      var num = String(x.numero).toUpperCase();
      if (!(num.indexOf(termo) >= 0 || (termoDig && num.replace(/\D/g, '').indexOf(termoDig) >= 0))) return;
      var sc = 0;
      if (num === termo) sc += 4;
      if (x.lat !== null && x.lat !== undefined) sc += 2;
      if (x.status !== 'Concluído') sc += 1;
      if (sc > oScore) { oScore = sc; oAch = x; }
    });
    if (oAch) {
      var selD2 = document.getElementById('selDemandas');
      if (selD2 && selD2.value !== 'todas' && selD2.value !== 'mppj') { selD2.value = 'mppj'; aplicarTipoDemanda(); }
      if (grupSelecionado !== 'TODOS' && oAch.gp !== grupSelecionado) selecionarGrupamento(oAch.gp, false);
      if (oficioSemLocal_(oAch) && oAch.status === 'Concluído') {
        aviso.textContent = 'O ofício ' + oAch.numero + ' está concluído e sem localização definida.';
        aviso.style.display = 'block';
        return;
      }
      if (oficioSemLocal_(oAch) && situacaoFiltro() !== 'semlocal') {
        document.getElementById('selSituacao').value = 'semlocal';
        desenhar(false);
      }
      var mo = null, moIx = -1;
      camadaMpPj.eachLayer(function (l) {
        if (l._demanda && l._demanda.tipo === 'OFICIO' && String(l._demanda.chave) === String(oAch.linha)) mo = l;
        if (!mo && l._grupo) {
          var ix = idxGrupoChave_(l, String(oAch.linha));
          if (ix >= 0) { mo = l; moIx = ix; }
        }
      });
      if (mo) {
        irAoMarcador(mo);
        if (moIx >= 0) setTimeout(function () { p4GrupoAbrir(mo._grupo.id, moIx); }, 1400);
        return;
      }
    }

    /* DEN/DDU — por código (aceita "4020", "DEN 4020" ou "DEN4020") */
    var dAch = null, dScore = -1;
    var termoJunto = termo.replace(/\s+/g, '');
    denDduItens.forEach(function (x) {
      var cod = String(x.codigo || '').toUpperCase();
      if (!cod) return;
      var exato = (cod === termo || (x.tipo + ' ' + cod) === termo || (x.tipo + cod) === termoJunto || cod === termoDig);
      var contem = termo.length >= 3 && cod.indexOf(termo) >= 0;
      if (!exato && !contem) return;
      var sc = 0;
      if (exato) sc += 4;
      if (x.lat !== null && x.lat !== undefined) sc += 2;
      if (x.status !== 'FINALIZADA') sc += 1;
      if (sc > dScore) { dScore = sc; dAch = x; }
    });
    if (dAch) {
      var selD3 = document.getElementById('selDemandas');
      if (selD3 && selD3.value !== 'todas' && selD3.value !== 'denddu') { selD3.value = 'denddu'; aplicarTipoDemanda(); }
      if (grupSelecionado !== 'TODOS' && dAch.gp !== grupSelecionado) selecionarGrupamento(dAch.gp, false);
      if (denDduSemLocal_(dAch) && situacaoFiltro() !== 'semlocal') {
        document.getElementById('selSituacao').value = 'semlocal';
        desenhar(false);
      }
      var md = marcadoresDenDdu[dAch.tipo + ':' + dAch.codigo];
      if (md) {
        irAoMarcador(md);
        if (md._grupo) {
          var ixD = idxGrupoChave_(md, dAch.codigo);
          if (ixD >= 0) setTimeout(function () { p4GrupoAbrir(md._grupo.id, ixD); }, 1400);
        }
        return;
      }
    }

    naoAchou();
  }

  document.getElementById('btnBuscar').addEventListener('click', buscar);
  document.getElementById('busca').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') buscar();
  });
  function aplicarFiltroCartaoMenu_() {
    var inp = document.getElementById('inpCartaoData');
    var sel = selMilitarDoSelect_();
    var dat = inp ? inp.value : '';
    /* O campo comandante segue preenchido (com o nome) porque o
       painel de Gestão o lê; matricula e nome são os campos novos
       da v48, derivados da opção escolhida. */
    window.P4_FILTRO_CARTAO = (sel || dat) ? {
      data: dat,
      comandante: sel ? sel.nome : '',
      matricula: sel ? sel.matricula : '',
      nome: sel ? sel.nome : ''
    } : null;
    if (window.P4_sincronizarBotaoFiltroCartao) window.P4_sincronizarBotaoFiltroCartao();
    atualizarBarraFiltroCartao_();
    if (grupSelecionado) desenhar(false);
  }
  document.getElementById('selCartaoMilitar').addEventListener('change', function () {
    aplicarFiltroCartaoMenu_();
    atualizarAvisoCartaoData_();
  });
  /* Trocar o GP remonta a lista de militares já filtrada pelo
     novo GP: se o militar que estava selecionado está na nova
     lista, seleção e filtro seguem como estavam; se não está, a
     seleção cai pra "Todos os militares" e o filtro é reaplicado
     pelos controles (aplicarFiltroCartaoMenu_: militar limpo,
     data mantida). */
  document.getElementById('selCartaoGp').addEventListener('change', function () {
    var selAntes = selMilitarDoSelect_();
    montarSelectMilitarCartao_(selAntes);
    if (selAntes && !selMilitarDoSelect_()) aplicarFiltroCartaoMenu_();
    atualizarAvisoCartaoData_();
  });
  document.getElementById('inpCartaoData').addEventListener('change', function () {
    aplicarFiltroCartaoMenu_();
    atualizarAvisoCartaoData_();
  });
  document.getElementById('selSituacao').addEventListener('change', function () {
    var avS = document.getElementById('aviso');
    if (avS) avS.style.display = 'none';
    if (grupSelecionado) desenhar(false);
    if (this.value === 'semlocal' && grupSelecionado && grupSelecionado !== 'TODOS' && SEDES[grupSelecionado]) {
      var sedeFly = SEDES[grupSelecionado];
      setTimeout(function () {
        if (situacaoFiltro() === 'semlocal') mapa.flyTo(sedeFly, 13);
      }, 500);
    }
  });
  document.getElementById('chkLimites').addEventListener('change', function () {
    if (!camadaLimites) return;
    if (this.checked) camadaLimites.addTo(mapa);
    else mapa.removeLayer(camadaLimites);
  });
  document.getElementById('chkNomes').addEventListener('change', atualizarNomes);
  function camadaVisivel_(camada, on) {
    if (on) camada.addTo(mapa);
    else mapa.removeLayer(camada);
  }
  function abrirPainelMpPj_() {
    document.getElementById('mpGpNome').textContent = gpOficiosMapa() || 'Todos';
    document.getElementById('painelMpPj').style.display = 'block';
    carregarOficiosMapa();
  }
  function aplicarTipoDemanda() {
    var sel = document.getElementById('selDemandas');
    var v = sel ? sel.value : '';
    camadaVisivel_(camadaPontos, v === 'todas' || v === 'mc');
    camadaVisivel_(camadaBalcao, v === 'todas' || v === 'balcao');
    camadaVisivel_(camadaMpPj, v === 'todas' || v === 'mppj');
    camadaVisivel_(camadaDenDdu, v === 'todas' || v === 'denddu');
    var dicaT = document.getElementById('dica');
    if (dicaT && grupSelecionado) {
      if (v === '') { dicaT.innerHTML = 'Selecione a <b>demanda</b> no menu lateral<br>para carregar os pontos no mapa.'; dicaT.style.display = 'block'; }
      else dicaT.style.display = 'none';
    }
    var ac = document.getElementById('acoesDemandas');
    if (!ac) return;
    ac.innerHTML = '';
    function acaoLink(txt, fn, href) {
      var a = document.createElement('a');
      a.className = 'mini-link';
      a.href = href || '#';
      a.textContent = txt;
      if (href) { a.target = '_blank'; a.rel = 'noopener'; }
      else a.addEventListener('click', function (e) { e.preventDefault(); fn(); });
      ac.appendChild(a);
    }
    if (v === 'mc') acaoLink('Registrar atendimento — Responder MC', null, 'https://script.google.com/macros/s/AKfycbyre24YANXKGXg304Lu0O_LAyVIatTXY0q8Kjo3xpphGXPGcE8kVqVWmF9jHv0VAyXHdQ/exec');
    if (v === 'balcao') {
      acaoLink('Nova denúncia de balcão', function () { mostrarPagina('balcao'); });
      acaoLink('Abrir o painel de denúncias', function () { abrirPainelBalcao(); });
    }
    if (v === 'mppj') acaoLink('Abrir o painel de ofícios', function () { abrirPainelMpPj_(); });
    if (v === 'denddu') {
      acaoLink('Responder na Sala de Apoio Virtual', null, 'https://andersonarcari.github.io/sala-de-apoio-virtual/');
      if (window.P4_USER && window.P4_USER.admin) {
        acaoLink('Importar PDFs da pasta', function () { importarDenDduDaPasta(); });
      }
    }
    if (situacaoFiltro() === 'semlocal' && grupSelecionado) desenhar(false);
  }
  function importarDenDduDaPasta() {
    var msg = document.getElementById('msgImportarDenDdu');
    if (msg) msg.textContent = 'Importando os PDFs da pasta... (pode levar alguns segundos)';
    google.script.run
      .withSuccessHandler(function (r) {
        var partes = [];
        partes.push(r.importadas + ' importada(s)');
        if (r.ignoradas) partes.push(r.ignoradas + ' ignorada(s) — já estavam na base');
        if (r.erros && r.erros.length) {
          partes.push(r.erros.length + ' com erro: ' + r.erros.map(function (e) {
            return e.arquivo + ' (' + e.motivo + ')';
          }).join('; '));
        }
        if (msg) msg.textContent = 'Importação: ' + partes.join(' · ') + '.';
        carregarDenDduMapa();
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        if (msg) msg.textContent = 'Erro na importação: ' + erro.message;
      })
      .importarPdfsDenDdu(TOKEN);
  }
  document.getElementById('selDemandas').addEventListener('change', function () {
    aplicarTipoDemanda();
  });
  aplicarTipoDemanda();

  /* --------------- camadas extras: rodovias e localidades rurais --------------- */
  mapa.createPane('paneVias');
  mapa.getPane('paneVias').style.zIndex = 350;
  mapa.createPane('paneLoc');
  mapa.getPane('paneLoc').style.zIndex = 380;
  var camadaRodovias = L.layerGroup();
  var camadaLocalidades = L.layerGroup();
  var rodoviasCarregadas = false, localidadesCarregadas = false;
  var marcadoresLocalidades = [];
  function estiloRodovia(f) {
    var h = f.properties.h;
    if (h === 'motorway' || h === 'trunk') return { color: '#c62828', weight: 3, opacity: 0.85 };
    if (h === 'primary') return { color: '#ef6c00', weight: 2.4, opacity: 0.85 };
    return { color: '#f9a825', weight: 1.7, opacity: 0.8 };
  }
  function carregarRodovias() {
    if (rodoviasCarregadas) return;
    rodoviasCarregadas = true;
    fetch('rodovias.geojson').then(function (r) { return r.json(); }).then(function (gj) {
      L.geoJSON(gj, { pane: 'paneVias', style: estiloRodovia,
        onEachFeature: function (f, l) {
          var pr = f.properties || {};
          var rot = ((pr.r || '') + ' ' + (pr.n || '')).trim();
          if (rot) l.bindTooltip(rot, { sticky: true });
        } }).addTo(camadaRodovias);
    }).catch(function () { rodoviasCarregadas = false; });
  }
  function aplicarRotulosLocalidades() {
    var perm = mapa.getZoom() >= 12;
    marcadoresLocalidades.forEach(function (m) {
      m.unbindTooltip();
      if (m._nomeLoc) m.bindTooltip(m._nomeLoc, { permanent: perm, direction: 'top',
        offset: [0, -4], className: 'rot-localidade' });
    });
  }
  function carregarLocalidades() {
    if (localidadesCarregadas) return;
    localidadesCarregadas = true;
    fetch('localidades.geojson').then(function (r) { return r.json(); }).then(function (gj) {
      gj.features.forEach(function (f) {
        var c = f.geometry.coordinates;
        var m = L.circleMarker([c[1], c[0]], { pane: 'paneLoc', radius: 3.5,
          color: '#4a148c', weight: 1, fillColor: '#ab47bc', fillOpacity: 0.9 });
        m._nomeLoc = f.properties.n || '';
        m.addTo(camadaLocalidades);
        marcadoresLocalidades.push(m);
      });
      aplicarRotulosLocalidades();
    }).catch(function () { localidadesCarregadas = false; });
  }
  mapa.on('zoomend', function () {
    if (mapa.hasLayer(camadaLocalidades)) aplicarRotulosLocalidades();
  });
  document.getElementById('chkRodovias').addEventListener('change', function () {
    if (this.checked) { carregarRodovias(); camadaRodovias.addTo(mapa); }
    else mapa.removeLayer(camadaRodovias);
  });
  document.getElementById('chkLocalidades').addEventListener('change', function () {
    if (this.checked) { carregarLocalidades(); camadaLocalidades.addTo(mapa); }
    else mapa.removeLayer(camadaLocalidades);
  });

  /* --------------- camada CAR (WMS oficial do SICAR) --------------- */
  mapa.createPane('paneCar');
  mapa.getPane('paneCar').style.zIndex = 340;
  var FILTRO_CAR_MUNICIPIOS = 'cod_municipio_ibge IN (3120904,3119104,3131109,3143609,3153202,3104809,3109204,3136405,3160603,3125705,3169356,3157609,3164209,3109402,3135605,3138104,3151206,3170800)';
  var camadaCar = L.tileLayer.wms('https://geoserver.car.gov.br/geoserver/sicar/wms', {
    layers: 'sicar:sicar_imoveis_mg', format: 'image/png', transparent: true,
    version: '1.3.0', pane: 'paneCar', opacity: 0.85,
    cql_filter: FILTRO_CAR_MUNICIPIOS,
    attribution: 'CAR: SICAR/SFB'
  });
  /* --------------- camadas ambientais externas (WMS) --------------- */
  var MUNICIPIOS_PEL = ['Corinto', 'Curvelo', 'Inimutaba', 'Morro da Garça', 'Presidente Juscelino', 'Augusto de Lima', 'Buenópolis', 'Joaquim Felício', 'Santo Hipólito', 'Felixlândia', 'Três Marias', 'Santa Fé de Minas', 'São Romão', 'Buritizeiro', 'Jequitaí', 'Lassance', 'Pirapora', 'Várzea da Palma'];
  var camadaMineracao = L.tileLayer.wms('https://geo.anm.gov.br/arcgis/services/SIGMINE/dados_anm/MapServer/WMSServer', {
    layers: '4', format: 'image/png', transparent: true,
    version: '1.1.1', pane: 'paneCar', opacity: 0.85,
    layerDefs: '{"4":"UF=\'MG\'"}',
    attribution: 'Mineração: ANM/SIGMINE'
  });
  document.getElementById('chkMineracao').addEventListener('change', function () {
    if (this.checked) camadaMineracao.addTo(mapa);
    else mapa.removeLayer(camadaMineracao);
  });
  mapa.on('click', function (e) {
    if (!mapa.hasLayer(camadaMineracao)) return;
    var pt = mapa.latLngToContainerPoint(e.latlng);
    var sz = mapa.getSize();
    var p3857 = L.CRS.EPSG3857.project(mapa.getBounds().getSouthWest());
    var p3857b = L.CRS.EPSG3857.project(mapa.getBounds().getNorthEast());
    var url = 'https://geo.anm.gov.br/arcgis/services/SIGMINE/dados_anm/MapServer/WMSServer' +
      '?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=4&query_layers=4&styles=' +
      '&srs=EPSG:3857&bbox=' + [p3857.x, p3857.y, p3857b.x, p3857b.y].join(',') +
      '&width=' + sz.x + '&height=' + sz.y + '&x=' + Math.round(pt.x) + '&y=' + Math.round(pt.y) +
      '&info_format=application/geo%2Bjson&feature_count=3';
    fetch(url).then(function (r) { return r.json(); }).then(function (gj) {
      if (!gj || !gj.features || !gj.features.length) return;
      var pr = gj.features[0].properties || {};
      var linhas = ['<b>Processo minerário (ANM)</b>'];
      [['Processo minerário', 'Processo'], ['Fase', 'Fase'], ['Titular', 'Titular'], ['Substância', 'Substância'], ['Uso', 'Uso'], ['Área (ha)', 'Área (ha)'], ['Último evento', 'Último evento']].forEach(function (par) {
        if (pr[par[0]]) linhas.push(par[1] + ': ' + esc(String(pr[par[0]])));
      });
      if (linhas.length === 1) {
        Object.keys(pr).forEach(function (k) {
          if (linhas.length >= 8) return;
          if (/^(FID|Shape|ID)$/i.test(k) || /^Shape\.ST/i.test(k)) return;
          var v = pr[k];
          if (v === null || v === '' || typeof v === 'object') return;
          linhas.push(esc(k) + ': ' + esc(String(v)));
        });
      }
      if (linhas.length > 1) L.popup().setLatLng(e.latlng).setContent(linhas.join('<br>')).openOn(mapa);
    }).catch(function () {});
  });

  /* --------------- camadas ambientais (IDE-Sisema, ICMBio, IBAMA, INPE, INCRA) --------------- */
  var IDE_WMS = 'https://geoserver.meioambiente.mg.gov.br/ows';
  function wmsSimples_(url, layers, extra) {
    var o = { layers: layers, format: 'image/png', transparent: true, version: '1.1.1', pane: 'paneCar', opacity: 0.85 };
    if (extra) for (var k in extra) o[k] = extra[k];
    return L.tileLayer.wms(url, o);
  }
  var LAYERS_IDE = {
    chkUc: 'IDE:ide_2010_mg_unidades_conservacao_estaduais_pol,IDE:ide_2010_mg_unidades_conservacao_federais_pol,IDE:ide_2010_mg_unidades_conservacao_municipais_pol',
    chkBacias: 'IDE:ide_1108_mg_circunscricoes_hidrograficas_pol',
    chkRios: 'IDE:ide_0104_mg_hidrografia_principal_lin'
  };
  var camadasAmb = {
    chkUc: wmsSimples_(IDE_WMS, LAYERS_IDE.chkUc, { attribution: 'UCs: IDE-Sisema' }),
    chkBacias: wmsSimples_(IDE_WMS, LAYERS_IDE.chkBacias, { attribution: 'Bacias: IDE-Sisema' }),
    chkRios: wmsSimples_(IDE_WMS, LAYERS_IDE.chkRios, { attribution: 'Hidrografia: IDE-Sisema' }),
    chkEmbargos: wmsSimples_('https://pamgia.ibama.gov.br/server/services/01_Publicacoes_Bases/adm_embargos_ibama_a/MapServer/WMSServer', '0', { attribution: 'Embargos: IBAMA', layerDefs: '{"0":"cod_municipio IN (3120904,3119104,3131109,3143609,3153202,3104809,3109204,3136405,3160603,3125705,3169356,3157609,3164209,3109402,3135605,3138104,3151206,3170800)"}' }),
    chkDeter: wmsSimples_('https://terrabrasilis.dpi.inpe.br/geoserver/ows', 'deter-cerrado-nb:deter_cerrado', { attribution: 'DETER: INPE', time: new Date().getFullYear() + '-01-01/' + new Date().getFullYear() + '-12-31', cql_filter: "municipality IN ('CORINTO','CURVELO','INIMUTABA','MORRO DA GARÇA','PRESIDENTE JUSCELINO','AUGUSTO DE LIMA','BUENÓPOLIS','JOAQUIM FELÍCIO','SANTO HIPÓLITO','FELIXLÂNDIA','TRÊS MARIAS','SANTA FÉ DE MINAS','SÃO ROMÃO','BURITIZEIRO','JEQUITAÍ','LASSANCE','PIRAPORA','VÁRZEA DA PALMA')" }),
    chkCavernas: wmsSimples_('https://geoservicos.inde.gov.br/geoserver/ICMBio/ows', 'ICMBio:canie_052026_p', { attribution: 'Cavernas: ICMBio/CECAV' }),
    chkSigef: wmsSimples_('https://geoportal.incra.gov.br/geoserver/wms', 'geonode:sigef_geo', { attribution: 'SIGEF: INCRA', cql_filter: 'municipio_id IN (3120904,3119104,3131109,3143609,3153202,3104809,3109204,3136405,3160603,3125705,3169356,3157609,3164209,3109402,3135605,3138104,3151206,3170800)' })
  };
  Object.keys(camadasAmb).forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', function () {
      if (this.checked) camadasAmb[id].addTo(mapa);
      else mapa.removeLayer(camadasAmb[id]);
    });
  });
  mapa.on('click', function (e) {
    var ativas = [];
    ['chkUc', 'chkBacias', 'chkRios'].forEach(function (id) {
      var c = document.getElementById(id);
      if (c && c.checked && mapa.hasLayer(camadasAmb[id])) ativas.push(LAYERS_IDE[id]);
    });
    if (!ativas.length) return;
    var layers = ativas.join(',');
    var pt = mapa.latLngToContainerPoint(e.latlng);
    var sz = mapa.getSize();
    var sw = L.CRS.EPSG3857.project(mapa.getBounds().getSouthWest());
    var ne = L.CRS.EPSG3857.project(mapa.getBounds().getNorthEast());
    var url = IDE_WMS + '?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=' + layers +
      '&query_layers=' + layers + '&styles=&srs=EPSG:3857&bbox=' + [sw.x, sw.y, ne.x, ne.y].join(',') +
      '&width=' + sz.x + '&height=' + sz.y + '&x=' + Math.round(pt.x) + '&y=' + Math.round(pt.y) +
      '&info_format=application/json&feature_count=3';
    fetch(url).then(function (r) { return r.json(); }).then(function (gj) {
      if (!gj || !gj.features || !gj.features.length) return;
      var pr = gj.features[0].properties || {};
      var linhas = ['<b>Camada ambiental (IDE-Sisema)</b>'];
      var mostrados = 0;
      for (var k in pr) {
        if (mostrados >= 7) break;
        var v = pr[k];
        if (v === null || v === '' || typeof v === 'object') continue;
        linhas.push(esc(k) + ': ' + esc(String(v)));
        mostrados++;
      }
      if (linhas.length > 1) L.popup().setLatLng(e.latlng).setContent(linhas.join('<br>')).openOn(mapa);
    }).catch(function () {});
  });

  var NOMES_MUN_IBGE = { 3120904: 'Curvelo', 3119104: 'Corinto', 3131109: 'Inimutaba', 3143609: 'Morro da Garça', 3153202: 'Presidente Juscelino', 3104809: 'Augusto de Lima', 3109204: 'Buenópolis', 3136405: 'Joaquim Felício', 3160603: 'Santo Hipólito', 3125705: 'Felixlândia', 3169356: 'Três Marias', 3157609: 'Santa Fé de Minas', 3164209: 'São Romão', 3109402: 'Buritizeiro', 3135605: 'Jequitaí', 3138104: 'Lassance', 3151206: 'Pirapora', 3170800: 'Várzea da Palma' };
  mapa.on('click', function (e) {
    if (!mapa.hasLayer(camadasAmb.chkSigef)) return;
    var b = mapa.getBounds();
    var pt = mapa.latLngToContainerPoint(e.latlng);
    var sz = mapa.getSize();
    var url = 'https://geoportal.incra.gov.br/geoserver/wms?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetFeatureInfo' +
      '&LAYERS=geonode:sigef_geo&QUERY_LAYERS=geonode:sigef_geo&STYLES=&SRS=EPSG:4326' +
      '&BBOX=' + [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].join(',') +
      '&WIDTH=' + sz.x + '&HEIGHT=' + sz.y + '&X=' + Math.round(pt.x) + '&Y=' + Math.round(pt.y) +
      '&INFO_FORMAT=application/json&FEATURE_COUNT=1';
    fetch(url).then(function (r) { return r.json(); }).then(function (gj) {
      if (!gj || !gj.features || !gj.features.length) return;
      var pr = gj.features[0].properties || {};
      var linhas = ['<b>Fazenda certificada (SIGEF/INCRA)</b>'];
      if (pr.nome_area) linhas.push('<b>' + esc(String(pr.nome_area)) + '</b>');
      if (pr.codigo_imovel) linhas.push('Código do imóvel: ' + esc(String(pr.codigo_imovel)));
      if (pr.municipio_id) linhas.push('Município: ' + esc(NOMES_MUN_IBGE[pr.municipio_id] || ('cód. ' + pr.municipio_id)));
      if (pr.area_hectares) linhas.push('Área: ' + Number(pr.area_hectares).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' ha');
      if (pr.natureza) linhas.push('Natureza: ' + esc(String(pr.natureza)));
      if (pr.status) linhas.push('Situação: ' + esc(String(pr.status)));
      if (pr.registro_matricula) linhas.push('Matrícula: ' + esc(String(pr.registro_matricula)));
      if (pr.data_aprovacao) { var d = new Date(pr.data_aprovacao); if (!isNaN(d)) linhas.push('Certificada em: ' + d.toLocaleDateString('pt-BR')); }
      if (linhas.length > 1) L.popup().setLatLng(e.latlng).setContent(linhas.join('<br>')).openOn(mapa);
    }).catch(function () {});
  });

  document.getElementById('chkCar').addEventListener('change', function () {
    if (this.checked) camadaCar.addTo(mapa);
    else mapa.removeLayer(camadaCar);
  });
  mapa.on('click', function (e) {
    if (!mapa.hasLayer(camadaCar)) return;
    var p3857 = L.CRS.EPSG3857.project(e.latlng);
    var d = 60; // ~60 m em volta do clique
    var bbox = [p3857.x - d, p3857.y - d, p3857.x + d, p3857.y + d].join(',');
    var url = 'https://geoserver.car.gov.br/geoserver/sicar/wms?service=WMS&version=1.3.0' +
      '&request=GetFeatureInfo&layers=sicar:sicar_imoveis_mg&query_layers=sicar:sicar_imoveis_mg' +
      '&crs=EPSG:3857&bbox=' + bbox + '&width=101&height=101&i=50&j=50' +
      '&info_format=application/json&feature_count=1' +
      '&cql_filter=' + encodeURIComponent(FILTRO_CAR_MUNICIPIOS);
    fetch(url).then(function (r) { return r.json(); }).then(function (gj) {
      if (!gj.features || !gj.features.length) return;
      var pr = gj.features[0].properties || {};
      var linhas = ['<b>Imóvel rural (CAR)</b>'];
      if (pr.cod_imovel) linhas.push('Código: ' + pr.cod_imovel);
      if (pr.municipio) linhas.push('Município: ' + pr.municipio);
      if (pr.area) linhas.push('Área: ' + Number(pr.area).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' ha');
      if (pr.status_imovel) linhas.push('Situação: ' + pr.status_imovel);
      L.popup().setLatLng(e.latlng).setContent(linhas.join('<br>')).openOn(mapa);
    }).catch(function () {});
  });

  /* --------------- painel do responsável (solicitações + código) --------------- */






  /* --------------------- denúncias de balcão --------------------- */

  function htmlPopupBalcao(b, lat, lng, origem) {
    var h = '<div style="font-size:13px; line-height:1.45">';
    h += '<b>' + esc(b.protocolo) + '</b> — ' + esc(b.assunto) + '<br>';
    h += esc(b.municipio) + ' · GP ' + esc(b.gp) + '<br>';
    if (b.data) h += 'Recebida em ' + esc(b.data) + '<br>';
    if (b.endereco) h += '<b>Local:</b> ' + esc(b.endereco) + '<br>';
    if (b.denunciado) h += '<b>Denunciado:</b> ' + esc(b.denunciado) + '<br>';
    if (b.sintese) h += '<b>Síntese:</b> ' + esc(b.sintese) + '<br>';
    h += '<b>Status:</b> ' + esc(b.status || 'Recebida') + '<br>';
    var eaB = emAnd_('BALCÃO:' + b.protocolo);
    if (eaB && b.status !== 'Atendida') h += '<b>Em atendimento:</b> cartão programa de ' + dataBR_(eaB.data) + (eaB.equipe ? '<br><b>Equipe:</b> ' + esc(eaB.equipe) : '') + '<br>';
    h += historicoHtml_('BALCÃO:' + b.protocolo);
    if (b.dataAtendimento) {
      h += '<b>Atendimento:</b> ' + esc(b.dataAtendimento) +
        (b.resultado ? ' — ' + esc(b.resultado) : '') +
        (b.reds ? '<br><b>REDS:</b> ' + esc(b.reds) : '') +
        (b.ai ? '<br><b>AI:</b> ' + esc(b.ai) : '') +
        (b.responsavelAtend ? '<br><b>Responsável:</b> ' + esc(b.responsavelAtend) : '') + '<br>';
    }
    if (origem === 'SEDE') h += '<i>Local aproximado: sede do GP (denúncia sem coordenadas).</i><br>';
    else if (origem === 'ENDERECO') h += '<i>Local pelo endereço informado (aproximado).</i><br>';
    else if (origem === 'MANUAL') h += '<i>Local definido manualmente no mapa.</i><br>';
    if (b.pdf) h += '<a href="' + esc(b.pdf) + '" target="_blank" rel="noopener">Abrir PDF da denúncia</a><br>';
    if (b.anexo) h += '<a href="' + esc(b.anexo) + '" target="_blank" rel="noopener">Ver anexo</a><br>';
    if (lat !== null && lng !== null) {
      h += '<a href="https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng +
        '" target="_blank" rel="noopener">Traçar rota até o local</a><br>';
    }
    h += '<button class="acao" onclick="p4PainelBalcao(\'' + esc(b.protocolo) + '\')">Painel lateral</button> ';
    h += '<button class="acao" onclick="abrirRespostaBalcao(\'' + esc(b.protocolo) + '\')">Responder / ver atendimento</button>';
    if (b.status !== 'Atendida') {
      h += ' <button class="acao" onclick="adicionarCartaoDoMapa(\'BALCAO:' + esc(b.protocolo) + '\')">Adicionar ao cartão programa</button>';
    }
    h += htmlPoligonalEnviada();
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
      })
      .getBalcao(TOKEN);
  }

  function desenharBalcao() {
    camadaBalcao.clearLayers();
    marcadoresBalcao = {};
    var paraMapaBc = [];
    if (!grupSelecionado) {
      return;
    }
    var itens = balcaoItens.filter(function (b) {
      return grupSelecionado === 'TODOS' || b.gp === grupSelecionado;
    });
    itens = itens.filter(function (b) { return passaFiltroCartao_('BALCÃO:' + b.protocolo); });
    var sitB = situacaoFiltro();
    if (sitB === 'semlocal') {
      itens.filter(function (b) { return balcaoSemLocal_(b); }).forEach(function (b) {
        var sd = SEDES[b.gp];
        if (!sd) return;
        if (b.status === 'Atendida') {
          if (!finalizadaRecente_(b.dataAtendimento)) return;
          var mfB = marcadorFinalizadoSemLocal_(sd[0], sd[1], htmlPopupBalcao(b, sd[0], sd[1], 'SEDE'));
          mfB._demanda = { tipo: 'BALCAO', chave: b.protocolo, gp: b.gp };
          mfB.addTo(camadaBalcao);
          marcadoresBalcao[b.protocolo] = mfB;
          return;
        }
        registrarCartaoMapa('BALCAO:' + b.protocolo, {
          fonte: 'BALCÃO', codigo: b.protocolo, gp: b.gp || '', municipio: b.municipio || '',
          endereco: b.endereco || '', assunto: b.assunto || '',
          texto: 'ATENDER DENUNCIA DE BALCÃO ' + b.protocolo + ' (' + String(b.assunto || '').toUpperCase() + '), ' +
            (b.endereco || '') + ' - ' + String(b.municipio || '').toUpperCase(),
          minutos: 60
        });
        var m = marcadorArrastavel_(b, sd[0], sd[1], 'BALCAO', b.protocolo, htmlPopupBalcao(b, sd[0], sd[1], 'SEDE'));
        m._demanda = { tipo: 'BALCAO', chave: b.protocolo, gp: b.gp };
        m.addTo(camadaBalcao);
        marcadoresBalcao[b.protocolo] = m;
      });
      desenharPainelBalcao();
      return;
    }
    if (sitB === 'pendentes') itens = itens.filter(function (b) { return b.status !== 'Atendida' && !emAnd_('BALCÃO:' + b.protocolo); });
    if (sitB === 'andamento') itens = itens.filter(function (b) { return b.status !== 'Atendida' && !!emAnd_('BALCÃO:' + b.protocolo); });
    if (sitB === 'atendidos') itens = itens.filter(function (b) { return b.status === 'Atendida'; });
    if (!itens.length) {
      desenharPainelBalcao();
      return;
    }
    itens.forEach(function (b) {
          if (balcaoSemLocal_(b)) return;
          var lat = b.lat, lng = b.lng, origem = b.localOrigem || '';
          if (b.status !== 'Atendida') {
            registrarCartaoMapa('BALCAO:' + b.protocolo, {
              fonte: 'BALCÃO', codigo: b.protocolo, gp: b.gp || '', municipio: b.municipio || '',
              endereco: b.endereco || '', assunto: b.assunto || '',
              texto: 'ATENDER DENUNCIA DE BALCÃO ' + b.protocolo + ' (' + String(b.assunto || '').toUpperCase() + '), ' +
                (b.endereco || '') + ' - ' + String(b.municipio || '').toUpperCase(),
              minutos: 60
            });
          }
          if (lat !== null && lng !== null) {
            var eaBx = emAnd_('BALCÃO:' + b.protocolo);
            paraMapaBc.push({
              tipo: 'BALCAO', chave: b.protocolo, item: b, lat: lat, lng: lng, origem: origem,
              rotulo: b.protocolo + ' — ' + (b.status || 'Recebida') + (b.assunto ? ' · ' + b.assunto : ''),
              html: htmlPopupBalcao(b, lat, lng, origem),
              pendente: b.status !== 'Atendida' && !eaBx, andamento: !!eaBx && b.status !== 'Atendida'
            });
          }
    });
    agrupar_(paraMapaBc).forEach(function (g) {
      if (g.length === 1) {
        var it0 = g[0], b0 = it0.item;
        var corBc = b0.status === 'Atendida' ? '#2E7A4F' : (emAnd_('BALCÃO:' + b0.protocolo) ? '#ef6c00' : '#d32f2f');
        var m = L.circleMarker([it0.lat, it0.lng], {
          radius: 7, color: '#ffffff', weight: 1.5,
          fillColor: corBc,
          fillOpacity: it0.origem === 'SEDE' ? 0.65 : 0.9,
          dashArray: it0.origem === 'SEDE' ? '4 3' : null
        });
        selo_(m, 'BALCÃO ' + b0.protocolo, corBc);
        m.bindPopup(it0.html, { maxWidth: 320 });
        m._demanda = { tipo: 'BALCAO', chave: b0.protocolo, gp: b0.gp };
        m.addTo(camadaBalcao);
        marcadoresBalcao[b0.protocolo] = m;
      } else {
        var mg = marcadorGrupo_(g, g[0].lat, g[0].lng, '#6a1b9a');
        mg._demanda = { tipo: 'GRUPO', chave: '', gp: g[0].item.gp };
        g.forEach(function (it) { marcadoresBalcao[it.chave] = mg; });
        mg.addTo(camadaBalcao);
      }
    });
    desenharPainelBalcao();
  }

  /* --------------------- painel de denúncias de balcão --------------------- */
  var painelBalcaoAberto = false;
  function abrirPainelBalcao() {
    painelBalcaoAberto = true;
    document.getElementById('painelBalcao').style.display = 'block';
    desenharPainelBalcao();
  }
  function desenharPainelBalcao() {
    if (!painelBalcaoAberto) return;
    var filtro = document.getElementById('bcFiltroStatus').value;
    var doGp = balcaoItens.filter(function (b) {
      return !grupSelecionado || grupSelecionado === 'TODOS' || b.gp === grupSelecionado;
    });
    var itens = doGp.filter(function (b) { return !filtro || (b.status || 'Recebida') === filtro; });
    document.getElementById('bcGpNome').textContent = grupSelecionado ? grupSelecionado : 'Todos';
    var rec = doGp.filter(function (b) { return b.status !== 'Atendida'; }).length;
    var bcCont = document.getElementById('bcContadores');
    bcCont.className = 'kpis';
    bcCont.innerHTML =
      '<div class="contador-box kpi" data-filtro=""><b>' + doGp.length + '</b><span>Total</span></div>' +
      '<div class="contador-box kpi k-warn" data-filtro="Recebida"><b>' + rec + '</b><span>Recebidas (a atender)</span></div>' +
      '<div class="contador-box kpi k-ok" data-filtro="Atendida"><b>' + (doGp.length - rec) + '</b><span>Atendidas</span></div>';
    bcCont.querySelectorAll('[data-filtro]').forEach(function (k) {
      k.addEventListener('click', function () {
        document.getElementById('bcFiltroStatus').value = k.getAttribute('data-filtro');
        desenharPainelBalcao();
      });
    });
    var div = document.getElementById('listaBalcaoPainel');
    div.innerHTML = '';
    if (!itens.length) {
      div.innerHTML = '<p style="color:#777;font-size:13.5px;">Nenhuma denúncia neste filtro.</p>';
      return;
    }
    itens.forEach(function (b) {
      var at = b.status === 'Atendida';
      var el = document.createElement('div');
      el.className = 'bc-item resumo';
      var h = '<div class="cab"><span class="proto">' + esc(b.protocolo) + '</span>' +
        '<span class="pill ' + (at ? 'ok' : 'warn') + '">' + esc((b.status || 'Recebida').toUpperCase()) + '</span></div>';
      h += '<div>' + esc(b.assunto || '') + ' · ' + esc(b.municipio || '') + ' · GP ' + esc(b.gp || '') + '</div>';
      h += '<div class="bc-resumo-pe">Recebida em ' + esc(b.data || '') + ' <span class="bc-abrir">Detalhes ›</span></div>';
      el.innerHTML = h;
      el.addEventListener('click', function () { abrirDetalheBalcao(b.protocolo); });
      div.appendChild(el);
    });
    if (detalheBalcaoProto) {
      var atual = null;
      balcaoItens.forEach(function (x) { if (x.protocolo === detalheBalcaoProto) atual = x; });
      if (atual) preencherDetalheBalcao(atual);
    }
  }

  /* ------------- detalhe da denúncia de balcão (menu lateral) ------------- */
  var detalheBalcaoProto = null;
  function preencherDetalheBalcao(b) {
    var at = b.status === 'Atendida';
    document.getElementById('detProto').textContent = b.protocolo;
    var h = '<div class="det-linha"><span class="pill ' + (at ? 'ok' : 'warn') + '">' + esc((b.status || 'Recebida').toUpperCase()) + '</span></div>';
    h += '<div class="det-campo"><b>Assunto</b><span>' + esc(b.assunto || '') + '</span></div>';
    h += '<div class="det-campo"><b>Município</b><span>' + esc(b.municipio || '') + ' · GP ' + esc(b.gp || '') + '</span></div>';
    h += '<div class="det-campo"><b>Recebida em</b><span>' + esc(b.data || '') + '</span></div>';
    if (b.endereco) h += '<div class="det-campo"><b>Local</b><span>' + esc(b.endereco) + (b.localOrigem === 'SEDE' ? ' (pino na sede do GP)' : '') + '</span></div>';
    if (b.denunciado) h += '<div class="det-campo"><b>Denunciado</b><span>' + esc(b.denunciado) + '</span></div>';
    if (b.sintese) h += '<div class="det-campo"><b>Síntese</b><span>' + esc(b.sintese) + '</span></div>';
    var eaD = emAnd_('BALCÃO:' + b.protocolo);
    if (eaD && !at) h += '<div class="det-campo"><b>Em atendimento</b><span>Cartão programa de ' + dataBR_(eaD.data) + (eaD.equipe ? ' — Equipe: ' + esc(eaD.equipe) : '') + '</span></div>';
    if (at) {
      h += '<div class="det-campo"><b>Atendimento</b><span>' + esc(b.dataAtendimento || '') + (b.resultado ? ' — ' + esc(b.resultado) : '') + '</span></div>';
      if (b.reds) h += '<div class="det-campo"><b>REDS</b><span>' + esc(b.reds) + '</span></div>';
      if (b.ai) h += '<div class="det-campo"><b>Auto de infração</b><span>' + esc(b.ai) + '</span></div>';
      if (b.responsavelAtend) h += '<div class="det-campo"><b>Responsável</b><span>' + esc(b.responsavelAtend) + '</span></div>';
    }
    document.getElementById('detCorpo').innerHTML = h;
    var acoes = document.getElementById('detAcoes');
    acoes.innerHTML = '';
    if (b.pdf) {
      var a = document.createElement('a');
      a.href = b.pdf; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Abrir PDF';
      acoes.appendChild(a);
    }
    if (b.anexo) {
      var aAnx = document.createElement('a');
      aAnx.href = b.anexo; aAnx.target = '_blank'; aAnx.rel = 'noopener'; aAnx.textContent = 'Ver anexo';
      acoes.appendChild(aAnx);
    }
    var btnR = document.createElement('button');
    btnR.textContent = 'Responder / ver atendimento';
    btnR.addEventListener('click', function () { abrirRespostaBalcao(b.protocolo); });
    acoes.appendChild(btnR);
    if (!at) {
      var btnC = document.createElement('button');
      btnC.className = 'sec'; btnC.textContent = 'Adicionar ao cartão programa';
      btnC.addEventListener('click', function () { adicionarCartaoDoMapa('BALCAO:' + b.protocolo); });
      acoes.appendChild(btnC);
    }
  }
  function abrirDetalheBalcao(protocolo) {
    var b = null;
    balcaoItens.forEach(function (x) { if (x.protocolo === protocolo) b = x; });
    if (!b) return;
    detalheBalcaoProto = protocolo;
    preencherDetalheBalcao(b);
    document.getElementById('detalheBalcao').classList.add('aberto');
  }
  function fecharDetalheBalcao() {
    detalheBalcaoProto = null;
    document.getElementById('detalheBalcao').classList.remove('aberto');
  }
  document.getElementById('btnCsvBalcao').addEventListener('click', function () {
    var itens = balcaoItens.filter(function (b) {
      return !grupSelecionado || grupSelecionado === 'TODOS' || b.gp === grupSelecionado;
    });
    function cel(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
    var linhas = [['Protocolo', 'Data', 'Assunto', 'Município', 'GP', 'Endereço', 'Denunciado', 'Síntese', 'Status', 'Data atendimento', 'Resultado', 'REDS', 'AI', 'Responsável']];
    itens.forEach(function (b) {
      linhas.push([b.protocolo, b.data, b.assunto, b.municipio, b.gp, b.endereco, b.denunciado,
        b.sintese, b.status || 'Recebida', b.dataAtendimento, b.resultado, b.reds, b.ai, b.responsavelAtend]);
    });
    var csv = '﻿' + linhas.map(function (l) { return l.map(cel).join(';'); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'denuncias-balcao-' + (grupSelecionado && grupSelecionado !== 'TODOS' ? grupSelecionado : 'todos') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  });

  document.getElementById('btnFecharBalcao').addEventListener('click', function () {
    painelBalcaoAberto = false;
    fecharDetalheBalcao();
    document.getElementById('painelBalcao').style.display = 'none';
  });
  document.getElementById('btnFecharDetalhe').addEventListener('click', fecharDetalheBalcao);
  document.getElementById('btnVoltarDetalhe').addEventListener('click', fecharDetalheBalcao);
  window.p4PainelBalcao = function (protocolo) {
    if (mapa) mapa.closePopup();
    abrirDetalheBalcao(protocolo);
  };
  document.getElementById('bcFiltroStatus').addEventListener('change', desenharPainelBalcao);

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
        if (grupSelecionado) desenhar(false);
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
            interactive: false,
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
          mapa.invalidateSize();
          mapa.fitBounds(camadaLimites.getBounds().pad(0.02));
        } catch (e) { /* limites são opcionais; o mapa segue sem eles */ }
      })
      .withFailureHandler(function (erro) { falhaAcesso(erro); })
      .getLimites(TOKEN);

    carregarBalcao();
    carregarOficiosPins();
    carregarDenDduMapa();
    carregarEmAtendimento();
    carregarEfetivoFiltro_();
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

  /* --------------------- responder denúncia de balcão --------------------- */
  var respostaProtocolo = null;
  function abrirRespostaBalcao(protocolo) {
    var b = null;
    balcaoItens.forEach(function (x) { if (x.protocolo === protocolo) b = x; });
    if (!b) return;
    respostaProtocolo = protocolo;
    document.getElementById('rbProtocolo').textContent = protocolo;
    document.getElementById('rbResumo').innerHTML =
      '<b>' + esc(b.assunto) + '</b> — ' + esc(b.municipio) + ' · GP ' + esc(b.gp) + '<br>' +
      esc(b.endereco) + '<br>' + esc(b.sintese) + '<br><b>Status:</b> ' + esc(b.status || 'Recebida') +
      (b.pdf ? '<br><a href="' + esc(b.pdf) + '" target="_blank" rel="noopener">Abrir PDF da denúncia</a>' : '') +
      (b.anexo ? '<br><a href="' + esc(b.anexo) + '" target="_blank" rel="noopener">Ver anexo</a>' : '');
    document.getElementById('rbData').value = b.dataAtendimento ? dataISO_(String(b.dataAtendimento).substring(0, 10)) : '';
    document.getElementById('rbResultado').value = b.resultado || '';
    document.getElementById('rbReds').value = b.reds || '';
    document.getElementById('rbAi').value = b.ai || '';
    document.getElementById('rbResponsavel').value = b.responsavelAtend || '';
    document.getElementById('rbObs').value = b.obsAtendimento || '';
    document.getElementById('rbMsg').textContent = '';
    document.getElementById('rbErro').textContent = '';
    document.getElementById('painelRespBalcao').style.display = 'block';
  }
  document.getElementById('btnRbFechar').addEventListener('click', function () {
    document.getElementById('painelRespBalcao').style.display = 'none';
  });
  document.getElementById('btnRbSalvar').addEventListener('click', function () {
    if (!respostaProtocolo) return;
    var erro = document.getElementById('rbErro');
    var msg = document.getElementById('rbMsg');
    erro.textContent = ''; msg.textContent = '';
    var dados = {
      dataAtendimento: dataBR_(document.getElementById('rbData').value),
      resultado: document.getElementById('rbResultado').value,
      reds: document.getElementById('rbReds').value.trim(),
      ai: document.getElementById('rbAi').value.trim(),
      responsavel: document.getElementById('rbResponsavel').value.trim(),
      obs: document.getElementById('rbObs').value.trim()
    };
    if (!dados.dataAtendimento) { erro.textContent = 'Informe a data do atendimento.'; return; }
    if (!dados.resultado) { erro.textContent = 'Informe o resultado.'; return; }
    if (!dados.reds) { erro.textContent = 'Informe o REDS do atendimento.'; return; }
    if (!dados.responsavel) { erro.textContent = 'Informe o responsável pelo atendimento.'; return; }
    google.script.run
      .withSuccessHandler(function () {
        balcaoItens.forEach(function (x) {
          if (x.protocolo === respostaProtocolo) {
            x.status = 'Atendida'; x.dataAtendimento = dados.dataAtendimento;
            x.resultado = dados.resultado; x.reds = dados.reds; x.ai = dados.ai;
            x.responsavelAtend = dados.responsavel; x.obsAtendimento = dados.obs;
          }
        });
        desenharBalcao();
        msg.textContent = 'Denúncia finalizada. O pino ficou verde no mapa.';
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        erro.textContent = e.message;
      })
      .responderBalcao(TOKEN, respostaProtocolo, dados);
  });
  document.getElementById('btnRbReabrir').addEventListener('click', function () {
    if (!respostaProtocolo) return;
    var erro = document.getElementById('rbErro');
    var msg = document.getElementById('rbMsg');
    erro.textContent = ''; msg.textContent = '';
    google.script.run
      .withSuccessHandler(function () {
        balcaoItens.forEach(function (x) {
          if (x.protocolo === respostaProtocolo) x.status = 'Recebida';
        });
        desenharBalcao();
        document.getElementById('rbResumo').innerHTML =
          document.getElementById('rbResumo').innerHTML.replace(/<b>Status:<\/b> [^<]*/, '<b>Status:</b> Recebida');
        msg.textContent = 'Denúncia reaberta (voltou para Recebida).';
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        erro.textContent = e.message;
      })
      .responderBalcao(TOKEN, respostaProtocolo, { reabrir: true });
  });

  /* --------------------- pinos MP/PJ no mapa --------------------- */
  function carregarOficiosPins() {
    google.script.run
      .withSuccessHandler(function (lista) {
        oficiosItens = lista || [];
        oficioPorLinha = {};
        oficiosItens.forEach(function (o) { oficioPorLinha[o.linha] = o; });
        desenharMpPj();
      })
      .withFailureHandler(function (erro) { falhaAcesso(erro); })
      .getOficiosMapa(TOKEN, '');
  }
  function htmlPopupOficio(o, lat, lng, aprox) {
    var h = '<div style="font-size:13px; line-height:1.45">';
    h += '<b>Ofício ' + esc(o.orgao) + ' ' + esc(o.numero) + '</b> · GP ' + esc(o.gp) + '<br>';
    h += '<b>Status:</b> ' + esc(o.status) + '<br>';
    var eaO = emAnd_('OFÍCIO:' + o.numero);
    if (eaO && o.status !== 'Concluído') h += '<b>Em atendimento:</b> cartão programa de ' + dataBR_(eaO.data) + (eaO.equipe ? '<br><b>Equipe:</b> ' + esc(eaO.equipe) : '') + '<br>';
    h += historicoHtml_('OFÍCIO:' + o.numero);
    if (o.sintese) h += '<b>Síntese:</b> ' + esc(o.sintese) + '<br>';
    if (o.prazo) h += '<b>Prazo:</b> ' + esc(o.prazo) + '<br>';
    if (o.endereco) h += '<b>Local:</b> ' + esc(o.endereco) + '<br>';
    if (aprox) h += '<i>Local aproximado: sede do GP (ofício sem endereço localizado).</i><br>';
    if (o.anexo) h += '<a href="' + esc(o.anexo) + '" target="_blank" rel="noopener">Abrir pasta do ofício</a><br>';
    h += '<a href="https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng +
      '" target="_blank" rel="noopener">Traçar rota até o local</a><br>';
    h += '<button class="acao" onclick="abrirRespostaOficio(' + o.linha + ')">Responder / ver atendimento</button>';
    h += '<button class="acao" onclick="abrirOficioDoMapa(' + o.linha + ')">Abrir no painel</button>';
    if (o.status !== 'Concluído') {
      h += ' <button class="acao" onclick="adicionarCartaoDoMapa(\'OFICIO:' + o.linha + '\')">Adicionar ao cartão programa</button>';
    }
    h += htmlPoligonalEnviada();
    h += '</div>';
    return h;
  }
  function desenharMpPj() {
    if (typeof camadaMpPj === 'undefined') return;
    camadaMpPj.clearLayers();
    var paraMapaOf = [];
    if (situacaoFiltro() === 'semlocal') {
      if (!grupSelecionado) return;
      oficiosItens.forEach(function (o) {
        if (grupSelecionado !== 'TODOS' && o.gp !== grupSelecionado) return;
        if (!oficioSemLocal_(o)) return;
        if (!passaFiltroCartao_('OFÍCIO:' + o.numero)) return;
        if (o.status === 'Concluído') return;
        var sd = SEDES[o.gp];
        if (!sd) return;
        registrarCartaoMapa('OFICIO:' + o.linha, {
          fonte: 'OFÍCIO', codigo: o.numero, gp: o.gp || '', municipio: '', endereco: o.endereco || '', assunto: o.orgao || '',
          texto: 'ATENDER OFÍCIO ' + (o.orgao || '') + ' Nº ' + o.numero +
            (o.endereco ? ' - ' + o.endereco : '') + ' - GP ' + String(o.gp || '').toUpperCase(),
          minutos: 60
        });
        var m = marcadorArrastavel_(o, sd[0], sd[1], 'OFICIO', String(o.linha), htmlPopupOficio(o, sd[0], sd[1], true));
        m._demanda = { tipo: 'OFICIO', chave: String(o.linha), gp: o.gp };
        m.addTo(camadaMpPj);
      });
      return;
    }
    if (!grupSelecionado) return;
    var sitO = situacaoFiltro();
    oficiosItens.forEach(function (o) {
      if (grupSelecionado !== 'TODOS' && o.gp !== grupSelecionado) return;
      if (!passaFiltroCartao_('OFÍCIO:' + o.numero)) return;
      if (sitO === 'pendentes' && (o.status === 'Concluído' || emAnd_('OFÍCIO:' + o.numero))) return;
      if (sitO === 'andamento' && (o.status === 'Concluído' || !emAnd_('OFÍCIO:' + o.numero))) return;
      if (sitO === 'atendidos' && o.status !== 'Concluído') return;
      var lat = o.lat, lng = o.lng, aprox = false;
      if (lat === null || lat === undefined) return;
      if (o.status !== 'Concluído') {
        registrarCartaoMapa('OFICIO:' + o.linha, {
          fonte: 'OFÍCIO', codigo: o.numero, gp: o.gp || '', municipio: '', endereco: o.endereco || '', assunto: o.orgao || '',
          texto: 'ATENDER OFÍCIO ' + (o.orgao || '') + ' Nº ' + o.numero +
            (o.endereco ? ' - ' + o.endereco : '') + ' - GP ' + String(o.gp || '').toUpperCase(),
          minutos: 60
        });
      }
      var eaOx = emAnd_('OFÍCIO:' + o.numero);
      paraMapaOf.push({
        tipo: 'OFICIO', chave: String(o.linha), item: o, lat: lat, lng: lng, aprox: aprox,
        rotulo: (o.orgao || '') + ' ' + o.numero + ' — ' + o.status,
        html: htmlPopupOficio(o, lat, lng, aprox),
        pendente: o.status !== 'Concluído' && !eaOx, andamento: !!eaOx && o.status !== 'Concluído'
      });
    });
    agrupar_(paraMapaOf).forEach(function (g) {
      if (g.length === 1) {
        var it0 = g[0], o0 = it0.item;
        var corOf = o0.status === 'Concluído' ? '#2E7A4F' : (emAnd_('OFÍCIO:' + o0.numero) ? '#ef6c00' : '#d32f2f');
        var m = L.circleMarker([it0.lat, it0.lng], {
          radius: 7, color: '#ffffff', weight: 1.5,
          fillColor: corOf,
          fillOpacity: it0.aprox ? 0.65 : 0.9,
          dashArray: it0.aprox ? '4 3' : null
        });
        selo_(m, 'OFÍCIO ' + o0.numero, corOf);
        m.bindPopup(it0.html, { maxWidth: 320 });
        m._demanda = { tipo: 'OFICIO', chave: String(o0.linha), gp: o0.gp };
        m.addTo(camadaMpPj);
      } else {
        var mg = marcadorGrupo_(g, g[0].lat, g[0].lng, '#1565c0');
        mg._demanda = { tipo: 'GRUPO', chave: '', gp: g[0].item.gp };
        mg.addTo(camadaMpPj);
      }
    });
  }
  /* --------------------- DEN/DDU (PDFs importados da pasta) --------------------- */
  function carregarDenDduMapa() {
    google.script.run
      .withSuccessHandler(function (lista) {
        denDduItens = lista || [];
        desenharDenDdu();
      })
      .withFailureHandler(function (erro) { falhaAcesso(erro); })
      .getDenDduMapa(TOKEN, '');
  }
  function pdfIdDenDdu_(d) {
    var id = String((d && d.pdfId) || '').trim();
    if (!id && d && d.pdfUrl) {
      var m = String(d.pdfUrl).match(/\/file\/d\/([^/?#]+)/);
      if (m) id = m[1];
    }
    return id;
  }
  function urlDownloadPdfDenDdu_(d) {
    var id = pdfIdDenDdu_(d);
    return id ? 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(id) : '';
  }
  function htmlPopupDenDdu(d, lat, lng) {
    var chave = d.tipo + ':' + d.codigo;
    var fin = d.status === 'FINALIZADA';
    var h = '<div style="font-size:13px; line-height:1.45">';
    h += '<b>' + esc(d.tipo) + ' ' + esc(d.codigo) + '</b> · GP ' + esc(d.gp) + '<br>';
    h += '<b>Status:</b> ' + (fin ? 'Finalizada' : 'Pendente') + '<br>';
    var ea = emAnd_(chave);
    if (ea && !fin) h += '<b>Em atendimento:</b> cartão programa de ' + dataBR_(ea.data) + (ea.equipe ? '<br><b>Equipe:</b> ' + esc(ea.equipe) : '') + '<br>';
    h += historicoHtml_(chave);
    if (d.natureza) h += '<b>Natureza:</b> ' + esc(d.natureza) + '<br>';
    if (d.municipio) h += '<b>Município:</b> ' + esc(d.municipio) + (d.bairro ? ' · ' + esc(d.bairro) : '') + '<br>';
    if (d.endereco) h += '<b>Local:</b> ' + esc(d.endereco) + '<br>';
    if (d.referencia) h += '<b>Referência:</b> ' + esc(d.referencia) + '<br>';
    if (d.descricaoAcesso) h += '<b>Acesso:</b> ' + esc(d.descricaoAcesso) + '<br>';
    if (d.relato) h += '<b>Relato:</b> ' + esc(d.relato.length > 220 ? d.relato.slice(0, 220) + '…' : d.relato) + '<br>';
    if (d.dataCadastro) h += '<b>Cadastro:</b> ' + esc(d.dataCadastro) + '<br>';
    if (d.alertas) h += '<span style="color:#B3261E"><b>⚠ Importação:</b> ' + esc(d.alertas) + '</span><br>';
    var pdfId = pdfIdDenDdu_(d);
    var pdfUrl = d.pdfUrl || (pdfId ? 'https://drive.google.com/file/d/' + encodeURIComponent(pdfId) + '/view' : '');
    if (pdfUrl) h += '<a href="' + esc(pdfUrl) + '" target="_blank" rel="noopener">Abrir PDF da denúncia</a><br>';
    var urlDownloadPdf = urlDownloadPdfDenDdu_(d);
    if (urlDownloadPdf) h += '<a href="' + esc(urlDownloadPdf) + '" target="_blank" rel="noopener">Baixar PDF</a><br>';
    if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
      h += '<a href="https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng +
        '" target="_blank" rel="noopener">Traçar rota até o local</a><br>';
    }
    if (!fin) {
      h += '<button class="acao" onclick="adicionarCartaoDoMapa(\'' + chave + '\')">Adicionar ao cartão programa</button> ';
      h += '<button class="acao" onclick="p4FinalizarDenDdu(\'' + d.tipo + '\',\'' + esc(d.codigo) + '\',true)">Confirmar finalização</button>';
    } else {
      h += '<button class="acao" onclick="p4FinalizarDenDdu(\'' + d.tipo + '\',\'' + esc(d.codigo) + '\',false)">Reabrir</button>';
    }
    h += htmlPoligonalEnviada();
    h += '</div>';
    return h;
  }
  window.p4FinalizarDenDdu = function (tipo, codigo, finalizada) {
    google.script.run
      .withSuccessHandler(function () {
        denDduItens.forEach(function (x) {
          if (x.tipo === tipo && x.codigo === codigo) {
            x.status = finalizada ? 'FINALIZADA' : 'PENDENTE';
            if (finalizada) {
              var dn = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
              x.finalizadaEm = dn.getFullYear() + '-' + p2(dn.getMonth() + 1) + '-' + p2(dn.getDate()) +
                ' ' + p2(dn.getHours()) + ':' + p2(dn.getMinutes()) + ':' + p2(dn.getSeconds());
            } else x.finalizadaEm = '';
          }
        });
        var av = document.getElementById('aviso');
        av.textContent = tipo + ' ' + codigo + (finalizada ? ' finalizada.' : ' reaberta.');
        av.style.display = 'block';
        setTimeout(function () { av.style.display = 'none'; }, 3500);
        desenhar(false);
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        var av = document.getElementById('aviso');
        av.textContent = 'Erro: ' + erro.message;
        av.style.display = 'block';
        setTimeout(function () { av.style.display = 'none'; }, 5000);
      })
      .marcarFinalizadaDenDdu(TOKEN, tipo, codigo, finalizada);
  };
  function desenharDenDdu() {
    if (typeof camadaDenDdu === 'undefined') return;
    camadaDenDdu.clearLayers();
    marcadoresDenDdu = {};
    if (!grupSelecionado) return;
    var sit = situacaoFiltro();
    if (sit === 'semlocal') {
      denDduItens.forEach(function (d) {
        if (grupSelecionado !== 'TODOS' && d.gp !== grupSelecionado) return;
        if (!denDduSemLocal_(d)) return;
        if (!passaFiltroCartao_(d.tipo + ':' + d.codigo)) return;
        var sd = SEDES[d.gp];
        if (!sd) return;
        if (d.status === 'FINALIZADA') {
          if (!finalizadaRecente_(d.finalizadaEm)) return;
          var mfD = marcadorFinalizadoSemLocal_(sd[0], sd[1], htmlPopupDenDdu(d, null, null));
          mfD._demanda = { tipo: d.tipo, chave: d.codigo, gp: d.gp };
          mfD.addTo(camadaDenDdu);
          marcadoresDenDdu[d.tipo + ':' + d.codigo] = mfD;
          return;
        }
        registrarCartaoMapa(d.tipo + ':' + d.codigo, {
          fonte: d.tipo, codigo: d.codigo, gp: d.gp || '', municipio: d.municipio || '',
          endereco: d.endereco || '', assunto: d.natureza || '',
          pdfId: d.pdfId || '', pdfUrl: d.pdfUrl || '',
          texto: 'ATENDER DENUNCIA ' + d.tipo + ' ' + d.codigo + ', ' +
            (d.endereco ? d.endereco + ' - ' : '') + String(d.municipio || '').toUpperCase(),
          minutos: 60
        });
        var m = marcadorArrastavel_(d, sd[0], sd[1], d.tipo, d.codigo, htmlPopupDenDdu(d, null, null));
        m._demanda = { tipo: d.tipo, chave: d.codigo, gp: d.gp };
        m.addTo(camadaDenDdu);
        marcadoresDenDdu[d.tipo + ':' + d.codigo] = m;
      });
      return;
    }
    var paraMapaDd = [];
    denDduItens.forEach(function (d) {
      if (grupSelecionado !== 'TODOS' && d.gp !== grupSelecionado) return;
      var chave = d.tipo + ':' + d.codigo;
      if (!passaFiltroCartao_(chave)) return;
      var ea = emAnd_(chave);
      var fin = d.status === 'FINALIZADA';
      if (sit === 'pendentes' && (fin || ea)) return;
      if (sit === 'andamento' && (fin || !ea)) return;
      if (sit === 'atendidos' && !fin) return;
      if (denDduSemLocal_(d)) return;
      if (!fin) {
        registrarCartaoMapa(chave, {
          fonte: d.tipo, codigo: d.codigo, gp: d.gp || '', municipio: d.municipio || '',
          endereco: d.endereco || '', assunto: d.natureza || '',
          pdfId: d.pdfId || '', pdfUrl: d.pdfUrl || '',
          texto: 'ATENDER DENUNCIA ' + d.tipo + ' ' + d.codigo + ', ' +
            (d.endereco ? d.endereco + ' - ' : '') + String(d.municipio || '').toUpperCase(),
          minutos: 60
        });
      }
      paraMapaDd.push({
        tipo: d.tipo, chave: d.codigo, item: d, lat: d.lat, lng: d.lng,
        rotulo: d.tipo + ' ' + d.codigo + ' — ' + (fin ? 'Finalizada' : (ea ? 'Em atendimento' : 'Pendente')) + (d.municipio ? ' · ' + d.municipio : ''),
        html: htmlPopupDenDdu(d, d.lat, d.lng),
        pendente: !fin && !ea, andamento: !!ea && !fin
      });
    });
    agrupar_(paraMapaDd).forEach(function (g) {
      if (g.length === 1) {
        var it0 = g[0], d0 = it0.item;
        var ea0 = emAnd_(d0.tipo + ':' + d0.codigo);
        var corDd = d0.status === 'FINALIZADA' ? '#2E7A4F' : (ea0 ? '#ef6c00' : '#d32f2f');
        var m = L.circleMarker([it0.lat, it0.lng], {
          radius: 7, color: '#ffffff', weight: 1.5,
          fillColor: corDd,
          fillOpacity: 0.9
        });
        selo_(m, d0.tipo + ' ' + d0.codigo, corDd);
        m.bindPopup(it0.html, { maxWidth: 320 });
        m._demanda = { tipo: d0.tipo, chave: d0.codigo, gp: d0.gp };
        m.addTo(camadaDenDdu);
        marcadoresDenDdu[d0.tipo + ':' + d0.codigo] = m;
      } else {
        var mg = marcadorGrupo_(g, g[0].lat, g[0].lng, '#00897b');
        mg._demanda = { tipo: 'GRUPO', chave: '', gp: g[0].item.gp };
        g.forEach(function (it) { marcadoresDenDdu[it.item.tipo + ':' + it.chave] = mg; });
        mg.addTo(camadaDenDdu);
      }
    });
  }
  function abrirOficioDoMapa(linha) {
    var o = oficioPorLinha[linha];
    if (!o) return;
    document.getElementById('mpGpNome').textContent = o.gp || 'Todos';
    document.getElementById('painelMpPj').style.display = 'block';
    abrirOficioMapa(o);
  }
  function abrirRespostaOficio(linha) {
    var o = oficioPorLinha[linha];
    if (!o) return;
    abrirOficioMapa(o);
  }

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

  document.getElementById('btnFecharMpPj').addEventListener('click', function () {
    document.getElementById('editorOficioMapa').style.display = 'none';
    document.getElementById('painelMpPj').style.display = 'none';
  });
  function pillOficio_(o) {
    if (o.status === 'Concluído') return { cls: 'ok', txt: 'CONCLUÍDO' };
    var p = String(o.prazo || '').split('/');
    if (p.length === 3) {
      var venc = new Date(+p[2], +p[1] - 1, +p[0]);
      var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      var dias = Math.round((venc - hoje) / 86400000);
      if (dias < 0) return { cls: 'late', txt: 'EM ATRASO HÁ ' + (-dias) + 'd' };
      if (dias === 0) return { cls: 'warn', txt: 'VENCE HOJE' };
      if (dias <= 10) return { cls: 'warn', txt: 'VENCE EM ' + dias + 'd' };
      return { cls: 'info', txt: 'NO PRAZO · ' + dias + 'd' };
    }
    return { cls: 'neutro', txt: String(o.status || 'A atender').toUpperCase() };
  }
  function carregarOficiosMapa() {
    var div = document.getElementById('listaOficiosMapa');
    div.innerHTML = '<span style="color:#777; font-size:13px;">Carregando...</span>';
    google.script.run
      .withSuccessHandler(function (lista) {
        lista = lista || [];
        var atras = lista.filter(function (o) { return pillOficio_(o).cls === 'late'; }).length;
        var pend = lista.filter(function (o) { return o.status !== 'Concluído'; }).length;
        var conc = lista.length - pend;
        document.getElementById('mpKpis').innerHTML =
          '<div class="kpi"><b>' + lista.length + '</b><span>Total de ofícios</span></div>' +
          '<div class="kpi k-warn"><b>' + pend + '</b><span>A atender / em andamento</span></div>' +
          '<div class="kpi k-late"><b>' + atras + '</b><span>Em atraso</span></div>' +
          '<div class="kpi k-ok"><b>' + conc + '</b><span>Concluídos</span></div>';
        var status = document.getElementById('mpFiltroStatus').value;
        div.innerHTML = '';
        var itens = lista.filter(function (o) { return !status || o.status === status; });
        if (!itens.length) {
          div.innerHTML = '<span style="color:#777; font-size:13px;">Nenhum ofício neste grupamento/status.</span>';
          return;
        }
        itens.forEach(function (o) {
          var pl = pillOficio_(o);
          var b = document.createElement('div');
          b.className = 'oficio-item';
          var sint = String(o.sintese || '');
          if (sint.length > 110) sint = sint.slice(0, 110) + '…';
          b.innerHTML = '<b>' + esc(o.orgao) + ' ' + esc(o.numero) + '</b> ' +
            '<span class="pill ' + pl.cls + '">' + pl.txt + '</span>' +
            '<br><span class="sub2">Entrada: ' + esc(o.dataEntrada) +
            (o.prazo ? ' · Prazo: ' + esc(o.prazo) : '') + '</span>' +
            (sint ? '<br><span class="sub2">' + esc(sint) + '</span>' : '') +
            '<br><span class="sub2" style="color:#1565c0;font-weight:bold;">Detalhes ›</span>';
          b.addEventListener('click', function () { abrirOficioMapa(o); });
          div.appendChild(b);
        });
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        div.innerHTML = '<span style="color:#B3261E; font-size:13px;">Erro ao carregar: ' + esc(erro.message) + '</span>';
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
    v('mpEndereco', o && o.endereco);
    document.getElementById('mpStatus').value = o ? o.status : 'A atender';
    document.getElementById('mpStatus').disabled = !(window.P4_USER && window.P4_USER.admin);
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
      anexo: oficioMapaEditando ? (oficioMapaEditando.anexo || '') : '',
      endereco: document.getElementById('mpEndereco').value.trim(),
      lat: (oficioMapaEditando && document.getElementById('mpEndereco').value.trim() === (oficioMapaEditando.endereco || ''))
        ? (oficioMapaEditando.lat == null ? '' : oficioMapaEditando.lat) : '',
      lng: (oficioMapaEditando && document.getElementById('mpEndereco').value.trim() === (oficioMapaEditando.endereco || ''))
        ? (oficioMapaEditando.lng == null ? '' : oficioMapaEditando.lng) : ''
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
    var temAt = !!(o.dataAtendimento || o.reds || o.responsavel);
    var tudoAt = !!(o.dataAtendimento && o.reds && o.responsavel);
    if (temAt && !tudoAt) {
      document.getElementById('erroMpOficio').textContent = 'Para salvar o atendimento, preencha Data de atendimento, REDS e Responsável.';
      return;
    }
    if (tudoAt) o.status = 'Concluído';
    google.script.run
      .withSuccessHandler(function () {
        document.getElementById('msgMpOficio').textContent = 'Ofício salvo.';
        document.getElementById('editorOficioMapa').style.display = 'none';
        carregarOficiosMapa();
        carregarOficiosPins();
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
