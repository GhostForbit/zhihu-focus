(() => {
  "use strict";
  const defaults = Object.freeze({
    enabled: true,
    hideSidebarHot: true,
    hideSearchDiscovery: true,
    neutralSearch: true,
    quietRecommend: false,
    hideHotNav: false,
    hideAiNav: false,
    hideCreator: false
  });
  function normalize(value) {
    const source = value && typeof value === "object" ? value : {};
    return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) =>
      [key, typeof source[key] === "boolean" ? source[key] : fallback]));
  }
  globalThis.ZhihuFocus = Object.freeze({
    key: "zhihuFocusSettings", version: "1.1.1", defaults, normalize,
    selectors: Object.freeze({
      hotCard: '.HotSearchCard',
      creatorCard: '[data-tshape-right-sidebar="true"] .CreatorEntrance[aria-label="创作中心卡片"], [data-za-detail-view-path-module="RightSideBar"] .CreatorEntrance[aria-label="创作中心卡片"]'
    })
  });
})();
