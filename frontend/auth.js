import { activateAccount, forgotPassword, resetPassword, signIn } from './api.js';
import { t } from './i18n.js';
import { esc } from './ui.js';

// Activation (/activate) and password reset (/reset) links carry a one-time token in the
// URL fragment. Read it once, then remove it from the address bar and history.
function tokenFromAddress() {
  if (!['/activate', '/reset'].includes(location.pathname)) return null;
  const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
  history.replaceState(null, '', location.pathname);
  return { kind: location.pathname.slice(1), token };
}

// Keep the token in memory only while this page is open.
let link = tokenFromAddress();
let mode = link ? link.kind : location.pathname === '/login' && location.hash === '#forgot' ? 'forgot' : 'login';
export const openingAuthLink = () => link !== null;

export function renderAuthPage(container, authenticated, message = '') {
  if (!link && mode !== 'forgot') mode = 'login';
  const titles = { login: 'welcomeBack', activate: 'activateTitle', reset: 'resetTitle', forgot: 'forgotTitle' };
  const intros = { login: 'loginIntro', activate: 'activateIntro', reset: 'resetIntro', forgot: 'forgotIntro' };
  document.title = t(titles[mode]) + ' · UniFix';
  if (mode === 'login' && location.pathname !== '/login') {
    const view = location.pathname === '/' && ['#reports', '#access'].includes(location.hash) ? location.hash : '';
    history.replaceState(null, '', '/login' + view);
  }
  const missingToken = link && !link.token;
  const newPassword = `
      <label for="auth-password">${esc(t(mode === 'reset' ? 'newPassword' : 'password'))}</label>
      <input id="auth-password" name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" aria-describedby="password-rule" required>
      <small id="password-rule">${esc(t('passwordRule'))}</small>`;
  const fields = {
    login: `
      <label for="auth-email">${esc(t('email'))}</label>
      <input id="auth-email" name="email" type="email" maxlength="254" autocomplete="username" required>
      <label for="auth-password">${esc(t('password'))}</label>
      <input id="auth-password" name="password" type="password" autocomplete="current-password" required>`,
    activate: `
      <label for="auth-name">${esc(t('name'))}</label>
      <input id="auth-name" name="name" type="text" maxlength="100" autocomplete="name" required>` + newPassword,
    reset: newPassword,
    forgot: `
      <label for="auth-email">${esc(t('email'))}</label>
      <input id="auth-email" name="email" type="email" maxlength="254" autocomplete="username" required>`,
  };
  const submitLabel = { login: 'signIn', activate: 'activateAccount', reset: 'savePassword', forgot: 'sendResetLink' };
  const footer = {
    login: `<button type="button" class="auth-secondary link-button" data-mode="forgot">${esc(t('forgotPassword'))}</button><p class="auth-foot">${esc(t('newToUnifix'))}</p>`,
    activate: `<a class="auth-secondary" href="/login">${esc(t('alreadyActivated'))}</a>`,
    reset: `<a class="auth-secondary" href="/login">${esc(t('backToSignIn'))}</a>`,
    forgot: `<button type="button" class="auth-secondary link-button" data-mode="login">${esc(t('backToSignIn'))}</button>`,
  };
  const form = missingToken ? `
    <p class="auth-note">${esc(t(link.kind === 'reset' ? 'openFullReset' : 'openFullInvitation'))}</p>
    <a class="primary" href="/login">${esc(t('backToSignIn'))}</a>
  ` : `
    <form id="auth-form">
      ${fields[mode]}
      <p id="auth-error" class="auth-error" role="alert"></p>
      <button class="primary auth-submit" type="submit">${esc(t(submitLabel[mode]))}</button>
    </form>
    ${footer[mode]}`;
  container.innerHTML = `
    <section class="auth-layout" aria-labelledby="auth-title">
      <div class="auth-identity" aria-hidden="true">
        <div class="auth-crest"><img src="/symbol.png" alt=""></div>
        <div class="auth-wordmark">Uni<span>Fix</span></div>
      </div>
      <div class="auth-fields">
        <a class="auth-home" href="/">${esc(t('backHome'))}</a>
        <h1 id="auth-title">${esc(t(titles[mode]))}</h1>
        <p class="auth-intro">${esc(t(intros[mode]))}</p>
        <p class="auth-status" id="auth-status" role="status"></p>
        ${form}
      </div>
    </section>`;
  container.querySelector('#auth-status').textContent = message;
  for (const button of container.querySelectorAll('[data-mode]')) {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      renderAuthPage(container, authenticated);
      container.querySelector('#auth-email')?.focus();
    });
  }
  const authForm = container.querySelector('#auth-form');
  if (!authForm) return;
  const submit = authForm.querySelector('button[type="submit"]');
  const errors = authForm.querySelector('#auth-error');
  const actionLabel = submit.textContent;
  authForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    errors.textContent = '';
    submit.disabled = true;
    submit.textContent = t('pleaseWait');
    const values = new FormData(authForm);
    try {
      if (mode === 'forgot') {
        await forgotPassword(values.get('email').trim());
        mode = 'login';
        renderAuthPage(container, authenticated, t('resetSent'));
        return;
      }
      if (mode === 'activate') await activateAccount(link.token, values.get('name').trim(), values.get('password'));
      else if (mode === 'reset') await resetPassword(link.token, values.get('password'));
      else await signIn(values.get('email').trim(), values.get('password'));
      link = null;
      mode = 'login';
      authForm.reset();
      history.replaceState(null, '', '/');
      await authenticated();
    } catch (error) {
      errors.textContent = error.message;
    } finally {
      if (submit.isConnected) {
        submit.disabled = false;
        submit.textContent = actionLabel;
      }
    }
  });
}
