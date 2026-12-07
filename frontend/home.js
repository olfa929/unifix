// Public home page shown at "/" before signing in. It explains what UniFix does and
// leads to the sign-in page; signed-in visitors get a shortcut to their workspace.
import { t } from './i18n.js';
import { esc, icon } from './ui.js';

const roles = [
  ['book', 'homeRoleStudent', 'homeRoleStudentText'],
  ['presentation', 'homeRoleProfessor', 'homeRoleProfessorText'],
  ['wrench', 'homeRoleTechnician', 'homeRoleTechnicianText'],
  ['sliders', 'homeRoleAdmin', 'homeRoleAdminText'],
];
const steps = [
  ['plus', 'homeStep1', 'homeStep1Text'],
  ['team', 'homeStep2', 'homeStep2Text'],
  ['wrench', 'homeStep3', 'homeStep3Text'],
  ['check', 'homeStep4', 'homeStep4Text'],
];
const highlights = [
  ['alert', 'homeSafety', 'homeSafetyText'],
  ['users', 'homeDuplicates', 'homeDuplicatesText'],
  ['offline', 'homeMobile', 'homeMobileText'],
  ['globe', 'homeLanguages', 'homeLanguagesText'],
];

function cta(workspacePath) {
  return workspacePath
    ? '<a class="hero-action" href="' + esc(workspacePath) + '">' + icon('dashboard') + esc(t('homeOpenWorkspace')) + '</a>'
    : '<a class="hero-action" href="/login">' + icon('key') + esc(t('signIn')) + '</a>';
}

export function renderHome(main, workspacePath = '') {
  document.title = 'UniFix · ' + t('homeTitleShort');
  const cards = (items, className) => items.map(([glyph, title, text], i) =>
    '<article class="' + className + '"><span class="home-glyph">' + icon(glyph) + '</span>' + (className === 'home-step' ? '<span class="home-step-number">' + (i + 1) + '</span>' : '') + '<h3>' + esc(t(title)) + '</h3><p>' + esc(t(text)) + '</p></article>').join('');
  main.innerHTML = '<div class="home">'
    + '<section class="hero home-hero"><div class="hero-content"><span class="hero-kicker"><i></i>' + esc(t('homeKicker')) + '</span><h1>' + esc(t('homeHeadline')) + '</h1><p>' + esc(t('homeLead')) + '</p>'
    + '<div class="home-actions" id="home-cta">' + cta(workspacePath) + '<a class="home-secondary" href="#how">' + esc(t('homeHowLink')) + '</a></div></div>'
    + '<div class="hero-art" aria-hidden="true"><div class="drafting-board"><i class="draft-line"></i><span class="ring outer"></span><span class="ring middle"></span><span class="ring inner-ring"></span><span class="plate"></span><img src="/symbol.png" alt=""></div></div></section>'
    + '<section class="home-section" id="how" aria-labelledby="how-title"><h2 id="how-title">' + esc(t('homeHowTitle')) + '</h2><div class="home-steps">' + cards(steps, 'home-step') + '</div></section>'
    + '<section class="home-section" aria-labelledby="roles-title"><h2 id="roles-title">' + esc(t('homeRolesTitle')) + '</h2><div class="home-grid">' + cards(roles, 'home-card') + '</div></section>'
    + '<section class="home-section" aria-labelledby="highlights-title"><h2 id="highlights-title">' + esc(t('homeHighlightsTitle')) + '</h2><div class="home-grid">' + cards(highlights, 'home-card') + '</div></section>'
    + '<section class="home-quality" aria-labelledby="quality-title"><div><span class="home-glyph">' + icon('check') + '</span><h2 id="quality-title">' + esc(t('homeQualityTitle')) + '</h2><p>' + esc(t('homeQualityText')) + '</p></div>'
    + '<ul>' + ['homeQuality1', 'homeQuality2', 'homeQuality3', 'homeQuality4'].map(k => '<li>' + icon('check') + esc(t(k)) + '</li>').join('') + '</ul></section>'
    + '<section class="home-access" aria-labelledby="access-title"><h2 id="access-title">' + esc(t('homeAccessTitle')) + '</h2><p>' + esc(t('homeAccessText')) + '</p>'
    + '<div class="home-actions">' + (workspacePath ? cta(workspacePath).replace('hero-action', 'primary') : '<a class="primary" href="/login">' + icon('key') + esc(t('signIn')) + '</a>') + '<a class="text-btn" href="/login#forgot">' + esc(t('forgotPassword')) + '</a></div></section>'
    + '</div>';
}

export function homeHeaderAction(workspacePath = '') {
  return workspacePath
    ? '<a class="primary small" href="' + esc(workspacePath) + '">' + esc(t('homeOpenWorkspace')) + '</a>'
    : '<a class="primary small" href="/login">' + esc(t('signIn')) + '</a>';
}
