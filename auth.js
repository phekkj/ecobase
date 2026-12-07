// Autenticação (Firebase Auth): e-mail/senha e Google, com tela de login própria.
Fin.Auth = (() => {
  firebase.initializeApp(window.FIREBASE_CONFIG);
  const auth = firebase.auth();
  const el = document.getElementById('auth');
  let mode = 'login'; // login | signup | reset

  const MSG = {
    'auth/invalid-email': 'E-mail inválido.',
    'auth/missing-password': 'Informe a senha.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/email-already-in-use': 'Já existe uma conta com esse e-mail.',
    'auth/weak-password': 'A senha deve ter pelo menos 6 caracteres.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente novamente.',
    'auth/network-request-failed': 'Sem conexão. Verifique sua internet.',
    'auth/popup-closed-by-user': 'Login com Google cancelado.',
    'auth/cancelled-popup-request': 'Login com Google cancelado.',
    'auth/operation-not-allowed': 'Este método de login não está habilitado no Firebase.',
    'auth/unauthorized-domain': 'Este domínio não está autorizado no Firebase Authentication.'
  };

  function draw() {
    const login = mode === 'login', reset = mode === 'reset';
    el.innerHTML = `<form class="box" novalidate>
      <div class="brand" style="margin:0 0 18px"><span class="logo">C</span> Cofre</div>
      <h3>${login ? 'Entrar' : reset ? 'Recuperar senha' : 'Criar conta'}</h3>
      <label>E-mail</label><input name="email" type="email" autocomplete="email">
      ${reset ? '' : `<label>Senha</label><input name="password" type="password" autocomplete="${login ? 'current-password' : 'new-password'}">`}
      <p class="err" id="aErr"></p><p id="aOk" style="color:var(--pos);font-size:13px"></p>
      <div class="stack">
        <button class="btn" id="aGo">${login ? 'Entrar' : reset ? 'Enviar link' : 'Criar conta'}</button>
        ${reset ? '' : '<button type="button" class="btn ghost" id="aGoogle">Continuar com Google</button>'}
        ${login ? '<button type="button" class="btn ghost sm" data-m="reset">Esqueci a senha</button>' : ''}
        <button type="button" class="btn ghost sm" data-m="${login ? 'signup' : 'login'}">${login ? 'Não tem conta? Criar conta' : 'Já tenho conta'}</button>
      </div></form>`;

    const err = el.querySelector('#aErr'), ok = el.querySelector('#aOk'), form = el.querySelector('form');
    const fail = e => { console.error(e); err.textContent = MSG[e.code] || 'Não foi possível concluir. Tente novamente.'; };

    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });

    form.onsubmit = async e => {
      e.preventDefault(); err.textContent = ''; ok.textContent = '';
      const fd = new FormData(form), email = (fd.get('email') || '').trim(), pw = fd.get('password') || '';
      if (!email) { err.textContent = 'Informe o e-mail.'; return; }
      const btn = el.querySelector('#aGo'); btn.disabled = true;
      try {
        if (reset) { await auth.sendPasswordResetEmail(email); ok.textContent = 'Se o e-mail estiver cadastrado, você receberá o link de recuperação.'; }
        else if (login) await auth.signInWithEmailAndPassword(email, pw);
        else await auth.createUserWithEmailAndPassword(email, pw);
      } catch (x) { fail(x); }
      btn.disabled = false;
    };

    const g = el.querySelector('#aGoogle');
    if (g) g.onclick = async () => {
      err.textContent = '';
      try { await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); } catch (x) { fail(x); }
    };
  }

  return {
    // fn(user | null) é chamado no carregamento e a cada login/logout.
    onChange(fn) {
      auth.onAuthStateChanged(user => {
        if (user) el.hidden = true; else { mode = 'login'; draw(); el.hidden = false; }
        fn(user);
      });
    },
    // Recarrega a página para limpar qualquer estado em memória do usuário anterior.
    async signOut() { await auth.signOut(); location.reload(); }
  };
})();
