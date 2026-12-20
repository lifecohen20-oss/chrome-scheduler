/* ממשק ההגדרות של מתזמן אתרים ותזכורות */

const DAY_NAMES = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

const $ = function (id) { return document.getElementById(id); };

let tasks = [];
let editingId = null;

/* ---------- עזרים ---------- */

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.classList.remove('show'); }, 1800);
}

function uid() {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function formatDays(days) {
  const list = Array.isArray(days) && days.length ? days : WEEKDAYS;
  if (list.length === 7) return 'כל יום';
  return list.map(function (d) { return DAY_NAMES[d]; }).join(', ');
}

function formatDate(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = function (n) { return String(n).padStart(2, '0'); };
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function describeTask(t) {
  if (t.trigger === 'online') return 'ברגע שחוזר חיבור לאינטרנט';
  if (t.trigger === 'interval') return 'כל ' + (t.intervalMinutes || 30) + ' דקות';
  return 'בשעה ' + t.time + ' · ' + formatDays(t.days);
}

/* ---------- טעינה ושמירה ---------- */

async function load() {
  const data = await chrome.storage.local.get({ tasks: [] });
  tasks = Array.isArray(data.tasks) ? data.tasks : [];
  render();
}

async function persist() {
  await chrome.storage.local.set({ tasks: tasks });
  chrome.runtime.sendMessage({ type: 'reschedule' });
}

/* ---------- טופס ---------- */

function buildDays() {
  const box = $('days');
  box.innerHTML = '';
  WEEKDAYS.forEach(function (d) {
    const lab = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = String(d);
    cb.checked = true;
    lab.appendChild(cb);
    lab.appendChild(document.createTextNode(DAY_NAMES[d]));
    box.appendChild(lab);
  });
}

function getSelectedDays() {
  const out = [];
  document.querySelectorAll('#days input').forEach(function (cb) {
    if (cb.checked) out.push(Number(cb.value));
  });
  return out;
}

function setSelectedDays(days) {
  const list = Array.isArray(days) && days.length ? days : WEEKDAYS;
  document.querySelectorAll('#days input').forEach(function (cb) {
    cb.checked = list.indexOf(Number(cb.value)) !== -1;
  });
}

function syncTriggerRows() {
  const t = $('trigger').value;
  $('timeRow').classList.toggle('hidden', t !== 'time');
  $('intervalRow').classList.toggle('hidden', t !== 'interval');
}

function resetForm() {
  editingId = null;
  $('taskId').value = '';
  $('name').value = '';
  $('trigger').value = 'time';
  $('time').value = '08:00';
  $('intervalMinutes').value = 30;
  $('urls').value = '';
  $('reminder').value = '';
  $('enabled').checked = true;
  $('notify').checked = true;
  $('pinTab').checked = false;
  setSelectedDays(WEEKDAYS);
  $('formTitle').textContent = 'משימה חדשה';
  $('saveBtn').textContent = 'שמור משימה';
  $('cancelBtn').classList.add('hidden');
  $('testBtn').disabled = true;
  syncTriggerRows();
}

function editTask(id) {
  const t = tasks.find(function (x) { return x.id === id; });
  if (!t) return;
  editingId = id;
  $('taskId').value = id;
  $('name').value = t.name || '';
  $('trigger').value = t.trigger || 'time';
  $('time').value = t.time || '08:00';
  $('intervalMinutes').value = t.intervalMinutes || 30;
  $('urls').value = (t.urls || []).join('\n');
  $('reminder').value = t.reminder || '';
  $('enabled').checked = t.enabled !== false;
  $('notify').checked = t.notify !== false;
  $('pinTab').checked = !!t.pinTab;
  setSelectedDays(t.days);
  $('formTitle').textContent = 'עריכת משימה';
  $('saveBtn').textContent = 'עדכן משימה';
  $('cancelBtn').classList.remove('hidden');
  $('testBtn').disabled = false;
  syncTriggerRows();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function collect() {
  const trigger = $('trigger').value;
  const urls = $('urls').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  let days = getSelectedDays();
  if (!days.length) days = WEEKDAYS.slice();

  return {
    name: $('name').value.trim() || 'משימה ללא שם',
    trigger: trigger,
    time: $('time').value || '08:00',
    days: days,
    intervalMinutes: Math.max(1, Number($('intervalMinutes').value) || 30),
    urls: urls,
    reminder: $('reminder').value.trim(),
    enabled: $('enabled').checked,
    notify: $('notify').checked,
    pinTab: $('pinTab').checked
  };
}

async function save() {
  const data = collect();
  if (editingId) {
    const i = tasks.findIndex(function (t) { return t.id === editingId; });
    if (i !== -1) tasks[i] = Object.assign({}, tasks[i], data, { id: editingId });
    toast('המשימה עודכנה');
  } else {
    tasks.push(Object.assign({ id: uid(), created: Date.now() }, data));
    toast('המשימה נוספה');
  }
  await persist();
  resetForm();
  render();
}

/* ---------- רשימה ---------- */

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function render() {
  const list = $('list');
  list.innerHTML = '';
  $('emptyMsg').classList.toggle('hidden', tasks.length > 0);

  tasks.forEach(function (t) {
    const item = document.createElement('div');
    item.className = 'item' + (t.enabled === false ? ' off' : '');

    const head = document.createElement('div');
    head.className = 'item-head';

    const left = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'item-title';
    title.textContent = t.name || 'משימה ללא שם';
    const st = document.createElement('span');
    st.className = 'pill' + (t.enabled === false ? ' off' : '');
    st.textContent = t.enabled === false ? 'כבויה' : 'פעילה';
    title.appendChild(st);
    left.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'item-meta';
    const lines = [describeTask(t)];
    if ((t.urls || []).length) lines.push('נפתחות ' + t.urls.length + ' כתובות');
    if (t.reminder) lines.push('תזכורת: ' + t.reminder);
    if (t.lastRun) lines.push('רצה לאחרונה: ' + formatDate(t.lastRun));
    meta.innerHTML = lines.map(function (l) { return escapeHtml(l); }).join('<br>');
    left.appendChild(meta);

    const btns = document.createElement('div');
    btns.className = 'item-btns';

    const toggle = document.createElement('button');
    toggle.className = 'small';
    toggle.textContent = t.enabled === false ? 'הפעל' : 'כבה';
    toggle.onclick = async function () {
      t.enabled = t.enabled === false;
      await persist();
      render();
    };

    const test = document.createElement('button');
    test.className = 'small';
    test.textContent = 'בדיקה';
    test.onclick = async function () {
      await chrome.runtime.sendMessage({ type: 'test', id: t.id });
      toast('המשימה הורצה');
    };

    const edit = document.createElement('button');
    edit.className = 'small';
    edit.textContent = 'עריכה';
    edit.onclick = function () { editTask(t.id); };

    const del = document.createElement('button');
    del.className = 'small danger';
    del.textContent = 'מחיקה';
    del.onclick = async function () {
      if (!confirm('למחוק את "' + (t.name || 'המשימה') + '"?')) return;
      tasks = tasks.filter(function (x) { return x.id !== t.id; });
      await persist();
      if (editingId === t.id) resetForm();
      render();
      toast('המשימה נמחקה');
    };

    btns.appendChild(toggle);
    btns.appendChild(test);
    btns.appendChild(edit);
    btns.appendChild(del);

    head.appendChild(left);
    head.appendChild(btns);
    item.appendChild(head);
    list.appendChild(item);
  });
}

/* ---------- גיבוי ---------- */

function exportJson() {
  const blob = new Blob([JSON.stringify({ version: 1, tasks: tasks }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'scheduler-backup.json';
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = async function () {
    try {
      const data = JSON.parse(String(reader.result));
      const incoming = Array.isArray(data) ? data : data.tasks;
      if (!Array.isArray(incoming)) throw new Error('bad');
      tasks = incoming.map(function (t) {
        return Object.assign({ id: t.id || uid() }, t);
      });
      await persist();
      render();
      toast('הגיבוי נטען');
    } catch (e) {
      alert('הקובץ אינו גיבוי תקין.');
    }
  };
  reader.readAsText(file);
}

/* ---------- אתחול ---------- */

document.addEventListener('DOMContentLoaded', function () {
  buildDays();
  resetForm();
  load();

  $('trigger').addEventListener('change', syncTriggerRows);
  $('saveBtn').addEventListener('click', save);
  $('cancelBtn').addEventListener('click', resetForm);
  $('testBtn').addEventListener('click', async function () {
    if (!editingId) return;
    await chrome.runtime.sendMessage({ type: 'test', id: editingId });
    toast('המשימה הורצה');
  });
  $('exportBtn').addEventListener('click', exportJson);
  $('importBtn').addEventListener('click', function () { $('importFile').click(); });
  $('importFile').addEventListener('change', function (e) {
    const f = e.target.files && e.target.files[0];
    if (f) importJson(f);
    e.target.value = '';
  });
  $('clearBtn').addEventListener('click', async function () {
    if (!confirm('למחוק את כל המשימות? הפעולה אינה הפיכה.')) return;
    tasks = [];
    await persist();
    resetForm();
    render();
    toast('נמחק');
  });
});
