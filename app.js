const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const menuToggle = document.querySelector('.menu-toggle');
const menu = document.querySelector('#mobile-menu');
function setMenu(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menu.classList.toggle('is-open', open);
  menu.inert = !open;
  document.body.classList.toggle('menu-open', open);
}
menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menuToggle.focus();
  }
  if (event.key === 'Tab' && menuToggle.getAttribute('aria-expanded') === 'true') {
    const last = menu.querySelector('a:last-child');
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); menuToggle.focus(); }
    if (event.shiftKey && document.activeElement === menuToggle) { event.preventDefault(); last.focus(); }
  }
});
window.matchMedia('(min-width: 761px)').addEventListener('change', event => { if (event.matches) setMenu(false); });

if ('IntersectionObserver' in window) {
  if (!reducedMotion.matches) document.documentElement.classList.add('js-reveals');
  const sectionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); sectionObserver.unobserve(entry.target); }
    });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach(section => sectionObserver.observe(section));
}

const form = document.querySelector('#waitlist-form');
let submitting = false;
let requestId = crypto.randomUUID();
let lastPayload;
function formErrors(errors = {}) {
  for (const field of ['name', 'email', 'telegram', 'consent']) {
    const control = form.elements[field];
    const message = errors[field] || '';
    document.querySelector(`#${field}-error`).textContent = message;
    control.setAttribute('aria-invalid', String(Boolean(message)));
  }
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting) return;
  const message = document.querySelector('#form-message');
  message.textContent = '';
  message.className = 'caption-1 form-message';
  const data = Object.fromEntries(new FormData(form));
  data.consent = form.elements.consent.checked;
  const errors = {};
  if (!data.name.trim() || data.name.trim().length > 100) errors.name = 'Enter your name, using up to 100 characters.';
  const email = data.email.trim();
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))) errors.email = 'Enter a valid email address, such as you@example.com.';
  if (!/^@?[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(data.telegram.trim())) errors.telegram = 'Enter your Telegram username, such as @yourusername.';
  if (!data.consent) errors.consent = 'Please agree to being contacted about Potup’s launch.';
  formErrors(errors);
  if (Object.keys(errors).length) { form.elements[Object.keys(errors)[0]].focus(); return; }
  const payload = JSON.stringify(data);
  if (lastPayload && lastPayload !== payload) requestId = crypto.randomUUID();
  lastPayload = payload;
  submitting = true;
  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.querySelector('.loading-skeleton').hidden = false;
  message.textContent = 'Joining the waitlist…';
  try {
    const response = await fetch('/api/waitlist', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, requestId }), signal: AbortSignal.timeout(20000)
    });
    // Netlify can reject requests before the function runs, with a non-JSON body.
    if (response.status === 429) throw new Error('Too many attempts. Please try again in 15 minutes.');
    const result = await response.json().catch(() => null);
    if (!result || typeof result !== 'object') throw new Error('We couldn’t confirm your signup. Please try again in a moment.');
    if (!response.ok) {
      formErrors(result.errors);
      throw new Error(result.error || 'We couldn’t confirm your signup. Please try again.');
    }
    if (result.ok !== true) throw new Error('We couldn’t confirm your signup. Please try again.');
    form.reset();
    requestId = crypto.randomUUID();
    message.classList.add('success');
    message.textContent = 'You’re on the Potup waitlist. We’ll let you know when challenges open.';
    button.querySelector('.button-label').textContent = 'You’re on the list';
    button.disabled = true;
  } catch (error) {
    message.classList.add('error');
    message.textContent = error.name === 'TimeoutError' || error.name === 'TypeError' ? 'We couldn’t confirm your signup. Check your connection and try again.' : error.message;
    button.disabled = false;
  } finally {
    submitting = false;
    button.removeAttribute('aria-busy');
    button.querySelector('.loading-skeleton').hidden = true;
  }
});

const dialog = document.querySelector('#legal-dialog');
const legalCopy = {
  privacy: ['Waitlist privacy', 'comunalabs uses your name and Telegram username, plus your email address if you provide it, to contact you about Potup’s launch. Joining the waitlist does not enter you into a paid challenge.', 'Your signup is stored in an internal database and used to manage launch updates. We keep your waitlist details for up to six months from signup, then delete them.', 'To request access to, correction or deletion of your details, or to withdraw your consent to launch updates, email potup@comunalabs.com.'],
  terms: ['Terms preview', 'Potup is a running challenge app by comunalabs. Challenges are not open yet. The challenges shown are examples.', 'Joining the waitlist is free and does not reserve a challenge entry. Each challenge will show its rules, entry amount, deadlines, and payout timing before you join.']
};
document.querySelectorAll('[data-legal]').forEach(button => button.addEventListener('click', () => {
  const [title, ...paragraphs] = legalCopy[button.dataset.legal];
  document.querySelector('#legal-title').textContent = title;
  const content = document.querySelector('#legal-content');
  content.replaceChildren(...paragraphs.map(text => { const p = document.createElement('p'); p.textContent = text; return p; }));
  dialog.setAttribute('aria-labelledby', 'legal-title');
  dialog.showModal();
}));
document.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) { const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close(); } });
