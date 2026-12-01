/*
 * SeguClick - Formulario por tipo de QR (WiFi, contacto, correo, evento...).
 * Escribe el payload en #form-data, que ya dispara el render existente.
 */
const QRPresets = (() => {
  const AUTO_APPLY_MS = 500;
  let applyTimer = null;

  function message(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function setStatus(text, kind) {
    const $status = $("#qr_apply_status");
    $status.removeClass("alert-warning alert-success alert-danger");

    if (!text) {
      $status.addClass("d-none").text("");
      return;
    }

    const styles = { ok: "alert-success", error: "alert-danger", warn: "alert-warning" };
    $status.addClass(styles[kind] || "alert-warning").removeClass("d-none").text(text);
  }

  function fieldLabel(type, name) {
    const field = QRPayload.fields(type).find(function (item) {
      return item.name === name;
    });
    return field ? message(field.label, name) : name;
  }

  function clearInvalid() {
    $("#qr-preset-fields .is-invalid").removeClass("is-invalid");
  }

  function createOptions(field) {
    const $select = $("<select>", { class: "form-select form-select-sm", id: `qr-field-${field.name}` })
      .attr("data-field", field.name);
    (field.options || []).forEach(function (pair) {
      $select.append($("<option>").val(pair[0]).text(message(pair[1], pair[0])));
    });
    return $select;
  }

  function createInput(field) {
    const id = `qr-field-${field.name}`;
    let $input;

    if (field.kind === "select") {
      $input = createOptions(field);
    } else if (field.kind === "textarea") {
      $input = $("<textarea>", { class: "form-control form-control-sm", id, rows: 2 });
    } else {
      $input = $("<input>", {
        class: "form-control form-control-sm",
        id,
        type: field.kind || "text"
      });
    }

    if (field.kind !== "select") $input.attr("data-field", field.name);
    if (field.placeholder) $input.attr("placeholder", message(field.placeholder, ""));
    return $input;
  }

  function renderFields(type) {
    const $wrap = $("#qr-preset-fields").empty();

    QRPayload.fields(type).forEach(function (field) {
      const id = `qr-field-${field.name}`;

      if (field.kind === "checkbox") {
        const $check = $("<input>", { class: "form-check-input", id, type: "checkbox" })
          .attr("data-field", field.name);
        $("<div>", { class: "form-check mb-2" })
          .append($check, $("<label>", { class: "form-check-label small", for: id }).text(message(field.label, field.name)))
          .appendTo($wrap);
        return;
      }

      $("<div>", { class: "mb-2" })
        .append($("<label>", { class: "form-label small mb-1", for: id }).text(message(field.label, field.name)))
        .append(createInput(field))
        .appendTo($wrap);
    });
  }

  function readFields() {
    const values = {};
    $("#qr-preset-fields [data-field]").each(function () {
      const $input = $(this);
      const name = $input.attr("data-field");
      values[name] = $input.is(":checkbox") ? $input.prop("checked") : $input.val();
    });
    return values;
  }

  /* Devuelve true si había datos suficientes y se escribió el payload. */
  function apply(showFeedback) {
    const type = $("#qr-type").val();
    const values = readFields();
    const missingFields = QRPayload.missing(type, values);
    const payload = missingFields.length ? "" : QRPayload.build(type, values);

    if (!payload) {
      clearInvalid();
      if (!showFeedback) {
        setStatus("", "");
        return false;
      }

      missingFields.forEach(function (name) {
        $(`#qr-field-${name}`).addClass("is-invalid");
      });
      const labels = missingFields.map(function (name) {
        return fieldLabel(type, name);
      });
      const prefix = message("qr_missing", "Missing");
      const onlyMissing = labels.length > 0;
      setStatus(
        onlyMissing ? `${prefix}: ${labels.join(", ")}` : message("qr_invalid", "Check the data format"),
        onlyMissing ? "warn" : "error"
      );
      return false;
    }

    const $data = $("#form-data");
    if ($data.val() !== payload) $data.val(payload).trigger("input");
    if (showFeedback) setStatus(message("qr_applied", "Data generated"), "ok");
    return true;
  }

  function setValues(type, values, showFeedback) {
    if (!QRPayload.fields(type).length) return false;

    clearInvalid();
    $("#qr-type").val(type);
    renderFields(type);

    QRPayload.fields(type).forEach(function (field) {
      if (!Object.prototype.hasOwnProperty.call(values, field.name)) return;
      const $input = $(`#qr-field-${field.name}`);
      if (!$input.length) return;
      if (field.kind === "checkbox") $input.prop("checked", values[field.name] === true);
      else $input.val(values[field.name]);
    });

    return apply(Boolean(showFeedback));
  }


  /* "Mi tarjeta" deja los datos listos en el generador (una sola vez). */
  function loadPrefill() {
    if (typeof chrome === "undefined" || !chrome.storage) return;
    chrome.storage.local.get("qr_prefill", function (data) {
      const prefill = data && data.qr_prefill;
      if (!prefill || !prefill.type) return;
      setValues(prefill.type, prefill.fields || {}, true);
      chrome.storage.local.remove("qr_prefill");
    });
  }

  function init() {
    const $select = $("#qr-type");
    if (!$select.length) return;

    $("#qr_type_label").text(message("qr_type_label", "QR type"));
    $("#qr_apply").text(message("qr_apply", "Generate data"));

    QRPayload.types().forEach(function (type) {
      $select.append($("<option>").val(type).text(message(`qr_t_${type}`, type)));
    });

    $select.on("change", function () {
      renderFields($(this).val());
    });

    $("#qr-preset-fields").on("input change", function (event) {
      $(event.target).removeClass("is-invalid");
      clearTimeout(applyTimer);
      applyTimer = setTimeout(function () {
        apply(false);
      }, AUTO_APPLY_MS);
    });

    $("#qr_apply").on("click", function () {
      apply(true);
    });

    renderFields($select.val());
    loadPrefill();
  }

  return { init, apply, setValues, readFields, message };
})();
