/* מתזמן אתרים ותזכורות — service worker
   כל ההגדרות נשמרות ב-chrome.storage.local, אין שרת ואין חשבון. */

const TASK_PREFIX = 'task:';
const TICK_ALARM = 'tick-online';
const TICK_MINUTES = 1;

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]; // 0 = ראשון

const ICON_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACAEAIAAAAczCrfAAADaklEQVR42u3dPW7UQACG4Q2iRIqSdBGCO3AHWmpuEKREaegSpaKmoSI3SJ2WO3AHEKIDCYkDUIwLR1kT72Ymjv09TxXlZ2VL89pj76yzs7t3dn58soJIT6beAJiSAIgmAKIJgGgCIJoAiCYAogmAaAIgmgCIJgCiCYBoAiCaAIgmAKIJgGgCIJoAiCYAogmAaAIgmgCIJgCiCYBoAiCaAIgmAKIJgGgCIJoAiCYAogmAaAIgmgCIJgCiCYBoAiCaAIgmAKIJgGgCIJoAiCYAoj2degOW6dXb5z9fPvt69ePw29/ydfn+l8ujd+/3x7zC66PLzx9/l6/L60y9T8skgIZ+/fnw5tOL1eU2f3srlf2ShBjq2tndOzs/Ppl6M+atHOPHH91rOdi9uD79PvXez5szwJa2m9jU1Z1hVquVGLblInhj/eP9VEP/thJDP0vGEMAGpprqjFe2TQbjCWCUxz/0+2QwngDuMK+h3yeDMQQwaL5Dv2/u29+aACI4DwwRwKAlHTtNh4YIYI3+/fUlWVLStXgj7IbuGLnV4oXxhhY1PMxVR/88YGGFADqtpwc3Bv3V6nDd75SfHuxeXJ92g7LducjQL6wFuqHFgLv/IoXHuVXL4BqgoVqDrMVgdUFcCKBTd0C0GLKO2S0IoJN2hyRtf4cIoLL+J7nm+PppBFCZuyvzIoCZEVhdAqjM3ZV5EcDMCKwuAXRDqtbFZeu7K7Vev+yvnAQQPatO3vdCAE20WLyw1DWq0xJAp8WxsNaQbTH0HfsLAXTqXgn0bffAkvL7jvqtWQ7duf0cz7p6F6/7t5/7ueYxW80+k2BNUZ8AbuhNDB7yTk7D4c7/mQKtsdT1Nkvdr/sQwBrlPLCk4eLJ0kMEMGhJw2VJ+1KXAO4w9/PA3Le/NQHcYb7TIdOeMQQwyrwyMPTHE8AGeo8teaT30Q39TXkfYEv9s8G0n68d88QhhjgD3Mu0U6NyLnK8vw8Pxqqs3f8OM71pQQDN+T/Bj5kAiOYagGgCIJoAiCYAogmAaAIgmgCIJgCiCYBoAiCaAIgmAKIJgGgCIJoAiCYAogmAaAIgmgCIJgCiCYBoAiCaAIgmAKIJgGgCIJoAiCYAogmAaAIgmgCIJgCiCYBoAiCaAIgmAKIJgGgCIJoAiCYAogmAIJoAiCaAIg2j/NCb2TPQOy0QAAAABJRU5ErkJggg==';

async function getTasks() {
  const data = await chrome.storage.local.get({ tasks: [] });
  return Array.isArray(data.tasks) ? data.tasks : [];
}

async function saveTasks(tasks) {
  await chrome.storage.local.set({ tasks });
}

function uid() {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* ---------- חישוב הזמן הבא ---------- */

function nextOccurrence(task, fromMs) {
  if (!task || !task.time || task.time.indexOf(':') === -1) return null;
  const parts = task.time.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!(h >= 0 && h <= 23) || !(m >= 0 && m <= 59)) return null;
  const days = Array.isArray(task.days) && task.days.length ? task.days : WEEKDAYS;
  for (let i = 0; i <= 8; i++) {
    const d = new Date(fromMs);
    d.setDate(d.getDate() + i);
    d.setHours(h, m, 0, 0);
    const t = d.getTime();
    if (t <= fromMs + 1000) continue;
    if (days.indexOf(d.getDay()) === -1) continue;
    return t;
  }
  return null;
}

/* ---------- תזמון ---------- */

async function clearTaskAlarms() {
  const all = await chrome.alarms.getAll();
  for (const a of all) {
    if (a.name.indexOf(TASK_PREFIX) === 0 || a.name === TICK_ALARM) {
      await chrome.alarms.clear(a.name);
    }
  }
}

