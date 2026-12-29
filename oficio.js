/* Gerador de Oficios - 4 PEL MAMB (modelo oficial OF 005-26)
   Formulario + previa em folha A4 no modelo padrao (Rawline, brasao PMMG,
   "Respeitosamente,") e impressao/PDF so da folha. */
(function () {
  'use strict';
  var BRASAO = 'data:image/png;base64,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';
  var MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  var montado = false;

  var css = document.createElement('style');
  css.textContent =
    "@font-face{font-family:'Rawline';src:url('https://cdn.jsdelivr.net/gh/h-ibaldo/Raleway_Fixed_Numerals@master/font/rawline-400.ttf') format('truetype');font-weight:400;}" +
    "@font-face{font-family:'Rawline';src:url('https://cdn.jsdelivr.net/gh/h-ibaldo/Raleway_Fixed_Numerals@master/font/rawline-700.ttf') format('truetype');font-weight:700;}" +
    "#aba-oficios .of-grid{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;}" +
    "#aba-oficios .of-form{flex:1 1 320px;min-width:300px;}" +
    "#aba-oficios .of-form input[type=text],#aba-oficios .of-form input[type=date],#aba-oficios .of-form select,#aba-oficios .of-form textarea{width:100%;box-sizing:border-box;font-size:14px;padding:6px;border:1px solid #bbb;border-radius:5px;}" +
    "#aba-oficios .of-form textarea{min-height:170px;line-height:1.4;}" +
    "#aba-oficios .of-linha{display:flex;gap:8px;}#aba-oficios .of-linha>div{flex:1;}" +
    "#aba-oficios .of-prev{flex:1 1 480px;min-width:340px;overflow:hidden;}" +
    "#aba-oficios .of-botoes{display:flex;gap:8px;margin:12px 0;flex-wrap:wrap;}" +
    "#aba-oficios .of-botoes button{background:#373435;color:#fff;border:0;border-radius:6px;padding:9px 14px;font-size:14px;cursor:pointer;}" +
    "#aba-oficios .of-botoes button.sec{background:#8a8578;}" +
    "#folha-oficio{background:#fff;width:794px;height:1123px;box-sizing:border-box;padding:66px 113px 40px 113px;font-family:'Rawline',Arial,sans-serif;color:#000;box-shadow:0 1px 6px rgba(0,0,0,.25);transform-origin:top left;}" +
    "#folha-oficio .cab{display:flex;align-items:center;gap:26px;}" +
    "#folha-oficio .cab img{width:68px;height:76px;}" +
    "#folha-oficio .cab .inst{font-size:13.5px;line-height:1.14;letter-spacing:.2px;}" +
    "#folha-oficio .num{font-weight:700;font-size:15.5px;margin-top:20px;}" +
    "#folha-oficio .data{font-size:15.5px;margin-top:14px;}" +
    "#folha-oficio .dest{font-size:15.5px;margin-top:16px;}" +
    "#folha-oficio .rot{font-size:15.5px;line-height:1.34;text-align:justify;}" +
    "#folha-oficio .rot b{font-weight:700;}" +
    "#folha-oficio .voc{font-size:15.5px;margin-top:12px;}" +
    "#folha-oficio .corpo p{font-size:14.5px;line-height:1.36;text-align:justify;margin:0 0 8px;}" +
    "#folha-oficio .fecho{font-size:15.5px;margin-top:12px;}" +
    "#folha-oficio .assin{margin-top:64px;text-align:center;font-size:15.5px;line-height:1.3;}" +
    "#folha-oficio .rod{margin-top:34px;text-align:center;font-size:11.5px;line-height:1.3;}" +
    "@media print{" +
    "body.of-print *{visibility:hidden !important;}" +
    "body.of-print #folha-oficio,body.of-print #folha-oficio *{visibility:visible !important;}" +
    "body.of-print #folha-oficio{position:fixed !important;left:0;top:0;transform:none !important;box-shadow:none;margin:0;}" +
    "@page{size:A4;margin:0;}" +
    "}";
  document.head.appendChild(css);

  function el(id) { return document.getElementById(id); }
  function val(id) { var e = el(id); return e ? e.value.trim() : ''; }

  function dataExtenso() {
    var v = val('of-data');
    if (!v) return 'Curvelo, __ de ________ de ____.';
    var p = v.split('-');
    return 'Curvelo, ' + parseInt(p[2], 10) + ' de ' + MESES[parseInt(p[1], 10) - 1] + ' de ' + p[0] + '.';
  }

  function atualizar() {
    if (!montado) return;
    el('f-num').textContent = 'Ofício nº ' + (val('of-numero') || '___') + '-' + (val('of-ano') || '____') + ' – 4º PEL/2ª CIA MAMB';
    el('f-data').textContent = dataExtenso();
    el('f-dest').textContent = val('of-destinatario');
    el('f-assunto').innerHTML = '<b>Assunto:</b> ' + esc(val('of-assunto'));
    el('f-ref').innerHTML = '<b>Referência:</b> ' + esc(val('of-referencia'));
    var anx = val('of-anexo');
    el('f-anexo').innerHTML = '<b>Anexo:</b> ' + esc(anx);
    el('f-anexo').style.display = anx ? '' : 'none';
    el('f-voc').textContent = val('of-vocativo');
    var corpo = val('of-corpo');
    el('f-corpo').innerHTML = corpo.split(/\n\s*\n/).map(function (t) {
      return '<p>' + esc(t.replace(/\n/g, ' ')) + '</p>';
    }).join('');
    el('f-assin1').textContent = val('of-assin1');
    el('f-assin2').textContent = val('of-assin2');
    ajustarEscala();
  }
  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function ajustarEscala() {
    var prev = document.querySelector('#aba-oficios .of-prev');
    var folha = el('folha-oficio');
    if (!prev || !folha) return;
    var w = prev.clientWidth;
    var s = Math.min(1, w / 794);
    folha.style.transform = 'scale(' + s + ')';
    prev.style.height = (1123 * s + 6) + 'px';
  }

  function montar() {
    if (montado) { atualizar(); return; }
    var host = el('aba-oficios');
    if (!host) return;
    var hoje = new Date();
    var iso = hoje.getFullYear() + '-' + ('0' + (hoje.getMonth() + 1)).slice(-2) + '-' + ('0' + hoje.getDate()).slice(-2);
    host.innerHTML =
      '<div class="of-grid">' +
      '<div class="of-form">' +
      '<div class="of-linha"><div><label>Número</label><input type="text" id="of-numero" placeholder="Ex.: 007"></div>' +
      '<div><label>Ano</label><input type="text" id="of-ano" value="' + hoje.getFullYear() + '"></div>' +
      '<div><label>Data</label><input type="date" id="of-data" value="' + iso + '"></div></div>' +
      '<label>Destinatário (cargo e órgão)</label><input type="text" id="of-destinatario" value="À Exma. Juíza de Direito da 1ª Vara Cível da Comarca de Curvelo">' +
      '<label>Vocativo</label><input type="text" id="of-vocativo" value="Exma. Juíza,">' +
      '<label>Assunto</label><input type="text" id="of-assunto" placeholder="Resposta – ...">' +
      '<label>Referência</label><input type="text" id="of-referencia" placeholder="Ofício de ... – Processo nº ...">' +
      '<label>Anexo (vazio = sem linha de anexo)</label><input type="text" id="of-anexo" placeholder="REDS nº ...">' +
      '<label>Corpo do ofício (linha em branco separa parágrafos)</label><textarea id="of-corpo"></textarea>' +
      '<label>Assinatura – nome</label><input type="text" id="of-assin1" value="FILLIPE EDUARDO DE BARROS ROELA, 1º TEN PM">' +
      '<label>Assinatura – cargo</label><input type="text" id="of-assin2" value="COMANDANTE DO 4º PEL MAMB/2ª CIA MAMB">' +
      '<div class="of-botoes"><button type="button" id="of-imprimir">Imprimir / Salvar PDF</button>' +
      '<button type="button" class="sec" id="of-limpar">Limpar corpo</button></div>' +
      '<p style="font-size:12px;color:#666">Modelo oficial do 4º PEL (OF 005-26): fonte Rawline, brasão da PMMG, fechamento “Respeitosamente,”. Para juiz, o tratamento é Exma./Exmo. Ao imprimir, escolha a impressora ou “Salvar como PDF”, papel A4, margens “Nenhuma”.</p>' +
      '</div>' +
      '<div class="of-prev"><div id="folha-oficio">' +
      '<div class="cab"><img src="' + BRASAO + '" alt="PMMG"><div class="inst">POLÍCIA MILITAR DE MINAS GERAIS<br>COMANDO DE POLICIAMENTO ESPECIALIZADO<br>BATALHÃO DE POLÍCIA MILITAR DE MEIO AMBIENTE</div></div>' +
      '<div class="num" id="f-num"></div>' +
      '<div class="data" id="f-data"></div>' +
      '<div class="dest" id="f-dest"></div>' +
      '<div class="rot" id="f-assunto"></div>' +
      '<div class="rot" id="f-ref"></div>' +
      '<div class="rot" id="f-anexo"></div>' +
      '<div class="voc" id="f-voc"></div>' +
      '<div class="corpo" id="f-corpo"></div>' +
      '<div class="fecho">Respeitosamente,</div>' +
      '<div class="assin"><div id="f-assin1"></div><div id="f-assin2"></div></div>' +
      '<div class="rod">Quarto Pelotão da Segunda Companhia de Polícia Militar de Meio Ambiente<br>Rua Oscar Araújo, nº 531 – Centro – Curvelo – MG Cep 35790-165 Telefone: 38-3729 1950</div>' +
      '</div></div>' +
      '</div>';
    montado = true;
    ['of-numero','of-ano','of-data','of-destinatario','of-vocativo','of-assunto','of-referencia','of-anexo','of-corpo','of-assin1','of-assin2'].forEach(function (id) {
      el(id).addEventListener('input', atualizar);
      el(id).addEventListener('change', atualizar);
    });
    el('of-imprimir').addEventListener('click', function () {
      document.body.classList.add('of-print');
      setTimeout(function () {
        window.print();
        setTimeout(function () { document.body.classList.remove('of-print'); }, 500);
      }, 60);
    });
    el('of-limpar').addEventListener('click', function () {
      el('of-corpo').value = '';
      atualizar();
    });
    window.addEventListener('resize', ajustarEscala);
    atualizar();
  }

  window.prepararOficio = montar;
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.abas button') : null;
    if (b && b.getAttribute('data-aba') === 'oficios') setTimeout(montar, 30);
  });
})();
