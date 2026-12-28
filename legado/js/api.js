/* ==========================================================
   Login (Firebase Authentication) e dados (Firestore): window.OSApi

   usuarios/{uid}                  { nome, email, papel, ativo }
   config/atual                    { base: {id, partes, ...}, coords: {id, partes, ...} }
   bases/{id}/partes/{n}           base da planilha, JSON compactado (gzip) em pedaços
   bases/{id}/ajustes/{grupo}      { itens: { idDaOS: JSON }, por, em }   (até 200 OS por documento)
   config/regionais                { itens: [{ regional, setor, superintendencia }], por, em }
   coords/{id}/partes/{n}          coordenadas, mesmo formato da base
   historico/{auto}                quem mudou o quê

   A base não fica em um documento por OS porque cada abertura do painel custaria 31 mil leituras.
   ========================================================== */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PAPEL = { admin: 'Administrador', editor: 'Programador', leitura: 'Só leitura' };
  const PEDACO = 700 * 1024; // limite do Firestore: 1 MiB por documento
  const POR_GRUPO = 200;
  const A = { usuario: null, aoMudar: () => {}, aoStatus: () => {}, aoCoords: () => {}, aoRegionais: () => {} };

  const emulador = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emulador');
  let fb, auth, db, config = null, baseId = '';
  let enviado = new Map(); // id -> JSON que já está no banco (ou a caminho)
  let atual = null, sujo = false, timer = 0, pendentes = 0, lento = 0, mudancas = 0, saindo = false;

  function ligar() {
    const cfg = emulador ? { apiKey: 'teste', projectId: 'demo-npp', authDomain: 'demo-npp.firebaseapp.com' } : window.NPP_FIREBASE;
    if (!cfg) throw new Error('falta configurar o Firebase em js/firebase-config.js.');
    fb = window.firebase;
    fb.initializeApp(cfg);
    auth = fb.auth(); db = fb.firestore();
    auth.languageCode = 'pt-BR';
    if (emulador) { auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true }); db.useEmulator('127.0.0.1', 8085); }
  }
  const agora = () => fb.firestore.FieldValue.serverTimestamp();

  const ERROS = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'E-mail ou senha incorretos.', 'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-login-credentials': 'E-mail ou senha incorretos.', 'auth/invalid-email': 'Digite um e-mail válido.', 'auth/user-disabled': 'Este acesso foi desativado.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.', 'auth/network-request-failed': 'Sem conexão com a internet.',
    'auth/email-already-in-use': 'Já existe um acesso com esse e-mail.', 'auth/weak-password': 'A senha precisa ter pelo menos 8 caracteres.',
    'auth/operation-not-allowed': 'O login por e-mail e senha não está ativado no Firebase.', 'permission-denied': 'Seu perfil não permite esta ação.',
    unavailable: 'Sem conexão com o banco de dados.', 'resource-exhausted': 'O limite diário do Firebase foi atingido. Tente de novo amanhã.',
  };
  const traduz = (e) => { const t = ERROS[e?.code]; if (!t) return e; console.warn(e); return Object.assign(new Error(t), { code: e.code }); };

  // ---------- JSON grande <-> pedaços compactados ----------
  const fluxo = async (dados, t) => new Uint8Array(await new Response(new Blob([dados]).stream().pipeThrough(t)).arrayBuffer());
  async function gravarPartes(ref, obj) {
    const z = await fluxo(JSON.stringify(obj), new CompressionStream('gzip'));
    const n = Math.ceil(z.length / PEDACO);
    for (let i = 0; i < n; i++) await ref.collection('partes').doc(String(i)).set({ dados: fb.firestore.Blob.fromUint8Array(z.slice(i * PEDACO, (i + 1) * PEDACO)) });
    return n;
  }
  async function lerPartes(ref, n) {
    const ds = await Promise.all(Array.from({ length: n }, (_, i) => ref.collection('partes').doc(String(i)).get({ source: 'server' })));
    if (ds.some((d) => !d.exists)) throw new Error('A base no banco está incompleta.');
    return JSON.parse(new TextDecoder().decode(await fluxo(new Blob(ds.map((d) => d.data().dados.toUint8Array())), new DecompressionStream('gzip'))));
  }

  // ---------- overlay do painel <-> um item por OS ----------
  const texto = (v) => JSON.stringify({ edit: v.edit, created: v.created, deleted: v.deleted, redist: v.redist });
  function itensDe(ov) {
    const m = new Map(), de = (id) => { if (!m.has(id)) m.set(id, {}); return m.get(id); };
    for (const [id, e] of Object.entries(ov.edits)) de(id).edit = e;
    for (const c of ov.created) de(c.id).created = c;
    for (const id of ov.deleted) de(id).deleted = true;
    for (const [id, r] of Object.entries(ov.redist || {})) de(id).redist = r;
    return new Map([...m].map(([id, v]) => [id, texto(v)]));
  }
  function aplicar(ov, itens) { // [[id, json|null]]
    const ids = new Set(itens.map(([id]) => id));
    ov.created = ov.created.filter((c) => !ids.has(c.id));
    ov.deleted = ov.deleted.filter((id) => !ids.has(id));
    for (const [id, j] of itens) {
      delete ov.edits[id]; delete ov.redist[id];
      if (!j) { enviado.delete(id); continue; }
      const v = JSON.parse(j);
      if (v.edit) ov.edits[id] = v.edit;
      if (v.created) ov.created.push(v.created);
      if (v.deleted) ov.deleted.push(id);
      if (v.redist) ov.redist[id] = v.redist;
      enviado.set(id, j);
    }
  }
  const grupoDe = (id) => (id[0] === 'b' ? 'b' + Math.floor(+id.slice(1) / POR_GRUPO) : 'u' + ([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 20));
  function porGrupo(itens) {
    const m = new Map();
    for (const [id, j] of itens) { const g = grupoDe(id); if (!m.has(g)) m.set(g, {}); m.get(g)[id] = j ?? fb.firestore.FieldValue.delete(); }
    return m;
  }
  function diferenca() {
    const a = itensDe(atual), itens = [];
    for (const [id, j] of a) if (enviado.get(id) !== j) itens.push([id, j]);
    for (const id of enviado.keys()) if (!a.has(id)) itens.push([id, null]);
    return itens;
  }

  // ---------- salvar ----------
  const refBase = () => db.collection('bases').doc(baseId);
  function status() {
    clearTimeout(lento);
    if (!sujo && !pendentes) { A.aoStatus('salvo'); return; }
    A.aoStatus(navigator.onLine ? 'salvando' : 'erro');
    lento = setTimeout(() => A.aoStatus('erro'), 5000);
  }
  A.salvar = (ov) => {
    atual = ov; sujo = true; status();
    clearTimeout(timer); timer = setTimeout(enviar, 250);
  };
  // campos que mudaram, para o histórico
  function resumo(id, antes, depois) {
    const a = antes ? JSON.parse(antes) : {}, d = depois ? JSON.parse(depois) : {}, x = a.edit || a.created || {}, y = d.edit || d.created || {};
    const campos = {};
    if (antes && depois) for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (x[k] !== y[k]) campos[k] = [x[k] ?? '', y[k] ?? ''];
    return { id, os: y.os || x.os || '', acao: d.deleted ? 'excluida' : !depois ? 'desfeita' : d.created && !antes ? 'criada' : 'alterada', ...(antes && depois ? { campos } : { prog: y.prog || '', status: y.status || '' }) };
  }
  function enviar() {
    clearTimeout(timer);
    const itens = diferenca();
    sujo = false;
    if (!itens.length) { status(); return; }
    const lote = db.batch(), por = auth.currentUser.uid;
    for (const [g, m] of porGrupo(itens)) lote.set(refBase().collection('ajustes').doc(g), { itens: m, por, em: agora() }, { merge: true });
    const linhas = itens.map(([id, j]) => JSON.stringify(resumo(id, enviado.get(id), j)));
    for (let i = 0; i < linhas.length; i += 500) lote.set(db.collection('historico').doc(), { por, em: agora(), base: baseId, n: Math.min(500, linhas.length - i), mudancas: `[${linhas.slice(i, i + 500).join()}]` });
    for (const [id, j] of itens) if (j) enviado.set(id, j); else enviado.delete(id);
    pendentes++; status();
    // sem conexão, o Firestore guarda e reenvia sozinho; só rejeita quando o banco recusa
    lote.commit().then(() => { pendentes--; status(); }, (e) => {
      pendentes--; saindo = true;
      A.aoStatus('recusado', traduz(e).message);
      setTimeout(() => location.reload(), 3500);
    });
  }
  const esperar = async () => { if (sujo) enviar(); if (pendentes) await Promise.race([db.waitForPendingWrites(), new Promise((_, no) => { setTimeout(() => no(new Error('Ainda há alterações sem salvar. Confira a conexão e tente de novo.')), 8000); })]); };

  // ---------- receber ----------
  let fila = new Map(), avisar = 0;
  function chegou(g, doc) { // compara o grupo com o que já temos
    const itens = doc || {}, vistos = new Set();
    for (const [id, j] of Object.entries(itens)) { vistos.add(id); if (enviado.get(id) !== j) fila.set(id, j); else fila.delete(id); }
    for (const id of enviado.keys()) if (!vistos.has(id) && grupoDe(id) === g) fila.set(id, null);
    if (fila.size) { clearTimeout(avisar); avisar = setTimeout(descarregar, 150); }
  }
  function descarregar() {
    if ($('.is-dragging, .map-ghost')) { avisar = setTimeout(descarregar, 400); return; } // não redesenha no meio de um arrasto
    const meus = new Set(sujo ? diferenca().map(([id]) => id) : []);
    const itens = [...fila].filter(([id, j]) => !meus.has(id) && (enviado.get(id) ?? null) !== j);
    fila = new Map();
    if (!itens.length) return;
    mudancas++;
    aplicar(atual, itens);
    A.aoMudar(itens.length);
  }

  // ---------- entrada ----------
  A.iniciar = async () => {
    ligar();
    await new Promise((ok) => { const p = auth.onAuthStateChanged(() => { p(); ok(); }); });
    let aviso = '';
    for (;;) {
      if (!auth.currentUser) await telaLogin(aviso);
      try {
        const d = await db.collection('usuarios').doc(auth.currentUser.uid).get({ source: 'server' });
        if (d.exists && d.data().ativo) { A.usuario = { uid: d.id, ...d.data() }; break; }
        aviso = 'Seu e-mail ainda não tem acesso ao painel. Peça ao administrador.';
      } catch (e) { if (e.code !== 'permission-denied') throw traduz(e); aviso = 'Seu e-mail ainda não tem acesso ao painel. Peça ao administrador.'; }
      await auth.signOut();
    }
    $('.login')?.remove();
    const c = await db.collection('config').doc('atual').get({ source: 'server' });
    config = c.data();
    if (!config?.base) throw new Error('o banco ainda está sem a base da planilha.');
    baseId = config.base.id;
    const ov = { edits: {}, created: [], deleted: [], seq: 0, redist: {}, base: config.base.geradoEm };
    const refReg = db.collection('config').doc('regionais');
    const [base, coords, regionais] = await Promise.all([
      lerPartes(refBase(), config.base.partes),
      config.coords ? lerPartes(db.collection('coords').doc(config.coords.id), config.coords.partes) : { os: {}, placa: {} },
      refReg.get({ source: 'server' }).then((d) => d.data()?.itens || null, (e) => { if (e.code === 'permission-denied') return null; throw e; }), // regras antigas: usa a tabela original
      new Promise((ok, no) => {
        let primeira = true;
        refBase().collection('ajustes').onSnapshot((s) => {
          if (primeira) { primeira = false; aplicar(ov, s.docs.flatMap((d) => Object.entries(d.data().itens || {}))); atual = ov; ok(); return; }
          s.docChanges().forEach((m) => chegou(m.doc.id, m.type === 'removed' ? null : m.doc.data().itens));
        }, (e) => { no(e); if (!saindo) A.aoStatus('erro'); });
      }),
    ]).catch((e) => { throw traduz(e); });

    let regAtual = JSON.stringify(regionais);
    refReg.onSnapshot((s) => {
      const l = s.data()?.itens || null, j = JSON.stringify(l);
      if (s.metadata.hasPendingWrites || j === regAtual) return;
      regAtual = j; A.aoRegionais(l);
    }, () => {});

    // troca de base, coordenadas ou perfil feita por outra pessoa
    db.collection('config').doc('atual').onSnapshot(async (s) => {
      const n = s.data(); if (!n || s.metadata.hasPendingWrites || saindo) return;
      if (n.base.id !== baseId) { saindo = true; location.reload(); return; }
      const mudou = n.coords?.id !== config.coords?.id; config = n;
      if (mudou) A.aoCoords(await lerPartes(db.collection('coords').doc(n.coords.id), n.coords.partes));
    }, () => {});
    db.collection('usuarios').doc(A.usuario.uid).onSnapshot((s) => { const u = s.data(); if (!saindo && (!u?.ativo || u.papel !== A.usuario.papel)) { saindo = true; location.reload(); } }, () => {});
    window.addEventListener('beforeunload', (ev) => { if (!saindo && (sujo || pendentes)) ev.preventDefault(); });
    ['online', 'offline'].forEach((t) => window.addEventListener(t, status));
    return { base, overlay: ov, coords, regionais };
  };
  Object.defineProperties(A, {
    podeEditar: { get: () => ['admin', 'editor'].includes(A.usuario?.papel) },
    admin: { get: () => A.usuario?.papel === 'admin' },
  });

  // Base nova: grava tudo à parte e só no fim aponta config/atual para ela. A anterior continua guardada.
  A.trocarBase = async (base, ov) => {
    await esperar();
    const m0 = mudancas, ref = db.collection('bases').doc(), itens = itensDe(ov), por = auth.currentUser.uid;
    try {
      const partes = await gravarPartes(ref, base);
      const grupos = [...porGrupo([...itens])];
      for (let i = 0; i < grupos.length; i += 100) {
        const l = db.batch();
        grupos.slice(i, i + 100).forEach(([g, m]) => l.set(ref.collection('ajustes').doc(g), { itens: m, por, em: agora() }));
        await l.commit();
      }
      const cfg = db.collection('config').doc('atual'), antes = baseId;
      const info = { id: ref.id, partes, geradoEm: base.geradoEm, fonte: base.fonte, total: base.total };
      saindo = true; // a mudança de config é minha: não recarregar
      await db.runTransaction(async (t) => {
        const a = (await t.get(cfg)).data();
        if (a.base.id !== antes || mudancas !== m0) throw new Error('Os dados mudaram enquanto você importava. Recarregue e tente de novo.');
        t.update(cfg, { base: info });
        t.set(db.collection('historico').doc(), { por, em: agora(), base: ref.id, n: base.total, mudancas: JSON.stringify([{ acao: 'base trocada', fonte: base.fonte, anterior: antes }]) });
      });
    } catch (e) { saindo = false; throw traduz(e); }
    // os ouvintes ainda seguem a base antiga: recarrega assim que a janela de importação fechar
    baseId = ref.id; enviado = itens; atual = ov;
    A.recarregarDepois();
  };
  A.recarregarDepois = () => { const t = setInterval(() => { if (!$('.modal') && !sujo && !pendentes) { clearInterval(t); saindo = true; location.reload(); } }, 1200); };

  A.salvarCoords = async (c) => {
    try {
      const ref = db.collection('coords').doc(), partes = await gravarPartes(ref, c);
      const info = { id: ref.id, partes, fonte: c.fonte || '' };
      config = { ...config, coords: info };
      await db.collection('config').doc('atual').update({ coords: info });
    } catch (e) { throw traduz(e); }
  };

  A.salvarRegionais = async (itens) => {
    try { await db.collection('config').doc('regionais').set({ itens, por: auth.currentUser.uid, em: agora() }); } catch (e) { throw traduz(e); }
  };

  // ---------- login ----------
  const campo = (nome, rotulo, op = {}) => `<div class="field"><label for="lg_${op.id || nome}">${rotulo}</label>
    <input id="lg_${op.id || nome}" name="${nome}" type="${op.tipo || 'text'}" autocomplete="${op.auto || 'off'}"></div>`;
  const senhaOk = (s) => { if (s.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.'); return s; };

  function telaLogin(aviso) {
    $('.login')?.remove();
    const el = document.createElement('div');
    el.className = 'login';
    el.innerHTML = `
      <form class="login__box" novalidate aria-labelledby="lgTitle">
        <svg class="login__logo" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="#00A443"/><path d="M35 10 18 36h12l-3 18 17-27H32z" fill="#fff"/></svg>
        <h2 id="lgTitle">Entrar no painel</h2>
        <p>NPP - Núcleo de Produção e Produtividade</p>
        ${campo('email', 'E-mail', { tipo: 'email', auto: 'username' })}
        ${campo('senha', 'Senha', { tipo: 'password', auto: 'current-password' })}
        <label class="login__fica"><input type="checkbox" name="fica"> Manter conectado neste computador</label>
        <p class="login__erro" role="alert" ${aviso ? '' : 'hidden'}>${esc(aviso)}</p>
        <button class="btn btn--primary" type="submit">Entrar</button>
        <button class="login__link" type="button">Esqueci a senha ou é meu primeiro acesso</button>
      </form>`;
    document.body.appendChild(el);
    const f = $('form', el), msg = $('.login__erro', el), bt = $('[type=submit]', el);
    const falha = (t, ok) => { msg.textContent = t; msg.hidden = false; msg.classList.toggle('is-ok', !!ok); };
    setTimeout(() => f.elements.email.focus(), 60);
    $('.login__link', el).onclick = async (ev) => {
      const email = f.elements.email.value.trim();
      if (!email) { falha('Digite o seu e-mail acima e clique de novo.'); f.elements.email.focus(); return; }
      ev.target.disabled = true;
      try { await auth.sendPasswordResetEmail(email); falha('Se esse e-mail tiver acesso, você vai receber um link para criar a senha. Confira também o spam.', true); } catch (e) { falha(traduz(e).message); }
      ev.target.disabled = false;
    };
    return new Promise((ok) => {
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const email = f.elements.email.value.trim(), senha = f.elements.senha.value;
        if (!email || !senha) { falha('Preencha o e-mail e a senha.'); return; }
        bt.disabled = true; msg.hidden = true;
        try {
          await auth.setPersistence(f.elements.fica.checked ? 'local' : 'session');
          await auth.signInWithEmailAndPassword(email, senha);
          bt.textContent = 'Carregando…'; ok();
        } catch (e) { falha(traduz(e).message); bt.disabled = false; }
      };
    });
  }
  A.sair = async () => { await esperar(); saindo = true; await auth.signOut(); location.reload(); };

  // ---------- conta e usuários ----------
  // Cria o acesso em uma segunda instância, para não trocar o login do administrador
  async function criarUsuario({ nome, email, senha, papel }) {
    nome = nome.trim(); email = email.trim().toLowerCase();
    if (nome.length < 2 || nome.length > 80) throw new Error('Digite o nome da pessoa.');
    senhaOk(senha);
    const app = fb.initializeApp(fb.app().options, 'novo' + Date.now()), a2 = app.auth();
    try {
      if (emulador) a2.useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
      await a2.setPersistence('none');
      const { user } = await a2.createUserWithEmailAndPassword(email, senha);
      try { await db.collection('usuarios').doc(user.uid).set({ nome, email, papel, ativo: true }); } catch (e) { await user.delete().catch(() => {}); throw e; }
      await a2.signOut();
    } finally { await app.delete(); }
  }

  A.abrirConta = (icon, toast, locais) => {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `
      <div class="modal__box modal__box--conta" role="dialog" aria-modal="true" aria-labelledby="ctTitle">
        <div class="modal__head"><span class="modal__icon">${icon('user')}</span>
          <div><h3 id="ctTitle">${esc(A.usuario.nome)}</h3><p>${esc(A.usuario.email)} · ${PAPEL[A.usuario.papel]}</p></div>
          <button type="button" class="modal__close" data-close aria-label="Fechar">${icon('x')}</button></div>
        <div class="modal__body">
          ${locais ? `<h4 class="conta-h">Ajustes deste navegador</h4><p class="conta-p">Há <b>${locais.n}</b> agendamentos ou edições feitos aqui antes do login. Leve-os ao banco para todos verem. O que já está no banco não é alterado.</p>
          <button type="button" class="btn btn--primary btn--sm" id="ctLoc">${icon('upload')}Levar ao banco</button>` : ''}
          ${A.admin ? `<h4 class="conta-h">Usuários</h4><div class="conta-lista" id="ctLista"></div>
          <form class="conta-form" id="ctNovo" novalidate>
            ${campo('nome', 'Nome')}${campo('email', 'E-mail', { tipo: 'email' })}${campo('senha', 'Senha inicial', { tipo: 'password', auto: 'new-password' })}
            <div class="field"><label for="ctPapel">Perfil</label><select id="ctPapel" name="papel"><option value="editor">Programador</option><option value="leitura">Só leitura</option><option value="admin">Administrador</option></select></div>
            <button class="btn btn--primary btn--sm" type="submit">${icon('plus')}Adicionar</button></form>
          <p class="redist__note">${icon('info')}<span><b>Programador</b> agenda e edita. <b>Só leitura</b> consulta e exporta. <b>Administrador</b> também troca a base, importa coordenadas e cuida dos usuários.</span></p>` : ''}
          <h4 class="conta-h">Trocar minha senha</h4>
          <form class="conta-form conta-form--senha" id="ctSenha" novalidate>${campo('atual', 'Senha atual', { tipo: 'password', auto: 'current-password' })}${campo('nova', 'Nova senha', { tipo: 'password', auto: 'new-password' })}
            <button class="btn btn--soft btn--sm" type="submit">Trocar senha</button></form>
          <p class="login__erro" id="ctErro" role="alert" hidden></p>
        </div>
        <div class="modal__foot"><button type="button" class="btn btn--danger" id="ctSair">Sair</button><span class="spacer"></span><button type="button" class="btn btn--ghost" data-close>Fechar</button></div>
      </div>`;
    $('#layer').appendChild(m);
    const close = () => { m.classList.add('is-closing'); setTimeout(() => m.remove(), 200); };
    m._close = close;
    m.addEventListener('mousedown', (e) => { if (e.target === m) close(); });
    m.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
    const er = $('#ctErro', m);
    const tenta = async (fn, bt) => { er.hidden = true; if (bt) bt.disabled = true; try { await fn(); } catch (e) { er.textContent = traduz(e).message; er.hidden = false; er.scrollIntoView({ block: 'nearest' }); } finally { if (bt) bt.disabled = false; } };
    $('#ctSair', m).onclick = (e) => tenta(A.sair, e.currentTarget);
    if (locais) $('#ctLoc', m).onclick = (e) => tenta(async () => { await locais.levar(); close(); }, e.currentTarget);
    $('#ctSenha', m).onsubmit = (ev) => {
      ev.preventDefault(); const f = ev.target;
      tenta(async () => {
        const u = auth.currentUser;
        senhaOk(f.elements.nova.value);
        await u.reauthenticateWithCredential(fb.auth.EmailAuthProvider.credential(u.email, f.elements.atual.value));
        await u.updatePassword(f.elements.nova.value);
        f.reset(); toast('Senha alterada', '', 'ok');
      }, $('button', f));
    };
    if (!A.admin) return;
    const listar = async () => {
      const us = (await db.collection('usuarios').get()).docs.map((d) => ({ uid: d.id, ...d.data() })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      $('#ctLista', m).innerHTML = us.map((u) => {
        const eu = u.uid === A.usuario.uid;
        return `<div class="conta-u ${u.ativo ? '' : 'is-off'}" data-u="${esc(u.uid)}" data-email="${esc(u.email)}">
        <div><strong>${esc(u.nome)}${eu ? ' (você)' : ''}</strong><small>${esc(u.email)}${u.ativo ? '' : ' · desativado'}</small></div>
        <select aria-label="Perfil de ${esc(u.nome)}" ${eu ? 'disabled' : ''}>${Object.entries(PAPEL).map(([k, t]) => `<option value="${k}" ${k === u.papel ? 'selected' : ''}>${t}</option>`).join('')}</select>
        ${eu ? '' : `<button type="button" class="btn btn--ghost btn--sm" data-ac="senha" title="Envia um e-mail para a pessoa criar outra senha">Redefinir senha</button>
        <button type="button" class="btn btn--ghost btn--sm" data-ac="ativo" data-v="${u.ativo ? 0 : 1}">${u.ativo ? 'Desativar' : 'Reativar'}</button>`}</div>`;
      }).join('');
    };
    const mudar = (uid, d) => tenta(async () => { try { await db.collection('usuarios').doc(uid).update(d); toast('Usuário atualizado', '', 'ok'); } finally { await listar(); } });
    $('#ctLista', m).addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') mudar(e.target.closest('[data-u]').dataset.u, { papel: e.target.value }); });
    $('#ctLista', m).addEventListener('click', (e) => {
      const b = e.target.closest('[data-ac]'); if (!b) return;
      const { u, email } = b.closest('[data-u]').dataset;
      if (b.dataset.ac === 'ativo') mudar(u, { ativo: b.dataset.v === '1' });
      else tenta(async () => { await auth.sendPasswordResetEmail(email); toast('E-mail enviado', email, 'ok'); }, b);
    });
    $('#ctNovo', m).onsubmit = (ev) => { ev.preventDefault(); const f = ev.target; tenta(async () => { await criarUsuario(Object.fromEntries(new FormData(f))); f.reset(); await listar(); toast('Usuário criado', '', 'ok'); }, $('button', f)); };
    tenta(listar);
  };

  window.OSApi = A;
})();
