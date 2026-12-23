(() => {
  "use strict";
  const { key, defaults, normalize } = globalThis.ZhihuFocus;
  const inputs = [...document.querySelectorAll('input[type="checkbox"]')];
  const status = document.getElementById('status');
  const reset = document.getElementById('reset');
  let current = { ...defaults };
  let queue = Promise.resolve();
  let saveId = 0;
  let pageRequest = 0;
  async function refreshPageStatus() {
    const target = document.getElementById('page-status');
    const id = ++pageRequest;
    try {
      if (!globalThis.chrome?.tabs?.query) {
        target.textContent = '离线预览不连接真实知乎页面。';
        return;
      }
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!Number.isInteger(tab?.id)) throw new Error('No active tab');
      const state = await chrome.tabs.sendMessage(tab.id, { type: 'zhihu-focus:get-status' });
      if (id !== pageRequest) return;
      if (!state?.ok || !state.ready) throw new Error('Page not ready');
      if (state.version !== globalThis.ZhihuFocus.version) {
        target.textContent = '本页仍在运行旧脚本，请刷新知乎。';
        return;
      }
      target.textContent = state.enabled ?
        `本页已连接 · 已隐藏右侧热搜 ${state.sidebarHidden} 处、搜索发现 ${state.discoveryHidden} 处、创作中心 ${state.creatorHidden ?? 0} 处。${state.quietRecommend ? ' 推荐页只留发帖栏已生效。' : ''}` :
        '本页已连接 · 清静模式已暂停。';
      if (state.enabled && current.hideSidebarHot && state.sidebarHidden === 0) {
        target.textContent += ' 本页未匹配到 HotSearchCard；若热搜仍可见，需核对该页 HTML。';
      }
    } catch {
      if (id === pageRequest) target.textContent = '当前页未连接：请切到知乎，刷新网页后重开面板。';
    }
  }
  function message(value, error = false) {
    status.textContent = value;
    status.classList.toggle('error', error);
  }
  function render() {
    inputs.forEach(input => { input.checked = current[input.id]; });
    document.getElementById('enabled').disabled = false;
    document.getElementById('features').disabled = !current.enabled;
    document.getElementById('mode-text').textContent = current.enabled ? '已开启 · 按你的偏好整理页面' : '已暂停 · 知乎恢复原样';
    reset.disabled = false;
  }
  function save(next, resetAction = false) {
    current = normalize(next);
    render();
    message('正在保存…');
    const id = ++saveId;
    const snapshot = { ...current };
    queue = queue.catch(() => {}).then(async () => {
      await chrome.storage.local.set({ [key]: snapshot });
      if (id === saveId) message(resetAction ? '已恢复默认设置。' : '已保存，已打开的知乎页面会自动更新。');
      if (id === saveId) refreshPageStatus();
    }).catch(() => {
      if (id === saveId) message('保存失败，请重新打开面板后重试。', true);
    });
  }
  for (const input of inputs) {
    input.addEventListener('change', () => save({ ...current, [input.id]: input.checked }));
  }
  reset.addEventListener('click', () => save(defaults, true));
  async function init() {
    try {
      const result = await chrome.storage.local.get(key);
      current = normalize(result[key]);
      render();
      message('设置仅在本机保存，修改后自动生效。');
      refreshPageStatus();
    } catch {
      message('无法读取扩展设置，请在 Edge 扩展面板中打开。', true);
    }
  }
  init();
})();
