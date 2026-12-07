// Public home page shown at "/" before signing in. It explains what UniFix does and
// leads to the sign-in page; signed-in visitors get a shortcut to their workspace.
// Animations are CSS-only (the CSP forbids inline styles) and switch off with prefers-reduced-motion.
import { t, tStatus } from './i18n.js';
import { esc, icon } from './ui.js';

const roles = [
  ['book', 'homeRoleStudent', 'homeRoleStudentText', 'student'],
  ['presentation', 'homeRoleProfessor', 'homeRoleProfessorText', 'professor'],
  ['wrench', 'homeRoleTechnician', 'homeRoleTechnicianText', 'technician'],
  ['sliders', 'homeRoleAdmin', 'homeRoleAdminText', 'admin'],
];
const steps = [
  ['plus', 'homeStep1', 'homeStep1Text'],
  ['team', 'homeStep2', 'homeStep2Text'],
  ['wrench', 'homeStep3', 'homeStep3Text'],
  ['check', 'homeStep4', 'homeStep4Text'],
];

function cta(workspacePath, className = 'hero-action') {
  return workspacePath
    ? '<a class="' + className + '" href="' + esc(workspacePath) + '">' + icon('dashboard') + esc(t('homeOpenWorkspace')) + '</a>'
    : '<a class="' + className + '" href="/login">' + icon('key') + esc(t('signIn')) + '</a>';
}

// A sample report card that cycles through the repair workflow.
function heroDemo() {
  const statuses = ['Submitted', 'Assigned', 'In progress', 'Resolved'];
  return '<div class="hero-demo" aria-hidden="true">'
    + '<div class="demo-orbit"><span></span><span></span><span></span></div>'
    + '<article class="demo-card"><header><span class="demo-icon">' + icon('file') + '</span><div><b>' + esc(t('homeMockTitle')) + '</b><small>' + esc(t('homeMockRoom')) + '</small></div></header>'
    + '<div class="demo-status">' + statuses.map((s, i) => '<span class="demo-pill s' + i + '">' + esc(tStatus(s)) + '</span>').join('') + '</div>'
    + '<div class="demo-progress"><i></i></div>'
    + '<ol class="demo-steps">' + statuses.map((s, i) => '<li class="d' + i + '"><i></i>' + esc(tStatus(s)) + '</li>').join('') + '</ol></article>'
    + '<div class="demo-float f1">' + icon('camera') + esc(t('homeMockPhoto')) + '</div>'
    + '<div class="demo-float f2">' + icon('mail') + esc(t('homeMockNotified')) + '</div>'
    + '</div>';
}

function feature(className, glyph, title, text, visual) {
  return '<article class="feature ' + className + ' reveal"><div class="feature-visual" aria-hidden="true">' + visual + '</div><div class="feature-text"><span class="home-glyph">' + icon(glyph) + '</span><h3>' + esc(t(title)) + '</h3><p>' + esc(t(text)) + '</p></div></article>';
}

