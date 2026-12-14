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

var p4Seq = 0;
function p4Chamar(fn, args, onOk, onErro) {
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