async function scheduleAll() {
  await clearTaskAlarms();
  const tasks = await getTasks();
  const now = Date.now();
  let needOnlineTick = false;

  for (const task of tasks) {
    if (!task.enabled) continue;

    if (task.trigger === 'online') {
      needOnlineTick = true;
      continue;
    }

    if (task.trigger === 'interval') {
      const mins = Math.max(1, Number(task.intervalMinutes) || 30);
      chrome.alarms.create(TASK_PREFIX + task.id, {
        when: now + mins * 60 * 1000,
        periodInMinutes: mins
      });
      continue;
    }

    const when = nextOccurrence(task, now);
    if (when) {
      chrome.alarms.create(TASK_PREFIX + task.id, { when: when });
    }
  }

  if (needOnlineTick) {
    chrome.alarms.create(TICK_ALARM, {
      when: now + TICK_MINUTES * 60 * 1000,
      periodInMinutes: TICK_MINUTES
    });
  }
}

/* ---------- הפעלת משימה ---------- */

async function runTask(task, reason) {
  const label = task.name || 'משימה';
  const body = task.reminder || label;

  if (task.notify !== false) {
    try {
      await chrome.notifications.create('n:' + task.id + ':' + Date.now(), {
        type: 'basic',
        iconUrl: ICON_URL,
        title: label,
        message: body,
        priority: 2,
        requireInteraction: false
      });
    } catch (e) { /* התראות כבויות במערכת */ }
  }

  const urls = Array.isArray(task.urls) ? task.urls.filter(Boolean) : [];
  for (const raw of urls) {
    const url = normalizeUrl(raw);
    if (!url) continue;
    try {
      const created = await chrome.tabs.create({ url: url, active: false });
      if (task.pinTab && created && created.id) {
        try { await chrome.tabs.update(created.id, { pinned: true }); } catch (e) {}
      }
    } catch (e) { /* כתובת לא תקינה */ }
  }

  const tasks = await getTasks();
  const idx = tasks.findIndex(function (t) { return t.id === task.id; });
  if (idx !== -1) {
    tasks[idx].lastRun = Date.now();
    tasks[idx].lastReason = reason || '';
    await saveTasks(tasks);
  }
}

function normalizeUrl(raw) {
  let s = String(raw).trim();
  if (!s) return null;
  if (s.indexOf('http://') !== 0 && s.indexOf('https://') !== 0) {
    if (s.indexOf('.') > 0 && s.indexOf(' ') === -1) s = 'https://' + s;
    else return null;
  }
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch (e) {
    return null;
  }
}

/* ---------- ניטור חיבור לאינטרנט ---------- */

async function onlineTick() {
  const online = self.navigator ? self.navigator.onLine !== false : true;
  const data = await chrome.storage.local.get({ lastOnline: null, onlineDoneAt: 0 });
  const wasOffline = data.lastOnline === false;

  await chrome.storage.local.set({ lastOnline: online });
  if (!online) return;

  if (wasOffline) {
    const tasks = await getTasks();
    for (const task of tasks) {
      if (task.enabled && task.trigger === 'online') {
        await runTask(task, 'חזר חיבור לאינטרנט');
      }
    }
    await chrome.storage.local.set({ onlineDoneAt: Date.now() });
  }
}

/* ---------- מאזינים ---------- */

chrome.runtime.onInstalled.addListener(function () {
  scheduleAll();
});

chrome.runtime.onStartup.addListener(function () {
  scheduleAll();
});

chrome.alarms.onAlarm.addListener(async function (alarm) {
  if (alarm.name === TICK_ALARM) {
    await onlineTick();
    return;
  }
  if (alarm.name.indexOf(TASK_PREFIX) !== 0) return;

  const id = alarm.name.slice(TASK_PREFIX.length);
  const tasks = await getTasks();
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task || !task.enabled) return;

  await runTask(task, 'תזמון');

  if (task.trigger === 'time') {
    const next = nextOccurrence(task, Date.now());
    if (next) chrome.alarms.create(TASK_PREFIX + task.id, { when: next });
  }
});

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area === 'local' && changes.tasks) {
    scheduleAll();
  }
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  (async function () {
    if (!msg || !msg.type) {
      sendResponse({ ok: false });
      return;
    }

    if (msg.type === 'reschedule') {
      await scheduleAll();
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'test') {
      const tasks = await getTasks();
      const task = tasks.find(function (t) { return t.id === msg.id; });
      if (!task) {
        sendResponse({ ok: false, error: 'not found' });
        return;
      }
      await runTask(task, 'בדיקה ידנית');
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'clearAll') {
      await saveTasks([]);
      await scheduleAll();
      sendResponse({ ok: true });
      return;
    }

    sendResponse({ ok: false });
  })();
  return true;
});
