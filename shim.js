/* Transporte do site único do 4 PEL: chama a API (Apps Script) por JSONP,
   sem login do Google e sem sair do domínio github.io.
   Expõe um objeto google.script.run compatível com o usado nos apps
   antigos, para reaproveitar o código das telas sem reescrever as chamadas. */
var P4_API = 'https://script.google.com/macros/s/AKfycbwEmC4A8Ir92XMikWkZo0pLdpqQf8M2tAQdfJVMZFt_hDPiyDExAp3geO48DeRFF_b3/exec';
var P4_TOKEN = '';
var TOKEN = '';
try { P4_TOKEN = localStorage.getItem('p4_token') || ''; } catch (e) { P4_TOKEN = ''; }

function p4SalvarToken(t) {
  P4_TOKEN = t || '';
  TOKEN = P4_TOKEN;
  try {
    if (P4_TOKEN) localStorage.setItem('p4_token', P4_TOKEN);
    else localStorage.removeItem('p4_token');
  } catch (e) { /* sem armazenamento: vale só nesta abertura */ }
}

/* Aviso animado (toast) para todo salvamento feito no site: verde com ✓
   quando salva, vermelho com ✕ quando falha. */
var P4_SALVAMENTOS = {
  salvarMilitar: 'Ficha do militar salva',
  definirSenha: 'Senha criada',
  alterarMinhaSenha: 'Senha trocada',
  salvarViatura: 'Viatura salva',
  salvarDia: 'Lançamento salvo na carga horária',
  apagarDia: 'Lançamento removido da carga horária',
  salvarItemAgenda: 'Compromisso salvo na agenda',
  setStatusAgenda: 'Agenda atualizada',
  salvarOficioMapa: 'Ofício salvo',
  responderBalcao: 'Resposta da denúncia registrada',
  removerPoligonalEnviada: 'Poligonal removida',
  registrarDenuncia: 'Denúncia registrada com sucesso',
  registrarUsoViatura: 'Uso da viatura registrado',
  salvarIntItem: 'Item da intendência salvo',
  salvarIntControlado: 'Material controlado salvo',
  removerIntControlado: 'Material controlado removido',
  registrarIntEmprestimo: 'Empréstimo registrado',
  baixarIntEmprestimo: 'Devolução registrada (baixa)',
  importarOficiosAgora: 'Importação de ofícios concluída'
};
function p4Toast(texto, ok) {
  if (!document.getElementById('p4-toast-css')) {
    var st = document.createElement('style');
    st.id = 'p4-toast-css';
    st.textContent =
      '#p4-toast{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99999;' +
      'display:flex;align-items:center;gap:9px;padding:11px 18px 11px 12px;border-radius:10px;' +
      'color:#fff;font:600 15px/1.25 -apple-system,"Segoe UI",Roboto,Arial,sans-serif;' +
      'box-shadow:0 6px 22px rgba(0,0,0,.35);opacity:0;pointer-events:none;max-width:92vw;}' +
      '#p4-toast.ok{background:#2E7A4F;}#p4-toast.erro{background:#B3261E;}' +
      '#p4-toast .p4-ic{flex:0 0 auto;width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,.25);' +
      'display:flex;align-items:center;justify-content:center;font-size:15px;}' +
      '#p4-toast.mostrar{animation:p4entrar .35s ease-out forwards;}' +
      '#p4-toast.mostrar .p4-ic{animation:p4pop .45s .1s ease-out both;}' +
      '#p4-toast.saindo{animation:p4sair .3s ease-in forwards;}' +
      '@keyframes p4entrar{from{opacity:0;transform:translate(-50%,-14px) scale(.95);}to{opacity:1;transform:translate(-50%,0) scale(1);}}' +
      '@keyframes p4sair{to{opacity:0;transform:translate(-50%,-10px) scale(.97);}}' +
      '@keyframes p4pop{0%{transform:scale(0);}70%{transform:scale(1.25);}100%{transform:scale(1);}}';
    document.head.appendChild(st);
  }
  var el = document.getElementById('p4-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'p4-toast';
    document.body.appendChild(el);
  }
  el.className = ok ? 'ok' : 'erro';
  el.innerHTML = '<span class="p4-ic">' + (ok ? '✓' : '✕') + '</span><span></span>';
  el.querySelectorAll('span')[1].textContent = texto;
  void el.offsetWidth;
  el.classList.remove('saindo');
  el.classList.add('mostrar');
  clearTimeout(el._p4t);
  el._p4t = setTimeout(function () {
    el.classList.remove('mostrar');
    el.classList.add('saindo');
  }, 3200);
}

var p4Seq = 0;
function p4Chamar(fn, args, onOk, onErro) {
  var rotuloSalvar = P4_SALVAMENTOS[fn];
  if (rotuloSalvar) {
    var okOrig = onOk, erroOrig = onErro;
    onOk = function (r) { p4Toast(rotuloSalvar, true); if (okOrig) okOrig(r); };
    onErro = function (e) {
      p4Toast('Não salvou: ' + (e && e.message ? e.message : 'erro inesperado'), false);
      if (erroOrig) erroOrig(e);
    };
  }
  var cb = '__p4cb' + (++p4Seq) + '_' + Date.now();
  var s = document.createElement('script');
  var limpo = false;
  function limpar() {
    if (limpo) return;
    limpo = true;
    try { delete window[cb]; } catch (e) { window[cb] = null; }
    if (s.parentNode) s.parentNode.removeChild(s);
  }
  window[cb] = function (resp) {
    limpar();
    if (resp && resp.ok) { if (onOk) onOk(resp.result); }
    else if (onErro) onErro(new Error((resp && resp.error) || 'Erro na API.'));
  };
  s.onerror = function () {
    limpar();
    if (onErro) onErro(new Error('Falha de comunicação com o servidor.'));
  };
  setTimeout(function () {
    if (!limpo) {
      limpar();
      if (onErro) onErro(new Error('Tempo esgotado na comunicação com o servidor.'));
    }
  }, 90000);
  s.src = P4_API + '?api=1&fn=' + encodeURIComponent(fn) +
          '&args=' + encodeURIComponent(JSON.stringify(args || [])) +
          '&callback=' + cb + '&_=' + Date.now();
  document.head.appendChild(s);
}

/* google.script.run encadeável, igual ao dos apps antigos */
function p4Runner(onOk, onErro) {
  return new Proxy({}, {
    get: function (alvo, prop) {
      if (prop === 'withSuccessHandler') {
        return function (f) { return p4Runner(f, onErro); };
      }
      if (prop === 'withFailureHandler') {
        return function (f) { return p4Runner(onOk, f); };
      }
      if (typeof prop !== 'string') return undefined;
      return function () {
        var args = Array.prototype.slice.call(arguments);
        p4Chamar(prop, args, onOk, onErro);
      };
    }
  });
}
window.google = window.google || {};
google.script = google.script || {};
Object.defineProperty(google.script, 'run', {
  get: function () { return p4Runner(null, null); }
});

/* DIAGNOSTICO TEMPORARIO — remover apos o conserto */
window.__p4erros = [];
window.addEventListener('error', function (e) {
  window.__p4erros.push((e.message || 'erro') + ' @ ' + (e.filename || '').split('/').pop() + ':' + (e.lineno || '?'));
  var b = document.getElementById('p4-diag');
  if (b) { b.style.display = 'block'; b.textContent = 'DIAG: ' + window.__p4erros.join(' | '); }
});
