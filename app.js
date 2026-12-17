/* Casca do site único do 4 PEL: login pelo código, navegação entre as
   páginas (Início, Demandas, Gestão, Denúncia) e o painel de contadores. */
var p4GestaoIniciada = false;

function p4MostrarLogin(msg) {
  document.getElementById('p4-topo').style.display = 'none';
  document.getElementById('p4-nav').style.display = 'none';
  document.querySelectorAll('.p4-pagina').forEach(function (s) { s.classList.remove('ativa'); });
  var lg = document.getElementById('p4-login');
  lg.style.display = 'flex';
  document.getElementById('p4LoginErro').textContent = msg || '';
}

function p4SessaoExpirou() {
  p4SalvarToken('');
  TOKEN = '';
  p4MostrarLogin('Sessão expirada. Digite o código de acesso novamente.');
}

function p4EntrarNoApp() {
  document.getElementById('p4-login').style.display = 'none';
  document.getElementById('p4-topo').style.display = 'flex';
  document.getElementById('p4-nav').style.display = 'flex';
  mostrarPagina('inicio');
  carregarPainel();
  p4Identidade();
}

/* Trava de nível de acesso (estilo Sala de Apoio): login pessoal comum
   fica travado no próprio GP e não vê as funções de administrador
   (cadastrar militar/viatura e a Intendência). */
function p4Identidade() {
  p4Chamar('quemSouEu', [P4_TOKEN], function (r) {
    if (!r) return;
    window.P4_USER = r;
    window.P4_TRAVA_GP = (!r.admin && r.gp) ? r.gp : null;
    p4AplicarTrava();
  }, function () {});
}
function p4AplicarTrava() {
  var u = window.P4_USER;
  if (!u) return;
  if (window.P4_TRAVA_GP) {
    var sel = document.getElementById('selGp');
    if (sel) { sel.value = window.P4_TRAVA_GP; sel.disabled = true; }
    if (window.p4AplicarTravaMapa) p4AplicarTravaMapa();
  }
  if (!u.admin) {
    var bn = document.getElementById('btnNovoMilitar');
    if (bn) bn.style.display = 'none';
    var ev = document.getElementById('editorViatura');
    if (ev) ev.style.display = 'none';
    document.querySelectorAll('[data-aba="intendencia"]').forEach(function (b) { b.style.display = 'none'; });
    var abaInt = document.getElementById('aba-intendencia');
    if (abaInt && abaInt.classList.contains('ativa')) {
      abaInt.classList.remove('ativa');
      var abaEf = document.getElementById('aba-efetivo');
      if (abaEf) abaEf.classList.add('ativa');
      document.querySelectorAll('.abas button').forEach(function (b) {
        b.classList.toggle('ativa', b.getAttribute('data-aba') === 'efetivo');
      });
    }
  }
}

