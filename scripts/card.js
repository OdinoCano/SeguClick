/* SeguClick - Editor de "Mi tarjeta": datos del asesor, diseño y QR de contacto. */
$(document).ready(function () {
  const FIELDS = [
    { name: "firstName", label: "qr_f_firstname", placeholder: "qr_p_firstname", type: "text" },
    { name: "lastName", label: "qr_f_lastname", placeholder: "qr_p_lastname", type: "text" },
    { name: "jobTitle", label: "qr_f_jobtitle", placeholder: "qr_p_jobtitle", type: "text" },
    { name: "org", label: "qr_f_org", placeholder: "qr_p_org", type: "text" },
    { name: "phone", label: "card_phone_label", placeholder: "qr_p_phone", type: "tel" },
    { name: "email", label: "qr_f_email", placeholder: "qr_p_email", type: "email" },
    { name: "website", label: "qr_f_website", placeholder: "qr_p_website", type: "text" },
    { name: "address", label: "qr_f_address", placeholder: "qr_p_address", type: "text" }
  ];

  const STYLE_LABELS = {
    square: "card_style_square",
    rounded: "card_style_rounded",
    dots: "card_style_dots",
    classy: "card_style_classy"
  };

  const QR_SIZE = 260;
  const MAX_LOGO_BYTES = 200 * 1024;
  let design = { style: "square", color: "#101828", logo: "" };
  let previewTimer = null;

  function message(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function setStatus(text, kind) {
    const $status = $("#card_status");
    $status.removeClass("alert-warning alert-success alert-danger");

    if (!text) {
      $status.addClass("d-none").text("");
      return;
    }

    const styles = { ok: "alert-success", error: "alert-danger", warn: "alert-warning" };
    $status.addClass(styles[kind] || "alert-warning").removeClass("d-none").text(text);
  }

  function buildForm() {
    const $wrap = $("#card-fields");

    FIELDS.forEach(function (field) {
      const id = `card-field-${field.name}`;
      $("<div>", { class: "mb-2" })
        .append($("<label>", { class: "form-label small mb-1", for: id }).text(message(field.label, field.name)))
        .append($("<input>", {
          class: "form-control form-control-sm",
          id: id,
          type: field.type,
          "data-field": field.name,
          placeholder: message(field.placeholder, "")
        }))
        .appendTo($wrap);
    });
  }

  function buildStyleSelect() {
    const $select = $("#card_style");

    CardStore.STYLES.forEach(function (style) {
      $select.append($("<option>").val(style).text(message(STYLE_LABELS[style], style)));
    });
  }

  function readProfile() {
    const profile = {};
    $("#card-fields [data-field]").each(function () {
      const $input = $(this);
      profile[$input.attr("data-field")] = $input.val();
    });
    return profile;
  }

  function fillForm(profile) {
    $("#card-fields [data-field]").each(function () {
      const $input = $(this);
      $input.val(profile[$input.attr("data-field")] || "");
    });
  }

  function fillDesign(loaded) {
    design = CardStore.sanitizeDesign(loaded);
    $("#card_style").val(design.style);
    $("#card_color").val(design.color);
    $("#card_logo_remove").toggleClass("d-none", !design.logo);
  }

  function drawPreview(profile) {
    const data = CardStore.payload(profile);
    const mount = document.getElementById("card-qr");

    mount.innerHTML = "";

    if (!data) {
      setStatus(message("card_need_name", "Escribe al menos tu nombre"), "warn");
      return;
    }

    CardStore.makeQR(data, QR_SIZE, design).append(mount);
    setStatus("", "");
  }

  function updateWhatsapp(profile) {
    const link = CardStore.whatsappLink(profile);
    const $button = $("#card_whatsapp");

    $button.prop("disabled", !link).off("click").on("click", function () {
      if (!link || !navigator.clipboard) return;
      navigator.clipboard.writeText(link).then(function () {
        setStatus(message("card_copied", "Enlace copiado"), "ok");
      });
    });
  }

  function refresh(profile) {
    drawPreview(profile);
    updateWhatsapp(profile);
  }

  function readLogo(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > MAX_LOGO_BYTES) {
      setStatus(message("card_logo_error", "Usa un PNG o JPG menor a 200 KB"), "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = function (event) {
      design.logo = String(event.target.result);
      $("#card_logo_remove").removeClass("d-none");
      drawPreview(readProfile());
    };
    reader.onerror = function () {
      setStatus(message("card_logo_error", "Usa un PNG o JPG menor a 200 KB"), "error");
    };
    reader.readAsDataURL(file);
  }

  function openInGenerator() {
    const prefill = { type: "vcard", fields: CardStore.sanitize(readProfile()) };
    const open = function () {
      window.open("qr.html", "_blank");
    };

    if (typeof chrome !== "undefined" && chrome.storage) {
      chrome.storage.local.set({ qr_prefill: prefill }, open);
      return;
    }
    open();
  }

  buildForm();
  buildStyleSelect();

  $("#card_title").text(message("card_title", "Mi tarjeta"));
  $("#card_subtitle").text(message("card_subtitle", "Estos datos van dentro del QR de contacto"));
  $("#card_preview_title").text(message("card_preview_title", "Vista previa"));
  $("#card_design_title").text(message("card_design_title", "Diseño"));
  $("#card_style_label").text(message("card_style_label", "Estilo"));
  $("#card_color_label").text(message("card_color_label", "Color"));
  $("#card_logo_label").text(message("card_logo_label", "Logo (opcional)"));
  $("#card_logo_remove").text(message("card_logo_remove", "Quitar logo"));
  $("#card_logo_hint").text(message("card_logo_hint", "PNG o JPG, máximo 200 KB. Se guarda solo en este navegador."));
  $("#card_storage_hint").text(message("card_storage_hint", "Tus datos y el diseño se guardan solo en este navegador: no se suben a ningún lado."));
  $("#card_open_generator").text(message("card_open_generator", "Personalizar en el generador"));
  $("#card_save").text(message("card_save", "Guardar"));
  $("#card_download").text(message("card_download", "Descargar QR"));
  $("#card_whatsapp").text(message("card_whatsapp", "Copiar mi enlace de WhatsApp"));

  Promise.all([CardStore.load(), CardStore.loadDesign()]).then(function (values) {
    fillDesign(values[1]);
    fillForm(values[0]);
    refresh(values[0]);
  });

  $("#card-fields").on("input", function () {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(function () {
      refresh(readProfile());
    }, 400);
  });

  $("#card_style").on("change", function () {
    design.style = String($(this).val());
    drawPreview(readProfile());
  });

  $("#card_color").on("input", function () {
    design.color = String($(this).val());
    drawPreview(readProfile());
  });

  $("#card_logo").on("change", function () {
    const file = this.files && this.files[0];
    if (file) readLogo(file);
  });

  $("#card_logo_remove").on("click", function () {
    design.logo = "";
    $("#card_logo").val("");
    $(this).addClass("d-none");
    drawPreview(readProfile());
  });

  $("#card_open_generator").on("click", openInGenerator);

  $("#card-form").on("submit", function (event) {
    event.preventDefault();
    Promise.all([CardStore.save(readProfile()), CardStore.saveDesign(design)]).then(function (values) {
      fillDesign(values[1]);
      refresh(values[0]);
      setStatus(message("card_saved", "Guardado"), "ok");
    });
  });

  $("#card_download").on("click", function () {
    const data = CardStore.payload(readProfile());
    if (!data) return;
    // 600 px para imprimir; la vista previa se queda pequeña.
    CardStore.makeQR(data, 600, design).download({ name: "mi-tarjeta", extension: "png" });
  });
});
