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

    var btn = document.getElementById('btnEnviar');
    btn.disabled = true;
    btn.textContent = 'Registrando...';
    google.script.run
      .withSuccessHandler(function (r) {
        document.getElementById('formulario').style.display = 'none';
        document.getElementById('protocolo').textContent = r.protocolo;
        document.getElementById('gpDestino').textContent =
          'Encaminhada ao GP de ' + r.gp + '.';
        var link = document.getElementById('linkPdf');
        if (r.pdfUrl) { link.href = r.pdfUrl; link.style.display = 'block'; }
        else { link.style.display = 'none'; }
        document.getElementById('comprovante').style.display = 'block';
        window.scrollTo(0, 0);
      })
      .withFailureHandler(function (e) {
        btn.disabled = false;
        btn.textContent = 'Gerar denúncia';
        erro.textContent = 'Erro ao registrar: ' + e.message;
      })
      .registrarDenuncia(dados);
  });

  document.getElementById('btnOutra').addEventListener('click', function () {
    document.getElementById('formulario').querySelectorAll('input, select, textarea').forEach(function (c) { c.value = ''; });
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