export function renderHome(main, workspacePath = '') {
  document.title = 'UniFix · ' + t('homeTitleShort');
  const features = [
    feature('f-safety', 'alert', 'homeSafety', 'homeSafetyText', '<div class="v-alert"><span class="pulse"></span><span class="pulse p2"></span><b>' + icon('alert') + esc(t('safetyShort')) + '</b></div>'),
    feature('f-dup', 'users', 'homeDuplicates', 'homeDuplicatesText', '<div class="v-dup"><div class="v-row">' + icon('door') + '<span>' + esc(t('salle', { n: '102' })) + '</span></div><div class="v-banner">' + icon('alert') + esc(t('homeMockDuplicate')) + '</div><div class="v-follow">' + icon('users') + esc(t('sameProblem')) + '</div></div>'),
    feature('f-mobile', 'offline', 'homeMobile', 'homeMobileText', '<div class="v-phone"><span class="notch"></span><span class="line l1"></span><span class="line l2"></span><span class="line l3"></span><span class="saved">' + icon('check') + esc(t('draftSaved')) + '</span></div>'),
    feature('f-lang', 'globe', 'homeLanguages', 'homeLanguagesText', '<div class="v-lang"><span lang="fr">Bonjour</span><span lang="en">Hello</span><span lang="ar" dir="rtl">مرحبا</span></div>'),
  ].join('');
  main.innerHTML = '<div class="home">'
    + '<section class="hero home-hero"><div class="hero-content"><span class="hero-kicker"><i></i>' + esc(t('homeKicker')) + '</span>'
    + '<h1><span class="line-a">' + esc(t('homeHeadlineA')) + '</span> <span class="line-b">' + esc(t('homeHeadlineB')) + '</span></h1><p>' + esc(t('homeLead')) + '</p>'
    + '<div class="home-actions" id="home-cta">' + cta(workspacePath) + '<a class="home-secondary" href="#how">' + esc(t('homeHowLink')) + ' ↓</a></div></div>'
    + heroDemo() + '</section>'

    + '<section class="home-section" id="how" aria-labelledby="how-title"><p class="eyebrow reveal">' + esc(t('homeHowEyebrow')) + '</p><h2 id="how-title" class="reveal">' + esc(t('homeHowTitle')) + '</h2>'
    + '<ol class="timeline-steps reveal">' + steps.map(([glyph, title, text], i) => '<li class="tstep" data-i="' + i + '"><span class="tnode">' + icon(glyph) + '<b>' + (i + 1) + '</b></span><h3>' + esc(t(title)) + '</h3><p>' + esc(t(text)) + '</p></li>').join('') + '</ol></section>'

    + '<section class="home-section" aria-labelledby="roles-title"><p class="eyebrow reveal">' + esc(t('homeRolesEyebrow')) + '</p><h2 id="roles-title" class="reveal">' + esc(t('homeRolesTitle')) + '</h2><div class="role-grid">'
    + roles.map(([glyph, title, text, tone]) => '<article class="role-card r-' + tone + ' reveal"><span class="role-icon">' + icon(glyph) + '</span><h3>' + esc(t(title)) + '</h3><p>' + esc(t(text)) + '</p></article>').join('') + '</div></section>'

    + '<section class="home-section" aria-labelledby="highlights-title"><p class="eyebrow reveal">' + esc(t('homeHighlightsEyebrow')) + '</p><h2 id="highlights-title" class="reveal">' + esc(t('homeHighlightsTitle')) + '</h2><div class="feature-grid">' + features + '</div></section>'

    + '<section class="home-quality reveal" aria-labelledby="quality-title"><div><p class="eyebrow">ISO 21001 · ISO 41001</p><h2 id="quality-title">' + esc(t('homeQualityTitle')) + '</h2><p>' + esc(t('homeQualityText')) + '</p>'
    + '<ul class="quality-checks">' + ['homeQuality1', 'homeQuality2', 'homeQuality3', 'homeQuality4'].map((k, i) => '<li class="q' + i + '"><span class="tick">' + icon('check') + '</span>' + esc(t(k)) + '</li>').join('') + '</ul></div>'
    + '<div class="chain" aria-hidden="true">' + ['UF-128 · ' + tStatus('Submitted'), 'UF-128 · ' + tStatus('Assigned'), 'UF-128 · ' + tStatus('Resolved')].map((label, i) => '<div class="block b' + i + '"><small>#' + (41 + i) + '</small><b>' + esc(label) + '</b><code>' + ['9f2c…e81a', '4b7d…02fc', 'c13e…7d55'][i] + '</code></div>' + (i < 2 ? '<span class="link"></span>' : '')).join('') + '<p class="chain-caption">' + icon('key') + esc(t('homeChainCaption')) + '</p></div></section>'

    + '<section class="home-access reveal" aria-labelledby="access-title"><div><h2 id="access-title">' + esc(t('homeAccessTitle')) + '</h2><p>' + esc(t('homeAccessText')) + '</p></div>'
    + '<div class="home-actions">' + cta(workspacePath, 'hero-action') + '<a class="home-secondary" href="/login#forgot">' + esc(t('forgotPassword')) + '</a></div></section>'
    + '</div>';

  // Reveal sections as they scroll into view.
  const items = main.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { for (const item of items) item.classList.add('in'); return; }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('in'); observer.unobserve(entry.target); }
  }, { threshold: 0.18, rootMargin: '0px 0px -40px 0px' });
  for (const item of items) observer.observe(item);
}

export function homeHeaderAction(workspacePath = '') {
  return workspacePath
    ? '<a class="primary small" href="' + esc(workspacePath) + '">' + esc(t('homeOpenWorkspace')) + '</a>'
    : '<a class="primary small" href="/login">' + esc(t('signIn')) + '</a>';
}
