(() => {
  'use strict';

  const STORAGE_KEYS = {
    tasks: 'todo-app-tasks-v1',
    theme: 'todo-app-theme-v1',
  };

  const MAX_TASK_LENGTH = 200;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const RING_RADIUS = 68;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
  const VALID_STATUSES = new Set(['active', 'completed', 'failed']);
  const VALID_FILTERS = new Set(['all', 'active', 'completed', 'failed']);

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignorăm erorile de stocare (ex. mod privat strict sau cotă depășită)
    }
  }

  function loadTheme() {
    const saved = readStorage(STORAGE_KEYS.theme);
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  }

  function applyTheme(theme) {
    const validTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', validTheme);
    writeStorage(STORAGE_KEYS.theme, validTheme);
    return validTheme;
  }

  // Aplicăm tema salvată imediat, înainte de randarea corpului paginii
  let currentTheme = applyTheme(loadTheme());

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function normalizeTaskStatus(item) {
    if (typeof item.status === 'string' && VALID_STATUSES.has(item.status)) {
      return item.status;
    }
    // Migrare automată din formatul vechi { completed: boolean }
    if (typeof item.completed === 'boolean') {
      return item.completed ? 'completed' : 'active';
    }
    return null;
  }

  function loadTasks() {
    const raw = readStorage(STORAGE_KEYS.tasks);
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      const loaded = [];
      parsed.forEach((item) => {
        if (
          item === null ||
          typeof item !== 'object' ||
          typeof item.id !== 'string' ||
          typeof item.text !== 'string'
        ) {
          return;
        }
        const trimmed = item.text.trim().slice(0, MAX_TASK_LENGTH);
        const status = normalizeTaskStatus(item);
        if (!trimmed || !status) return;

        loaded.push({
          id: item.id,
          text: trimmed,
          status,
        });
      });
      return loaded;
    } catch {
      return [];
    }
  }

  function createSvgIcon(paths, size) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    paths.forEach((def) => {
      const el = document.createElementNS(SVG_NS, def.tag);
      Object.entries(def.attrs).forEach(([attr, value]) => {
        el.setAttribute(attr, value);
      });
      svg.appendChild(el);
    });

    return svg;
  }

  function createCheckIcon() {
    return createSvgIcon(
      [{ tag: 'polyline', attrs: { points: '20 6 9 17 4 12' } }],
      14
    );
  }

  function createCrossIcon() {
    return createSvgIcon(
      [
        { tag: 'line', attrs: { x1: '18', y1: '6', x2: '6', y2: '18' } },
        { tag: 'line', attrs: { x1: '6', y1: '6', x2: '18', y2: '18' } },
      ],
      17
    );
  }

  function createTrashIcon() {
    return createSvgIcon(
      [
        { tag: 'polyline', attrs: { points: '3 6 5 6 21 6' } },
        {
          tag: 'path',
          attrs: {
            d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
          },
        },
        { tag: 'path', attrs: { d: 'M10 11v6' } },
        { tag: 'path', attrs: { d: 'M14 11v6' } },
        {
          tag: 'path',
          attrs: { d: 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2' },
        },
      ],
      17
    );
  }

  function formatTaskCount(count, singular, plural) {
    if (count === 1) return `1 ${singular}`;
    const mod100 = count % 100;
    const needsDe = count !== 0 && (mod100 === 0 || mod100 >= 20);
    return needsDe ? `${count} de ${plural}` : `${count} ${plural}`;
  }

  function formatRemainingCount(count) {
    return formatTaskCount(count, 'task rămas', 'taskuri rămase');
  }

  function formatSummary(completedCount, failedCount) {
    const parts = [];
    if (completedCount > 0) {
      parts.push(formatTaskCount(completedCount, 'terminat', 'terminate'));
    }
    if (failedCount > 0) {
      parts.push(formatTaskCount(failedCount, 'nereușit', 'nereușite'));
    }
    return parts.join(' • ');
  }

  function getEmptyStateCopy(filter, totalCount) {
    if (totalCount === 0) {
      return {
        title: 'Nu ai niciun task încă',
        description: 'Adaugă primul tău task mai sus ca să începi.',
      };
    }

    if (filter === 'active') {
      return {
        title: 'Niciun task activ',
        description: 'Toate taskurile sunt deja terminate sau marcate ca nereușite.',
      };
    }

    if (filter === 'completed') {
      return {
        title: 'Niciun task terminat încă',
        description: 'Bifează un task după ce îl finalizezi.',
      };
    }

    if (filter === 'failed') {
      return {
        title: 'Niciun task nereușit',
        description: 'Taskurile marcate cu X vor apărea aici.',
      };
    }

    return {
      title: 'Lista este goală',
      description: 'Adaugă un task nou mai sus.',
    };
  }

  function getProgressMessage(totalCount, percent) {
    if (totalCount === 0) {
      return 'Adaugă câteva taskuri ca să vezi progresul tău aici.';
    }
    if (percent === 100) {
      return 'Felicitări! Ai terminat toate taskurile.';
    }
    if (percent >= 70) {
      return 'Foarte bine! Ești aproape de final.';
    }
    if (percent >= 40) {
      return 'Ritmul este bun, continuă tot așa!';
    }
    if (percent > 0) {
      return 'Fiecare task terminat contează. Continuă!';
    }
    return 'Încă nu ai terminat niciun task. Începe cu unul mic!';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const pageTitle = document.getElementById('page-title');
    const taskCounter = document.getElementById('task-counter');
    const tasksPage = document.getElementById('tasks-page');
    const statsPage = document.getElementById('stats-page');
    const navButtons = Array.from(document.querySelectorAll('.nav-btn'));
    const goToTasksBtn = document.getElementById('go-to-tasks-btn');

    const form = document.getElementById('task-form');
    const taskInput = document.getElementById('task-input');
    const formError = document.getElementById('form-error');
    const taskList = document.getElementById('task-list');
    const emptyState = document.getElementById('empty-state');
    const emptyTitle = document.getElementById('empty-title');
    const emptyDescription = document.getElementById('empty-description');
    const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));
    const cardFooter = document.getElementById('card-footer');
    const completedSummary = document.getElementById('completed-summary');
    const clearCompletedBtn = document.getElementById('clear-completed-btn');
    const clearFailedBtn = document.getElementById('clear-failed-btn');

    const progressRingFill = document.getElementById('progress-ring-fill');
    const statsPercent = document.getElementById('stats-percent');
    const statsMessage = document.getElementById('stats-message');
    const statsRatio = document.getElementById('stats-ratio');
    const distributionBar = document.getElementById('distribution-bar');
    const distCompleted = document.getElementById('dist-completed');
    const distFailed = document.getElementById('dist-failed');
    const distActive = document.getElementById('dist-active');
    const statTotal = document.getElementById('stat-total');
    const statCompleted = document.getElementById('stat-completed');
    const statFailed = document.getElementById('stat-failed');
    const statActive = document.getElementById('stat-active');
    const statsEmptyAction = document.getElementById('stats-empty-action');

    const settingsToggle = document.getElementById('settings-toggle');
    const settingsPanel = document.getElementById('settings-panel');
    const settingsClose = document.getElementById('settings-close');
    const themeLightRadio = document.getElementById('theme-light');
    const themeDarkRadio = document.getElementById('theme-dark');

    progressRingFill.style.strokeDasharray = String(RING_CIRCUMFERENCE);

    let tasks = loadTasks();
    let currentFilter = 'all';
    let currentPage = 'tasks';

    function saveTasks() {
      writeStorage(STORAGE_KEYS.tasks, JSON.stringify(tasks));
    }

    function syncThemeControls() {
      themeLightRadio.checked = currentTheme === 'light';
      themeDarkRadio.checked = currentTheme === 'dark';
    }

    function setSettingsOpen(isOpen) {
      settingsPanel.hidden = !isOpen;
      settingsToggle.setAttribute('aria-expanded', String(isOpen));
      settingsToggle.setAttribute(
        'aria-label',
        isOpen ? 'Închide setările' : 'Deschide setările'
      );
    }

    function showError(message) {
      formError.textContent = message;
      formError.hidden = false;
      taskInput.classList.add('is-invalid');
      taskInput.setAttribute('aria-invalid', 'true');
    }

    function clearError() {
      if (formError.hidden) return;
      formError.textContent = '';
      formError.hidden = true;
      taskInput.classList.remove('is-invalid');
      taskInput.removeAttribute('aria-invalid');
    }

    function getCounts() {
      let active = 0;
      let completed = 0;
      let failed = 0;

      tasks.forEach((task) => {
        if (task.status === 'completed') completed += 1;
        else if (task.status === 'failed') failed += 1;
        else active += 1;
      });

      return {
        total: tasks.length,
        active,
        completed,
        failed,
      };
    }

    function getFilteredTasks() {
      if (currentFilter === 'all') return tasks;
      return tasks.filter((task) => task.status === currentFilter);
    }

    function buildTaskItem(task) {
      const isCompleted = task.status === 'completed';
      const isFailed = task.status === 'failed';

      const li = document.createElement('li');
      li.className = 'task-item';
      if (isCompleted) li.classList.add('is-completed');
      if (isFailed) li.classList.add('is-failed');

      const label = document.createElement('label');
      label.className = 'task-label';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'task-checkbox';
      checkbox.checked = isCompleted;
      checkbox.disabled = isFailed;
      if (isFailed) {
        label.title = 'Task nereușit — nu poate fi bifat ca terminat';
      }
      checkbox.addEventListener('change', () => {
        toggleCompleted(task.id);
      });

      const checkboxVisual = document.createElement('span');
      checkboxVisual.className = 'checkbox-visual';
      checkboxVisual.setAttribute('aria-hidden', 'true');
      checkboxVisual.appendChild(createCheckIcon());

      const textGroup = document.createElement('span');
      textGroup.className = 'task-text-group';

      const textSpan = document.createElement('span');
      textSpan.className = 'task-text';
      textSpan.textContent = task.text;
      textGroup.appendChild(textSpan);

      if (isFailed) {
        const badge = document.createElement('span');
        badge.className = 'task-status-badge';
        badge.textContent = 'Nereușit';
        textGroup.appendChild(badge);
      }

      label.appendChild(checkbox);
      label.appendChild(checkboxVisual);
      label.appendChild(textGroup);

      const actions = document.createElement('div');
      actions.className = 'task-actions';

      const failBtn = document.createElement('button');
      failBtn.type = 'button';
      failBtn.className = isFailed ? 'action-btn fail-btn is-active' : 'action-btn fail-btn';
      failBtn.setAttribute('aria-pressed', String(isFailed));
      failBtn.setAttribute(
        'aria-label',
        isFailed
          ? `Anulează marcajul nereușit: ${task.text}`
          : `Marchează ca nereușit: ${task.text}`
      );
      failBtn.title = isFailed ? 'Readu la active' : 'Nereușit';
      failBtn.appendChild(createCrossIcon());
      failBtn.addEventListener('click', () => {
        toggleFailed(task.id);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'action-btn delete-btn';
      deleteBtn.setAttribute('aria-label', `Șterge taskul: ${task.text}`);
      deleteBtn.title = 'Șterge';
      deleteBtn.appendChild(createTrashIcon());
      deleteBtn.addEventListener('click', () => {
        deleteTask(task.id);
      });

      actions.appendChild(failBtn);
      actions.appendChild(deleteBtn);

      li.appendChild(label);
      li.appendChild(actions);

      return li;
    }

    function renderStats(counts) {
      const percent =
        counts.total === 0 ? 0 : Math.round((counts.completed / counts.total) * 100);
      const offset = RING_CIRCUMFERENCE * (1 - percent / 100);

      progressRingFill.style.strokeDashoffset = String(offset);
      statsPercent.textContent = `${percent}%`;
      statsMessage.textContent = getProgressMessage(counts.total, percent);
      statsRatio.textContent = `${formatTaskCount(
        counts.completed,
        'task terminat',
        'taskuri terminate'
      )} din ${counts.total}`;

      const completedWidth = counts.total === 0 ? 0 : (counts.completed / counts.total) * 100;
      const failedWidth = counts.total === 0 ? 0 : (counts.failed / counts.total) * 100;
      const activeWidth = counts.total === 0 ? 0 : (counts.active / counts.total) * 100;

      distCompleted.style.width = `${completedWidth}%`;
      distFailed.style.width = `${failedWidth}%`;
      distActive.style.width = `${activeWidth}%`;
      distributionBar.setAttribute(
        'aria-label',
        `Distribuția taskurilor: ${counts.completed} terminate, ${counts.failed} nereușite, ${counts.active} active`
      );

      statTotal.textContent = String(counts.total);
      statCompleted.textContent = String(counts.completed);
      statFailed.textContent = String(counts.failed);
      statActive.textContent = String(counts.active);

      statsEmptyAction.hidden = counts.total > 0;
    }

    function render() {
      const counts = getCounts();
      const visibleTasks = getFilteredTasks();

      const isStats = currentPage === 'stats';
      tasksPage.hidden = isStats;
      statsPage.hidden = !isStats;
      pageTitle.textContent = isStats ? 'Progresul tău' : 'Lista mea';
      taskCounter.textContent = isStats
        ? formatTaskCount(counts.total, 'task în total', 'taskuri în total')
        : formatRemainingCount(counts.active);

      navButtons.forEach((btn) => {
        const active = btn.dataset.page === currentPage;
        btn.classList.toggle('is-active', active);
        if (active) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      });

      filterButtons.forEach((btn) => {
        const isActive = btn.dataset.filter === currentFilter;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      });

      taskList.replaceChildren();

      if (visibleTasks.length === 0) {
        const copy = getEmptyStateCopy(currentFilter, counts.total);
        emptyTitle.textContent = copy.title;
        emptyDescription.textContent = copy.description;
        emptyState.hidden = false;
      } else {
        emptyState.hidden = true;
        const fragment = document.createDocumentFragment();
        visibleTasks.forEach((task) => {
          fragment.appendChild(buildTaskItem(task));
        });
        taskList.appendChild(fragment);
      }

      if (counts.completed > 0 || counts.failed > 0) {
        completedSummary.textContent = formatSummary(counts.completed, counts.failed);
        clearCompletedBtn.hidden = counts.completed === 0;
        clearFailedBtn.hidden = counts.failed === 0;
        cardFooter.hidden = false;
      } else {
        completedSummary.textContent = '';
        clearCompletedBtn.hidden = true;
        clearFailedBtn.hidden = true;
        cardFooter.hidden = true;
      }

      renderStats(counts);
    }

    function switchPage(page) {
      if (page !== 'tasks' && page !== 'stats') return;
      currentPage = page;
      setSettingsOpen(false);
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    function addTask(rawText) {
      const text = rawText.trim().slice(0, MAX_TASK_LENGTH);
      if (!text) {
        showError('Scrie un task înainte să îl adaugi.');
        taskInput.focus();
        return;
      }

      clearError();
      tasks.unshift({
        id: generateId(),
        text,
        status: 'active',
      });

      if (currentFilter === 'completed' || currentFilter === 'failed') {
        currentFilter = 'all';
      }

      saveTasks();
      render();
      taskInput.value = '';
      taskInput.focus();
    }

    function toggleCompleted(id) {
      tasks = tasks.map((task) => {
        if (task.id !== id || task.status === 'failed') return task;
        return {
          ...task,
          status: task.status === 'completed' ? 'active' : 'completed',
        };
      });
      saveTasks();
      render();
    }

    function toggleFailed(id) {
      tasks = tasks.map((task) => {
        if (task.id !== id) return task;
        return {
          ...task,
          status: task.status === 'failed' ? 'active' : 'failed',
        };
      });
      saveTasks();
      render();
    }

    function deleteTask(id) {
      tasks = tasks.filter((task) => task.id !== id);
      saveTasks();
      render();
    }

    function clearByStatus(statusToClear) {
      tasks = tasks.filter((task) => task.status !== statusToClear);
      saveTasks();
      render();
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      addTask(taskInput.value);
    });

    taskInput.addEventListener('input', () => {
      clearError();
    });

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextFilter = btn.dataset.filter;
        if (typeof nextFilter === 'string' && VALID_FILTERS.has(nextFilter)) {
          currentFilter = nextFilter;
          render();
        }
      });
    });

    clearCompletedBtn.addEventListener('click', () => {
      clearByStatus('completed');
    });

    clearFailedBtn.addEventListener('click', () => {
      clearByStatus('failed');
    });

    navButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        switchPage(btn.dataset.page);
      });
    });

    goToTasksBtn.addEventListener('click', () => {
      switchPage('tasks');
      taskInput.focus();
    });

    // Setări & schimbare temă Light / Dark
    settingsToggle.addEventListener('click', () => {
      setSettingsOpen(settingsPanel.hidden);
    });

    settingsClose.addEventListener('click', () => {
      setSettingsOpen(false);
      settingsToggle.focus();
    });

    [themeLightRadio, themeDarkRadio].forEach((radio) => {
      radio.addEventListener('change', () => {
        if (radio.checked) {
          currentTheme = applyTheme(radio.value);
        }
      });
    });

    document.addEventListener('click', (event) => {
      if (settingsPanel.hidden) return;
      const target = event.target;
      if (
        target instanceof Node &&
        !settingsPanel.contains(target) &&
        !settingsToggle.contains(target)
      ) {
        setSettingsOpen(false);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !settingsPanel.hidden) {
        setSettingsOpen(false);
        settingsToggle.focus();
      }
    });

    syncThemeControls();
    render();
  });
})();
