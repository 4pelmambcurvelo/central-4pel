
  var GP_POR_MUNICIPIO = {};
  var CENTROS = {};
  var mapaB = null, marcador = null, localMarcado = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function carregarConfig() {
    google.script.run
      .withSuccessHandler(function (cfg) {
        CENTROS = cfg.centros || {};
        if (cfg.brasaoPmmg) document.getElementById('brasaoPmmg').src = cfg.brasaoPmmg;
        if (cfg.brasaoMamb) document.getElementById('brasaoMamb').src = cfg.brasaoMamb;
        var selMun = document.getElementById('municipio');
        cfg.municipios.forEach(function (item) {
          GP_POR_MUNICIPIO[item.municipio] = item.gp;
          var op = document.createElement('option');
          op.value = item.municipio;
          op.textContent = item.municipio;
          selMun.appendChild(op);
        });
        var selAss = document.getElementById('assunto');
        cfg.assuntos.forEach(function (a) {
          var op = document.createElement('option');
          op.value = a;
          op.textContent = a;
          selAss.appendChild(op);
        });
      })
      .withFailureHandler(function (e) {
        document.getElementById('erro').textContent = 'Erro ao carregar o formulário: ' + e.message;
      })
      .getConfig();
  }

  var ultimoEnderecoMapa = '';

  function marcarLocal(lat, lng, voar) {
    localMarcado = { lat: lat, lng: lng };
    if (!marcador) {
      marcador = L.marker([lat, lng]).addTo(mapaB);
    } else {
      marcador.setLatLng([lat, lng]);
    }
    if (voar) mapaB.setView([lat, lng], Math.max(mapaB.getZoom(), 15));
    document.getElementById('coords').textContent =
      'Local marcado: ' + lat.toFixed(6) + ', ' + lng.toFixed(6);
    buscarEndereco(lat, lng);
  }

  /* Busca o endereço do ponto marcado (rua, bairro, cidade) e preenche o
     campo Endereço sozinho — em geral falta só o número. Não sobrescreve
     o que a pessoa digitou; nesse caso mostra o endereço achado como dica. */
  function buscarEndereco(lat, lng) {
    var campo = document.getElementById('endereco');
    var coords = document.getElementById('coords');
    fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + lat +
          '&lon=' + lng + '&zoom=18&addressdetails=1')
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.address) return;
        var a = j.address;
        var rua = a.road || a.pedestrian || a.path || '';
        var bairro = a.suburb || a.neighbourhood || a.village || a.hamlet || '';
        var cidade = a.city || a.town || a.municipality || '';
        var partes = [];
        if (rua) partes.push(rua + (a.house_number ? ', ' + a.house_number : ''));
        if (bairro) partes.push(bairro);
        if (cidade) partes.push(cidade);
        var texto = partes.join(' - ');
        if (!texto) return;
        if (!campo.value.trim() || campo.value === ultimoEnderecoMapa) {
          campo.value = texto;
          ultimoEnderecoMapa = texto;
          coords.textContent += ' · endereço preenchido pelo mapa' +
            (a.house_number ? '.' : ' — complete o número, se tiver.');
        } else {
          coords.textContent += ' · endereço deste ponto no mapa: ' + texto;
        }
      })
      .catch(function () { /* sem rede: o endereço segue digitado à mão */ });
  }

  function mostrarMapa(municipio) {
    var centro = CENTROS[municipio];
    var bloco = document.getElementById('blocoMapa');
    if (!centro) { bloco.style.display = 'none'; return; }
    bloco.style.display = 'block';
    if (!mapaB) {
      mapaB = L.map('mapaBalcao').setView(centro, 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© OpenStreetMap'
      }).addTo(mapaB);
      mapaB.on('click', function (e) { marcarLocal(e.latlng.lat, e.latlng.lng, false); });
    } else {
      mapaB.setView(centro, 13);
    }
    setTimeout(function () { mapaB.invalidateSize(); }, 150);
  }

  document.getElementById('btnLocalizacao').addEventListener('click', function () {
    var coords = document.getElementById('coords');
    if (!navigator.geolocation) {
      coords.textContent = 'Este aparelho não informou a localização.';
      return;
    }
    coords.textContent = 'Buscando sua localização...';
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (mapaB) marcarLocal(pos.coords.latitude, pos.coords.longitude, true);
    }, function () {
      coords.textContent = 'Não foi possível obter sua localização. Toque no mapa para marcar.';
    }, { enableHighAccuracy: true, timeout: 15000 });
  });

  document.getElementById('municipio').addEventListener('change', function () {
    var gp = GP_POR_MUNICIPIO[this.value];
    document.getElementById('dicaGp').textContent =
      gp ? 'Grupamento responsável: ' + gp : '';
    if (this.value) mostrarMapa(this.value);
  });

  /* ------------- anexo opcional: PDF ou foto (JPG/PNG), até 10 MB ------------- */
  var ANEXO_MAX = 10 * 1024 * 1024;
  var anexoArquivo = null;

  function checarAnexo() {
    var campo = document.getElementById('anexo');
    var arq = campo.files && campo.files[0];
    anexoArquivo = null;
    if (!arq) return '';
    if (!/\.(pdf|jpe?g|png)$/i.test(arq.name)) return 'Envie um arquivo PDF ou foto (JPG/PNG).';
    if (arq.size > ANEXO_MAX) return 'Arquivo maior que 10 MB. Envie um arquivo menor.';
    anexoArquivo = arq;
    return '';
  }

  document.getElementById('anexo').addEventListener('change', function () {
    var erroAnexo = checarAnexo();
    document.getElementById('anexoNome').textContent =
      erroAnexo || (anexoArquivo ? 'Arquivo: ' + anexoArquivo.name : '');
  });

  function registrarOk(r) {
    document.getElementById('formulario').style.display = 'none';
    document.getElementById('protocolo').textContent = r.protocolo;
    document.getElementById('gpDestino').textContent =
      'Encaminhada ao GP de ' + r.gp + '.';
    var link = document.getElementById('linkPdf');
    if (r.pdfUrl) { link.href = r.pdfUrl; link.style.display = 'block'; }
    else { link.style.display = 'none'; }
    document.getElementById('comprovante').style.display = 'block';
    window.scrollTo(0, 0);
  }

  function registrarErro(btn, erro, e) {
    btn.disabled = false;
    btn.textContent = 'Gerar denúncia';
    erro.textContent = 'Erro ao registrar: ' + e.message;
  }

  document.getElementById('btnEnviar').addEventListener('click', function () {
    var erro = document.getElementById('erro');
    erro.textContent = '';
    var dados = {
      municipio: document.getElementById('municipio').value,
      assunto: document.getElementById('assunto').value,
      endereco: document.getElementById('endereco').value.trim(),
      sintese: document.getElementById('sintese').value.trim(),
      denunciado: document.getElementById('denunciado').value.trim(),
      denunciante: document.getElementById('denunciante').value.trim(),
      contato: document.getElementById('contato').value.trim(),
      latitude: localMarcado ? localMarcado.lat : '',
      longitude: localMarcado ? localMarcado.lng : '',
      website: document.getElementById('website').value
    };
    if (!dados.municipio) { erro.textContent = 'Selecione o município do fato.'; return; }
    if (!dados.assunto) { erro.textContent = 'Selecione o assunto.'; return; }
    if (!dados.endereco) { erro.textContent = 'Informe o endereço ou o local do fato.'; return; }
    if (dados.sintese.length < 10) { erro.textContent = 'Descreva os fatos (síntese).'; return; }
    var erroAnexo = checarAnexo();
    if (erroAnexo) { erro.textContent = erroAnexo; return; }

    var btn = document.getElementById('btnEnviar');
    btn.disabled = true;
    btn.textContent = 'Registrando...';
    if (!anexoArquivo) {
      // Sem anexo: fluxo de sempre (JSONP pelo shim).
      google.script.run
        .withSuccessHandler(registrarOk)
        .withFailureHandler(function (e) { registrarErro(btn, erro, e); })
        .registrarDenuncia(dados);
      return;
    }
    // Com anexo: POST com o arquivo em base64 (JSONP não carrega arquivo).
    var leitor = new FileReader();
    leitor.onload = function () {
      var base64 = String(leitor.result || '').split(',')[1] || '';
      var mime = anexoArquivo.type;
      if (!mime) {
        mime = /\.pdf$/i.test(anexoArquivo.name) ? 'application/pdf'
          : /\.png$/i.test(anexoArquivo.name) ? 'image/png' : 'image/jpeg';
      }
      dados.anexo = { nome: anexoArquivo.name, mime: mime, base64: base64 };
      fetch(P4_API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ fn: 'registrarDenuncia', dados: dados })
      }).then(function (r) { return r.json(); })
        .then(function (resp) {
          if (resp && resp.ok && resp.result) registrarOk(resp.result);
          else registrarErro(btn, erro, new Error((resp && resp.error) || 'resposta inesperada do servidor.'));
        })
        .catch(function () {
          registrarErro(btn, erro, new Error('falha de comunicação com o servidor.'));
        });
    };
    leitor.onerror = function () {
      registrarErro(btn, erro, new Error('não foi possível ler o arquivo anexo.'));
    };
    leitor.readAsDataURL(anexoArquivo);
  });

  document.getElementById('btnOutra').addEventListener('click', function () {
    document.getElementById('formulario').querySelectorAll('input, select, textarea').forEach(function (c) { c.value = ''; });
        anexoArquivo = null;
        document.getElementById('anexoNome').textContent = '';
        document.getElementById('comprovante').style.display = 'none';
        document.getElementById('formulario').style.display = 'block';
        document.getElementById('coords').textContent = '';
        if (marcador && mapaB) { mapaB.removeLayer(marcador); marcador = null; }
        localMarcado = null;
        window.scrollTo(0, 0);
  });

  var balcaoIniciado = false;
  function iniciarBalcao() {
    if (balcaoIniciado) { if (mapaB) setTimeout(function () { mapaB.invalidateSize(); }, 150); return; }
    balcaoIniciado = true;
    carregarConfig();
  }
