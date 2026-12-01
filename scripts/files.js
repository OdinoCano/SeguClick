/* SeguClick - Expediente: unir, renombrar, firmar y revisar PDFs del cliente. */
const FileDesk = (() => {
  const MAX_FILES = 30;
  const TYPES = ["policy", "receipt", "quote", "id", "endorsement", "claim", "other"];
  const CHECK_TYPES = ["auto", "life", "health", "home", "business"];
  const CHECKLISTS = {
    auto: ["ine", "registration", "invoice", "address", "license"],
    life: ["ine", "medical", "address", "bank"],
    health: ["ine", "medical", "address", "bank"],
    home: ["ine", "deed", "address", "photos"],
    business: ["articles", "power", "ine", "address"]
  };
  const LABELS = [
    ["files_title", "Expediente"],
    ["files_subtitle", "Organiza, une y firma los PDFs de un cliente"],
    ["files_drop_text", "Arrastra los PDFs aquí o elígelos"],
    ["files_list_title", "Documentos"],
    ["files_merge", "Unir PDFs"],
    ["files_optimize", "Unir y optimizar"],
    ["files_dedup", "Quitar duplicados"],
    ["files_clear", "Vaciar lista"],
    ["files_rename_title", "Nombre del archivo"],
    ["files_client_label", "Cliente"],
    ["files_type_label", "Tipo"],
    ["files_date_label", "Fecha"],
    ["files_rename", "Descargar renombrados"],
    ["files_rename_hint", "Se guarda una copia por documento"],
    ["files_sign_title", "Firma"],
    ["files_sign_pick", "Imagen de la firma (PNG o JPG)"],
    ["files_sign_page_label", "Página"],
    ["files_sign_page_last", "Última"],
    ["files_sign_page_all", "Todas"],
    ["files_sign_size_label", "Tamaño"],
    ["files_sign", "Firmar y descargar"],
    ["files_check_title", "Checklist del expediente"],
    ["files_check_progress", ""],
    ["files_check_copy", "Copiar lista"]
  ];

  const state = { files: [], signature: null };

  function t(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function setStatus(text, kind) {
    const $status = $("#files_status");
    $status.removeClass("alert-warning alert-success alert-danger");

    if (!text) {
      $status.addClass("d-none").text("");
      return;
    }

    const styles = { ok: "alert-success", error: "alert-danger", warn: "alert-warning" };
    $status.addClass(styles[kind] || "alert-warning").removeClass("d-none").text(text);
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 5000);
  }

  function sanitizeName(value) {
    return String(value || "")
      .replace(/[\\/:*?"<>|]/g, "")
      .trim()
      .replace(/\s+/g, "_")
      .slice(0, 40);
  }

  async function sha256(buffer) {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest)).map(function (byte) {
      return byte.toString(16).padStart(2, "0");
    }).join("");
  }

  async function readPages(file) {
    try {
      const doc = await PDFLib.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
      return doc.getPageCount();
    } catch (error) {
      return 0;
    }
  }

  async function addFiles(fileList) {
    const incoming = Array.from(fileList).filter(function (file) {
      return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    });

    if (!incoming.length) {
      setStatus(t("files_error_pdf", "Elige archivos PDF"), "error");
      return;
    }
    if (state.files.length + incoming.length > MAX_FILES) {
      setStatus(t("files_error_many", "Demasiados archivos"), "warn");
      return;
    }

    setStatus("", "");

    for (const file of incoming) {
      const buffer = await file.arrayBuffer();
      state.files.push({
        id: `${Date.now()}-${state.files.length}`,
        file: file,
        pages: await readPages(file),
        hash: await sha256(buffer),
        size: file.size
      });
    }

    renderList();
  }

  function fileRow(item, index) {
    const duplicate = state.files.some(function (other) {
      return other !== item && other.hash === item.hash;
    });

    const $row = $("<li>", { class: "files-row d-flex align-items-center gap-2 mb-2" });
    $("<div>", { class: "flex-grow-1 small text-break" })
      .append($("<span>").text(item.file.name))
      .append($("<span>", { class: "text-muted d-block" }).text(
        `${item.pages} ${t("files_pages", "págs.")} · ${formatSize(item.size)}`
      ))
      .appendTo($row);

    if (duplicate) {
      $("<span>", { class: "badge rounded-pill text-bg-warning" }).text(t("files_duplicate", "duplicado")).appendTo($row);
    }

    [["files_up", "↑", -1], ["files_down", "↓", 1]].forEach(function (action) {
      $("<button>", { type: "button", class: "btn btn-outline-secondary btn-sm", title: t(action[0], action[1]) })
        .text(action[1])
        .prop("disabled", (action[2] < 0 && index === 0) || (action[2] > 0 && index === state.files.length - 1))
        .on("click", function () {
          moveFile(index, action[2]);
        })
        .appendTo($row);
    });

    $("<button>", { type: "button", class: "btn btn-outline-danger btn-sm", title: t("files_remove", "Quitar") })
      .text("×")
      .on("click", function () {
        state.files.splice(index, 1);
        renderList();
      })
      .appendTo($row);

    return $row;
  }

  function renderList() {
    const $list = $("#files_list").empty();

    if (!state.files.length) {
      $list.append($("<li>", { class: "text-muted small" }).text(t("files_empty", "Todavía no hay documentos")));
      return;
    }

    state.files.forEach(function (item, index) {
      $list.append(fileRow(item, index));
    });
  }

  function moveFile(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= state.files.length) return;

    const [item] = state.files.splice(index, 1);
    state.files.splice(target, 0, item);
    renderList();
  }

  async function buildMergedBytes(optimize) {
    const doc = await PDFLib.PDFDocument.create();

    for (const item of state.files) {
      const src = await PDFLib.PDFDocument.load(await item.file.arrayBuffer(), { ignoreEncryption: true });
      const pages = await doc.copyPages(src, src.getPageIndices());
      pages.forEach(function (page) {
        doc.addPage(page);
      });
    }

    return doc.save({ useObjectStreams: Boolean(optimize) });
  }

  function totalInputSize() {
    return state.files.reduce(function (sum, item) {
      return sum + item.size;
    }, 0);
  }

  async function handleMerge(optimize) {
    if (!state.files.length) {
      setStatus(t("files_need_file", "Agrega al menos un PDF"), "warn");
      return;
    }

    try {
      const bytes = await buildMergedBytes(optimize);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const before = formatSize(totalInputSize());
      const after = formatSize(blob.size);
      downloadBlob(blob, optimize ? "expediente-optimizado.pdf" : "expediente.pdf");
      setStatus(`${t("files_done", "Listo")}: ${before} → ${after}`, "ok");
    } catch (error) {
      setStatus(t("files_error_generic", "No se pudo procesar el PDF"), "error");
    }
  }

  function handleRename() {
    if (!state.files.length) {
      setStatus(t("files_need_file", "Agrega al menos un PDF"), "warn");
      return;
    }

    const client = sanitizeName($("#files_client").val()) || "cliente";
    const type = $("#files_type").val() || "other";
    const date = $("#files_date").val() || new Date().toISOString().slice(0, 10);

    state.files.forEach(function (item, index) {
      const suffix = state.files.length > 1 ? `_${index + 1}` : "";
      const name = `${client}_${type}_${date}${suffix}.pdf`;
      // Espaciadas: Chrome puede pedir permiso si llegan muchas descargas de golpe.
      setTimeout(function () {
        downloadBlob(item.file, name);
      }, index * 300);
    });

    setStatus(t("files_renamed", "Documentos renombrados"), "ok");
  }

  function readSignature(file) {
    const reader = new FileReader();
    reader.onload = function (event) {
      const bytes = new Uint8Array(event.target.result);
      state.signature = { bytes: bytes, type: file.type };
      setStatus(t("files_sign_ready", "Firma cargada"), "ok");
    };
    reader.onerror = function () {
      setStatus(t("files_error_generic", "No se pudo leer el archivo"), "error");
    };
    reader.readAsArrayBuffer(file);
  }

  async function handleSign() {
    if (!state.files.length) {
      setStatus(t("files_need_file", "Agrega al menos un PDF"), "warn");
      return;
    }
    if (!state.signature) {
      setStatus(t("files_sign_missing", "Falta la imagen de la firma"), "warn");
      return;
    }

    try {
      const merged = await buildMergedBytes(false);
      const doc = await PDFLib.PDFDocument.load(merged, { ignoreEncryption: true });
      const isJpeg = state.signature.type === "image/jpeg";
      const image = isJpeg ? await doc.embedJpg(state.signature.bytes) : await doc.embedPng(state.signature.bytes);
      const pages = doc.getPages();
      const targets = $("#files_sign_page").val() === "all" ? pages : [pages[pages.length - 1]];
      const ratio = image.height / image.width;
      const width = Number($("#files_sign_size").val()) / 100;

      targets.forEach(function (page) {
        const size = page.getSize();
        const w = size.width * width;
        page.drawImage(image, { x: size.width - w - 24, y: 24, width: w, height: w * ratio });
      });

      const signed = await doc.save();
      downloadBlob(new Blob([signed], { type: "application/pdf" }), "expediente-firmado.pdf");
      setStatus(t("files_signed", "PDF firmado"), "ok");
    } catch (error) {
      setStatus(t("files_error_generic", "No se pudo firmar el PDF"), "error");
    }
  }

  function removeDuplicates() {
    const seen = new Set();
    const before = state.files.length;

    state.files = state.files.filter(function (item) {
      if (seen.has(item.hash)) return false;
      seen.add(item.hash);
      return true;
    });

    renderList();
    setStatus(`${t("files_duplicates_removed", "Duplicados eliminados")}: ${before - state.files.length}`, "ok");
  }

  function renderChecklist() {
    const items = CHECKLISTS[$("#files_check_type").val()] || [];
    const $list = $("#files_check_list").empty();

    items.forEach(function (key) {
      const id = `check-${key}`;
      $("<li>", { class: "form-check mb-1" })
        .append($("<input>", { class: "form-check-input", type: "checkbox", id: id }).attr("data-doc", key))
        .append($("<label>", { class: "form-check-label", for: id }).text(t(`files_doc_${key}`, key)))
        .appendTo($list);
    });

    updateProgress();
  }

  function updateProgress() {
    const total = $("#files_check_list [data-doc]").length;
    const done = $("#files_check_list [data-doc]:checked").length;
    $("#files_check_progress").text(`${done}/${total}`);
  }

  function copyChecklist() {
    const lines = [];
    $("#files_check_list .form-check").each(function () {
      const checked = $(this).find("input").is(":checked");
      lines.push(`[${checked ? "x" : " "}] ${$(this).find("label").text()}`);
    });

    if (!lines.length || !navigator.clipboard) return;
    navigator.clipboard.writeText(lines.join("\n")).then(function () {
      setStatus(t("files_copied", "Lista copiada"), "ok");
    });
  }

  function bind() {
    $("#files_input").on("change", function () {
      addFiles(this.files);
      this.value = "";
    });

    $("#files-drop")
      .on("dragover", function (event) {
        event.preventDefault();
        $(this).addClass("files-drop-active");
      })
      .on("dragleave", function () {
        $(this).removeClass("files-drop-active");
      })
      .on("drop", function (event) {
        event.preventDefault();
        $(this).removeClass("files-drop-active");
        if (event.originalEvent.dataTransfer) addFiles(event.originalEvent.dataTransfer.files);
      });

    $("#files_merge").on("click", function () {
      handleMerge(false);
    });

    $("#files_optimize").on("click", function () {
      handleMerge(true);
    });

    $("#files_dedup").on("click", removeDuplicates);

    $("#files_clear").on("click", function () {
      state.files = [];
      renderList();
      setStatus("", "");
    });

    $("#files_rename").on("click", handleRename);

    $("#files_sign_input").on("change", function () {
      const file = this.files && this.files[0];
      if (file) readSignature(file);
    });

    $("#files_sign").on("click", handleSign);
    $("#files_check_type").on("change", renderChecklist);
    $("#files_check_list").on("change", updateProgress);
    $("#files_check_copy").on("click", copyChecklist);
  }

  function buildSelects() {
    TYPES.forEach(function (type) {
      $("#files_type").append($("<option>").val(type).text(t(`files_type_${type}`, type)));
    });
    CHECK_TYPES.forEach(function (type) {
      $("#files_check_type").append($("<option>").val(type).text(t(`files_check_${type}`, type)));
    });
  }

  function setTexts() {
    LABELS.forEach(function (item) {
      $(`#${item[0]}`).text(t(item[0], item[1]));
    });
    $("#files_sign_page option[value='last']").text(t("files_sign_page_last", "Última"));
    $("#files_sign_page option[value='all']").text(t("files_sign_page_all", "Todas"));
  }

  function init() {
    setTexts();
    buildSelects();
    $("#files_date").val(new Date().toISOString().slice(0, 10));
    renderList();
    renderChecklist();
    bind();

    if (typeof PDFLib === "undefined") {
      setStatus(t("files_error_generic", "No se pudo cargar el procesador de PDF"), "error");
    }
  }

  return { init };
})();

$(document).ready(FileDesk.init);
