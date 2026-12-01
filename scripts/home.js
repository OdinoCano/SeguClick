/* SeguClick - Pantalla de inicio (popup): mi tarjeta + accesos por grupo. */
const Home = (() => {
  const LABELS = {
    home_tagline: "Tu kit de trabajo, sin cuentas",
    home_card_title: "Mi tarjeta",
    home_card_empty: "Todavía no tienes tarjeta",
    home_card_create: "Crear mi tarjeta",
    home_card_edit: "Editar mis datos",
    home_card_download: "Descargar QR",
    home_card_hint: "Escribe tus datos una vez y comparte tu QR de contacto",
    home_group_qr: "QR",
    home_group_insurance: "Seguros",
    home_group_docs: "Documentos",
    home_qr: "Generador de QR",
    home_card: "Mi tarjeta",
    home_scan: "Leer un QR",
    home_rfc: "RFC",
    home_reminders: "Renovaciones",
    home_renewals: "Próximas renovaciones",
    home_renewals_all: "Ver cartera",
    home_cp: "Código postal",
    home_files: "Expediente",
    home_pdf: "Imágenes a PDF",
    home_wmk: "Marca de agua",
    home_about: "Acerca de"
  };

  const TEXT_IDS = [
    "home_tagline", "home_card_title", "home_group_qr", "home_group_insurance", "home_group_docs",
    "home_qr", "home_card", "home_scan", "home_rfc", "home_cp", "home_reminders", "home_files",
    "home_pdf", "home_wmk", "home_about", "home_renewals", "home_renewals_all"
  ];

  function message(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function setText(id) {
    $(`#${id}`).text(message(id, LABELS[id] || id));
  }

  function renewalRow(policy) {
    const days = Policies.daysLeft(policy.due);
    if (days === null) return null;

    const styles = { expired: "text-bg-danger", soon: "text-bg-warning", ok: "text-bg-secondary" };
    const label = days < 0
      ? message("policy_expired", "vencida")
      : `${days} ${message("policy_days", "días")}`;

    const $row = $("<li>");
    $("<a>", { href: "reminders.html", target: "_blank", rel: "noopener", class: "home-renewal" })
      .append($("<span>", { class: "text-truncate" }).text(policy.client))
      .append($("<span>", { class: `badge rounded-pill ${styles[Policies.state(policy.due)]}` }).text(label))
      .appendTo($row);
    return $row;
  }

  function renderRenewals(list) {
    const due = list.filter(function (policy) {
      return Policies.daysLeft(policy.due) !== null;
    });
    const rows = Policies.sorted(due).slice(0, 3);
    if (!rows.length) return;

    const $list = $("#home-renewals").empty();
    rows.forEach(function (policy) {
      const $row = renewalRow(policy);
      if ($row) $list.append($row);
    });

    if ($list.children().length) $("#home-renewals-block").removeClass("d-none");
  }

  function renderCard(profile, design) {
    const data = CardStore.payload(profile);

    if (!data) {
      $("#home-card-qr, #home_card_download").addClass("d-none");
      $("#home_card_empty").text(message("home_card_empty", LABELS.home_card_empty)).removeClass("d-none");
      $("#home_card_hint").text(message("home_card_hint", LABELS.home_card_hint)).removeClass("d-none");
      $("#home_card_edit")
        .text(message("home_card_create", LABELS.home_card_create))
        .removeClass("btn-outline-secondary")
        .addClass("btn-primary");
      return;
    }

    $("#home_card_empty").addClass("d-none");
    $("#home_card_edit")
      .text(message("home_card_edit", LABELS.home_card_edit))
      .removeClass("btn-primary")
      .addClass("btn-outline-secondary");

    CardStore.makeQR(data, 180, design).append(document.getElementById("home-card-qr"));

    $("#home_card_download")
      .text(message("home_card_download", LABELS.home_card_download))
      .removeClass("d-none")
      .on("click", function () {
        // Descarga a 600 px para que se pueda imprimir, no al tamaño de la vista previa.
        CardStore.makeQR(data, 600, design).download({ name: "mi-tarjeta", extension: "png" });
      });
  }

  function init() {
    TEXT_IDS.forEach(setText);

    const manifest = (typeof chrome !== "undefined" && chrome.runtime) ? chrome.runtime.getManifest() : {};
    $("#home_version").text(`v${manifest.version || "2.0.1"}`);

    Policies.load().then(renderRenewals).catch(function () {});
    Promise.all([CardStore.load(), CardStore.loadDesign()]).then(function (values) {
      renderCard(values[0], values[1]);
    });
  }

  return { init };
})();

$(document).ready(Home.init);
