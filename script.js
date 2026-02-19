/* =============================================================
   Contacts Manager — Enhanced Script
   Features:
   - Add / Edit / Delete contacts
   - LocalStorage persistence
   - Real-time search filter
   - Drag-and-drop reordering (HTML5 Drag API)
   - Inline field validation (no alert())
   - Toast notification system
   - Gradient avatar with initials
   ============================================================= */

'use strict';

const STORAGE_KEY = 'portfolio_contacts_v2';

/* ---------- Avatar colour palette (HSL) -------------------- */
const AVATAR_PALETTES = [
  { bg: 'linear-gradient(135deg,#6ee7b7,#34d399)', color: '#052e16' },
  { bg: 'linear-gradient(135deg,#60a5fa,#3b82f6)', color: '#eff6ff' },
  { bg: 'linear-gradient(135deg,#a78bfa,#7c3aed)', color: '#faf5ff' },
  { bg: 'linear-gradient(135deg,#f9a8d4,#ec4899)', color: '#fdf2f8' },
  { bg: 'linear-gradient(135deg,#fbbf24,#f59e0b)', color: '#451a03' },
  { bg: 'linear-gradient(135deg,#6ee7b7,#60a5fa)', color: '#042f2e' },
  { bg: 'linear-gradient(135deg,#f87171,#ef4444)', color: '#fef2f2' },
  { bg: 'linear-gradient(135deg,#34d399,#059669)', color: '#ecfdf5' },
];

/* ---------- State ------------------------------------------ */
let contacts  = [];
let editingId = null;
let dragSrcId = null;  // id of the item being dragged

/* ---------- DOM refs --------------------------------------- */
const nameInput      = document.getElementById('nameInput');
const emailInput     = document.getElementById('emailInput');
const phoneInput     = document.getElementById('phoneInput');
const addBtn         = document.getElementById('addContactBtn');
const cancelBtn      = document.getElementById('cancelEditBtn');
const contactsList   = document.getElementById('contactsList');
const searchInput    = document.getElementById('searchInput');
const contactCount   = document.getElementById('contactCount');
const contactForm    = document.getElementById('contactForm');
const formTitleText  = document.getElementById('formTitleText');
const nameError      = document.getElementById('nameError');
const emailError     = document.getElementById('emailError');
const phoneError     = document.getElementById('phoneError');
const toastContainer = document.getElementById('toast-container');

/* =============================================================
   PERSISTENCE
   ============================================================= */
function saveContacts() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
}

function loadContacts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    contacts = raw ? (JSON.parse(raw) || []) : [];
  } catch {
    contacts = [];
  }
}

/* =============================================================
   AVATAR
   ============================================================= */
function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPalette(id) {
  // Deterministic palette based on id string
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

/* =============================================================
   RENDER
   ============================================================= */
function renderContacts(filter = '') {
  const q = filter.trim().toLowerCase();
  contactsList.innerHTML = '';

  const shown = contacts.filter(c => {
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
  });

  // Update count badge
  contactCount.textContent = contacts.length;

  if (contacts.length === 0) {
    contactsList.innerHTML = `
      <li class="empty-state">
        <div class="empty-icon">📋</div>
        <p>No contacts yet.<br>Add your first one above!</p>
      </li>`;
    return;
  }

  if (shown.length === 0) {
    contactsList.innerHTML = `<li class="no-results">No contacts match "<strong>${escapeHtml(q)}</strong>"</li>`;
    return;
  }

  for (const c of shown) {
    const li       = document.createElement('li');
    li.className   = 'contact-item';
    li.draggable   = true;
    li.dataset.id  = c.id;

    const palette  = getPalette(c.id);
    const initials = getInitials(c.name);

    li.innerHTML = `
      <span class="drag-handle" title="Drag to reorder">&#8942;&#8942;</span>
      <div class="contact-avatar" style="background:${palette.bg};color:${palette.color};">${escapeHtml(initials)}</div>
      <div class="contact-main">
        <div class="contact-name">${escapeHtml(c.name)}</div>
        <div class="contact-meta">
          <span class="contact-email"><span class="ico">✉</span>${escapeHtml(c.email)}</span>
          <span class="contact-phone"><span class="ico">📞</span>${escapeHtml(c.phone)}</span>
        </div>
      </div>
      <div class="contact-actions">
        <button class="btn btn-edit"   data-action="edit"   aria-label="Edit ${escapeHtml(c.name)}">Edit</button>
        <button class="btn btn-danger" data-action="delete" aria-label="Delete ${escapeHtml(c.name)}">Delete</button>
      </div>`;

    // Button events
    li.querySelector('[data-action="edit"]')  .addEventListener('click', () => startEdit(c.id));
    li.querySelector('[data-action="delete"]').addEventListener('click', () => removeContact(c.id, li));

    // Drag events
    li.addEventListener('dragstart', onDragStart);
    li.addEventListener('dragenter', onDragEnter);
    li.addEventListener('dragover',  onDragOver);
    li.addEventListener('dragleave', onDragLeave);
    li.addEventListener('drop',      onDrop);
    li.addEventListener('dragend',   onDragEnd);

    contactsList.appendChild(li);
  }
}

/* =============================================================
   HTML ESCAPE
   ============================================================= */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#039;');
}

/* =============================================================
   VALIDATION (inline, no alert)
   ============================================================= */
function showFieldError(input, errorEl, msg) {
  input.classList.add('error');
  errorEl.textContent = msg;
  errorEl.classList.add('visible');
}

function clearFieldError(input, errorEl) {
  input.classList.remove('error');
  errorEl.classList.remove('visible');
}

