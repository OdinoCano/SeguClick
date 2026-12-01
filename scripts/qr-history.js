/*
 * SeguClick - Historial de códigos generados (máx. 20, en almacenamiento local).
 */
const QRHistory = (() => {
  const KEY = "qr_history";
  const MAX = 20;
  const PREVIEW_LENGTH = 60;

  function message(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function storageAvailable() {
    return typeof chrome !== "undefined" && Boolean(chrome.storage);
  }

  function load() {
    return new Promise(function (resolve) {
      if (!storageAvailable()) {
        resolve([]);
        return;
      }
      chrome.storage.local.get(KEY, function (data) {
        const entries = data && data[KEY];
        resolve(Array.isArray(entries) ? entries : []);
      });
    });
  }

  function save(entries) {
    return new Promise(function (resolve) {
      if (!storageAvailable()) {
        resolve(entries);
        return;
      }
      chrome.storage.local.set({ [KEY]: entries }, function () {
        resolve(entries);
      });
    });
  }

  function add(data) {
    const value = String(data || "").trim();
    if (!value) return Promise.resolve([]);

    return load().then(function (entries) {
      const rest = entries.filter(function (entry) {
        return entry && entry.data !== value;
      });
      const next = [{ data: value, date: new Date().toISOString() }].concat(rest).slice(0, MAX);
      return save(next);
    });
  }

  function clear() {
    return save([]);
  }

  function shorten(data) {
    const value = String(data || "").replace(/\s+/g, " ");
    return value.length > PREVIEW_LENGTH ? `${value.slice(0, PREVIEW_LENGTH)}…` : value;
  }

  function render($list, onUse) {
    return load().then(function (entries) {
      $list.empty();

      if (!entries.length) {
        $list.append($("<li>", { class: "text-muted small" }).text(message("qr_history_empty", "Todavía no hay códigos")));
        return;
      }

      entries.forEach(function (entry) {
        const date = entry.date ? new Date(entry.date).toLocaleDateString() : "";
        const $item = $("<li>", { class: "d-flex align-items-start gap-2 mb-2" });
        $("<div>", { class: "flex-grow-1 small text-break" })
          .text(shorten(entry.data))
          .append($("<span>", { class: "text-muted d-block" }).text(date))
          .appendTo($item);
        $("<button>", { type: "button", class: "btn btn-outline-primary btn-sm" })
          .text(message("qr_history_use", "Usar"))
          .on("click", function () {
            onUse(entry.data);
          })
          .appendTo($item);
        $item.appendTo($list);
      });
    });
  }

  function init(options) {
    const config = options || {};
    const $list = $(config.list);
    if (!$list.length) return;

    const onUse = typeof config.onUse === "function" ? config.onUse : function () {};

    render($list, onUse);
    $(config.clear).on("click", function () {
      clear().then(function () {
        render($list, onUse);
      });
    });
  }

  return { init, add, clear, load };
})();