function mostrarPagina(nome) {
  var det = document.getElementById('detalheBalcao');
  if (det) det.classList.remove('aberto');
  var detV = document.getElementById('detalheVisita');
  if (detV) detV.classList.remove('aberto');
  ['editorOficioMapa', 'painelBalcao', 'painelMpPj', 'painelRespBalcao'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  document.querySelectorAll('.p4-pagina').forEach(function (s) { s.classList.remove('ativa'); });
  document.getElementById('pg-' + nome).classList.add('ativa');
  document.querySelectorAll('#p4-nav button').forEach(function (b) {
    b.classList.toggle('ativa', b.getAttribute('data-ir') === nome);
  });
  if (nome === 'demandas') {
    var dg = document.getElementById('p4-diag');
    if (dg) { dg.style.display = 'block'; dg.textContent = 'DIAG: cliquei Demandas; mapaIniciado=' + window.mapaIniciado + '; iniciarMapa=' + (typeof iniciarMapa) + '; L=' + (typeof L) + '; mapa=' + (typeof mapa); }
    if (!window.mapaIniciado) iniciarMapa();
    if (dg) dg.textContent += ' | depois: listaGrupamentos=' + document.getElementById('listaGrupamentos').innerHTML.length + ' chars';
    /* O mapa é criado com a página escondida (tamanho zero); ao mostrar a
       página é preciso recalcular o tamanho, senão os tiles não renderizam. */
    setTimeout(function () { if (window.mapa) mapa.invalidateSize(); }, 250);
    setTimeout(function () { if (window.mapa) mapa.invalidateSize(); }, 1200);
  }
  if (nome === 'gestao' && !p4GestaoIniciada) {
    p4GestaoIniciada = true;
    iniciarGestao();
  }
  if (nome === 'balcao') iniciarBalcao();
  if (nome === 'agenda') iniciarAgenda();
  if (nome === 'gdo') iniciarGdo();
}

function carregarPainel() {
  p4Chamar('getPontos', [P4_TOKEN], function (pontos) {
    var pend = 0, atend = 0;
    (pontos || []).forEach(function (p) {
      if (p.atendido) atend++; else pend++;
    });
    document.getElementById('cntMcPend').textContent = pend;
    document.getElementById('cntMcAtend').textContent = atend;
  }, function () { /* sem rede: mantém os traços */ });
  p4Chamar('getBalcao', [P4_TOKEN], function (lista) {
    document.getElementById('cntBalcao').textContent = (lista || []).length;
  }, function () {});
  p4Chamar('getOficiosMapa', [P4_TOKEN, ''], function (lista) {
    var n = 0;
    (lista || []).forEach(function (o) { if (o.status === 'A atender') n++; });
    document.getElementById('cntOficios').textContent = n;
  }, function () {});
  p4Chamar('getAgenda', [P4_TOKEN], function (lista) {
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var limite = new Date(hoje); limite.setDate(limite.getDate() + 7);
    var n = 0;
    (lista || []).forEach(function (it) {
      if (it.status !== 'Pendente') return;
      var p = String(it.data || '').split('/');
      if (p.length !== 3) return;
      var d = new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
      if (d <= limite) n++;
    });
    document.getElementById('cntAgenda').textContent = n;
  }, function () {});
}

var p4CpfPendente = '';
function p4MostrarBlocoLogin(qual) {
  document.getElementById('blocoLoginCpf').style.display = qual === 'cpf' ? '' : 'none';
  document.getElementById('blocoCriarSenha').style.display = qual === 'criar' ? '' : 'none';
  document.getElementById('blocoLoginCodigo').style.display = qual === 'codigo' ? '' : 'none';
  document.getElementById('p4LoginErro').textContent = '';
}
function p4EntrarComToken(r, tipo) {
  p4SalvarToken(r.token);
  try { localStorage.setItem('p4_login_tipo', tipo); } catch (e) {}
  TOKEN = P4_TOKEN;
  p4EntrarNoApp();
}
function p4TentarEntrar() {
  var cpf = document.getElementById('p4Cpf').value;
  var senha = document.getElementById('p4Senha').value;
  var erro = document.getElementById('p4LoginErro');
  erro.textContent = '';
  if (!cpf) { erro.textContent = 'Digite a matrícula ou o CPF.'; return; }
  p4Chamar('entrarComCpf', [cpf, senha], function (r) {
    if (r && r.ok && r.token) { p4EntrarComToken(r, 'cpf'); return; }
    if (r && r.criarSenha) {
      p4CpfPendente = cpf;
      document.getElementById('criarSenhaTexto').textContent =
        'Olá, ' + (r.nome || '') + ' — primeiro acesso: crie sua senha.';
      p4MostrarBlocoLogin('criar');
      return;
    }
    erro.textContent = (r && r.mensagem) || 'Não foi possível entrar.';
  }, function (e) { erro.textContent = e.message; });
}
function p4CriarSenha() {
  var s1 = document.getElementById('p4NovaSenha').value;
  var s2 = document.getElementById('p4NovaSenha2').value;
  var erro = document.getElementById('p4LoginErro');
  erro.textContent = '';
  if (s1.length < 4) { erro.textContent = 'A senha deve ter ao menos 4 caracteres.'; return; }
  if (s1 !== s2) { erro.textContent = 'As senhas não conferem.'; return; }
  p4Chamar('definirSenha', [p4CpfPendente, s1], function (r) {
    if (r && r.ok && r.token) p4EntrarComToken(r, 'cpf');
    else erro.textContent = (r && r.mensagem) || 'Não foi possível criar a senha.';
  }, function (e) { erro.textContent = e.message; });
}
function p4TentarEntrarCodigo() {
  var codigo = document.getElementById('p4Codigo').value;
  var erro = document.getElementById('p4LoginErro');
  erro.textContent = '';
  if (!codigo) { erro.textContent = 'Digite o código.'; return; }
  p4Chamar('entrarComCodigo', [codigo], function (r) {
    if (r && r.ok && r.token) p4EntrarComToken(r, 'codigo');
    else erro.textContent = (r && r.mensagem) || 'Código incorreto.';
  }, function (e) { erro.textContent = e.message; });
}

document.getElementById('btnP4Entrar').addEventListener('click', p4TentarEntrar);
document.getElementById('p4Senha').addEventListener('keydown', function (e) {
  if (e.key === 'Enter') p4TentarEntrar();
});
document.getElementById('btnP4CriarSenha').addEventListener('click', p4CriarSenha);
document.getElementById('btnP4EntrarCodigo').addEventListener('click', p4TentarEntrarCodigo);
document.getElementById('p4Codigo').addEventListener('keydown', function (e) {
  if (e.key === 'Enter') p4TentarEntrarCodigo();
});
document.getElementById('linkCodigo').addEventListener('click', function (e) {
  e.preventDefault(); p4MostrarBlocoLogin('codigo');
});
document.getElementById('linkCpf').addEventListener('click', function (e) {
  e.preventDefault(); p4MostrarBlocoLogin('cpf');
});
document.getElementById('linkVoltarLogin').addEventListener('click', function (e) {
  e.preventDefault(); p4MostrarBlocoLogin('cpf');
});
document.getElementById('btnVoltarMapa').addEventListener('click', function () {
  var p = document.getElementById('painelMpPj');
  if (p) p.style.display = 'none';
  var pb = document.getElementById('painelBalcao');
  if (pb) pb.style.display = 'none';
  mostrarPagina('demandas');
  window.scrollTo(0, 0);
});
document.getElementById('btnSair').addEventListener('click', function () {
  p4SalvarToken('');
  try { localStorage.removeItem('p4_login_tipo'); } catch (e) {}
  TOKEN = '';
  p4MostrarLogin('');
});
document.querySelectorAll('[data-ir]').forEach(function (el) {
  el.addEventListener('click', function (e) {
    if (el.tagName === 'A') e.preventDefault();
    mostrarPagina(el.getAttribute('data-ir'));
  });
});

if (P4_TOKEN) {
  TOKEN = P4_TOKEN;
  p4EntrarNoApp();
} else {
  p4MostrarLogin('');
}
