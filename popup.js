/* תצוגה מהירה של המשימות */

const DAY_NAMES = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

function describe(t) {
  if (t.trigger === 'online') return 'ברגע שחוזר חיבור';
  if (t.trigger === 'interval') return 'כל ' + (t.intervalMinutes || 30) + ' דקות';
  const days = Array.isArray(t.days) && t.days.length ? t.days : WEEKDAYS;
  const dstr = days.length === 7 ? 'כל יום' : days.map(function (d) { return DAY_NAMES[d]; }).join(',');
  return (t.time || '') + ' · ' + dstr;
}

document.addEventListener('DOMContentLoaded', async function () {
  const data = await chrome.storage.local.get({ tasks: [] });
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const list = document.getElementById('list');
  let shown = 0;

  tasks.forEach(function (t) {
    shown++;
    const div = document.createElement('div');
    div.className = 'task' + (t.enabled === false ? ' off' : '');
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = t.name || 'משימה';
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = describe(t) + (t.enabled === false ? ' · כבויה' : '');
    div.appendChild(name);
    div.appendChild(meta);
    list.appendChild(div);
  });

  document.getElementById('empty').style.display = shown ? 'none' : 'block';

  document.getElementById('settings').addEventListener('click', function () {
    chrome.runtime.openOptionsPage();
    window.close();
  });

  document.getElementById('runAll').addEventListener('click', async function () {
    for (const t of tasks) {
      if (t.enabled !== false) {
        await chrome.runtime.sendMessage({ type: 'test', id: t.id });
      }
    }
    window.close();
  });
});
