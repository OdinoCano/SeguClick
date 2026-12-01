/* SeguClick - Recordatorios de renovación (service worker). */
const ALARM = "seguclick-renewals";
const WINDOW_DAYS = 7;

function daysUntil(due) {
  if (!due) return null;

  const target = new Date(`${due}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function text(key, fallback) {
  return chrome.i18n.getMessage(key) || fallback;
}

function ensureAlarm() {
  chrome.alarms.get(ALARM, function (alarm) {
    if (alarm) return;
    chrome.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: 1440 });
  });
}

function updateBadge(count) {
  chrome.action.setBadgeText({ text: count ? String(count) : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#4a4e69" });
}

function checkRenewals() {
  chrome.storage.local.get("policies", function (data) {
    const list = Array.isArray(data && data.policies) ? data.policies : [];
    const due = list.filter(function (policy) {
      const days = daysUntil(policy.due);
      return days !== null && days >= 0 && days <= WINDOW_DAYS;
    });

    updateBadge(due.length);
    if (!due.length) return;

    chrome.notifications.create("seguclick-renewals", {
      type: "basic",
      iconUrl: "/images/icon128.png",
      title: text("notify_title", "Renovaciones próximas"),
      message: text("notify_body", "{n} pólizas vencen en los próximos 7 días").replace("{n}", String(due.length))
    });
  });
}

chrome.runtime.onInstalled.addListener(function () {
  ensureAlarm();
  checkRenewals();
});

chrome.runtime.onStartup.addListener(function () {
  ensureAlarm();
  checkRenewals();
});

chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm.name === ALARM) checkRenewals();
});
