/* ===== Data Layer ===== */
const STORAGE_KEY = 'habitAppData';

let data = { scenes: [], records: {} };

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) data = JSON.parse(raw);
  } catch (e) { /* use defaults */ }
  if (!data.scenes) data.scenes = [];
  if (!data.records) data.records = {};
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function getToday() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* ===== Scene Management ===== */
function addScene(time, name, actionsRaw) {
  const actionNames = actionsRaw.split(/[,，、\n]+/).map(s => s.trim()).filter(Boolean);
  if (!name.trim() || actionNames.length === 0) return false;

  const scene = {
    id: genId(),
    time: time,
    name: name.trim(),
    actions: actionNames.map(n => ({ id: genId(), name: n }))
  };
  data.scenes.push(scene);
  saveData();
  return true;
}

function deleteScene(sceneId) {
  data.scenes = data.scenes.filter(s => s.id !== sceneId);
  for (const dateKey in data.records) {
    if (data.records[dateKey][sceneId]) {
      delete data.records[dateKey][sceneId];
      if (Object.keys(data.records[dateKey]).length === 0) {
        delete data.records[dateKey];
      }
    }
  }
  saveData();
}

function updateScene(sceneId, time, name, actionsRaw) {
  const actionNames = actionsRaw.split(/[,，、\n]+/).map(s => s.trim()).filter(Boolean);
  if (!name.trim() || actionNames.length === 0) return false;

  const scene = data.scenes.find(s => s.id === sceneId);
  if (!scene) return false;

  /* Keep existing action IDs where names match, generate new IDs for new actions */
  const existingActions = scene.actions.reduce((map, a) => { map[a.name] = a.id; return map; }, {});
  scene.time = time;
  scene.name = name.trim();
  scene.actions = actionNames.map(n => ({
    id: existingActions[n] || genId(),
    name: n
  }));

  saveData();
  return true;
}

/* ===== Edit Modal ===== */
let editingId = null;

function openEditModal(sceneId) {
  const scene = data.scenes.find(s => s.id === sceneId);
  if (!scene) return;
  editingId = sceneId;
  document.getElementById('edit-time').value = scene.time;
  document.getElementById('edit-name').value = scene.name;
  document.getElementById('edit-actions').value = scene.actions.map(a => a.name).join(', ');
  document.getElementById('edit-modal').classList.add('open');
}

function closeEditModal() {
  document.getElementById('edit-modal').classList.remove('open');
  editingId = null;
}

function saveEdit() {
  if (!editingId) return;
  const time = document.getElementById('edit-time').value;
  const name = document.getElementById('edit-name').value;
  const actions = document.getElementById('edit-actions').value;
  if (!name.trim()) { alert('请输入场景名称'); return; }
  if (!actions.trim()) { alert('请输入执行动作'); return; }
  if (updateScene(editingId, time, name, actions)) {
    closeEditModal();
    renderAll();
  }
}

/* ===== Records ===== */
function toggleAction(sceneId, actionId) {
  const today = getToday();
  if (!data.records[today]) data.records[today] = {};
  if (!data.records[today][sceneId]) data.records[today][sceneId] = {};
  data.records[today][sceneId][actionId] = !data.records[today][sceneId][actionId];
  saveData();
}

function isActionDone(date, sceneId, actionId) {
  return !!(data.records[date] && data.records[date][sceneId] && data.records[date][sceneId][actionId]);
}

function getDayStats(date) {
  let total = 0, done = 0;
  for (const scene of data.scenes) {
    for (const action of scene.actions) {
      total++;
      if (isActionDone(date, scene.id, action.id)) done++;
    }
  }
  return total === 0 ? null : { done, total, rate: done / total };
}

