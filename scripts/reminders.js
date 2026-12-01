/* SeguClick - Renovaciones: cartera mínima con recordatorios de WhatsApp. */
const Reminders = (() => {
  const BRANCHES = ["auto", "life", "health", "home", "business", "other"];
  const TEXTS = [
    ["reminders_title", "Renovaciones"],
    ["reminders_subtitle", "Tu cartera, con recordatorios por WhatsApp"],
    ["policy_form_title", "Póliza"],
    ["policy_client_label", "Cliente"],
    ["policy_phone_label", "Teléfono (WhatsApp)"],
    ["policy_branch_label", "Ramo"],
    ["policy_due_label", "Vencimiento"],
    ["policy_carrier_label", "Aseguradora"],
    ["policy_premium_label", "Prima"],
    ["policy_number_label", "Número de póliza"],
    ["policy_save", "Guardar"],
    ["policy_cancel", "Cancelar"],
    ["policies_import", "Importar CSV"],
    ["policies_export", "Exportar CSV"],
    ["policies_hint", "Columnas: cliente, teléfono, ramo, aseguradora, póliza, vencimiento, prima"],
    ["policies_title", "Cartera"],
    ["templates_title", "Plantillas de mensajes"],
    ["templates_hint", "Variables: {client}, {line}, {carrier}, {date}, {policy}, {premium}"],
    ["templates_renew", "Renovación"],
    ["templates_pay", "Pago"],
    ["templates_save", "Guardar plantillas"],
    ["templates_reset", "Restaurar"]
  ];

  let list = [];
  let editingId = "";
  let templates = {};

  function t(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function setStatus(selector, text, kind) {
    const $status = $(selector);
    $status.removeClass("alert-warning alert-success alert-danger");

    if (!text) {
      $status.addClass("d-none").text("");
      return;
    }

    const styles = { ok: "alert-success", error: "alert-danger", warn: "alert-warning" };
    $status.addClass(styles[kind] || "alert-warning").removeClass("d-none").text(text);
  }

  function status(text, kind) {
    setStatus("#policy_status", text, kind);
  }

  function templateStatus(text, kind) {
    setStatus("#templates_status", text, kind);
  }

  function formatDate(due) {
    if (!due) return "";
    const date = new Date(`${due}T00:00:00`);
    return Number.isNaN(date.getTime()) ? due : date.toLocaleDateString();
  }

  function branchLabel(branch) {
    return t(`files_check_${branch}`, t("files_type_other", "Otro"));
  }

  function summarize() {
    const soon = list.filter(function (policy) {
      const days = Policies.daysLeft(policy.due);
      return days !== null && days >= 0 && days <= 30;
    }).length;

    return t("policies_summary", "{count} pólizas · {soon} vencen en 30 días")
      .replace("{count}", String(list.length))
      .replace("{soon}", String(soon));
  }

  function updateBadge() {
    if (typeof chrome === "undefined" || !chrome.action) return;
    const due = list.filter(function (policy) {
      const days = Policies.daysLeft(policy.due);
      return days !== null && days >= 0 && days <= 7;
    }).length;
    chrome.action.setBadgeText({ text: due ? String(due) : "" });
  }

  function daysBadge(policy) {
    const days = Policies.daysLeft(policy.due);
    if (days === null) return null;

    const state = Policies.state(policy.due);
    const styles = { expired: "text-bg-danger", soon: "text-bg-warning", ok: "text-bg-secondary" };
    const label = days < 0 ? t("policy_expired", "vencida") : `${days} ${t("policy_days", "días")}`;
    return $("<span>", { class: `badge rounded-pill ${styles[state]}` }).text(label);
  }

  function actionButton(icon, title, handler) {
    return $("<button>", { type: "button", class: "btn btn-outline-secondary btn-sm", title: title })
      .append($("<i>", { class: icon }))
      .on("click", handler);
  }

  function policyRow(policy) {
    const $row = $("<li>", { class: "d-flex align-items-center gap-2 mb-2 pb-2 border-bottom" });
    const details = [branchLabel(policy.branch), policy.carrier, policy.number ? `#${policy.number}` : ""]
      .filter(Boolean)
      .join(" · ");

    $("<div>", { class: "flex-grow-1" })
      .append($("<strong>", { class: "small d-block" }).text(policy.client))
      .append($("<span>", { class: "text-muted small d-block" }).text(details))
      .appendTo($row);

    $("<div>", { class: "text-end small" })
      .append($("<span>", { class: "d-block" }).text(formatDate(policy.due)))
      .append(daysBadge(policy))
      .appendTo($row);

    const $actions = $("<div>", { class: "d-flex gap-1" });
    $actions.append(
      actionButton("bi bi-whatsapp", t("policy_wa_renew", "WhatsApp renovación"), function () {
        openWhatsapp(policy, "renew");
      }),
      actionButton("bi bi-cash-coin", t("policy_wa_pay", "WhatsApp pago"), function () {
        openWhatsapp(policy, "pay");
      }),
      actionButton("bi bi-clipboard", t("policy_copy", "Copiar ficha del cliente"), function () {
        copyClientFile(policy);
      }),
      actionButton("bi bi-pencil", t("policy_edit", "Editar"), function () {
        editPolicy(policy);
      }),
      actionButton("bi bi-trash", t("policy_delete", "Eliminar"), function () {
        deletePolicy(policy.id);
      })
    );
    $actions.appendTo($row);

    return $row;
  }

  function renderList() {
    const $list = $("#policies_list").empty();
    $("#policies_summary").text(summarize());

    if (!list.length) {
      $list.append($("<li>", { class: "text-muted small" }).text(t("policies_empty", "Todavía no hay pólizas")));
      return;
    }

    Policies.sorted(list).forEach(function (policy) {
      $list.append(policyRow(policy));
    });
  }

  function defaultTemplate(kind) {
    const fallback = kind === "pay"
      ? "Hola {client}, le recuerdo el pago de su póliza de {line} ({policy}), {premium}."
      : "Hola {client}, su póliza de {line} con {carrier} vence el {date}. ¿La renovamos?";
    return t(kind === "pay" ? "msg_pay" : "msg_renew", fallback);
  }

  function fillTemplates() {
    $("#template_renew").val(templates.renew || defaultTemplate("renew"));
    $("#template_pay").val(templates.pay || defaultTemplate("pay"));
  }

  function persistTemplates() {
    const next = {
      renew: $("#template_renew").val().trim(),
      pay: $("#template_pay").val().trim()
    };

    return Policies.saveTemplates(next).then(function (saved) {
      templates = {
        renew: saved.renew,
        pay: saved.pay
      };
      fillTemplates();
      templateStatus(t("templates_saved", "Plantillas guardadas"), "ok");
    });
  }

  function resetTemplates() {
    return Policies.saveTemplates({ renew: "", pay: "" }).then(function () {
      templates = {};
      fillTemplates();
      templateStatus(t("templates_reset_done", "Predeterminadas restauradas"), "ok");
    });
  }

  function copyClientFile(policy) {
    const rows = [
      [t("policy_client_label", "Cliente"), policy.client],
      [t("policy_phone_label", "Teléfono"), policy.phone],
      [t("policy_branch_label", "Ramo"), branchLabel(policy.branch)],
      [t("policy_carrier_label", "Aseguradora"), policy.carrier],
      [t("policy_number_label", "Póliza"), policy.number],
      [t("policy_due_label", "Vencimiento"), formatDate(policy.due)],
      [t("policy_premium_label", "Prima"), policy.premium]
    ];

    const text = rows
      .filter(function (row) {
        return String(row[1] || "").trim() !== "";
      })
      .map(function (row) {
        return `${row[0]}: ${row[1]}`;
      })
      .join("\n");

    if (!text || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(function () {
      status(t("policy_copied", "Ficha copiada"), "ok");
    });
  }

  function openWhatsapp(policy, kind) {
    if (!policy.phone) {
      status(t("policy_no_phone", "Esta póliza no tiene teléfono"), "warn");
      return;
    }

    const template = templates[kind] || defaultTemplate(kind);
    const text = Policies.fill(template, Object.assign({}, policy, {
      line: branchLabel(policy.branch),
      date: formatDate(policy.due)
    }));
    const url = Policies.whatsappLink(policy.phone, text);

    if (!url) {
      status(t("policy_no_phone", "Esta póliza no tiene teléfono"), "warn");
      return;
    }

    const opened = window.open(url, "_blank");
    if (!opened) status(t("policy_wa_blocked", "Permite las ventanas emergentes para abrir WhatsApp"), "warn");
  }

  function readForm() {
    return Policies.sanitize({
      id: editingId,
      client: $("#policy_client").val(),
      phone: $("#policy_phone").val(),
      branch: $("#policy_branch").val(),
      carrier: $("#policy_carrier").val(),
      number: $("#policy_number").val(),
      due: $("#policy_due").val(),
      premium: $("#policy_premium").val()
    });
  }

  function resetForm() {
    editingId = "";
    $("#policy_client, #policy_phone, #policy_carrier, #policy_number, #policy_premium, #policy_due").val("");
    $("#policy_cancel").addClass("d-none");
    status("", "");
  }

  function editPolicy(policy) {
    editingId = policy.id;
    $("#policy_client").val(policy.client);
    $("#policy_phone").val(policy.phone);
    $("#policy_branch").val(policy.branch);
    $("#policy_carrier").val(policy.carrier);
    $("#policy_number").val(policy.number);
    $("#policy_due").val(policy.due);
    $("#policy_premium").val(policy.premium);
    $("#policy_cancel").removeClass("d-none");
    $("#policy_client").trigger("focus");
  }

  function persist() {
    return Policies.save(list).then(function (saved) {
      list = saved;
      renderList();
      updateBadge();
    });
  }

  function savePolicy() {
    const policy = readForm();

    if (!policy.client) {
      status(t("policy_need_client", "Escribe el nombre del cliente"), "error");
      return;
    }

    list = Policies.upsert(list, policy);
    persist().then(function () {
      resetForm();
      status(t("policy_saved", "Póliza guardada"), "ok");
    });
  }

  function deletePolicy(id) {
    list = list.filter(function (policy) {
      return policy.id !== id;
    });
    persist().then(function () {
      status(t("policy_deleted", "Póliza eliminada"), "ok");
    });
  }

  function importCsv(file) {
    const reader = new FileReader();
    reader.onload = function (event) {
      try {
        const imported = Policies.parseCsv(event.target.result);
        if (!imported.length) {
          status(t("policy_import_error", "No se pudo leer el CSV"), "error");
          return;
        }

        const existing = new Set(list.map(function (policy) {
          return `${policy.client}|${policy.number}|${policy.due}`;
        }));
        const fresh = imported.filter(function (policy) {
          return !existing.has(`${policy.client}|${policy.number}|${policy.due}`);
        });

        list = list.concat(fresh);
        persist().then(function () {
          status(t("policy_imported", "Importadas: {n}").replace("{n}", String(fresh.length)), "ok");
        });
      } catch (error) {
        status(t("policy_import_error", "No se pudo leer el CSV"), "error");
      }
    };
    reader.onerror = function () {
      status(t("policy_import_error", "No se pudo leer el CSV"), "error");
    };
    reader.readAsText(file);
  }

  function exportCsv() {
    if (!list.length) {
      status(t("policies_empty", "Todavía no hay pólizas"), "warn");
      return;
    }

    const blob = new Blob([`\uFEFF${Policies.toCsv(Policies.sorted(list))}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = $("<a>", { href: url, download: "cartera.csv" }).appendTo("body");
    link[0].click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 5000);
  }

  function buildBranches() {
    BRANCHES.forEach(function (branch) {
      $("#policy_branch").append($("<option>").val(branch).text(branchLabel(branch)));
    });
  }

  function bind() {
    $("#policy_save").on("click", savePolicy);
    $("#policy_cancel").on("click", resetForm);
    $("#policies_export").on("click", exportCsv);
    $("#policies_import").on("click", function () {
      $("#policies_file").trigger("click");
    });
    $("#templates_save").on("click", persistTemplates);
    $("#templates_reset").on("click", resetTemplates);
    $("#policies_file").on("change", function () {
      const file = this.files && this.files[0];
      if (file) importCsv(file);
      this.value = "";
    });
  }

  function init() {
    TEXTS.forEach(function (item) {
      $(`#${item[0]}`).text(t(item[0], item[1]));
    });
    buildBranches();
    bind();

    Policies.load().then(function (loaded) {
      list = loaded;
      renderList();
      updateBadge();
    });

    Policies.loadTemplates().then(function (saved) {
      templates = saved;
      fillTemplates();
    });
  }

  return { init };
})();

$(document).ready(Reminders.init);
