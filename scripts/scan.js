/* SeguClick - Leer un QR desde una imagen o la cámara (jsQR, local). */
const QRScanner = (() => {
  const SCAN_INTERVAL_MS = 400;
  const MAX_SCAN_SIZE = 1000;
  const TEXTS = [
    ["scan_title", "scan_title", "Leer un QR"],
    ["scan_subtitle", "scan_subtitle", "Sube una imagen o usa la cámara"],
    ["scan_file_label", "scan_file_label", "Imagen con un QR"],
    ["scan_result_title", "scan_result_title", "Resultado"],
    ["scan_camera", "scan_camera_start", "Usar cámara"],
    ["scan_copy", "scan_copy", "Copiar"],
    ["scan_use", "scan_use", "Abrir en el generador"]
  ];

  let stream = null;
  let timer = null;
  let result = "";

  function message(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function setStatus(text, kind) {
    const $status = $("#scan_status");
    $status.removeClass("alert-warning alert-success alert-danger");

    if (!text) {
      $status.addClass("d-none").text("");
      return;
    }

    const styles = { ok: "alert-success", error: "alert-danger", warn: "alert-warning" };
    $status.addClass(styles[kind] || "alert-warning").removeClass("d-none").text(text);
  }

  function setResult(value) {
    result = String(value || "");
    $("#scan_result").val(result);
    $("#scan_copy, #scan_use").prop("disabled", !result);
  }

  function supported() {
    return typeof window.jsQR === "function";
  }

  /* Recorta a 1000 px de lado: jsQR va sobrado y así el bucle de cámara es rápido. */
  function toImageData(source) {
    const width = source.width || source.videoWidth;
    const height = source.height || source.videoHeight;
    if (!width || !height) return null;

    const scale = Math.min(1, MAX_SCAN_SIZE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);

    const context = canvas.getContext("2d", { willReadFrequently: true });
    // Fondo blanco: un PNG con transparencia se leería como negro y jsQR fallaría.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  }

  /*
   * jsQR devuelve data vacío cuando el contenido no es UTF-8 válido; algunos QR
   * (los de esta propia extensión, por ejemplo) van en Latin-1. Se reintenta.
   */
  function bytesToText(found) {
    if (found.data) return found.data;

    const bytes = new Uint8Array(found.binaryData || []);
    if (!bytes.length) return "";

    const utf8 = new TextDecoder("utf-8").decode(bytes);
    if (!utf8.includes("\uFFFD")) return utf8;
    return new TextDecoder("windows-1252").decode(bytes);
  }

  function decode(source) {
    if (!supported()) return "";

    const image = toImageData(source);
    if (!image) return "";

    const found = window.jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
    return found ? bytesToText(found) : "";
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = function () {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo abrir la imagen"));
      };
      image.src = url;
    });
  }

  async function decodeFile(file) {
    setStatus("", "");
    try {
      const image = await loadImage(file);
      const value = decode(image);

      if (value) {
        setResult(value);
        setStatus(message("scan_found", "QR leído"), "ok");
      } else {
        setStatus(message("scan_not_found", "No se encontró un QR en la imagen"), "warn");
      }
    } catch (error) {
      setStatus(message("scan_error", "No se pudo leer la imagen"), "error");
    }
  }

  function stopCamera() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (stream) {
      stream.getTracks().forEach(function (track) {
        track.stop();
      });
      stream = null;
    }

    const video = document.getElementById("scan_video");
    video.srcObject = null;
    video.classList.add("d-none");
    $("#scan_camera").text(message("scan_camera_start", "Usar cámara"));
  }

  function scanFrame() {
    if (!stream) return;

    const value = decode(document.getElementById("scan_video"));
    if (!value) return;

    stopCamera();
    setResult(value);
    setStatus(message("scan_found", "QR leído"), "ok");
  }

  async function openStream() {
    try {
      return await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    } catch (error) {
      return navigator.mediaDevices.getUserMedia({ video: true });
    }
  }

  async function startCamera() {
    try {
      stream = await openStream();
      const video = document.getElementById("scan_video");
      video.srcObject = stream;
      video.classList.remove("d-none");
      await video.play();
      timer = setInterval(scanFrame, SCAN_INTERVAL_MS);
      $("#scan_camera").text(message("scan_camera_stop", "Detener cámara"));
    } catch (error) {
      setStatus(message("scan_camera_error", "No se pudo abrir la cámara"), "error");
    }
  }

  function openInGenerator() {
    if (!result) return;

    const open = function () {
      window.open("qr.html", "_blank");
    };

    if (typeof chrome !== "undefined" && chrome.storage) {
      chrome.storage.local.set({ qr_prefill: { type: "text", fields: { text: result } } }, open);
      return;
    }
    open();
  }

  function bind() {
    $("#scan_file").on("change", function () {
      const file = this.files && this.files[0];
      if (file) decodeFile(file);
    });

    $("#scan_camera").on("click", function () {
      if (stream) {
        stopCamera();
        return;
      }
      startCamera();
    });

    $("#scan_copy").on("click", function () {
      if (!result || !navigator.clipboard) return;
      navigator.clipboard.writeText(result).then(function () {
        setStatus(message("scan_copied", "Copiado"), "ok");
      });
    });

    $("#scan_use").on("click", openInGenerator);
  }

  function init() {
    TEXTS.forEach(function (item) {
      $(`#${item[0]}`).text(message(item[1], item[2]));
    });

    if (!supported()) {
      $("#scan_file, #scan_camera").prop("disabled", true);
      setStatus(message("scan_unsupported", "Este navegador no puede leer códigos QR"), "warn");
    }

    setResult("");
    bind();
  }

  return { init };
})();

$(document).ready(QRScanner.init);
