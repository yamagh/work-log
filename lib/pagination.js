'use strict';
// Pure pagination math. No DOM.
const Pagination = (() => {
  function totalPages(count, pageSize) {
    return Math.max(1, Math.ceil(count / pageSize));
  }

  function clampPage(page, total) {
    if (page > total) return total;
    if (page < 1) return 1;
    return page;
  }

  function slicePage(items, page, pageSize) {
    return items.slice((page - 1) * pageSize, page * pageSize);
  }

  function pageForIndex(idx, pageSize) {
    return Math.floor(idx / pageSize) + 1;
  }

  return { totalPages, clampPage, slicePage, pageForIndex };
})();

globalThis.Pagination = Pagination;

if (typeof module !== 'undefined' && module.exports) module.exports = Pagination;
