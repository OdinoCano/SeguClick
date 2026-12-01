/*
 * SeguClick - Cartera mínima: pólizas, fechas, CSV y mensajes de WhatsApp.
 * Lógica pura (sin DOM) para poder probarla por separado.
 */
const Policies = (() => {
  const KEY = "policies";
  const TEMPLATES_KEY = "msg_templates";
  const MAX = 500;
  const FIELDS = ["client", "phone", "branch", "carrier", "number", "due", "premium"];
  const HEADERS = {
    client: ["cliente", "client", "nombre", "name"],
    phone: ["telefono", "teléfono", "phone", "whatsapp"],
    branch: ["ramo", "branch", "line", "tipo"],
    carrier: ["aseguradora", "carrier", "insurer", "compania", "compañía"],
    number: ["poliza", "póliza", "policy", "numero", "número"],
    due: ["vencimiento", "due", "expiry", "fecha"],
    premium: ["prima", "premium", "monto", "importe"]
  };

  const clean = (value) => String(value === undefined || value === null ? "" : value).trim();

  const BRANCH_CODES = {
    auto: "auto", automovil: "auto", vida: "life", life: "life", salud: "health", health: "health",
    gastosmedicos: "health", hogar: "home", home: "home", casa: "home", empresa: "business",
    business: "business", comercial: "business", otro: "other", other: "other"
  };

  /* Los CSV llegan como se escriben: "vida", "15/12/2026", "$8,500.00". */
  function normalizeBranch(value) {
    const key = clean(value).toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z]/g, "");
    return BRANCH_CODES[key] || "other";
  }

  function normalizeDate(value) {
    const raw = clean(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

    const match = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
    if (!match) return "";
    const day = match[1].padStart(2, "0");
    const month = match[2].padStart(2, "0");
    return `${match[3]}-${month}-${day}`;
  }

  function normalizePremium(value) {
    return clean(value).replace(/[^\d.]/g, "");
  }

  function sanitize(policy) {
    const source = policy || {};
    const result = {};
    FIELDS.forEach(function (field) {
      result[field] = clean(source[field]).slice(0, 120);
    });
    result.branch = normalizeBranch(result.branch);
    result.due = normalizeDate(result.due);
    result.premium = normalizePremium(result.premium);
    result.id = clean(source.id) || `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    return result;
  }

  function available() {
    return typeof chrome !== "undefined" && Boolean(chrome.storage);
  }

  function load() {
    return new Promise(function (resolve) {
      if (!available()) {
        resolve([]);
        return;
      }
      chrome.storage.local.get(KEY, function (data) {
        const list = data && data[KEY];
        resolve(Array.isArray(list) ? list.map(sanitize) : []);
      });
    });
  }

  function save(list) {
    const cleanList = (Array.isArray(list) ? list : []).slice(0, MAX).map(sanitize);
    return new Promise(function (resolve) {
      if (!available()) {
        resolve(cleanList);
        return;
      }
      chrome.storage.local.set({ [KEY]: cleanList }, function () {
        resolve(cleanList);
      });
    });
  }

  function upsert(list, policy) {
    const item = sanitize(policy);
    const rest = list.filter(function (entry) {
      return entry.id !== item.id;
    });
    return [item].concat(rest);
  }

  function daysLeft(due) {
    if (!due) return null;
    const target = new Date(`${due}T00:00:00`);
    if (Number.isNaN(target.getTime())) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }

  function state(due) {
    const days = daysLeft(due);
    if (days === null) return "nodate";
    if (days < 0) return "expired";
    if (days <= 30) return "soon";
    return "ok";
  }

  function sorted(list) {
    return list.slice().sort(function (a, b) {
      const left = daysLeft(a.due);
      const right = daysLeft(b.due);
      if (left === null) return 1;
      if (right === null) return -1;
      return left - right;
    });
  }

  function splitCsvLine(line, separator) {
    const cells = [];
    let value = "";
    let quoted = false;

    for (const char of line) {
      if (char === '"') {
        quoted = !quoted;
      } else if (char === separator && !quoted) {
        cells.push(value);
        value = "";
      } else {
        value += char;
      }
    }
    cells.push(value);
    return cells.map(function (cell) {
      return cell.trim().replace(/(?:^"|"$)/g, "");
    });
  }

  function separatorOf(line) {
    return line.includes(";") && !line.includes(",") ? ";" : ",";
  }

  function columnIndex(header, field) {
    const names = HEADERS[field];
    const index = header.findIndex(function (cell) {
      return names.includes(cell.toLowerCase());
    });
    return index;
  }

  function parseCsv(text) {
    const lines = String(text || "").split(/\r?\n/).filter(function (line) {
      return line.trim() !== "";
    });
    if (!lines.length) return [];

    const separator = separatorOf(lines[0]);
    const header = splitCsvLine(lines[0], separator).map(function (cell) {
      return cell.toLowerCase();
    });
    const hasHeader = columnIndex(header, "client") >= 0;
    const start = hasHeader ? 1 : 0;
    const result = [];

    for (let line = start; line < lines.length; line += 1) {
      const cells = splitCsvLine(lines[line], separator);
      const item = {};
      FIELDS.forEach(function (field) {
        const index = hasHeader ? columnIndex(header, field) : FIELDS.indexOf(field);
        item[field] = index >= 0 ? cells[index] : "";
      });
      if (item.client) result.push(sanitize(item));
    }

    return result;
  }

  function toCsv(list) {
    const header = FIELDS.join(",");
    const rows = list.map(function (policy) {
      return FIELDS.map(function (field) {
        const value = String(policy[field] || "").replace(/"/g, '""');
        return `"${value}"`;
      }).join(",");
    });
    return [header].concat(rows).join("\n");
  }

  function fill(template, policy) {
    const values = {
      client: policy.client || "",
      line: policy.branch || "",
      carrier: policy.carrier || "",
      date: policy.due || "",
      policy: policy.number || "",
      premium: policy.premium || ""
    };

    return String(template || "").replace(/\{(client|line|carrier|date|policy|premium)\}/g, function (match, key) {
      return values[key];
    });
  }

  function whatsappLink(phone, text) {
    let digits = String(phone || "").replace(/\D/g, "");
    if (digits.length === 10) digits = `52${digits}`;
    if (!digits) return "";
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  function loadTemplates() {
    return new Promise(function (resolve) {
      if (!available()) {
        resolve({});
        return;
      }
      chrome.storage.local.get(TEMPLATES_KEY, function (data) {
        const saved = data && data[TEMPLATES_KEY];
        resolve({
          renew: saved && typeof saved.renew === "string" ? saved.renew : "",
          pay: saved && typeof saved.pay === "string" ? saved.pay : ""
        });
      });
    });
  }

  function saveTemplates(templates) {
    const clean = {
      renew: String((templates && templates.renew) || "").slice(0, 500),
      pay: String((templates && templates.pay) || "").slice(0, 500)
    };
    return new Promise(function (resolve) {
      if (!available()) {
        resolve(clean);
        return;
      }
      chrome.storage.local.set({ [TEMPLATES_KEY]: clean }, function () {
        resolve(clean);
      });
    });
  }

  return {
    KEY,
    FIELDS,
    sanitize,
    load,
    save,
    upsert,
    daysLeft,
    state,
    sorted,
    parseCsv,
    toCsv,
    fill,
    whatsappLink,
    loadTemplates,
    saveTemplates
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = Policies;
}
