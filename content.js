(() => {
  "use strict";
  if (globalThis.__zhihuFocusLoaded) return;
  globalThis.__zhihuFocusLoaded = true;
  const { key, defaults, normalize, selectors } = globalThis.ZhihuFocus;
  const HEADER = '.AppHeader, header[role="banner"]';
  const DISCOVERY_ROOT = '.SearchBar-menu, .SearchBar-searchMenu, .AutoComplete-menu, [role="listbox"], .Popover-content';
  const DISCOVERY_TITLE = /^(搜索发现|热门搜索|热搜榜|猜你想搜|搜索推荐)$/;
  const HISTORY_TITLE = /^(搜索历史|历史搜索|最近搜索|历史记录)$/;
  const HISTORY = '.SearchBar-history, .SearchBar-searchHistory, .SearchBar-groupItem--hisotry, .SearchBar-groupItem--history, .SearchBar-historyItem, .SearchBar-historyLabel, .SearchBar-label--history, [data-testid="search-history"]';
  const TITLE_NODES = 'h2,h3,h4,p,span,div,[role="heading"]';
  const knownDiscovery = '.SearchBar-topSearch, .SearchBar-hotSearch, .SearchBar-searchDiscover, .SearchBar-searchDiscovery, .SearchBar-trending, .SearchBar-groupItem--topSearch, .SearchBar-topSearchItem, [id^="AutoComplete"][id*="-topSearch-"]';
  let settings = { ...defaults };
  let ready = false;
  let scanQueued = false;
  let marked = new Map();
  const originals = new Map();
  let revision = 0;

  const text = el => (el.textContent || '').replace(/\s+/g, '').trim();
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const isRecommendPage = () => /^\/(recommend\/?)?$/.test(location.pathname);
  function isHistory(el) {
    return el.matches(HISTORY) || HISTORY_TITLE.test(text(el)) ||
      !!el.querySelector(HISTORY) ||
      all(TITLE_NODES, el).some(node => HISTORY_TITLE.test(text(node)));
  }
  function pageStatus() {
    const discoveryHidden = [...marked].filter(([el, reasons]) => {
      if (!el.isConnected || !reasons.has('discovery')) return false;
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        if (marked.get(parent)?.has('discovery')) return false;
      }
      return true;
    }).length;
    return {
      ok: true, version: globalThis.ZhihuFocus.version, ready, enabled: settings.enabled,
      sidebarHidden: settings.enabled && settings.hideSidebarHot ? all(selectors.hotCard).length : 0,
      discoveryHidden,
      quietRecommend: settings.enabled && settings.quietRecommend && isRecommendPage(),
      creatorHidden: settings.enabled && settings.hideCreator ? all(selectors.creatorCard).length : 0
    };
  }
  function applySettings() {
    if (!ready || !globalThis.document?.documentElement) return;
    const flags = {
      'data-zf-enabled': settings.enabled,
      'data-zf-hide-sidebar-hot': settings.hideSidebarHot,
      'data-zf-hide-creator': settings.hideCreator
    };
    for (const [name, value] of Object.entries(flags)) {
      const next = String(value);
      if (document.documentElement.getAttribute(name) !== next) document.documentElement.setAttribute(name, next);
    }
    scan();
  }
  function mixedSearchGroup(el) {
    return !!el.querySelector('input, textarea, [contenteditable="true"], .SearchBar-suggestions, .SearchBar-suggestion, .AutoComplete-result') || isHistory(el);
  }
  function headerInputs(root = document) {
    return all('.SearchBar input:not([type="hidden"]), .AppHeader input[type="search"], .AppHeader input.Input, header[role="banner"] input[role="combobox"]', root);
  }
  function isHeaderInput(el) {
    return el instanceof HTMLInputElement && headerInputs().includes(el);
  }
  function schedule() {
    if (!ready || scanQueued || !globalThis.document?.documentElement) return;
    scanQueued = true;
    // MutationObserver runs before paint. Reconcile in the same microtask
    // checkpoint so a freshly replaced card is not shown for a timed delay.
    queueMicrotask(() => {
      scanQueued = false;
      if (globalThis.document?.documentElement) scan();
    });
  }
  const observer = new MutationObserver(schedule);
  function observe() {
    if (settings.enabled && document.documentElement && (settings.hideSearchDiscovery || settings.neutralSearch || settings.hideHotNav || settings.hideAiNav || settings.quietRecommend)) {
      observer.observe(document.documentElement, {
        childList: true, subtree: true, characterData: true,
        attributes: true, attributeFilter: ['placeholder', 'class', 'href']
      });
    }
  }
  function scan() {
    if (!globalThis.document?.documentElement || !ready) return;
    observer.disconnect();
    document.documentElement.setAttribute('data-zf-quiet-recommend', String(settings.enabled && settings.quietRecommend && isRecommendPage()));
    const wanted = new Map();
    const hide = (el, reason) => {
      if (!el || el === document.body || el === document.documentElement) return;
      if (!wanted.has(el)) wanted.set(el, new Set());
      wanted.get(el).add(reason);
    };
    if (settings.enabled) {
      if (settings.quietRecommend && isRecommendPage()) {
        for (const sidebar of all('.Topstory-sideBar, .GlobalSideBar, [data-tshape-right-sidebar="true"], [data-za-detail-view-path-module="RightSideBar"]')) {
          for (const card of all('.KfeCollection-CreateSaltCard', sidebar)) {
            hide(card.closest('.Card') || card, 'recommend-sidebar');
          }
          for (const link of all('a[href="/consult"]', sidebar)) {
            // Supplied markup: a consulting panel and a learning panel share this wrapper.
            const card = link.parentElement?.parentElement;
            if (card && card !== sidebar && sidebar.contains(card) && card.querySelector('a[href="/education/learning"]')) {
              hide(card, 'recommend-sidebar');
            }
          }
          for (const icon of all('.ZDI--UserPlusFill24', sidebar)) {
            if (text(icon.parentElement) === '推荐关注') hide(icon.closest('.Card'), 'recommend-sidebar');
          }
        }
      }
      if (settings.hideSearchDiscovery) {
        for (const block of all(knownDiscovery)) {
          if (!mixedSearchGroup(block)) hide(block, 'discovery');
        }
        for (const menu of all(DISCOVERY_ROOT)) {
          // Handle a portal dropdown or an A/B class change by its section title.
          for (const heading of all(TITLE_NODES, menu)) {
            if (!DISCOVERY_TITLE.test(text(heading))) continue;
            if (heading.closest('a, button, [role="option"], .SearchBar-suggestions, .SearchBar-suggestion, .AutoComplete-result') || heading.closest(HISTORY)) continue;
            let block = heading;
            while (block.parentElement && block.parentElement !== menu && !mixedSearchGroup(block.parentElement)) {
              block = block.parentElement;
            }
            if (block === heading && mixedSearchGroup(heading)) continue;
            hide(block, 'discovery');
            // A flat mixed dropdown may put history and discovery in sibling sections.
            // Stop before history, another heading, or typed autocomplete suggestions.
            if (mixedSearchGroup(block.parentElement || menu)) {
              let sibling = block.nextElementSibling;
              while (sibling) {
                if (mixedSearchGroup(sibling) || sibling.matches('h2,h3,h4,[role="heading"], .SearchBar-suggestions, .AutoComplete-result') ||
                    all('h2,h3,h4,[role="heading"]', sibling).length ||
                    !sibling.matches('.SearchBar-topSearchItem, .SearchBar-hotSearchItem, .SearchBar-topSearch, .SearchBar-hotSearch')) break;
                hide(sibling, 'discovery');
                sibling = sibling.nextElementSibling;
              }
            }
          }
        }
        // Do not leave a padded, empty popover after its only section is hidden.
        const hasContent = el => {
          if (wanted.has(el) || el.hidden || el.getAttribute('aria-hidden') === 'true' ||
              el.matches('script,style,template,svg')) return false;
          if (el.matches('input,textarea,select,img,button')) return true;
          return [...el.childNodes].some(node =>
            node.nodeType === Node.TEXT_NODE ? !!node.textContent.trim() :
              node.nodeType === Node.ELEMENT_NODE && hasContent(node));
        };
        for (const menu of all(DISCOVERY_ROOT)) {
          const containsDiscovery = [...wanted].some(([el, reasons]) => reasons.has('discovery') && menu.contains(el));
          if (containsDiscovery && !hasContent(menu)) hide(menu, 'discovery');
        }
      }
      if (settings.neutralSearch) {
        for (const input of headerInputs()) {
          const current = input.getAttribute('placeholder');
          if (current !== '搜索你感兴趣的内容') originals.set(input, current);
          else if (!originals.has(input)) originals.set(input, current);
          if (current !== '搜索你感兴趣的内容') input.setAttribute('placeholder', '搜索你感兴趣的内容');
        }
        all('.SearchBar-defaultKeyword, .SearchBar-placeholder, .SearchBar-hotSearchText').forEach(el => hide(el, 'placeholder'));
      }
      if (settings.hideHotNav || settings.hideAiNav) {
        for (const root of all(`${HEADER}, .TopstoryTabs, .Topstory-tabs`)) {
          for (const anchor of all('a, button', root)) {
            const label = text(anchor).replace(/beta|内测/ig, '');
            const item = anchor.closest('li');
            const target = item && root.contains(item) ? item : anchor;
            if (settings.hideHotNav && /^(热榜|热点)$/.test(label)) hide(target, 'navigation');
            if (settings.hideAiNav && /^(AIWorks|直答|知乎直答)$/i.test(label)) hide(target, 'ai');
          }
        }
      }

    }
    // Restore placeholders on pause or when that individual option is disabled.
    for (const [input, previous] of originals) {
      if (!input.isConnected) { originals.delete(input); continue; }
      if (settings.enabled && settings.neutralSearch) continue;
      if (input.getAttribute('placeholder') === '搜索你感兴趣的内容') {
        if (previous === null) input.removeAttribute('placeholder');
        else input.setAttribute('placeholder', previous);
      }
      originals.delete(input);
    }
    for (const el of marked.keys()) if (!wanted.has(el)) el.removeAttribute('data-zf-hidden');
    for (const [el, reasons] of wanted) {
      const value = [...reasons].join(' ');
      if (el.getAttribute('data-zf-hidden') !== value) el.setAttribute('data-zf-hidden', value);
    }
    marked = wanted;
    observe();
  }

  function stopEmptySearch(event) {
    if (!ready || !settings.enabled || !settings.neutralSearch) return;
    let input = null;
    if (event.type === 'keydown') {
      if (event.key !== 'Enter' || event.isComposing || !isHeaderInput(event.target)) return;
      input = event.target;
    } else if (event.type === 'submit') {
      if (!(event.target instanceof Element)) return;
      input = headerInputs(event.target)[0];
    } else {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('.SearchBar-searchButton, button[type="submit"], button[aria-label="搜索"]');
      if (!button) return;
      const search = button.closest('.SearchBar, form');
      input = search && headerInputs(search)[0];
    }
    // Zhihu can turn an empty submission into its hidden trending default word.
    // Never change user input or interfere with a nonempty query.
    if (input && !input.value.trim()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  document.addEventListener('keydown', stopEmptySearch, true);
  document.addEventListener('submit', stopEmptySearch, true);
  document.addEventListener('click', stopEmptySearch, true);
  document.addEventListener('DOMContentLoaded', () => { if (ready) applySettings(); }, { once: true });
  window.addEventListener('pageshow', schedule);
  window.addEventListener('popstate', schedule);
  if (globalThis.chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, respond) => {
      if (request?.type !== 'zhihu-focus:get-status') return;
      try { respond(pageStatus()); }
      catch { respond({ ok: false, version: globalThis.ZhihuFocus.version }); }
    });
  }
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !Object.hasOwn(changes, key)) return;
      revision++;
      settings = normalize(changes[key].newValue);
      ready = true;
      applySettings();
    });
    const initialRevision = revision;
    chrome.storage.local.get(key).then(result => {
      if (revision !== initialRevision) return;
      settings = normalize(result[key]);
      ready = true;
      applySettings();
    }).catch(() => { ready = true; applySettings(); });
  } catch { ready = true; applySettings(); }
})();