/* ===== Tab Switching ===== */
function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelector(`.tab[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(`tab-${tabName}`).classList.add('active');
}

/* ===== Render: Builder ===== */
function renderBuilder() {
  const container = document.getElementById('scene-list');
  if (data.scenes.length === 0) {
    container.innerHTML = '<div class="empty-state">📋 还没有建立任何习惯场景，请在上方添加</div>';
    return;
  }
  const sorted = [...data.scenes].sort((a, b) => a.time.localeCompare(b.time));
  container.innerHTML = '<h2>已建场景条目</h2>' +
    sorted.map(s => `
      <div class="scene-card" data-id="${s.id}">
        <div class="scene-header">
          <span class="scene-time">${escapeHtml(s.time)}</span>
          <span class="scene-name">${escapeHtml(s.name)}</span>
          <div class="scene-actions-btns">
            <button class="btn edit" onclick="handleEdit('${s.id}')">编辑</button>
            <button class="btn danger" onclick="handleDelete('${s.id}')">删除</button>
          </div>
        </div>
        <div class="scene-actions">
          ${s.actions.map(a => `<span class="action-tag">${escapeHtml(a.name)}</span>`).join('')}
        </div>
      </div>
    `).join('');
}

function handleDelete(sceneId) {
  deleteScene(sceneId);
  renderAll();
}

function handleEdit(sceneId) {
  openEditModal(sceneId);
}

/* ===== Render: Tracker ===== */
function renderTracker() {
  const container = document.getElementById('tracker-content');
  const todayDisplay = document.getElementById('today-display');
  const today = getToday();
  const d = new Date();
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  todayDisplay.textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 星期${weekdays[d.getDay()]}`;

  if (data.scenes.length === 0) {
    container.innerHTML = '<div class="empty-state">📐 请先在「习惯构建」中添加场景条目</div>';
    return;
  }

  const sorted = [...data.scenes].sort((a, b) => a.time.localeCompare(b.time));
  container.innerHTML = sorted.map(s => {
    const anyDone = s.actions.some(a => isActionDone(today, s.id, a.id));
    const allDone = s.actions.every(a => isActionDone(today, s.id, a.id));
    return `
      <div class="tracker-card" style="border-left: 4px solid ${allDone ? 'var(--success)' : anyDone ? '#f59e0b' : 'var(--border)'}">
        <div class="tracker-scene-header">
          <span class="scene-time">${escapeHtml(s.time)}</span>
          <span class="scene-name">${escapeHtml(s.name)}</span>
        </div>
        <div class="tracker-actions">
          ${s.actions.map(a => {
            const done = isActionDone(today, s.id, a.id);
            return `<button class="action-btn ${done ? 'done' : ''}" onclick="handleToggle('${s.id}','${a.id}')">
              ${done ? '✓ ' : ''}${escapeHtml(a.name)}
            </button>`;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function handleToggle(sceneId, actionId) {
  toggleAction(sceneId, actionId);
  renderTracker();
  renderStats();
}

/* ===== Render: Stats ===== */
let statYear = new Date().getFullYear();
let statMonth = new Date().getMonth();

function renderStats() {
  const monthDisplay = document.getElementById('month-display');
  monthDisplay.textContent = `${statYear}年${statMonth + 1}月`;

  const daysInMonth = new Date(statYear, statMonth + 1, 0).getDate();
  const firstDay = new Date(statYear, statMonth, 1).getDay();
  const today = getToday();

  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  let html = '<div class="calendar-grid">';
  html += weekdays.map(w => `<div class="calendar-weekday">${w}</div>`).join('');

  for (let i = 0; i < firstDay; i++) {
    html += '<div class="calendar-day empty"></div>';
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${statYear}-${String(statMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayStats = getDayStats(dateStr);
    const isToday = dateStr === today;
    const isFuture = dateStr > today;

    let cls = 'calendar-day';
    if (isToday) cls += ' today';
    if (isFuture) cls += ' future';
    else if (dayStats === null) cls += ' no-data';
    else if (dayStats.rate === 0) cls += ' rate-0';
    else if (dayStats.rate <= 0.25) cls += ' rate-25';
    else if (dayStats.rate <= 0.5) cls += ' rate-50';
    else if (dayStats.rate <= 0.75) cls += ' rate-75';
    else cls += ' rate-100';

    let tooltip = `${d}日`;
    if (dayStats) tooltip += ` - 完成 ${dayStats.done}/${dayStats.total} (${Math.round(dayStats.rate * 100)}%)`;
    else if (!isFuture) tooltip += ' - 暂无记录';

    html += `<div class="${cls}" title="${tooltip}"><span>${d}</span></div>`;
  }

  html += '</div>';
  document.getElementById('calendar').innerHTML = html;

  /* -- Per-Action Stats -- */
  function getActionDaysInMonth(sceneId, actionId) {
    let done = 0, total = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${statYear}-${String(statMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (dateStr > today) break;
      total++;
      if (isActionDone(dateStr, sceneId, actionId)) done++;
    }
    return { done, total, rate: total > 0 ? done / total : 0 };
  }

  function getActionStreak(sceneId, actionId) {
    let streak = 0;
    for (let i = 0; ; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (isActionDone(ds, sceneId, actionId)) streak++;
      else break;
    }
    return streak;
  }

  const sorted = [...data.scenes].sort((a, b) => a.time.localeCompare(b.time));
  const container = document.getElementById('action-stats');
  if (data.scenes.length === 0) {
    container.innerHTML = '<div class="empty-state">📊 暂无统计数据</div>';
    return;
  }

  container.innerHTML = sorted.map(s => {
    const actionRows = s.actions.map(a => {
      const monthStats = getActionDaysInMonth(s.id, a.id);
      const streak = getActionStreak(s.id, a.id);
      const pct = Math.round(monthStats.rate * 100);
      const barWidth = monthStats.total > 0 ? pct : 0;
      const barColor = barWidth === 100 ? '#22c55e' : barWidth >= 75 ? '#86efac' : barWidth >= 50 ? '#fbbf24' : barWidth >= 25 ? '#fb923c' : '#ef4444';
      return `
        <div class="action-stat-row">
          <div class="action-stat-name">${escapeHtml(a.name)}</div>
          <div class="action-stat-bar-wrap">
            <div class="action-stat-bar" style="width:${barWidth}%;background:${barColor}"></div>
          </div>
          <div class="action-stat-rate">${monthStats.total > 0 ? pct + '%' : '-'}</div>
          <div class="action-stat-count">${monthStats.done}/${monthStats.total}天</div>
          <div class="action-stat-streak">🔥 ${streak}天</div>
        </div>
      `;
    }).join('');

    return `
      <div class="action-stat-scene">
        <div class="action-stat-scene-header">
          <span class="scene-time">${escapeHtml(s.time)}</span>
          <span class="scene-name">${escapeHtml(s.name)}</span>
        </div>
        <div class="action-stat-headers">
          <span class="col-action">动作</span>
          <span class="col-bar">完成率</span>
          <span class="col-rate">百分比</span>
          <span class="col-count">天数</span>
          <span class="col-streak">连击</span>
        </div>
        ${actionRows}
      </div>
    `;
  }).join('');
}

/* ===== Render All ===== */
function renderAll() {
  renderBuilder();
  renderTracker();
  renderStats();
}

/* ===== Init ===== */
function init() {
  loadData();

  /* Tab switching */
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      switchTab(tab.dataset.tab);
    });
  });

  /* Add scene */
  document.getElementById('btn-add-scene').addEventListener('click', () => {
    const time = document.getElementById('scene-time').value;
    const name = document.getElementById('scene-name').value;
    const actions = document.getElementById('scene-actions').value;
    if (!name.trim()) { alert('请输入场景名称'); return; }
    if (!actions.trim()) { alert('请输入执行动作'); return; }
    if (addScene(time, name, actions)) {
      document.getElementById('scene-name').value = '';
      document.getElementById('scene-actions').value = '';
      renderAll();
    }
  });

  /* Enter key to add scene */
  document.getElementById('scene-name').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('scene-actions').focus();
    }
  });
  document.getElementById('scene-actions').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      document.getElementById('btn-add-scene').click();
    }
  });

  /* Month navigation */
  document.getElementById('btn-prev-month').addEventListener('click', () => {
    statMonth--;
    if (statMonth < 0) { statMonth = 11; statYear--; }
    renderStats();
  });
  document.getElementById('btn-next-month').addEventListener('click', () => {
    statMonth++;
    if (statMonth > 11) { statMonth = 0; statYear++; }
    renderStats();
  });

  /* Edit modal */
  document.getElementById('btn-close-modal').addEventListener('click', closeEditModal);
  document.getElementById('btn-cancel-edit').addEventListener('click', closeEditModal);
  document.getElementById('btn-save-edit').addEventListener('click', saveEdit);
  document.getElementById('edit-modal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeEditModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeEditModal();
  });
  document.getElementById('edit-actions').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); saveEdit(); }
  });

  renderAll();
}

document.addEventListener('DOMContentLoaded', init);