function validateInputs() {
  const name  = nameInput.value.trim();
  const email = emailInput.value.trim();
  const phone = phoneInput.value.trim();
  let ok = true;

  clearFieldError(nameInput,  nameError);
  clearFieldError(emailInput, emailError);
  clearFieldError(phoneInput, phoneError);

  if (!name) {
    showFieldError(nameInput, nameError, 'Please enter a name.');
    ok = false;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email) {
    showFieldError(emailInput, emailError, 'Please enter an email address.');
    ok = false;
  } else if (!emailRegex.test(email)) {
    showFieldError(emailInput, emailError, 'Please enter a valid email (e.g. jane@example.com).');
    ok = false;
  }

  if (!phone) {
    showFieldError(phoneInput, phoneError, 'Please enter a phone number.');
    ok = false;
  }

  return ok;
}

/* Live clear errors on input */
nameInput .addEventListener('input', () => clearFieldError(nameInput,  nameError));
emailInput.addEventListener('input', () => clearFieldError(emailInput, emailError));
phoneInput.addEventListener('input', () => clearFieldError(phoneInput, phoneError));

/* =============================================================
   FORM ACTIONS
   ============================================================= */
function clearForm() {
  nameInput.value  = '';
  emailInput.value = '';
  phoneInput.value = '';
  clearFieldError(nameInput,  nameError);
  clearFieldError(emailInput, emailError);
  clearFieldError(phoneInput, phoneError);
  editingId     = null;
  addBtn.innerHTML       = '＋ Add Contact';
  cancelBtn.style.display = 'none';
  contactForm.classList.remove('editing-mode');
  formTitleText.textContent = 'New Contact';
}

function addOrUpdateContact() {
  if (!validateInputs()) return;

  const name  = nameInput.value.trim();
  const email = emailInput.value.trim();
  const phone = phoneInput.value.trim();

  if (editingId) {
    const idx = contacts.findIndex(c => c.id === editingId);
    if (idx !== -1) {
      contacts[idx] = { ...contacts[idx], name, email, phone };
    }
    showToast('Contact updated!', 'success');
  } else {
    // Check for duplicate email
    const isDuplicate = contacts.some(c => c.email.toLowerCase() === email.toLowerCase());
    if (isDuplicate) {
      showFieldError(emailInput, emailError, 'A contact with this email already exists.');
      return;
    }
    contacts.unshift({ id: String(Date.now()), name, email, phone });
    showToast(`${name} added!`, 'success');
  }

  saveContacts();
  renderContacts(searchInput.value);
  clearForm();
}

function startEdit(id) {
  const c = contacts.find(x => x.id === id);
  if (!c) return;
  editingId         = c.id;
  nameInput.value   = c.name;
  emailInput.value  = c.email;
  phoneInput.value  = c.phone;
  addBtn.innerHTML  = '✔ Update Contact';
  cancelBtn.style.display = '';
  contactForm.classList.add('editing-mode');
  formTitleText.textContent = 'Edit Contact';
  nameInput.focus();
  // Smooth scroll to form on mobile
  if (window.innerWidth < 960) {
    contactForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function removeContact(id, liEl) {
  const c = contacts.find(x => x.id === id);
  if (!c) return;

  // Animate out
  liEl.classList.add('removing');
  liEl.addEventListener('animationend', () => {
    contacts = contacts.filter(x => x.id !== id);
    saveContacts();
    renderContacts(searchInput.value);
    if (editingId === id) clearForm();
    showToast(`${c.name} removed.`, 'info');
  }, { once: true });
}

/* =============================================================
   DRAG-AND-DROP REORDERING
   ============================================================= */
function onDragStart(e) {
  dragSrcId = this.dataset.id;
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragSrcId);
}

function onDragEnter(e) {
  e.preventDefault();
  if (this.dataset.id !== dragSrcId) this.classList.add('drag-over');
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function onDragLeave() {
  this.classList.remove('drag-over');
}

function onDrop(e) {
  e.preventDefault();
  this.classList.remove('drag-over');
  const targetId = this.dataset.id;
  if (!targetId || targetId === dragSrcId) return;

  const srcIdx = contacts.findIndex(c => c.id === dragSrcId);
  const tgtIdx = contacts.findIndex(c => c.id === targetId);
  if (srcIdx === -1 || tgtIdx === -1) return;

  // Reorder
  const [moved] = contacts.splice(srcIdx, 1);
  contacts.splice(tgtIdx, 0, moved);

  saveContacts();
  renderContacts(searchInput.value);
}

function onDragEnd() {
  document.querySelectorAll('.contact-item').forEach(el => {
    el.classList.remove('dragging', 'drag-over');
  });
  dragSrcId = null;
}

/* =============================================================
   TOAST NOTIFICATIONS
   ============================================================= */
function showToast(message, type = 'success') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type] || '💬'}</span><span>${escapeHtml(message)}</span>`;
  toastContainer.appendChild(toast);

  // Auto-dismiss after 3.2 s
  setTimeout(() => {
    toast.classList.add('hide');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, 3200);
}

/* =============================================================
   EVENT LISTENERS
   ============================================================= */
addBtn   .addEventListener('click', addOrUpdateContact);
cancelBtn.addEventListener('click', clearForm);
searchInput.addEventListener('input', () => renderContacts(searchInput.value));

/* Also allow Enter key from any form input */
[nameInput, emailInput, phoneInput].forEach(el => {
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') addOrUpdateContact();
  });
});

/* =============================================================
   INIT
   ============================================================= */
loadContacts();
renderContacts();
