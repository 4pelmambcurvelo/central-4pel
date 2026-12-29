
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
    var cor = v > 0 ? '#2E7A4F' : (v < 0 ? '#B3261E' : 'inherit');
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
  function urlDownloadPdfDenDdu_(d) {
    if (!d || (d.fonte !== 'DEN' && d.fonte !== 'DDU')) return '';
    var id = String(d.pdfId || '').trim();
    if (!id && d.pdfUrl) {
      var m = String(d.pdfUrl).match(/\/file\/d\/([^/?#]+)/);
      if (m) id = m[1];
    }
    return id ? 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(id) : '';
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

  /* ---------------- escala diária e relatório ---------------- */
  function dataBRdeISO_(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
  }

  function enviarPdfEscala_(tipo, arquivo, dados, aoConfirmar) {
    var leitor = new FileReader();
    leitor.onload = function () {
      var base64 = String(leitor.result || '').split(',')[1] || '';
      var corpo = { fn: 'enviarEscala', token: TOKEN, tipo: tipo, gp: gp(), nome: arquivo.name, base64: base64 };
      Object.keys(dados).forEach(function (k) { corpo[k] = dados[k]; });
      fetch(P4_API, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(corpo) })
        .then(function () { aoConfirmar(); }, function () { aoConfirmar(); });
    };
    leitor.readAsDataURL(arquivo);
  }

  function carregarEscalaDia() {
    var campo = document.getElementById('escData');
    if (!campo) return;
    if (!campo.value) campo.value = new Date().toISOString().slice(0, 10);
    var view = document.getElementById('escDiaView');
    view.innerHTML = '<span class="sub">Carregando...</span>';
    google.script.run
      .withSuccessHandler(function (r) {
        var e = r && r.escala;
        if (!e) { view.innerHTML = '<div class="item"><b>Sem escala enviada para este dia.</b></div>'; return; }
        var h = '<div class="item"><b>Escala de ' + esc(e.data) + '</b> · ' + esc(e.nome) + '<br>' +
          '<span class="sub">Enviada em ' + esc(e.enviadoEm) + (e.autor ? ' por ' + esc(e.autor) : '') + '</span><br>' +
          '<a href="' + esc(e.url) + '" target="_blank" rel="noopener">Abrir PDF</a></div>';
        if (e.resumo) {
          (e.resumo.blocos || []).forEach(function (b) {
            h += '<div class="item"><b>Turno ' + esc(b.turno) + '</b> (' + b.horas + 'h)';
            (b.equipes || []).forEach(function (eq) {
              h += '<br><b>' + esc(eq.nome) + '</b>' + (eq.viatura ? ' · Viatura ' + esc(eq.viatura) : '') + '<br>' +
                (eq.militares || []).map(function (m) {
                  return esc(m.matricula) + ' — ' + esc(m.nome) + (m.funcao ? ' (' + esc(m.funcao) + ')' : '');
                }).join('<br>');
            });
            h += '</div>';
          });
          h += '<div class="item"><b>Horas no dia (' + (e.resumo.totalMilitares || 0) + ' militares):</b><br>' +
            (e.resumo.militares || []).map(function (m) {
              return esc(m.nome) + ' — <b>' + m.horas + 'h</b>';
            }).join('<br>') + '</div>';
        }
        view.innerHTML = h;
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        view.innerHTML = '<div class="item">Erro ao carregar a escala.</div>';
      })
      .getEscalaDia(TOKEN, dataBRdeISO_(campo.value), gp());
  }

  function aguardarEscala_(nome, tent) {
    if (tent > 15) { document.getElementById('msgEscala').textContent = 'O envio não confirmou. Toque em "Ver o dia" para conferir.'; return; }
    setTimeout(function () {
      google.script.run
        .withSuccessHandler(function (r) {
          if (r && r.escala && r.escala.nome === nome) {
            document.getElementById('msgEscala').textContent = 'Escala salva e lida.';
            carregarEscalaDia();
          } else aguardarEscala_(nome, tent + 1);
        })
        .withFailureHandler(function () { aguardarEscala_(nome, tent + 1); })
        .getEscalaDia(TOKEN, dataBRdeISO_(document.getElementById('escData').value), gp());
    }, 3000);
  }

  function carregarRelatorios() {
    var div = document.getElementById('relLista');
    if (!div) return;
    google.script.run
      .withSuccessHandler(function (lista) {
        if (!lista || !lista.length) { div.innerHTML = '<div class="item">Nenhum relatório enviado.</div>'; return; }
        div.innerHTML = '';
        lista.forEach(function (r) {
          var d = document.createElement('div');
          d.className = 'item';
          d.innerHTML = '<b>Relatório ' + esc(r.periodo) + '</b> · ' + esc(r.nome) + '<br>' +
            '<span class="sub">Enviado em ' + esc(r.enviadoEm) + (r.autor ? ' por ' + esc(r.autor) : '') + '</span><br>';
          var b = document.createElement('button');
          b.className = 'btn';
          b.textContent = 'Auditar';
          b.addEventListener('click', function () { auditarRelatorioUi_(r.id); });
          var a = document.createElement('a');
          a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Abrir PDF';
          d.appendChild(b);
          d.appendChild(document.createTextNode(' '));
          d.appendChild(a);
          div.appendChild(d);
        });
      })
      .withFailureHandler(function (erro) { falhaAcesso(erro); })
      .getRelatorios(TOKEN, gp());
  }

  function aguardarRelatorio_(nome, tent) {
    if (tent > 15) { document.getElementById('msgRelatorio').textContent = 'O envio não confirmou. Atualize a lista em instantes.'; return; }
    setTimeout(function () {
      google.script.run
        .withSuccessHandler(function (lista) {
          var achou = (lista || []).some(function (r) { return r.nome === nome; });
          if (achou) {
            document.getElementById('msgRelatorio').textContent = 'Relatório salvo e lido.';
            carregarRelatorios();
          } else aguardarRelatorio_(nome, tent + 1);
        })
        .withFailureHandler(function () { aguardarRelatorio_(nome, tent + 1); })
        .getRelatorios(TOKEN, gp());
    }, 3000);
  }

  function auditarRelatorioUi_(idRel) {
    var div = document.getElementById('relAuditoria');
    div.innerHTML = '<div class="item">Auditando...</div>';
    google.script.run
      .withSuccessHandler(function (r) {
        var h = '<div class="item"><b>Auditoria — ' + esc(r.periodo) + '</b><br>' +
          'Dias com escala enviada: ' + r.diasComEscala +
          ' · Militares no relatório: ' + r.militaresRelatorio +
          ' · Militares nas escalas: ' + r.militaresEscalas + '<br>';
        if (r.diasSemEscala && r.diasSemEscala.length) h += '<b>Dias sem escala enviada:</b> ' + r.diasSemEscala.map(esc).join(', ') + '<br>';
        if (r.horasRelatorio && r.horasRelatorio.length) h += '<b>Horas do relatório:</b><br>' + r.horasRelatorio.map(function (x) { return esc(x.nome || x.matricula) + ' — ' + x.horas + 'h'; }).join('<br>') + '<br>';
        if (r.horasEscalas && r.horasEscalas.length) h += '<b>Horas somadas das escalas:</b><br>' + r.horasEscalas.map(function (x) { return esc(x.nome || x.matricula) + ' — ' + x.horas + 'h'; }).join('<br>') + '<br>';
        if (r.divergencias && r.divergencias.length) h += '<b>Divergências:</b><br>' + r.divergencias.map(esc).join('<br>');
        else if (!(r.diasSemEscala || []).length) h += '<b>Sem divergências.</b>';
        div.innerHTML = h + '</div>';
      })
      .withFailureHandler(function (erro) {
        if (falhaAcesso(erro)) return;
        div.innerHTML = '<div class="item">Erro na auditoria: ' + esc(String((erro && erro.message) || erro)) + '</div>';
      })
      .auditarRelatorio(TOKEN, idRel);
  }

  document.getElementById('btnVerEscala').addEventListener('click', carregarEscalaDia);
  document.getElementById('btnEnviarEscala').addEventListener('click', function () {
    var arq = document.getElementById('escArquivo').files[0];
    var iso = document.getElementById('escData').value;
    var msg = document.getElementById('msgEscala');
    if (!iso) { msg.textContent = 'Escolha a data da escala.'; return; }
    if (!arq) { msg.textContent = 'Escolha o PDF da escala.'; return; }
    if (arq.size > 8 * 1024 * 1024) { msg.textContent = 'Arquivo muito grande (máx. 8 MB).'; return; }
    msg.textContent = 'Enviando e lendo o PDF...';
    enviarPdfEscala_('ESCALA', arq, { data: dataBRdeISO_(iso) }, function () { aguardarEscala_(arq.name, 0); });
  });
  document.getElementById('btnEnviarRelatorio').addEventListener('click', function () {
    var arq = document.getElementById('relArquivo').files[0];
    var ini = document.getElementById('relIni').value, fim = document.getElementById('relFim').value;
    var msg = document.getElementById('msgRelatorio');
    if (!ini || !fim) { msg.textContent = 'Informe o período do relatório.'; return; }
    if (!arq) { msg.textContent = 'Escolha o PDF do relatório.'; return; }
    if (arq.size > 8 * 1024 * 1024) { msg.textContent = 'Arquivo muito grande (máx. 8 MB).'; return; }
    msg.textContent = 'Enviando e lendo o PDF...';
    enviarPdfEscala_('RELATORIO', arq, { periodoInicio: dataBRdeISO_(ini), periodoFim: dataBRdeISO_(fim) }, function () { aguardarRelatorio_(arq.name, 0); });
  });

  /* ---------------- escala mensal ---------------- */
  var MENSAL_CODIGOS = ['EQ1', 'EQ2', 'EQ3', 'GEP', 'MEI', 'SRA', 'F', 'FER'];
  var MENSAL_SERVICO = { EQ1: 1, EQ2: 1, EQ3: 1, GEP: 1, MEI: 1, SRA: 1 };
  /* Horas do turno PADRÃO por código (mesmos turnos da geração das
     diárias: equipes 07:00–17:00 = 10h; MEI 08:00–12:00 = 4h).
     F/FER = sem horas. */
  var MENSAL_HORAS = { EQ1: 10, EQ2: 10, EQ3: 10, GEP: 10, MEI: 4, SRA: 10 };
  /* Turno padrão (faixa) de cada equipe — é contra ele que a célula
     com turno escolhido é comparada pra ganhar o destaque de "fora
     do padrão". */
  var MENSAL_TURNO_PADRAO = { EQ1: '07:00-17:00', EQ2: '07:00-17:00', EQ3: '07:00-17:00', GEP: '07:00-17:00', MEI: '08:00-12:00', SRA: '07:00-17:00' };
  /* Presets do seletor de turno da paleta (faixas "HH:MM-HH:MM"). */
  var MENSAL_TURNO_PRESETS = ['04:00-14:00', '05:00-15:00', '06:00-16:00', '07:00-17:00', '08:00-18:00', '09:00-19:00', '10:00-20:00', '11:00-21:00', '12:00-22:00', '13:00-23:00', '14:00-00:00', '15:00-01:00', '16:00-02:00', '17:00-03:00', '18:00-04:00', '19:00-05:00', '20:00-06:00', '21:00-07:00', '22:00-08:00', '23:00-09:00', '00:00-10:00', '01:00-11:00', '02:00-12:00', '03:00-13:00', '07:00-15:00', '08:00-12:00', '13:00-17:00', '19:00-07:00'];
  /* Interligação com a Carga Horária (v33): getEscalaMensal devolve
     `carga` = lançamentos da aba HORAS do mês, por matrícula/dia
     ({ tipo, horas, inicio, fim }). Tipo diferente de SERVICO/EXTRA
     é AUSÊNCIA e BLOQUEIA a célula da grade. Abreviações dos tipos
     de ausência nesta tela (mapa próprio da Escala Mensal). */
  var MENSAL_ABREV_CH = { FERIAS: 'FER', LICENCA: 'LIC', ATESTADO: 'ATE', FERIADO: 'FRD', PREMIO: 'FPR', CURSO: 'CUR', VIAGEM: 'VIA', FOLGA: 'FOL', OUTRO: 'OUT' };
  function mensalEhAusenciaCh_(tipo) {
    return !!tipo && tipo !== 'SERVICO' && tipo !== 'EXTRA';
  }
  function mensalCargaDia_(mat, dia) {
    var dias = (mensalEstado.carga || {})[String(mat)] || {};
    return dias[String(dia)] || null;
  }
  /* Lançamento de AUSÊNCIA da Carga Horária naquele dia (ou null):
     é ele que bloqueia a célula — a ausência manda sobre a grade. */
  function mensalBloqueio_(mat, dia) {
    var cg = mensalCargaDia_(mat, dia);
    return (cg && mensalEhAusenciaCh_(cg.tipo)) ? cg : null;
  }
  /* Valor da célula (contrato com a API): "<CODIGO>" no turno padrão
     ou "<CODIGO>@<HH:MM>-<HH:MM>" com turno escolhido. Só código de
     equipe tem sufixo; F/FER nunca. O CÓDIGO é a parte antes do "@". */
  function mensalCodigoDe_(valor) {
    return String(valor || '').split('@')[0];
  }
  function mensalTurnoDe_(valor) {
    var v = String(valor || '');
    var i = v.indexOf('@');
    return i >= 0 ? v.slice(i + 1) : '';
  }
  /* Duração em horas de uma faixa "HH:MM-HH:MM"; turno que cruza a
     meia-noite (19:00-07:00) soma 24h no fim. Inválida → null. */
  function mensalDuracaoTurno_(turno) {
    var m = String(turno || '').match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    var ini = Number(m[1]) * 60 + Number(m[2]);
    var fim = Number(m[3]) * 60 + Number(m[4]);
    return ((fim - ini + 1440) % 1440) / 60;
  }
  /* Horas EFETIVAS de um valor de célula: o sufixo manda; sem sufixo,
     o padrão do código. Fora de serviço (F/FER/vazio) = 0. */
  function mensalHorasValor_(valor) {
    var cod = mensalCodigoDe_(valor);
    if (!MENSAL_SERVICO[cod]) return 0;
    var t = mensalTurnoDe_(valor);
    if (t) {
      var dur = mensalDuracaoTurno_(t);
      if (dur !== null) return dur;
    }
    return MENSAL_HORAS[cod] || 0;
  }
  function mensalFmtH_(h) {
    var v = Math.round((Number(h) || 0) * 10) / 10;
    return String(v).replace('.', ',');
  }
  /* Monta o valor da célula a partir do código + sufixo escolhidos:
     F/FER e código vazio nunca levam sufixo. */
  function mensalValorCelula_(cod, sufixo) {
    cod = String(cod || '');
    if (!cod) return '';
    if (!MENSAL_SERVICO[cod]) return cod;
    return sufixo ? cod + '@' + sufixo : cod;
  }
  function mensalCelulaHtml_(valor) {
    if (!valor) return '';
    var cod = mensalCodigoDe_(valor);
    var hh = mensalHorasValor_(valor);
    var turno = mensalTurnoDe_(valor);
    var alt = !!turno && turno !== (MENSAL_TURNO_PADRAO[cod] || '');
    return esc(cod) + (hh ? ' <span class="mh' + (alt ? ' alt' : '') + '">' + (alt ? '•' : '') + mensalFmtH_(hh) + 'h</span>' : '');
  }
  /* Conteúdo + classe + title da célula da grade, já com a
     interligação da Carga Horária: (1) dia de AUSÊNCIA na carga =
     célula bloqueada com a abreviação do tipo (a grade é ignorada);
     (2) com código na grade, a exibição da grade manda; (3) sem
     grade mas com SERVICO/EXTRA na carga, mostra só as horas
     lançadas lá ("8h CH"), como informação — não é editável aqui. */
  function mensalInfoCelula_(mat, dia, valor, fds) {
    var bloq = mensalBloqueio_(mat, dia);
    if (bloq) {
      return {
        html: '<span class="mbl">' + esc(MENSAL_ABREV_CH[bloq.tipo] || 'OUT') + '</span>',
        cls: 'mcel bloq' + (fds ? ' fds' : ''),
        title: 'Carga Horária: ' + bloq.tipo + ' — altere na tela da Carga Horária'
      };
    }
    if (valor) {
      return { html: mensalCelulaHtml_(valor), cls: 'mcel c-' + mensalCodigoDe_(valor) + (fds ? ' fds' : ''), title: '' };
    }
    var cg = mensalCargaDia_(mat, dia);
    if (cg && !mensalEhAusenciaCh_(cg.tipo)) {
      return {
        html: '<span class="mch">' + mensalFmtH_(cg.horas) + 'h CH</span>',
        cls: 'mcel ch' + (fds ? ' fds' : ''),
        title: 'Carga Horária: ' + cg.tipo + (cg.inicio && cg.fim ? ' ' + cg.inicio + '–' + cg.fim : '')
      };
    }
    return { html: '', cls: 'mcel' + (fds ? ' fds' : ''), title: '' };
  }
  function mensalNomeGrade_(m) {
    var ng = String((m && m.nomeGuerra) || '').trim();
    var nome = ng || String(m.nome).split(' ').slice(0, 2).join(' ');
    return (String(m.pg || '') + ' ' + nome).trim();
  }
  /* Rótulo HTML da linha do militar na grade (v35): o nome de
     mensalNomeGrade_ em cima e o NÚMERO DE POLÍCIA (matrícula do
     cadastro) em texto menor e cinza logo abaixo. Sem matrícula,
     mostra só o nome. mensalNomeGrade_ continua sendo o texto puro
     pros textos corridos (ex.: "ficaram fora" do Replicar no padrão). */
  function mensalRotuloGrade_(m) {
    var mat = String((m && m.matricula) || '').trim();
    return esc(mensalNomeGrade_(m)) + (mat ? '<span class="mmat">' + esc(mat) + '</span>' : '');
  }
  var MENSAL_LETRAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  var mensalEstado = { mes: '', grade: {}, carga: {}, avisoBloq: false, codigoSel: 'EQ1', turnoSel: '', turnoPers: { ini: '', fim: '' }, pintando: false, suja: false, atualizacao: '' };

  /* Sufixo de turno escolhido na paleta: '' = padrão da equipe;
     'pers' monta a faixa dos dois inputs de hora (só vale com
     início e fim preenchidos e diferentes). */
  function mensalSufixoAtual_() {
    var sel = mensalEstado.turnoSel || '';
    if (!sel) return '';
    if (sel === 'pers') {
      var p = mensalEstado.turnoPers || {};
      if (p.ini && p.fim && p.ini !== p.fim) return p.ini + '-' + p.fim;
      return '';
    }
    return sel;
  }

  function mensalInfoMes_(mesStr) {
    var p = String(mesStr || '').split('-');
    var ano = Number(p[0]), mes = Number(p[1]);
    if (!ano || !mes) return null;
    return { ano: ano, mes: mes, dias: new Date(ano, mes, 0).getDate() };
  }
  function mensalMesAnterior_(mesStr) {
    var info = mensalInfoMes_(mesStr);
    if (!info) return '';
    var d = new Date(info.ano, info.mes - 2, 1);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  }
  function mensalFeriado_(ano, mes, dia) {
    var FERIADOS_FIXOS = { '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência', '10-12': 'N. Sra. Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
    var chave = ('0' + mes).slice(-2) + '-' + ('0' + dia).slice(-2);
    if (FERIADOS_FIXOS[chave]) return FERIADOS_FIXOS[chave];
    var a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), hh = (19 * a + b - d - g + 15) % 30,
      ii = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * ii - hh - k) % 7,
      mm = Math.floor((a + 11 * hh + 22 * l) / 451), mesP = Math.floor((hh + l - 7 * mm + 114) / 31),
      diaP = ((hh + l - 7 * mm + 114) % 31) + 1;
    var alvo = new Date(ano, mes - 1, dia).getTime();
    var moveis = [[-48, 'Carnaval'], [-47, 'Carnaval'], [-2, 'Sexta-feira Santa'], [60, 'Corpus Christi']];
    for (var i = 0; i < moveis.length; i++) {
      var dt = new Date(ano, mesP - 1, diaP + moveis[i][0]);
      if (dt.getTime() === alvo) return moveis[i][1];
    }
    return '';
  }
  function mensalEhFds_(ano, mes, dia) {
    var ds = new Date(ano, mes - 1, dia).getDay();
    return ds === 0 || ds === 6;
  }
  function mensalReplicarSemana_(grade, diasNoMes) {
    Object.keys(grade || {}).forEach(function (mat) {
      var dias = grade[mat] || {};
      for (var d = 8; d <= diasNoMes; d++) {
        var cod = dias[String(d - 7)];
        if (cod) dias[String(d)] = cod; else delete dias[String(d)];
      }
    });
    return grade;
  }
  /* Replicar no padrão (v34): as equipes operacionais trabalham
     num ciclo de 14 dias — a semana seguinte à de referência é o
     ESPELHO da anterior (dia de serviço vira folga e vice-versa,
     mesmo código de equipe); a administração (SRA) é seg–sex em
     todas as semanas. Tudo por SEMANA DO CALENDÁRIO (seg–dom) e
     pelo DIA DA SEMANA real de cada data — nada de blocos
     posicionais de 7 dias a partir do dia 1.
     Por militar, a partir do que ELE já pintou no mês:
     - F ou FER pintado em QUALQUER dia (ou mistura de SRA com
       código de equipe, caso ambíguo) → fica FORA da replicação
       (nem limpo nem replicado) e volta em `fora` pro aviso.
     - Sem nada pintado → não é tocado (nem listado).
     - OPERACIONAL (só códigos de equipe): a semana de referência
       é a primeira semana do calendário com algum dia pintado com
       código de equipe. Fase 1 = conjunto dos dias da semana
       trabalhados nela; fase 2 = o complemento (os outros dias
       da semana). As semanas alternam a fase a partir da
       referência, nos DOIS sentidos (a semana anterior à
       referência é fase 2). Preenche SOMENTE dia vazio: recebe o
       código de equipe predominante dele na semana de referência
       (empate → o do primeiro dia de serviço) SE o dia da semana
       da data pertence ao conjunto da fase daquela semana; senão
       fica vazio. Dia preenchido aqui entra com o código PURO
       (turno padrão — estava vazio, não há valor pra copiar);
       dia já pintado NUNCA é sobrescrito nem apagado (a exceção
       dele manda, mesmo em dia de fase contrária).
     - ADMINISTRATIVO (só SRA): preenche os dias vazios de
       segunda a sexta (dia da semana real) de TODAS as semanas,
       com o sufixo predominante dos SRA já pintados (empate → o
       do primeiro dia; sem sufixo → código puro); sábado/domingo
       vazios ficam vazios.
     Dia bloqueado pela Carga Horária (ausência) NUNCA é escrito.
     Devolve { grade, op, adm, fora: [matricula], preenchidos }. */
  function mensalReplicarPadrao_(grade, carga, ano, mes, diasNoMes) {
    grade = grade || {};
    carga = carga || {};
    var res = { grade: grade, op: 0, adm: 0, fora: [], preenchidos: 0 };
    /* Semanas do calendário: pra cada dia, o dia da semana real
       (getDay: 0=dom..6=sáb) e a segunda-feira da sua semana
       (pode cair no mês anterior — é só a chave do grupo). */
    var dowDe = {}, iniDe = {}, inicios = [];
    for (var d0 = 1; d0 <= diasNoMes; d0++) {
      var dw0 = new Date(ano, mes - 1, d0).getDay();
      var in0 = d0 - ((dw0 + 6) % 7);
      dowDe[d0] = dw0;
      iniDe[d0] = in0;
      if (inicios.indexOf(in0) < 0) inicios.push(in0);
    }
    inicios.sort(function (a, b) { return a - b; });
    function bloqueado(mat, d) {
      var cg = (carga[mat] || {})[String(d)];
      return !!(cg && mensalEhAusenciaCh_(cg.tipo));
    }
    function ehEquipe(cod) { return !!MENSAL_SERVICO[cod] && cod !== 'SRA'; }
    Object.keys(grade).forEach(function (mat) {
      var dias = grade[mat] || {};
      var temFF = false, temSra = false, temEquipe = false;
      Object.keys(dias).forEach(function (ds) {
        var cod = mensalCodigoDe_(dias[ds]);
        if (cod === 'F' || cod === 'FER') temFF = true;
        else if (cod === 'SRA') temSra = true;
        else if (ehEquipe(cod)) temEquipe = true;
      });
      if (temFF || (temSra && temEquipe)) { res.fora.push(mat); return; }
      if (!temSra && !temEquipe) return;
      var d, cod, suf;
      if (temSra) {
        /* Administrativo: seg–sex em todas as semanas. */
        var contSuf = {}, sufSra = '', melhorSuf = -1;
        for (d = 1; d <= diasNoMes; d++) {
          if (mensalCodigoDe_(dias[String(d)] || '') !== 'SRA') continue;
          suf = mensalTurnoDe_(dias[String(d)]);
          contSuf[suf] = (contSuf[suf] || 0) + 1;
        }
        /* contSuf nasce em ordem cronológica: no empate fica o
           sufixo do primeiro dia pintado. */
        Object.keys(contSuf).forEach(function (s) {
          if (contSuf[s] > melhorSuf) { melhorSuf = contSuf[s]; sufSra = s; }
        });
        var valorSra = mensalValorCelula_('SRA', sufSra);
        for (d = 1; d <= diasNoMes; d++) {
          if (dowDe[d] === 0 || dowDe[d] === 6) continue;
          if (dias[String(d)] || bloqueado(mat, d)) continue;
          dias[String(d)] = valorSra;
          res.preenchidos++;
        }
        res.adm++;
        return;
      }
      /* Operacional: acha a semana de referência (a primeira do
         calendário com código de equipe pintado). */
      var refIni = null, refIdx = -1;
      for (var iw = 0; iw < inicios.length && refIni === null; iw++) {
        for (d = 1; d <= diasNoMes; d++) {
          if (iniDe[d] !== inicios[iw]) continue;
          if (ehEquipe(mensalCodigoDe_(dias[String(d)] || ''))) { refIni = inicios[iw]; refIdx = iw; break; }
        }
      }
      if (refIni === null) return;
      /* Fase 1 e código predominante, da semana de referência. */
      var fase1 = {}, contCod = {}, codFill = '';
      for (d = 1; d <= diasNoMes; d++) {
        if (iniDe[d] !== refIni) continue;
        cod = mensalCodigoDe_(dias[String(d)] || '');
        if (!ehEquipe(cod)) continue;
        fase1[dowDe[d]] = true;
        contCod[cod] = (contCod[cod] || 0) + 1;
      }
      var melhorCod = -1;
      /* contCod nasce em ordem cronológica: no empate fica o
         código do primeiro dia de serviço da referência. */
      Object.keys(contCod).forEach(function (c) {
        if (contCod[c] > melhorCod) { melhorCod = contCod[c]; codFill = c; }
      });
      /* Preenche os vazios do mês inteiro, semana a semana: a
         fase alterna a partir da referência (distância par =
         fase 1, ímpar = fase 2), nos dois sentidos. */
      for (d = 1; d <= diasNoMes; d++) {
        if (dias[String(d)] || bloqueado(mat, d)) continue;
        var dist = inicios.indexOf(iniDe[d]) - refIdx;
        var ehFase1 = (Math.abs(dist) % 2 === 0);
        var naFase = ehFase1 ? !!fase1[dowDe[d]] : !fase1[dowDe[d]];
        if (naFase) { dias[String(d)] = codFill; res.preenchidos++; }
      }
      res.op++;
    });
    return res;
  }
  function mensalAplicarAnterior_(gradeAnterior, matriculas, diasNoMes) {
    var nova = {};
    (matriculas || []).forEach(function (mat) {
      var ant = (gradeAnterior || {})[mat] || {};
      var dias = {};
      for (var d = 1; d <= diasNoMes; d++) {
        if (ant[String(d)]) dias[String(d)] = ant[String(d)];
      }
      if (Object.keys(dias).length) nova[mat] = dias;
    });
    return nova;
  }
  function mensalTotais_(grade, matriculas, ano, mes, diasNoMes, carga) {
    var porMilitar = {}, porDia = [], porDiaHoras = [], zero = [];
    var d, cod, hh;
    for (d = 1; d <= diasNoMes; d++) { porDia[d] = 0; porDiaHoras[d] = 0; }
    (matriculas || []).forEach(function (mat) {
      var dias = (grade || {})[mat] || {};
      var diasC = (carga || {})[mat] || {};
      var t = { servico: 0, horas: 0, folgas: 0, fds: 0, ausencias: 0, ausPorTipo: {} };
      for (d = 1; d <= diasNoMes; d++) {
        /* Dia de AUSÊNCIA na Carga Horária: a grade é ignorada —
           não conta serviço nem folga, só entra na contagem de
           ausências do militar (com a quebra por tipo). */
        var cg = diasC[String(d)];
        if (cg && mensalEhAusenciaCh_(cg.tipo)) {
          t.ausencias++;
          t.ausPorTipo[cg.tipo] = (t.ausPorTipo[cg.tipo] || 0) + 1;
          continue;
        }
        /* Serviço/folga/FDS olham só o CÓDIGO (antes do "@"); as
           horas somam a duração EFETIVA do valor (sufixo manda).
           As horas de SERVICO/EXTRA da carga NÃO entram aqui. */
        cod = mensalCodigoDe_(dias[String(d)] || '');
        if (MENSAL_SERVICO[cod]) {
          t.servico++; porDia[d]++;
          hh = mensalHorasValor_(dias[String(d)] || '');
          t.horas += hh;
          porDiaHoras[d] += hh;
          if (mensalEhFds_(ano, mes, d)) t.fds++;
        } else if (cod === 'F') t.folgas++;
      }
      porMilitar[mat] = t;
    });
    for (d = 1; d <= diasNoMes; d++) if (!porDia[d]) zero.push(d);
    return { porMilitar: porMilitar, porDia: porDia, porDiaHoras: porDiaHoras, zero: zero };
  }
  /* Texto da célula de totais do militar (+ "Ausências CH: N" só
     quando há ausência vinda da Carga Horária). */
  function mensalTotaisTexto_(tm) {
    tm = tm || {};
    var txt = 'Serviço: ' + (tm.servico || 0) + ' · Horas: ' + mensalFmtH_(tm.horas || 0) + 'h · Folgas: ' + (tm.folgas || 0) + ' · FDS: ' + (tm.fds || 0);
    if (tm.ausencias) txt += ' · Ausências CH: ' + tm.ausencias;
    return txt;
  }
  /* Quebra das ausências por tipo, pro title da célula de totais. */
  function mensalTotaisTitle_(tm) {
    var por = (tm && tm.ausPorTipo) || {};
    var ordem = ['FERIAS', 'LICENCA', 'ATESTADO', 'FERIADO', 'PREMIO', 'CURSO', 'VIAGEM', 'FOLGA', 'OUTRO'];
    var partes = [];
    ordem.forEach(function (tp) { if (por[tp]) partes.push(tp + ': ' + por[tp]); });
    Object.keys(por).forEach(function (tp) { if (ordem.indexOf(tp) < 0) partes.push(tp + ': ' + por[tp]); });
    return partes.length ? 'Ausências da Carga Horária — ' + partes.join(' · ') : '';
  }
  /* Total de dias de ausência puxados da Carga Horária no mês. */
  function mensalTotalBloqueados_() {
    var n = 0;
    var carga = mensalEstado.carga || {};
    Object.keys(carga).forEach(function (mat) {
      var dias = carga[mat] || {};
      Object.keys(dias).forEach(function (d) {
        if (dias[d] && mensalEhAusenciaCh_(dias[d].tipo)) n++;
      });
    });
    return n;
  }
  /* Grade que vai no salvarEscalaMensal: os dias bloqueados pela
     Carga Horária são EXCLUÍDOS do payload — a grade não carrega
     valor escondido por baixo da ausência. */
  function mensalGradeParaSalvar_() {
    var limpa = {};
    Object.keys(mensalEstado.grade || {}).forEach(function (mat) {
      var dias = mensalEstado.grade[mat] || {};
      var nd = {};
      Object.keys(dias).forEach(function (d) {
        if (mensalBloqueio_(mat, d)) return;
        if (dias[d]) nd[d] = dias[d];
      });
      if (Object.keys(nd).length) limpa[mat] = nd;
    });
    return limpa;
  }

  function mensalMilitares_() {
    return (efetivoDoGp || []).filter(function (m) {
      return m && m.matricula && m.nome && m.ativo !== false;
    });
  }
  function mensalMesAtual_() {
    var campo = document.getElementById('mesEscalaMensal');
    return mensalEstado.mes || (campo ? campo.value : '');
  }
  function mensalStatus_() {
    var el = document.getElementById('mensalStatus');
    if (!el) return;
    var txt = mensalEstado.atualizacao || 'Ainda não há gravação para este mês.';
    var nBloq = mensalTotalBloqueados_();
    if (nBloq) txt += ' · ' + nBloq + ' dias puxados da Carga Horária';
    if (mensalEstado.suja) txt += ' · alterações não salvas';
    el.textContent = txt;
  }
  function mensalTurnoUi_() {
    var sel = document.getElementById('mensalTurnoSel');
    if (sel) sel.disabled = !MENSAL_SERVICO[mensalEstado.codigoSel || ''];
    var box = document.getElementById('mensalTurnoPersBox');
    if (box) box.style.display = (mensalEstado.turnoSel === 'pers') ? '' : 'none';
  }
  function montarPaletaMensal_() {
    var pal = document.getElementById('mensalPaleta');
    if (!pal || pal.getAttribute('data-pronta')) return;
    pal.setAttribute('data-pronta', '1');
    var h = '<span class="sub" style="margin-right:2px">Código:</span>';
    MENSAL_CODIGOS.forEach(function (cod) {
      h += '<button type="button" class="pal-btn c-' + cod + (cod === mensalEstado.codigoSel ? ' sel' : '') + '" data-cod="' + cod + '">' + cod + '</button>';
    });
    h += '<button type="button" class="pal-btn pal-limpar" data-cod="">Limpar</button>';
    h += '<span class="sub" style="margin-left:10px">Turno:</span>';
    h += '<select id="mensalTurnoSel" class="mensal-turno-sel">';
    h += '<option value=""' + (!mensalEstado.turnoSel ? ' selected' : '') + '>Padrão da equipe</option>';
    MENSAL_TURNO_PRESETS.forEach(function (t) {
      h += '<option value="' + t + '"' + (mensalEstado.turnoSel === t ? ' selected' : '') + '>' + t.replace('-', '–') + ' (' + mensalFmtH_(mensalDuracaoTurno_(t)) + 'h)</option>';
    });
    h += '<option value="pers"' + (mensalEstado.turnoSel === 'pers' ? ' selected' : '') + '>Personalizado…</option>';
    h += '</select>';
    h += '<span class="mensal-turno-pers" id="mensalTurnoPersBox" style="display:none">'
      + '<input type="time" id="mensalTurnoIni" value="' + esc(mensalEstado.turnoPers.ini || '') + '"> – '
      + '<input type="time" id="mensalTurnoFim" value="' + esc(mensalEstado.turnoPers.fim || '') + '"></span>';
    pal.innerHTML = h;
    pal.querySelectorAll('.pal-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        mensalEstado.codigoSel = b.getAttribute('data-cod') || '';
        pal.querySelectorAll('.pal-btn').forEach(function (x) { x.classList.remove('sel'); });
        b.classList.add('sel');
        mensalTurnoUi_();
      });
    });
    var selT = document.getElementById('mensalTurnoSel');
    if (selT) selT.addEventListener('change', function () {
      mensalEstado.turnoSel = selT.value || '';
      mensalTurnoUi_();
    });
    [['mensalTurnoIni', 'ini'], ['mensalTurnoFim', 'fim']].forEach(function (par) {
      var inp = document.getElementById(par[0]);
      if (inp) inp.addEventListener('change', function () {
        mensalEstado.turnoPers[par[1]] = inp.value || '';
      });
    });
    mensalTurnoUi_();
  }
  function desenharGradeMensal() {
    montarPaletaMensal_();
    var t = document.getElementById('gradeMensal');
    if (!t) return;
    var info = mensalInfoMes_(mensalMesAtual_());
    if (!info) { t.innerHTML = ''; return; }
    var mils = mensalMilitares_();
    var mats = mils.map(function (m) { return String(m.matricula); });
    var tot = mensalTotais_(mensalEstado.grade, mats, info.ano, info.mes, info.dias, mensalEstado.carga);
    var d, ds, fn, fds;
    var h = '<thead><tr><th class="nome">Militar</th>';
    for (d = 1; d <= info.dias; d++) {
      ds = new Date(info.ano, info.mes - 1, d).getDay();
      fn = mensalFeriado_(info.ano, info.mes, d);
      fds = (ds === 0 || ds === 6);
      var cls = 'dcab' + (tot.zero.indexOf(d) >= 0 ? ' zero' : '') + (fn ? ' feriado' : '') + (fds ? ' fds' : '');
      h += '<th class="' + cls + '" data-dia="' + d + '" title="' + esc(fn || '') + '"><b>' + d + '</b><br><span>' + MENSAL_LETRAS[ds] + (fn ? '•' : '') + '</span></th>';
    }
    h += '<th class="tot">Totais</th></tr></thead><tbody>';
    mils.forEach(function (m) {
      var mat = String(m.matricula);
      var diasG = mensalEstado.grade[mat] || {};
      h += '<tr><td class="nome" title="' + esc(String(m.nome || '') + (String(m.matricula || '').trim() ? ' · ' + String(m.matricula).trim() : '')) + '">' + mensalRotuloGrade_(m) + '</td>';
      for (d = 1; d <= info.dias; d++) {
        var valor = diasG[String(d)] || '';
        var ci = mensalInfoCelula_(mat, d, valor, mensalEhFds_(info.ano, info.mes, d));
        h += '<td class="' + ci.cls + '" data-mat="' + esc(mat) + '" data-dia="' + d + '"' + (ci.title ? ' title="' + esc(ci.title) + '"' : '') + '>' + ci.html + '</td>';
      }
      var tm = tot.porMilitar[mat] || { servico: 0, horas: 0, folgas: 0, fds: 0, ausencias: 0, ausPorTipo: {} };
      var tmTit = mensalTotaisTitle_(tm);
      h += '<td class="totais" data-tot="' + esc(mat) + '"' + (tmTit ? ' title="' + esc(tmTit) + '"' : '') + '>' + mensalTotaisTexto_(tm) + '</td></tr>';
    });
    h += '</tbody><tfoot><tr><td class="nome">Em serviço no dia</td>';
    for (d = 1; d <= info.dias; d++) {
      h += '<td data-fdia="' + d + '">' + (tot.porDia[d] || 0) + (tot.porDiaHoras[d] ? ' · ' + mensalFmtH_(tot.porDiaHoras[d]) + 'h' : '') + '</td>';
    }
    h += '<td></td></tr></tfoot>';
    t.innerHTML = h;
  }
  function mensalRecalcular_() {
    var info = mensalInfoMes_(mensalMesAtual_());
    var t = document.getElementById('gradeMensal');
    if (!info || !t) return;
    var mats = mensalMilitares_().map(function (m) { return String(m.matricula); });
    var tot = mensalTotais_(mensalEstado.grade, mats, info.ano, info.mes, info.dias, mensalEstado.carga);
    mats.forEach(function (mat) {
      var el = t.querySelector('[data-tot="' + mat + '"]');
      var tm = tot.porMilitar[mat];
      if (el && tm) {
        el.textContent = mensalTotaisTexto_(tm);
        var tmTit = mensalTotaisTitle_(tm);
        if (tmTit) el.setAttribute('title', tmTit); else el.removeAttribute('title');
      }
    });
    for (var d = 1; d <= info.dias; d++) {
      var f = t.querySelector('[data-fdia="' + d + '"]');
      if (f) f.textContent = (tot.porDia[d] || 0) + (tot.porDiaHoras[d] ? ' · ' + mensalFmtH_(tot.porDiaHoras[d]) + 'h' : '');
      var cab = t.querySelector('th.dcab[data-dia="' + d + '"]');
      if (cab) cab.classList.toggle('zero', tot.zero.indexOf(d) >= 0);
    }
  }
  function mensalAplicar_(td) {
    var mat = td.getAttribute('data-mat'), dia = td.getAttribute('data-dia');
    /* Célula bloqueada pela Carga Horária (ausência no dia): clique
       e arrasto passam sem alterar nada; o aviso sai UMA vez por
       carregamento, na linha de mensagens da tela. */
    if (mensalBloqueio_(mat, dia)) {
      if (!mensalEstado.avisoBloq) {
        mensalEstado.avisoBloq = true;
        var msgB = document.getElementById('msgMensal');
        if (msgB) msgB.textContent = 'Dia bloqueado pela Carga Horária (férias etc.) — alteração é lá';
      }
      return;
    }
    /* O valor pintado é o código + o turno escolhido na paleta
       (sufixo "@HH:MM-HH:MM"); F/FER e a borracha nunca levam
       sufixo — quem monta isso é o mensalValorCelula_. */
    var valor = mensalValorCelula_(mensalEstado.codigoSel || '', mensalSufixoAtual_());
    if (!mensalEstado.grade[mat]) mensalEstado.grade[mat] = {};
    if (valor) mensalEstado.grade[mat][dia] = valor; else delete mensalEstado.grade[mat][dia];
    var info = mensalInfoMes_(mensalMesAtual_());
    var ci = mensalInfoCelula_(mat, dia, valor, !!(info && mensalEhFds_(info.ano, info.mes, Number(dia))));
    td.innerHTML = ci.html;
    td.className = ci.cls;
    if (ci.title) td.setAttribute('title', ci.title); else td.removeAttribute('title');
    mensalEstado.suja = true;
    mensalStatus_();
    mensalRecalcular_();
  }
  function carregarEscalaMensal() {
    var campo = document.getElementById('mesEscalaMensal');
    if (!campo || !campo.value) return;
    var mes = campo.value;
    var msg = document.getElementById('msgMensal');
    msg.textContent = 'Carregando...';
    p4Chamar('getEscalaMensal', [TOKEN, mes, gp()], function (r) {
      msg.textContent = '';
      mensalEstado.mes = mes;
      mensalEstado.grade = (r && r.grade) || {};
      mensalEstado.carga = (r && r.carga) || {};
      mensalEstado.avisoBloq = false;
      mensalEstado.suja = false;
      mensalEstado.atualizacao = (r && r.atualizadoEm)
        ? 'Última gravação: ' + r.atualizadoEm + (r.atualizadoPor ? ' por ' + r.atualizadoPor : '')
        : '';
      mensalStatus_();
      if (!mensalMilitares_().length && !efetivoCache.length) {
        carregarEfetivo(function () { desenharGradeMensal(); });
      }
      desenharGradeMensal();
    }, function (e) {
      if (falhaAcesso(e)) return;
      msg.textContent = 'Erro: ' + e.message;
    });
  }
  var gradeMensalEl = document.getElementById('gradeMensal');
  if (gradeMensalEl) {
    gradeMensalEl.addEventListener('mousedown', function (e) {
      var td = e.target && e.target.closest ? e.target.closest('td.mcel') : null;
      if (!td) return;
      e.preventDefault();
      mensalEstado.pintando = true;
      mensalAplicar_(td);
    });
    gradeMensalEl.addEventListener('mouseover', function (e) {
      if (!mensalEstado.pintando) return;
      var td = e.target && e.target.closest ? e.target.closest('td.mcel') : null;
      if (td) mensalAplicar_(td);
    });
    document.addEventListener('mouseup', function () { mensalEstado.pintando = false; });
  }
  document.getElementById('mesEscalaMensal').addEventListener('change', carregarEscalaMensal);
  document.getElementById('btnMensalReplicar').addEventListener('click', function () {
    var info = mensalInfoMes_(mensalMesAtual_());
    if (!info) return;
    mensalReplicarSemana_(mensalEstado.grade, info.dias);
    mensalEstado.suja = true;
    mensalStatus_();
    desenharGradeMensal();
    document.getElementById('msgMensal').textContent = 'Primeira semana replicada para o mês inteiro (ainda não salvo).';
  });
  document.getElementById('btnMensalPadrao').addEventListener('click', function () {
    var info = mensalInfoMes_(mensalMesAtual_());
    if (!info) return;
    if (!confirm('Replicar no padrão? A partir da semana de referência de cada militar, as semanas alternam: uma igual, a seguinte espelhada (quem trabalhava, folga; quem folgava, trabalha); SRA = seg–sex. Dia já pintado nunca é alterado e quem tem F/FER no mês fica fora.')) return;
    var r = mensalReplicarPadrao_(mensalEstado.grade, mensalEstado.carga, info.ano, info.mes, info.dias);
    var msg = document.getElementById('msgMensal');
    if (r.preenchidos) {
      mensalEstado.suja = true;
      mensalStatus_();
      desenharGradeMensal();
    }
    var txt = 'Padrão replicado (ainda não salvo): ' + r.op + ' operacionais, ' + r.adm + ' administrativos, ' + r.preenchidos + ' dias preenchidos.';
    if (r.fora.length) {
      var porMat = {};
      mensalMilitares_().forEach(function (m) { porMat[String(m.matricula)] = mensalNomeGrade_(m); });
      txt += ' Ficaram fora — confira na mão: ' + r.fora.map(function (mat) { return porMat[mat] || mat; }).join(', ') + '.';
    }
    msg.textContent = txt;
  });
  document.getElementById('btnMensalCopiarAnterior').addEventListener('click', function () {
    var mes = mensalMesAtual_();
    var ant = mensalMesAnterior_(mes);
    if (!ant) return;
    var msg = document.getElementById('msgMensal');
    msg.textContent = 'Carregando o mês anterior...';
    p4Chamar('getEscalaMensal', [TOKEN, ant, gp()], function (r) {
      var gAnt = (r && r.grade) || {};
      if (!Object.keys(gAnt).length) { msg.textContent = 'O mês anterior não tem grade salva.'; return; }
      var info = mensalInfoMes_(mes);
      var mats = mensalMilitares_().map(function (m) { return String(m.matricula); });
      mensalEstado.grade = mensalAplicarAnterior_(gAnt, mats, info.dias);
      mensalEstado.suja = true;
      mensalStatus_();
      desenharGradeMensal();
      msg.textContent = 'Grade de ' + ant.split('-')[1] + '/' + ant.split('-')[0] + ' copiada (ainda não salva).';
    }, function (e) {
      if (falhaAcesso(e)) return;
      msg.textContent = 'Erro: ' + e.message;
    });
  });
  document.getElementById('btnMensalLimpar').addEventListener('click', function () {
    if (!confirm('Limpar toda a grade deste mês? A limpeza só vale depois de Salvar.')) return;
    mensalEstado.grade = {};
    mensalEstado.suja = true;
    mensalStatus_();
    desenharGradeMensal();
    document.getElementById('msgMensal').textContent = 'Grade limpa (ainda não salvo).';
  });
  document.getElementById('btnSalvarMensal').addEventListener('click', function () {
    var msg = document.getElementById('msgMensal');
    msg.textContent = 'Salvando...';
    p4Chamar('salvarEscalaMensal', [TOKEN, { mes: mensalMesAtual_(), gp: gp(), grade: mensalGradeParaSalvar_() }], function (r) {
      mensalEstado.suja = false;
      mensalEstado.atualizacao = (r && r.atualizadoEm)
        ? 'Última gravação: ' + r.atualizadoEm + (r.atualizadoPor ? ' por ' + r.atualizadoPor : '')
        : 'Última gravação: agora há pouco';
      mensalStatus_();
      msg.textContent = 'Escala mensal salva.';
    }, function (e) {
      if (falhaAcesso(e)) return;
      msg.textContent = 'Erro: ' + e.message;
    });
  });
  document.getElementById('btnGerarDiarias').addEventListener('click', function () {
    if (!confirm('Gerar as escalas diárias deste mês a partir da grade SALVA? Os dias que já têm escala diária serão pulados e alterações não salvas não entram.')) return;
    var msg = document.getElementById('msgGerarDiarias');
    msg.textContent = 'Gerando...';
    p4Chamar('gerarEscalasDiariasDoMes', [TOKEN, { mes: mensalMesAtual_(), gp: gp() }], function (r) {
      r = r || {};
      var ger = r.gerados || [], ja = r.jaExiste || [], sem = r.semEfetivo || [];
      function listaBR(lista) { return lista.map(function (iso) { return dataBR(iso); }).join(', '); }
      var txt = ger.length + ' dias gerados · ' + ja.length + ' já existiam (pulados) · ' + sem.length + ' sem efetivo.';
      if (ger.length) txt += ' Gerados: ' + listaBR(ger) + '.';
      if (ja.length) txt += ' Já existiam: ' + listaBR(ja) + '.';
      if (sem.length) txt += ' Sem efetivo: ' + listaBR(sem) + '.';
      var bloqCarga = r.bloqueadosCarga || [];
      if (bloqCarga.length) {
        txt += ' Bloqueados pela Carga Horária: ' + bloqCarga.length + ' (' + bloqCarga.map(function (b) {
          return (b.nome || '') + ' em ' + dataBR(b.data) + ' — ' + (b.tipo || '');
        }).join('; ') + ').';
      }
      var cargaPartes = [];
      if (r.cargaLancados > 0) cargaPartes.push(r.cargaLancados + ' lançamentos criados');
      if (r.cargaAtualizados > 0) cargaPartes.push(r.cargaAtualizados + ' atualizados');
      if (r.cargaRemovidosCarga > 0) cargaPartes.push(r.cargaRemovidosCarga + ' removidos');
      if (r.cargaJaExistia > 0) cargaPartes.push(r.cargaJaExistia + ' já existiam (pulados)');
      if (cargaPartes.length) txt += ' Carga Horária: ' + cargaPartes.join(' · ') + '.';
      msg.textContent = txt;
    }, function (e) {
      if (falhaAcesso(e)) return;
      msg.textContent = 'Erro: ' + e.message;
    });
  });

  /* ---------------- navegação ---------------- */
  document.querySelectorAll('.abas button').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.abas button').forEach(function (x) { x.classList.remove('ativa'); });
      document.querySelectorAll('.aba').forEach(function (x) { x.classList.remove('ativa'); });
      b.classList.add('ativa');
      document.getElementById('aba-' + b.getAttribute('data-aba')).classList.add('ativa');
      var aba = b.getAttribute('data-aba');
      if (aba === 'viaturas') carregarViaturas();
      if (aba === 'escala') { carregarEscalaDia(); carregarRelatorios(); }
      if (aba === 'mensal') carregarEscalaMensal();
      if (aba === 'intendencia' && window.carregarIntendencia) carregarIntendencia();
      if (aba === 'efetivo') carregarEfetivo(function () {});
      if (aba === 'cartao') prepararCartao();
    });
  });
  document.getElementById('selGp').addEventListener('change', function () {
    GP = this.value;
    carregarHoras();
    carregarViaturas();
    carregarEscalaDia();
    carregarRelatorios();
    carregarEfetivo(function () {});
    prepararCartao();
    carregarEscalaMensal();
  });

  /* ---------------- carga horária ---------------- */
  var ABREV = { FERIAS: 'FER', FERIADO: 'FRD', PREMIO: 'FPR', LICENCA: 'LIC', FOLGA: 'FOL', ATESTADO: 'ATE', CURSO: 'CUR', VIAGEM: 'VIA', OUTRO: 'OUT' };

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
    var am = String(document.getElementById('mesHoras').value || '').split('-');
    var anoG = Number(am[0]), mesG = Number(am[1]) - 1;
    var LETRAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    var FERIADOS_FIXOS = { '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência', '10-12': 'N. Sra. Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
    function pascoa_(ano) {
      var a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4,
        f = Math.floor((b + 8) / 25), gg = Math.floor((b - f + 1) / 3), hh = (19 * a + b - d - gg + 15) % 30,
        ii = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * ii - hh - k) % 7,
        mm = Math.floor((a + 11 * hh + 22 * l) / 451), mes = Math.floor((hh + l - 7 * mm + 114) / 31),
        dia = ((hh + l - 7 * mm + 114) % 31) + 1;
      return new Date(ano, mes - 1, dia);
    }
    function feriadoNome_(ano, mes, dia) {
      var chave = ('0' + (mes + 1)).slice(-2) + '-' + ('0' + dia).slice(-2);
      if (FERIADOS_FIXOS[chave]) return FERIADOS_FIXOS[chave];
      var p = pascoa_(ano);
      var alvo = new Date(ano, mes, dia).getTime();
      var moveis = [[-48, 'Carnaval'], [-47, 'Carnaval'], [-2, 'Sexta-feira Santa'], [60, 'Corpus Christi']];
      for (var i = 0; i < moveis.length; i++) {
        var dt = new Date(p.getFullYear(), p.getMonth(), p.getDate() + moveis[i][0]);
        if (dt.getTime() === alvo) return moveis[i][1];
      }
      return '';
    }
    var h = '<tr><th class="nome"></th>';
    for (var dw = 1; dw <= r.diasNoMes; dw++) {
      var ds = new Date(anoG, mesG, dw).getDay();
      var fds = (ds === 0 || ds === 6);
      var fn = feriadoNome_(anoG, mesG, dw);
      h += '<th title="' + (fn || '') + '" style="font-size:9px;' +
        (fn ? 'color:#fff;background:#B3261E;' : (fds ? 'color:#B3261E;' : 'color:#6b675f;')) + '">' +
        LETRAS[ds] + (fn ? '•' : '') + '</th>';
    }
    h += '<th></th><th></th><th></th><th></th><th></th><th></th></tr>';
    h += '<tr><th class="nome">Militar</th>';
    for (var d = 1; d <= r.diasNoMes; d++) {
      var fn2 = feriadoNome_(anoG, mesG, d);
      h += '<th title="' + (fn2 || '') + '"' + (fn2 ? ' style="color:#B3261E;"' : '') + '>' + d + '</th>';
    }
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
      var ehAdm = !!(window.P4_USER && window.P4_USER.admin);
      var celSaldo = ehAdm
        ? '<td class="dia saldo-edit" data-mat="' + esc(m.matricula) + '" data-nome="' +
          esc(m.pg + ' ' + m.nome) + '" data-base="' + (m.saldoBaseAno || 0) +
          '" title="Editar o saldo anterior (abertura do ano)">' + fmtSaldo(m.saldoAnterior) + ' ✎</td>'
        : '<td>' + fmtSaldo(m.saldoAnterior) + '</td>';
      h += '<td>' + m.diasValidos + '</td>' + celSaldo +
        '<td class="resumo">' + fmtNum(m.total) +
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
    t.querySelectorAll('td.saldo-edit').forEach(function (td) {
      td.addEventListener('click', function () {
        abrirEditorSaldo(td.getAttribute('data-mat'), td.getAttribute('data-nome'),
          Number(td.getAttribute('data-base')) || 0);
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
  var saldoEditando = null;
  function abrirEditorSaldo(matricula, nome, base) {
    var ano = String(document.getElementById('mesHoras').value || '').split('-')[0];
    saldoEditando = { matricula: matricula, ano: ano };
    document.getElementById('editorSaldoTitulo').textContent =
      'Saldo anterior — ' + nome + ' (abertura de ' + ano + ')';
    document.getElementById('saldoBaseValor').value = base;
    document.getElementById('erroSaldoBase').textContent = '';
    document.getElementById('editorSaldo').style.display = 'block';
  }
  document.getElementById('btnSalvarSaldoBase').addEventListener('click', function () {
    if (!saldoEditando) return;
    var valor = Number(document.getElementById('saldoBaseValor').value) || 0;
    google.script.run
      .withSuccessHandler(function () {
        document.getElementById('editorSaldo').style.display = 'none';
        carregarHoras();
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        document.getElementById('erroSaldoBase').textContent = 'Erro: ' + e.message;
      })
      .salvarSaldoBase(TOKEN, saldoEditando.matricula, saldoEditando.ano, valor);
  });
  document.getElementById('btnFecharSaldoBase').addEventListener('click', function () {
    document.getElementById('editorSaldo').style.display = 'none';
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
              h += '<br><span style="color:#B3261E;font-weight:bold;">⚠ REVISÃO VENCIDA</span>';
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
  var efetivoDoGp = [];
  var militarSelecionado = null;
  function fmtDataBR_(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso || '');
  }
  function mostrarResumoMilitar(m) {
    militarSelecionado = m || null;
    var be = document.getElementById('btnEditarMilitar');
    if (be) be.disabled = !m;
    var box = document.getElementById('resumoMilitar');
    if (!box) return;
    if (!m) { box.innerHTML = ''; return; }
    var ex = m.extras || {};
    var fer = (ex.ferias || []).map(function (f) {
      return fmtDataBR_(f.inicio) + ' a ' + fmtDataBR_(f.fim) +
        (f.tipo === 'PREMIO' ? ' (prêmio)' : '');
    });
    var h = '<div class="item" style="cursor:default"><b>' + esc(m.pg) + ' ' +
      esc(m.nome) + '</b>' + (m.ativo ? '' : ' (inativo)') +
      '<br><span class="sub">Matrícula ' + esc(m.matricula) +
      (m.telefone ? ' · ' + esc(m.telefone) : '') + ' · ' +
      esc(m.regime || '') + '</span>' +
      '<br><span><b>Férias:</b> ' +
      (fer.length ? esc(fer.join('  ·  ')) : 'nenhum período lançado') + '</span>';
    var prox = [];
    (ex.tpb || []).forEach(function (e) {
      if (e.data) prox.push('TPB ' + e.bienio + ' em ' + fmtDataBR_(e.data));
    });
    (ex.apcaf || []).forEach(function (e) {
      if (e.data) prox.push('APCAF ' + e.ano + ' em ' + fmtDataBR_(e.data));
    });
    (ex.psopm || []).forEach(function (e) {
      if (e.data) prox.push('PSOPM ' + e.ano + ' em ' + fmtDataBR_(e.data));
    });
    if (prox.length) h += '<br><span class="sub">' + esc(prox.join('  ·  ')) + '</span>';
    h += '<span id="fichaFixos"></span><span id="fichaCautelas"></span>';
    box.innerHTML = h + '</div>';
    if (window.p4EquipamentosDaFicha) {
      p4EquipamentosDaFicha(String(m.matricula || '').replace(/\D/g, ''),
        document.getElementById('fichaFixos'), document.getElementById('fichaCautelas'));
    }
  }
  function carregarEfetivo(depois) {
    google.script.run
      .withSuccessHandler(function (lista) {
        efetivoCache = lista || [];
        efetivoDoGp = efetivoCache.filter(function (m) { return m.gp === gp(); });
        var sel = document.getElementById('selMilitar');
        if (!sel) return;
        sel.innerHTML = '<option value="">Selecione o militar…</option>';
        efetivoDoGp.forEach(function (m, i) {
          var o = document.createElement('option');
          o.value = i;
          o.textContent = m.pg + ' ' + m.nome + (m.ativo ? '' : ' (inativo)');
          sel.appendChild(o);
        });
        mostrarResumoMilitar(null);
        montarComandanteCartao();
        if (depois) depois();
      })
      .withFailureHandler(function (e) { falhaAcesso(e); })
      .getEfetivo(TOKEN, '');
  }
  var selMil = document.getElementById('selMilitar');
  if (selMil) selMil.addEventListener('change', function () {
    var i = this.value;
    mostrarResumoMilitar(i === '' ? null : efetivoDoGp[Number(i)]);
  });
  var btnEd = document.getElementById('btnEditarMilitar');
  if (btnEd) btnEd.addEventListener('click', function () {
    if (militarSelecionado) abrirMilitar(militarSelecionado);
  });
  /* ----- ficha: listas dinâmicas (TPB/APCAF/PSOPM, credenciamentos, cursos, férias) ----- */
  var fichaListas = { credenciamentos: [], cursos: [] };

  function opcoesPeriodo(tipo) {
    var h = '';
    var anoAtual = new Date().getFullYear();
    if (tipo === 'bienio') {
      for (var y = anoAtual - 2; y <= anoAtual + 6; y++) h += '<option value="' + y + '/' + (y + 1) + '">' + y + '/' + (y + 1) + '</option>';
    } else {
      for (var a = anoAtual - 2; a <= anoAtual + 6; a++) h += '<option value="' + a + '">' + a + '</option>';
    }
    return h;
  }
  function linhaPeriodo(tipo, periodo, data) {
    var div = document.createElement('div');
    div.className = 'fx-linha';
    div.innerHTML = '<select class="fx-periodo">' + opcoesPeriodo(tipo) + '</select>' +
      '<input type="date" class="fx-data" title="Data em que o militar vai realizar">' +
      '<button class="btn sec fx-x" type="button">✕</button>';
    div.querySelector('.fx-periodo').value = periodo || '';
    div.querySelector('.fx-data').value = data || '';
    div.querySelector('.fx-x').addEventListener('click', function () { div.remove(); });
    return div;
  }
  function montarPeriodos(idLista, tipo, entradas, chave) {
    var box = document.getElementById(idLista);
    box.innerHTML = '';
    (entradas || []).forEach(function (e) {
      box.appendChild(linhaPeriodo(tipo, e[chave], e.data));
    });
  }
  function lerPeriodos(idLista, chave) {
    var saida = [];
    document.getElementById(idLista).querySelectorAll('.fx-linha').forEach(function (div) {
      var item = {};
      item[chave] = div.querySelector('.fx-periodo').value;
      item.data = div.querySelector('.fx-data').value;
      var ag = div.getAttribute('data-agenda');
      if (ag) item.agendaId = ag;
      saida.push(item);
    });
    return saida;
  }
  function guardarAgendaIds(idLista, entradas) {
    var divs = document.getElementById(idLista).querySelectorAll('.fx-linha');
    (entradas || []).forEach(function (e, i) {
      if (divs[i] && e.agendaId) divs[i].setAttribute('data-agenda', e.agendaId);
    });
  }
  function renderChips(idLista, lista) {
    var box = document.getElementById(idLista);
    box.innerHTML = '';
    lista.forEach(function (txt, i) {
      var chip = document.createElement('span');
      chip.className = 'fx-chip';
      chip.innerHTML = esc(txt) + ' <button type="button" title="Remover">✕</button>';
      chip.querySelector('button').addEventListener('click', function () {
        lista.splice(i, 1);
        renderChips(idLista, lista);
      });
      box.appendChild(chip);
    });
  }
  function linhaFerias(f) {
    var div = document.createElement('div');
    div.className = 'fx-linha';
    div.innerHTML = '<select class="fx-ftipo"><option value="FERIAS">Férias</option>' +
      '<option value="PREMIO">Férias-prêmio</option></select>' +
      '<input type="date" class="fx-fini" title="Início">' +
      '<input type="date" class="fx-ffim" title="Fim">' +
      '<button class="btn sec fx-x" type="button">✕</button>';
    if (f) {
      div.querySelector('.fx-ftipo').value = f.tipo || 'FERIAS';
      div.querySelector('.fx-fini').value = f.inicio || '';
      div.querySelector('.fx-ffim').value = f.fim || '';
    }
    div.querySelector('.fx-x').addEventListener('click', function () { div.remove(); });
    return div;
  }
  function montarFerias(entradas) {
    var box = document.getElementById('listaFerias');
    box.innerHTML = '';
    (entradas || []).forEach(function (f) { box.appendChild(linhaFerias(f)); });
  }
  function lerFerias() {
    var saida = [];
    document.getElementById('listaFerias').querySelectorAll('.fx-linha').forEach(function (div) {
      saida.push({
        tipo: div.querySelector('.fx-ftipo').value,
        inicio: div.querySelector('.fx-fini').value,
        fim: div.querySelector('.fx-ffim').value
      });
    });
    return saida;
  }
  document.getElementById('btnAddTpb').addEventListener('click', function () {
    document.getElementById('listaTpb').appendChild(linhaPeriodo('bienio', '', ''));
  });
  document.getElementById('btnAddApcaf').addEventListener('click', function () {
    document.getElementById('listaApcaf').appendChild(linhaPeriodo('ano', '', ''));
  });
  document.getElementById('btnAddPsopm').addEventListener('click', function () {
    document.getElementById('listaPsopm').appendChild(linhaPeriodo('ano', '', ''));
  });
  document.getElementById('btnAddFerias').addEventListener('click', function () {
    document.getElementById('listaFerias').appendChild(linhaFerias(null));
  });
  document.getElementById('btnAddCred').addEventListener('click', function () {
    var inp = document.getElementById('novoCred');
    if (!inp.value.trim()) return;
    fichaListas.credenciamentos.push(inp.value.trim());
    inp.value = '';
    renderChips('listaCred', fichaListas.credenciamentos);
  });
  document.getElementById('btnAddCurso').addEventListener('click', function () {
    var inp = document.getElementById('novoCurso');
    if (!inp.value.trim()) return;
    fichaListas.cursos.push(inp.value.trim());
    inp.value = '';
    renderChips('listaCursos', fichaListas.cursos);
  });

  function abrirMilitar(m) {
    militarEditando = m || null;
    document.getElementById('editorMilitarTitulo').textContent =
      m ? 'Ficha — ' + m.pg + ' ' + m.nome : 'Novo militar';
    var v = function (id, val) { document.getElementById(id).value = val || ''; };
    v('mMatricula', m && m.matricula); v('mPg', m && m.pg); v('mNome', m && m.nome);
    v('mNomeGuerra', m && m.nomeGuerra);
    v('mTelefone', m && m.telefone); v('mCpf', m && m.cpf); v('mEndereco', m && m.endereco);
    document.getElementById('mRegime').value = m ? m.regime : 'OPERACIONAL';
    document.getElementById('mOrdem').value = (m && m.ordem && m.ordem !== 999) ? m.ordem : '';
    document.getElementById('mAtivo').checked = m ? m.ativo : true;
    var ex = (m && m.extras) || { tpb: [], apcaf: [], psopm: [], credenciamentos: [], cursos: [], ferias: [] };
    montarPeriodos('listaTpb', 'bienio', ex.tpb, 'bienio');
    guardarAgendaIds('listaTpb', ex.tpb);
    montarPeriodos('listaApcaf', 'ano', ex.apcaf, 'ano');
    guardarAgendaIds('listaApcaf', ex.apcaf);
    montarPeriodos('listaPsopm', 'ano', ex.psopm, 'ano');
    guardarAgendaIds('listaPsopm', ex.psopm);
    fichaListas.credenciamentos = (ex.credenciamentos || []).slice();
    var cursosIni = (ex.cursos || []).slice();
    if (!cursosIni.length && m && m.cursos) {
      cursosIni = String(m.cursos).split(/;|\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    }
    fichaListas.cursos = cursosIni;
    renderChips('listaCred', fichaListas.credenciamentos);
    renderChips('listaCursos', fichaListas.cursos);
    document.getElementById('novoCred').value = '';
    document.getElementById('novoCurso').value = '';
    montarFerias(ex.ferias);
    document.getElementById('mSenhaStatus').textContent = !m ? 'Novo militar — ele cria a senha no 1º acesso.' :
      (m.temSenha ? 'Senha definida — ele entra com a matrícula (ou CPF) e a senha.' : 'Sem senha — ele cria no 1º acesso com a matrícula.');
    document.getElementById('mSenhaNova').value = '';
    document.getElementById('mLimparSenha').checked = false;
    document.getElementById('msgMilitar').textContent = '';
    document.getElementById('erroMilitar').textContent = '';
    document.getElementById('editorMilitar').style.display = 'block';
  }
  document.getElementById('btnNovoMilitar').addEventListener('click', function () { abrirMilitar(null); });
  try {
    if (localStorage.getItem('p4_login_tipo') === 'cpf') {
      document.getElementById('blocoMinhaSenha').style.display = '';
    }
  } catch (e) {}
  document.getElementById('btnMinhaSenha').addEventListener('click', function () {
    var atual = document.getElementById('msAtual').value;
    var nova = document.getElementById('msNova').value;
    var msg = document.getElementById('msgMinhaSenha');
    if (!atual || nova.length < 4) {
      msg.textContent = 'Informe a senha atual e a nova (mín. 4 caracteres).';
      return;
    }
    google.script.run
      .withSuccessHandler(function (r) {
        if (r && r.token && window.p4SalvarToken) p4SalvarToken(r.token);
        document.getElementById('msAtual').value = '';
        document.getElementById('msNova').value = '';
        msg.textContent = 'Senha trocada.';
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        msg.textContent = e.message;
      })
      .alterarMinhaSenha(TOKEN, atual, nova);
  });
  document.getElementById('btnFecharMilitar').addEventListener('click', function () {
    document.getElementById('editorMilitar').style.display = 'none';
  });
  document.getElementById('btnSalvarMilitar').addEventListener('click', function () {
    var g = function (id) { return document.getElementById(id).value.trim(); };
    var m = {
      linha: militarEditando ? militarEditando.linha : null,
      matricula: g('mMatricula'), pg: g('mPg'), nome: g('mNome'), nomeGuerra: g('mNomeGuerra'), gp: gp(),
      telefone: g('mTelefone'), cpf: g('mCpf'), endereco: g('mEndereco'),
      ordem: g('mOrdem'), regime: document.getElementById('mRegime').value,
      ativo: document.getElementById('mAtivo').checked,
      senhaNova: g('mSenhaNova'),
      limparSenha: document.getElementById('mLimparSenha').checked,
      extras: {
        tpb: lerPeriodos('listaTpb', 'bienio'),
        apcaf: lerPeriodos('listaApcaf', 'ano'),
        psopm: lerPeriodos('listaPsopm', 'ano'),
        credenciamentos: fichaListas.credenciamentos.slice(),
        cursos: fichaListas.cursos.slice(),
        ferias: lerFerias()
      }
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
  function montarComandanteCartao() {
    var sel = document.getElementById('cComandante');
    if (!sel) return;
    var atual = sel.value;
    sel.innerHTML = '';
    var op0 = document.createElement('option');
    op0.value = '';
    op0.textContent = 'Selecione o comandante...';
    sel.appendChild(op0);
    efetivoCache.filter(function (m) { return m.gp === gp() && m.ativo; })
      .sort(function (a, b) { return rankPg(a.pg) - rankPg(b.pg); })
      .forEach(function (m) {
        var op = document.createElement('option');
        op.value = m.pg + ' ' + m.nome;
        op.textContent = m.pg + ' ' + m.nome;
        // Matrícula junto da opção: é o vínculo do cartão com a
        // equipe no app de campo (a API grava nos itens do cartão).
        op.dataset.matricula = m.matricula || '';
        sel.appendChild(op);
      });
    if (atual) sel.value = atual;
  }
  function comandanteCartao() {
    var sel = document.getElementById('cComandante');
    return sel ? sel.value : '';
  }
  // Matrícula de um comandante pelo valor do select ("PG NOME"),
  // resolvida no efetivo do GP (a mesma lista que alimenta o select,
  // inclusive pros comandantes escolhidos no modal do mapa).
  // "PG NOME" repetido no mesmo GP devolve '' — sem chute: a API
  // tenta a mesma resolução e o app cai na escolha manual.
  function matriculaPorNomeComandante(nomeCmd) {
    if (!nomeCmd) return '';
    var achados = [];
    efetivoCache.forEach(function (m) {
      if (m.gp !== gp() || !m.ativo || !m.matricula) return;
      if ((m.pg + ' ' + m.nome) === nomeCmd) achados.push(m.matricula);
    });
    return achados.length === 1
      ? String(achados[0]).replace(/\D/g, '') : '';
  }
  function comandanteMatriculaCartao() {
    var sel = document.getElementById('cComandante');
    if (!sel || !sel.value) return '';
    var op = sel.options[sel.selectedIndex];
    if (op && op.dataset && op.dataset.matricula) {
      return String(op.dataset.matricula).replace(/\D/g, '');
    }
    return matriculaPorNomeComandante(sel.value);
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
    montarComandanteCartao();
    carregarOperacoesCartao();
    carregarOrientacoesCartao();
    if (pendentesDoMapa.length) {
      pendentesDoMapa.forEach(function (d) {
        var ja = selecionadasCartao.some(function (x) { return x.fonte === d.fonte && x.codigo === d.codigo && (x.data || '') === (d.data || ''); });
        if (!ja) { d.comandante = comandanteCartao() || d.comandante || ''; selecionadasCartao.push(d); sugerirHorarioCartao(d); }
      });
      pendentesDoMapa = [];
    }
    manuaisCartao = [];
    var r = document.getElementById('cResultadosBusca');
    if (r) r.innerHTML = '';
    var m = document.getElementById('msgBuscaDemanda');
    if (m) m.textContent = '';
    desenharSelecionadasCartao();
    carregarCartaoSalvo();
  }
  function minDe_(hhmm) {
    var p = String(hhmm || '').split(':');
    return (Number(p[0]) || 0) * 60 + (Number(p[1]) || 0);
  }
  function hhmmDe_(min) {
    min = ((Math.round(min) % 1440) + 1440) % 1440;
    return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2);
  }
  function guardarHorariosCartao() {
    document.querySelectorAll('.c-ini').forEach(function (inp) {
      var i = Number(inp.getAttribute('data-i'));
      if (selecionadasCartao[i]) selecionadasCartao[i].inicio = inp.value;
    });
    document.querySelectorAll('.c-fim').forEach(function (inp) {
      var i = Number(inp.getAttribute('data-i'));
      if (selecionadasCartao[i]) selecionadasCartao[i].fim = inp.value;
    });
    document.querySelectorAll('.c-y').forEach(function (inp) {
      var i = Number(inp.getAttribute('data-i'));
      if (selecionadasCartao[i]) selecionadasCartao[i].yTexto = inp.value;
    });
    selecionadasCartao.forEach(function (d) {
      if (d.inicio && d.fim) d.minutos = Math.max(15, minDe_(d.fim) - minDe_(d.inicio));
    });
  }
  // Etapa 2 do app de campo: o campo Y continua texto livre (só MC) e
  // continua compondo o texto pro SIDS do mesmo jeito. Além disso, o
  // digitado viaja estruturado no payload (natureza normalizada pra
  // lista oficial + qtd, padrão 1; "12.001 x2" = Y12001 ×2), pra API
  // gravar na CARTOES_ITENS e o app exibir a operação do cartão.
  function estruturarY_(yTexto) {
    var s = String(yTexto || '').trim();
    if (!s) return { natureza: '', qtd: '' };
    var qtd = 1;
    var mq = s.match(/[x×]\s*(\d+)\s*$/i);
    if (mq) { qtd = Math.max(1, parseInt(mq[1], 10) || 1); s = s.slice(0, mq.index).trim(); }
    var limpo = s.toUpperCase().replace(/\s+/g, '');
    var m = limpo.match(/^([YA])?(\d{2})\.?(\d{3})$/);
    var natureza = limpo;
    if (m) {
      var prefixo = m[1] || 'Y';
      var semPonto = prefixo + m[2] + m[3];
      var comPonto = prefixo + m[2] + '.' + m[3];
      var oficiais = ['Y02002', 'Y11001', 'Y12001', 'Y12012', 'Y12013',
        'Y07.001', 'Y07.002', 'Y07.014', 'A19.000'];
      natureza = oficiais.indexOf(semPonto) >= 0 ? semPonto
        : (oficiais.indexOf(comPonto) >= 0 ? comPonto : limpo);
    }
    return { natureza: natureza, qtd: qtd };
  }
  // Edição de UMA equipe por vez (v58): a lista selecionadasCartao é
  // compartilhada por data, mas cada demanda guarda o comandante da
  // equipe dela (carimbado na inclusão ou no write-back do Gerar).
  // A tela de edição mostra/gera só as demandas da equipe selecionada
  // no select de comandante; demanda sem carimbo aparece em qualquer
  // equipe (ainda não foi atribuída a nenhuma).
  function daEquipeSelecionada_(d) {
    var dataSel = dataCartaoAtual();
    if (d.data && dataSel && d.data !== dataSel) return false;
    var cmd = comandanteCartao();
    return !d.comandante || !cmd || d.comandante === cmd;
  }
  function sugerirHorarioCartao(d) {
    if (d.inicio && d.fim) return;
    var dataSel = dataCartaoAtual();
    var base = document.getElementById('cInicio').value || '07:00';
    selecionadasCartao.forEach(function (x) {
      if (x !== d && (!x.data || !dataSel || x.data === dataSel) && x.fim &&
          (!x.comandante || !d.comandante || x.comandante === d.comandante)) base = x.fim;
    });
    d.inicio = base;
    d.fim = hhmmDe_(minDe_(base) + 60);
    d.minutos = 60;
  }
  function publicarCartaoEmCurso_() {
    var lista = [];
    selecionadasCartao.forEach(function (d) {
      if (d.fonte && d.codigo) lista.push({ fonte: d.fonte, codigo: String(d.codigo), data: d.data || '', comandante: d.comandante || '' });
    });
    window.P4_CARTAO_EM_CURSO = lista;
  }
  function desenharSelecionadasCartao() {
    publicarCartaoEmCurso_();
    var div = document.getElementById('cDemandas');
    div.innerHTML = '';
    if (!selecionadasCartao.length) {
      div.innerHTML = '<p class="sub">Nenhuma demanda adicionada. Busque pelo protocolo/código acima ou adicione pelo mapa/agenda.</p>';
      atualizarBarraLoteCartao();
      return;
    }
    var dataSel = dataCartaoAtual();
    var visiveis = 0, outrosDias = 0, outrasEquipes = 0;
    selecionadasCartao.forEach(function (d, i) {
      if (d.data && dataSel && d.data !== dataSel) { outrosDias++; return; }
      if (!daEquipeSelecionada_(d)) { outrasEquipes++; return; }
      visiveis++;
      var el = document.createElement('div');
      el.className = 'demanda';
      sugerirHorarioCartao(d);
      var urlPdfItem = urlDownloadPdfDenDdu_(d);
      el.innerHTML = '<input type="checkbox" class="c-sel" data-i="' + i + '"' + (d.selLote ? ' checked' : '') + '> ' +
        '<b>' + esc(d.fonte) + (d.codigo ? ' ' + esc(d.codigo) : '') + '</b> — ' + esc(d.texto) +
        (d.comandante ? '<br><span class="sub">Comandante: ' + esc(d.comandante) + '</span>' : '') +
        (urlPdfItem ? '<br><a href="' + esc(urlPdfItem) + '" target="_blank" rel="noopener">Baixar PDF</a>' : '') +
        '<br>Das <input type="time" class="c-ini" data-i="' + i + '" value="' + (d.inicio || '') + '">' +
        ' às <input type="time" class="c-fim" data-i="' + i + '" value="' + (d.fim || '') + '">' +
        (d.fonte === 'MC' ? ' Código Y: <input type="text" class="c-y" data-i="' + i + '" placeholder="12.001" value="' + esc(d.yTexto || '') + '">' : '') +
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
    if (outrasEquipes) {
      var notaEq = document.createElement('p');
      notaEq.className = 'sub';
      notaEq.textContent = outrasEquipes + ' demanda(s) são de outra equipe neste dia — troque o Comandante para vê-las.';
      div.appendChild(notaEq);
    }
    div.querySelectorAll('.c-ini, .c-fim').forEach(function (inp) {
      inp.addEventListener('input', function () { guardarHorariosCartao(); });
      inp.addEventListener('change', function () { guardarHorariosCartao(); });
    });
    div.querySelectorAll('.c-sel').forEach(function (chk) {
      chk.addEventListener('change', function () {
        var i = Number(chk.getAttribute('data-i'));
        if (selecionadasCartao[i]) selecionadasCartao[i].selLote = chk.checked;
        atualizarBarraLoteCartao();
      });
    });
    div.querySelectorAll('.c-rem').forEach(function (b) {
      b.addEventListener('click', function () {
        guardarHorariosCartao();
        selecionadasCartao.splice(Number(b.getAttribute('data-i')), 1);
        desenharSelecionadasCartao();
      });
    });
    atualizarBarraLoteCartao();
  }
  // Horário em lote: a barra (HTML estático junto da lista) só preenche
  // os campos Das/às das demandas marcadas — payload e texto do SIDS
  // não mudam; a marca fica em d.selLote, fora do payload do gerarCartao.
  function atualizarBarraLoteCartao() {
    var bar = document.getElementById('cLoteBar');
    if (!bar) return;
    var dataSel = dataCartaoAtual();
    var visiveis = 0, marcadas = 0;
    selecionadasCartao.forEach(function (d) {
      if (!daEquipeSelecionada_(d)) return;
      visiveis++;
      if (d.selLote) marcadas++;
    });
    bar.style.display = visiveis ? '' : 'none';
    document.getElementById('cLoteContador').textContent =
      visiveis ? (marcadas + ' de ' + visiveis + ' selecionada(s)') : '';
    document.getElementById('cLoteTodas').checked = visiveis > 0 && marcadas === visiveis;
  }
  function aplicarLoteCartao() {
    var erro = document.getElementById('erroLote');
    erro.textContent = '';
    guardarHorariosCartao();
    var dataSel = dataCartaoAtual();
    var marcadas = selecionadasCartao.filter(function (d) {
      return d.selLote && daEquipeSelecionada_(d);
    });
    if (!marcadas.length) { erro.textContent = 'Marque pelo menos uma demanda.'; return; }
    var ini = document.getElementById('cLoteIni').value;
    var fim = document.getElementById('cLoteFim').value;
    if (!ini || !fim) { erro.textContent = 'Informe o horário inicial e o final para aplicar.'; return; }
    if (minDe_(fim) <= minDe_(ini)) { erro.textContent = 'O horário final precisa ser depois do inicial.'; return; }
    marcadas.forEach(function (d) {
      d.inicio = ini;
      d.fim = fim;
      d.minutos = Math.max(15, minDe_(fim) - minDe_(ini));
    });
    desenharSelecionadasCartao();
  }
  document.getElementById('cLoteTodas').addEventListener('change', function () {
    var marcar = this.checked;
    selecionadasCartao.forEach(function (d) {
      if (!daEquipeSelecionada_(d)) return;
      d.selLote = marcar;
    });
    desenharSelecionadasCartao();
  });
  document.getElementById('btnAplicarLote').addEventListener('click', aplicarLoteCartao);
  // v59: importar os PDFs de DEN/DDU da pasta do Drive (só admin). O
  // resumo aparece em msgImportarDenDduGestao; as demandas importadas
  // passam a aparecer nesta busca (fonte DEN/DDU, aba DEN_DDU).
  var btnImpDd = document.getElementById('btnImportarDenDdu');
  if (btnImpDd) {
    if (window.P4_USER && window.P4_USER.admin) btnImpDd.style.display = '';
    btnImpDd.addEventListener('click', function () {
      var msgI = document.getElementById('msgImportarDenDduGestao');
      msgI.textContent = 'Importando os PDFs da pasta... (pode levar alguns segundos)';
      google.script.run
        .withSuccessHandler(function (r) {
          var partes = [r.importadas + ' importada(s)'];
          if (r.ignoradas) partes.push(r.ignoradas + ' ignorada(s) — já estavam na base');
          if (r.erros && r.erros.length) {
            partes.push(r.erros.length + ' com erro: ' + r.erros.map(function (e) {
              return e.arquivo + ' (' + e.motivo + ')';
            }).join('; '));
          }
          msgI.textContent = 'Importação DEN/DDU: ' + partes.join(' · ') + '.';
        })
        .withFailureHandler(function (e) {
          if (falhaAcesso(e)) return;
          msgI.textContent = 'Erro na importação: ' + e.message;
        })
        .importarPdfsDenDdu(TOKEN);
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
          var urlPdfBusca = urlDownloadPdfDenDdu_(d);
          if (urlPdfBusca) {
            var aPdf = document.createElement('a');
            aPdf.href = urlPdfBusca;
            aPdf.target = '_blank';
            aPdf.rel = 'noopener';
            aPdf.textContent = 'Baixar PDF';
            aPdf.addEventListener('click', function (ev) { ev.stopPropagation(); });
            el.appendChild(aPdf);
            el.appendChild(document.createElement('br'));
          }
          var b = document.createElement('button');
          b.className = 'btn sec';
          b.style.padding = '4px 10px';
          b.style.marginTop = '6px';
          b.textContent = 'Adicionar ao cartão';
          b.addEventListener('click', function () {
            guardarHorariosCartao();
            d.data = dataCartaoAtual();
            var ja = selecionadasCartao.some(function (x) { return x.fonte === d.fonte && x.codigo === d.codigo && (x.data || '') === (d.data || ''); });
            if (ja) { msg.textContent = 'Essa demanda já está no cartão desta data.'; return; }
            d.comandante = comandanteCartao() || d.comandante || '';
            selecionadasCartao.push(d);
            sugerirHorarioCartao(d);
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
    guardarHorariosCartao();
    var nova = {
      fonte: 'MANUAL', codigo: '', municipio: '', endereco: '', assunto: '',
      data: dataCartaoAtual(), texto: texto.toUpperCase(),
      comandante: comandanteCartao() || ''
    };
    selecionadasCartao.push(nova);
    sugerirHorarioCartao(nova);
    document.getElementById('cManualTexto').value = '';
    desenharSelecionadasCartao();
  });
  document.getElementById('cData').addEventListener('change', function () {
    guardarHorariosCartao();
    desenharSelecionadasCartao();
    carregarOrientacoesCartao();
    carregarCartaoSalvo();
  });
  document.getElementById('cComandante').addEventListener('change', function () {
    carregarOrientacoesCartao();
    desenharSelecionadasCartao();
    restaurarContextoEquipeCartao_();
  });
  /* Filtro temporário do mapa (pedido de Titu, 22/12/2026): ligado
     aqui, o mapa (Demandas) mostra só as demandas da data e do
     comandante selecionados neste painel. Trocar data/comandante
     com o filtro ligado atualiza o filtro; esvaziar um dos dois
     desliga. */
  function sincronizarBotaoFiltroCartao_() {
    var btn = document.getElementById('btnFiltroCartaoMapa');
    if (!btn) return;
    var f = window.P4_FILTRO_CARTAO;
    btn.textContent = f
      ? 'Filtro temporário do mapa: LIGADO (' + dataBR(f.data) + ' · ' + f.comandante + ') — clique para desligar'
      : 'Filtro temporário do mapa: desligado';
  }
  window.P4_sincronizarBotaoFiltroCartao = sincronizarBotaoFiltroCartao_;
  document.getElementById('btnFiltroCartaoMapa').addEventListener('click', function () {
    var msg = document.getElementById('msgFiltroCartaoMapa');
    if (window.P4_FILTRO_CARTAO) {
      window.P4_FILTRO_CARTAO = null;
      sincronizarBotaoFiltroCartao_();
      if (window.P4_sincronizarFiltroCartaoMenu) window.P4_sincronizarFiltroCartaoMenu();
      if (msg) msg.textContent = 'Filtro do mapa desligado.';
      return;
    }
    var data = dataCartaoAtual(), cmd = comandanteCartao();
    if (!data || !cmd) {
      if (msg) msg.textContent = 'Selecione a data e o comandante da equipe para ligar o filtro.';
      return;
    }
    window.P4_FILTRO_CARTAO = { data: data, comandante: cmd };
    sincronizarBotaoFiltroCartao_();
    if (window.P4_sincronizarFiltroCartaoMenu) window.P4_sincronizarFiltroCartaoMenu();
    if (msg) msg.textContent = 'Filtro ligado: na página Demandas, o mapa mostra só as demandas de ' + cmd + ' em ' + dataBR(data) + ' (cartão salvo e lista em montagem). Desligue ao terminar.';
  });
  ['cData', 'cComandante'].forEach(function (id) {
    document.getElementById(id).addEventListener('change', function () {
      if (!window.P4_FILTRO_CARTAO) return;
      var data = dataCartaoAtual(), cmd = comandanteCartao();
      if (data && cmd) {
        window.P4_FILTRO_CARTAO = { data: data, comandante: cmd };
      } else {
        window.P4_FILTRO_CARTAO = null;
        var msg = document.getElementById('msgFiltroCartaoMapa');
        if (msg) msg.textContent = 'Filtro do mapa desligado (data/comandante incompletos).';
      }
      sincronizarBotaoFiltroCartao_();
      if (window.P4_sincronizarFiltroCartaoMenu) window.P4_sincronizarFiltroCartaoMenu();
    });
  });
  function carregarOperacoesCartao() {
    var sel = document.getElementById('cOperacaoSel');
    if (!sel) return;
    google.script.run
      .withSuccessHandler(function (lista) {
        sel.innerHTML = '';
        (lista || []).forEach(function (op) {
          var o = document.createElement('option');
          o.value = op;
          o.textContent = op;
          sel.appendChild(o);
        });
        if (!lista || !lista.length) {
          var o2 = document.createElement('option');
          o2.value = '';
          o2.textContent = 'Nenhuma operação cadastrada';
          sel.appendChild(o2);
        }
      })
      .withFailureHandler(function () {})
      .getOperacoesCartao(TOKEN);
  }
  document.getElementById('btnAdicionarOperacao').addEventListener('click', function () {
    var sel = document.getElementById('cOperacaoSel');
    var msg = document.getElementById('msgOperacao');
    if (!sel || !sel.value) { msg.textContent = 'Selecione uma operação.'; return; }
    guardarHorariosCartao();
    var nova = {
      fonte: 'OPERAÇÃO', codigo: '', municipio: '', endereco: '', assunto: '',
      data: dataCartaoAtual(), texto: sel.value.toUpperCase(),
      comandante: comandanteCartao() || ''
    };
    selecionadasCartao.push(nova);
    sugerirHorarioCartao(nova);
    desenharSelecionadasCartao();
    msg.textContent = 'Operação adicionada ao cartão.';
  });
  document.getElementById('btnSalvarOperacao').addEventListener('click', function () {
    var inp = document.getElementById('cOperacaoNova');
    var msg = document.getElementById('msgOperacao');
    var texto = inp.value.trim();
    if (!texto) { msg.textContent = 'Digite o nome da operação.'; return; }
    google.script.run
      .withSuccessHandler(function () {
        inp.value = '';
        carregarOperacoesCartao();
        msg.textContent = 'Operação salva — já pode selecionar na lista.';
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        msg.textContent = 'Erro: ' + e.message;
      })
      .salvarOperacaoCartao(TOKEN, texto);
  });
  function equipeCartaoAtual() {
    var c = comandanteCartao();
    return c ? 'Comandante: ' + c : '';
  }
  // Sequência das cargas de orientações: quando um cartão salvo é
  // carregado (carregarCartaoSalvo), ele traz as orientações junto e
  // invalida qualquer getOrientacoesCartao ainda em voo, pra uma
  // resposta atrasada não apagar o texto carregado.
  var seqOrientacoesCartao = 0;
  function carregarOrientacoesCartao() {
    var ta = document.getElementById('cOrientacoes');
    if (!ta) return;
    var seq = ++seqOrientacoesCartao;
    google.script.run
      .withSuccessHandler(function (r) {
        if (seq !== seqOrientacoesCartao) return;
        if (r && typeof r.orientacoes === 'string') ta.value = r.orientacoes;
      })
      .withFailureHandler(function () {})
      .getOrientacoesCartao(TOKEN, dataCartaoAtual(), gp(), equipeCartaoAtual());
  }
  /* ---------- reabrir cartão já gerado (edição) ----------
     Ao abrir o gerador e ao trocar a data, consulta o cartão SALVO
     da data (getCartaoParaEdicao). Se houver, carrega demandas,
     horários, naturezas, turno, comandante e orientações no estado
     do gerador — regerar substitui o salvo (a API regravar o mesmo
     DATA+GP+EQUIPE). Sem cartão salvo, nada muda. A consulta é 1x
     por data na sessão e NUNCA sobrescreve demandas já colocadas
     nesta data (vindas do mapa, da busca ou digitadas à mão). */
  var datasCartaoConsultadas = {};
  var datasCartaoCarregadas = {};
  // Grupos salvos da data (de getCartaoParaEdicao, em aplicarCartaoSalvo_)
  // e a procedência do texto exibido no cSaida: servem pra trocar de
  // comandante mostrar o contexto (turno + texto) da equipe escolhida.
  var gruposSalvosCartao = [];
  var saidaEquipe = '';
  function mostrarAvisoCartaoSalvo() {
    var a = document.getElementById('avisoCartaoSalvo');
    if (a) a.style.display = '';
  }
  function esconderAvisoCartaoSalvo() {
    var a = document.getElementById('avisoCartaoSalvo');
    if (a) a.style.display = 'none';
  }
  function temDemandasDaData_(dataSel) {
    return selecionadasCartao.some(function (d) {
      return !d.data || d.data === dataSel;
    });
  }
  // Item salvo (CARTOES_ITENS) -> demanda editável do gerador, no
  // mesmo formato das incluídas pela busca/mapa. Pro MC, o " Y ..."
  // que o gerar anexou ao texto volta pro campo Y (yTexto): sem
  // isso, regerar duplicaria o sufixo. A volta só acontece se o
  // sufixo do texto confere com a natureza estruturada salva;
  // senão, o yTexto é reconstruído da natureza/qtd salvas.
  function demandaDeItemCartaoSalvo_(g, it, dataSel) {
    var texto = String(it.texto || '');
    var yTexto = '';
    if (it.fonte === 'MC' && it.natureza) {
      var m = texto.match(/\s+Y\s+(\S+(?:\s*[x×]\s*\d+)?)\s*$/i);
      if (m && estruturarY_(m[1]).natureza === it.natureza) {
        yTexto = m[1];
        texto = texto.slice(0, m.index);
      } else {
        yTexto = it.natureza + (Number(it.qtd) > 1 ? ' x' + it.qtd : '');
      }
    }
    return {
      fonte: it.fonte || '', codigo: it.codigo || '', texto: texto,
      data: dataSel,
      inicio: it.inicio || '', fim: it.fim || '',
      minutos: (it.inicio && it.fim)
        ? Math.max(15, minDe_(it.fim) - minDe_(it.inicio)) : 60,
      yTexto: yTexto,
      comandante: g.comandante || '',
      pdfId: it.pdfId || '', pdfUrl: it.pdfUrl || '',
      municipio: it.municipio || '', endereco: it.endereco || '',
      lat: (it.lat === null || it.lat === undefined) ? '' : it.lat,
      lng: (it.lng === null || it.lng === undefined) ? '' : it.lng
    };
  }
  // Contexto da equipe selecionada (v58): turno pelo alcance dos
  // itens do grupo SALVO dessa equipe e o texto do cartão (cSaida)
  // buscado do salvo dela (getTextoCartao). Sem grupo salvo pra
  // equipe, o turno fica como está e o cSaida só é limpo se o texto
  // exibido for de outra equipe (saidaEquipe marca a procedência).
  function restaurarContextoEquipeCartao_() {
    var dataSel = dataCartaoAtual();
    var eq = equipeCartaoAtual();
    var saida = document.getElementById('cSaida');
    var grupo = null;
    gruposSalvosCartao.forEach(function (g) {
      if (!grupo && g.equipe === eq) grupo = g;
    });
    if (!grupo) {
      if (saida && saidaEquipe && saidaEquipe !== eq) {
        saida.value = '';
        saidaEquipe = '';
      }
      return;
    }
    var minIni = null, maxFim = null;
    (grupo.itens || []).forEach(function (it) {
      if (it.inicio) {
        var mi = minDe_(it.inicio);
        if (minIni === null || mi < minIni) minIni = mi;
      }
      if (it.fim) {
        var mf = minDe_(it.fim);
        if (maxFim === null || mf > maxFim) maxFim = mf;
      }
    });
    if (minIni !== null) document.getElementById('cInicio').value = hhmmDe_(minIni);
    if (maxFim !== null) document.getElementById('cFim').value = hhmmDe_(maxFim);
    if (!eq || !saida) return;
    google.script.run
      .withSuccessHandler(function (r) {
        if (equipeCartaoAtual() !== eq) return; // trocou de novo no meio
        if (dataCartaoAtual() !== dataSel) return;
        saida.value = (r && r.texto) || '';
        saidaEquipe = eq;
      })
      .withFailureHandler(function () {
        // CARTAO_NAO_ENCONTRADO ou falha de comunicação: não deixar
        // na tela o texto de outra equipe.
        if (equipeCartaoAtual() !== eq) return;
        if (saidaEquipe !== eq) { saida.value = ''; saidaEquipe = ''; }
      })
      .getTextoCartao(TOKEN, dataSel, gp(), eq);
  }
  function carregarCartaoSalvo() {
    var dataSel = dataCartaoAtual();
    if (!dataSel) return;
    if (datasCartaoCarregadas[dataSel]) { mostrarAvisoCartaoSalvo(); return; }
    esconderAvisoCartaoSalvo();
    if (datasCartaoConsultadas[dataSel]) return;
    datasCartaoConsultadas[dataSel] = true;
    google.script.run
      .withSuccessHandler(function (r) {
        if (!r || !r.grupos || !r.grupos.length) return;
        if (dataCartaoAtual() !== dataSel) return; // trocou de data no meio
        aplicarCartaoSalvo_(r);
      })
      .withFailureHandler(function () {
        delete datasCartaoConsultadas[dataSel]; // pode tentar de novo
      })
      .getCartaoParaEdicao(TOKEN, dataSel, gp());
  }
  function aplicarCartaoSalvo_(r) {
    var dataSel = r.data;
    gruposSalvosCartao = r.grupos || [];
    r.grupos.forEach(function (g) {
      (g.itens || []).forEach(function (it) {
        var nova = demandaDeItemCartaoSalvo_(g, it, dataSel);
        // Mescla com o trabalho em andamento: o que já está na lista
        // (mesma fonte+código+data; manual compara também o texto)
        // não duplica — o restante do salvo entra normalmente.
        var ja = selecionadasCartao.some(function (x) {
          if (x.fonte !== nova.fonte || (x.data || '') !== (nova.data || '')) return false;
          return nova.codigo ? x.codigo === nova.codigo
            : (x.codigo === nova.codigo && x.texto === nova.texto);
        });
        if (!ja) selecionadasCartao.push(nova);
      });
    });
    // Comandante: com um grupo só, seleciona o dele no formulário
    // (cada demanda guarda o próprio comandante, então o
    // agrupamento ao gerar não muda). Com vários grupos, o select
    // fica como está.
    var sel = document.getElementById('cComandante');
    if (sel && r.grupos.length === 1 && r.grupos[0].comandante) {
      var cmd0 = r.grupos[0].comandante;
      var existe = Array.prototype.some.call(sel.options, function (o) {
        return o.value === cmd0;
      });
      if (existe) sel.value = cmd0;
    }
    // Turno: o salvo não guarda o turno em si; restaura pelo alcance
    // dos itens do grupo da equipe SELECIONADA (v58: edição de uma
    // equipe por vez). Sem grupo casando com o select, cai no
    // alcance de todos os grupos.
    var eqSel0 = equipeCartaoAtual();
    var grupoSel = null;
    r.grupos.forEach(function (g) {
      if (!grupoSel && g.equipe === eqSel0) grupoSel = g;
    });
    var minIni = null, maxFim = null;
    (grupoSel ? [grupoSel] : r.grupos).forEach(function (g) {
      (g.itens || []).forEach(function (it) {
        if (it.inicio) {
          var mi = minDe_(it.inicio);
          if (minIni === null || mi < minIni) minIni = mi;
        }
        if (it.fim) {
          var mf = minDe_(it.fim);
          if (maxFim === null || mf > maxFim) maxFim = mf;
        }
      });
    });
    if (minIni !== null) document.getElementById('cInicio').value = hhmmDe_(minIni);
    if (maxFim !== null) document.getElementById('cFim').value = hhmmDe_(maxFim);
    // Orientações: as do grupo do comandante selecionado; sem elas,
    // as do primeiro grupo que tiver.
    var eqSel = equipeCartaoAtual();
    var ori = '';
    r.grupos.forEach(function (g) {
      if (!ori && g.equipe === eqSel && g.orientacoes) ori = g.orientacoes;
    });
    if (!ori) {
      r.grupos.forEach(function (g) {
        if (!ori && g.orientacoes) ori = g.orientacoes;
      });
    }
    var ta = document.getElementById('cOrientacoes');
    if (ta) { seqOrientacoesCartao++; ta.value = ori; }
    datasCartaoCarregadas[dataSel] = true;
    desenharSelecionadasCartao();
    mostrarAvisoCartaoSalvo();
    // Texto do cartão (cSaida) da equipe selecionada, vindo do salvo.
    restaurarContextoEquipeCartao_();
  }
  document.getElementById('btnOrientAgenda').addEventListener('click', function () {
    var msg = document.getElementById('msgOrient');
    var ta = document.getElementById('cOrientacoes');
    var dataSel = dataCartaoAtual();
    msg.textContent = 'Buscando a agenda do dia...';
    google.script.run
      .withSuccessHandler(function (lista) {
        var itens = (lista || []).filter(function (it) {
          return it.data === dataSel && it.status !== 'Concluído';
        });
        if (!itens.length) { msg.textContent = 'Nada pendente na agenda nesta data.'; return; }
        var linhas = itens.map(function (it) {
          return '• ' + (it.tipo ? it.tipo.toUpperCase() + ' — ' : '') +
            String(it.titulo || '').toUpperCase() +
            (it.descricao ? ': ' + it.descricao : '');
        });
        ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + linhas.join('\n');
        msg.textContent = itens.length + ' item(ns) da agenda adicionados às orientações.';
      })
      .withFailureHandler(function (e) {
        if (falhaAcesso(e)) return;
        msg.textContent = 'Erro: ' + e.message;
      })
      .getAgenda(TOKEN);
  });
  document.getElementById('btnGerarCartao').addEventListener('click', function () {
    var erro = document.getElementById('erroCartao');
    erro.textContent = '';
    guardarHorariosCartao();
    var dataSel = dataCartaoAtual();
    if (!comandanteCartao()) { erro.textContent = 'Selecione o comandante da equipe.'; return; }
    // v58: gera SÓ a equipe selecionada. Write-back antes do payload:
    // demanda visível ainda sem carimbo recebe o comandante
    // selecionado — é o que impede o recarimbo pra outra equipe num
    // gerar futuro (a lista é compartilhada por data).
    selecionadasCartao.forEach(function (d) {
      if (daEquipeSelecionada_(d) && !d.comandante) {
        d.comandante = comandanteCartao();
      }
    });
    var demandas = [];
    selecionadasCartao.forEach(function (d, i) {
      if (!daEquipeSelecionada_(d)) return;
      var yEl = document.querySelector('.c-y[data-i="' + i + '"]');
      var texto = d.texto;
      if (yEl && yEl.value.trim()) texto += ' Y ' + yEl.value.trim();
      var y = estruturarY_(yEl ? yEl.value : (d.yTexto || ''));
      demandas.push({ texto: texto, minutos: d.minutos || 60, inicio: d.inicio || '', fim: d.fim || '', fonte: d.fonte || '', codigo: d.codigo || '', comandante: d.comandante || comandanteCartao(), natureza: y.natureza, qtd: y.qtd, municipio: d.municipio || '', endereco: d.endereco || '', lat: (d.lat === undefined ? '' : d.lat), lng: (d.lng === undefined ? '' : d.lng) });
    });
    if (!demandas.length) { erro.textContent = 'Adicione ao menos uma demanda ao cartão nesta data.'; return; }
    // Agrupa por comandante: cada equipe gera o seu cartão, sem misturar.
    var grupos = [];
    var porCmd = {};
    demandas.forEach(function (d) {
      var c = d.comandante || '';
      if (!porCmd[c]) { porCmd[c] = []; grupos.push(c); }
      porCmd[c].push(d);
    });
    var btn = this;
    btn.disabled = true;
    btn.textContent = 'Gerando...';
    var saidas = [];
    var estouros = [];
    function finalizarGeracao() {
      document.getElementById('cSaida').value = saidas.join('\n\n');
      saidaEquipe = equipeCartaoAtual();
      if (estouros.length) erro.textContent = 'Atenção: ' + estouros.join(' ');
      btn.disabled = false;
      btn.textContent = 'Gerar cartão programa';
    }
    function falharGeracao(msg) {
      btn.disabled = false;
      btn.textContent = 'Gerar cartão programa';
      erro.textContent = msg;
    }
    function proximo(idx) {
      if (idx >= grupos.length) { finalizarGeracao(); return; }
      var c = grupos[idx];
      // Matrícula do comandante do grupo: vínculo do cartão com a
      // equipe no app (a API grava em CMTE_MATRICULA dos itens).
      var cmteMat = matriculaPorNomeComandante(c);
      if (!cmteMat && c === comandanteCartao()) {
        cmteMat = comandanteMatriculaCartao();
      }
      var equipe = c ? 'Comandante: ' + c : '';
      var p = {
        data: dataSel, gp: gp(), equipe: equipe,
        cmteMatricula: cmteMat,
        tipo: 'ORDINARIA',
        orientacoes: (document.getElementById('cOrientacoes') || {}).value || '',
        inicio: document.getElementById('cInicio').value,
        fim: document.getElementById('cFim').value,
        demandas: porCmd[c],
        deslocamento: null
      };
      // O texto exibido vem SEMPRE do getTextoCartao (reconstruído do
      // que ficou salvo na base): em cartão grande, a resposta do
      // gerarCartao pode se perder na comunicação mesmo com tudo
      // gravado — a recuperação mostra o texto certo em vez do erro
      // falso de "falha de comunicação". O gerarCartao roda antes,
      // como sempre; o que muda é só a origem do texto exibido.
      function buscarTexto(erroGeracao) {
        google.script.run
          .withSuccessHandler(function (r) {
            var cab = grupos.length > 1
              ? '===== EQUIPE — ' + (c ? 'Comandante: ' + c : 'GERAL') + ' =====\n' : '';
            saidas.push(cab + r.texto);
            if (r.estourou) estouros.push('a equipe de ' + (c || 'geral') +
              ' passa do fim do turno (terminaria às ' + r.fimCalculado + ').');
            if (erroGeracao) {
              p4Toast('Cartão salvo. O texto foi recuperado da base.', true);
            }
            proximo(idx + 1);
          })
          .withFailureHandler(function (e2) {
            if (falhaAcesso(e2)) {
              btn.disabled = false;
              btn.textContent = 'Gerar cartão programa';
              return;
            }
            falharGeracao(erroGeracao ? erroGeracao.message : e2.message);
          })
          .getTextoCartao(TOKEN, dataSel, gp(), equipe);
      }
      google.script.run
        .withSuccessHandler(function () { buscarTexto(null); })
        .withFailureHandler(function (e) {
          if (falhaAcesso(e)) {
            btn.disabled = false;
            btn.textContent = 'Gerar cartão programa';
            return;
          }
          buscarTexto(e);
        })
        .gerarCartao(TOKEN, p);
    }
    proximo(0);
  });
  document.getElementById('btnCopiarCartao').addEventListener('click', function () {
    var ta = document.getElementById('cSaida');
    ta.select();
    document.execCommand('copy');
  });
  // Salvar texto editado (v58): o texto do cSaida, depois de editado
  // à mão, fica guardado na aba CARTOES (coluna TEXTO_FINAL) e volta
  // no getTextoCartao quando o cartão é reaberto. Regerar o cartão
  // limpa o texto salvo (os itens mudaram, o texto editado envelhece).
  document.getElementById('btnSalvarTextoCartao').addEventListener('click', function () {
    var erro = document.getElementById('erroCartao');
    erro.textContent = '';
    var eq = equipeCartaoAtual();
    if (!eq) { erro.textContent = 'Selecione o comandante da equipe para salvar o texto.'; return; }
    var texto = (document.getElementById('cSaida') || {}).value || '';
    if (!texto.trim()) { erro.textContent = 'O texto do cartão está vazio — gere o cartão antes de salvar o texto.'; return; }
    var btn = this;
    btn.disabled = true;
    google.script.run
      .withSuccessHandler(function () {
        btn.disabled = false;
        saidaEquipe = eq;
        p4Toast('Texto salvo.', true);
      })
      .withFailureHandler(function (e) {
        btn.disabled = false;
        if (falhaAcesso(e)) return;
        erro.textContent = 'Erro ao salvar o texto: ' + e.message;
      })
      .salvarTextoCartao(TOKEN, dataCartaoAtual(), gp(), eq, texto);
  });

  /* ---------------- início ---------------- */
  function iniciarGestao() { TOKEN = P4_TOKEN; mostrarApp(); }
