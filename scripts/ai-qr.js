/*
 * SeguClick - Asistente de QR con la IA integrada de Chrome (Gemini Nano).
 * Requiere Chrome 138+ en escritorio y el modelo descargado; no necesita
 * permisos en el manifest y no envía datos a ningún servidor.
 */
const QRAI = (() => {
  const MODEL_OPTIONS = {
    expectedInputs: [{ type: "text", languages: ["en", "es"] }],
    expectedOutputs: [{ type: "text", languages: ["es"] }]
  };

  const SYSTEM_PROMPT = [
    "You turn a short request written in Spanish or English into structured data for a QR code.",
    "Reply only with JSON that matches the schema.",
    "Never invent passwords, phone numbers, addresses or URLs: if a value is not in the request, omit it.",
    "Use type text for anything that does not fit another type.",
    "The title must be a short label in Spanish."
  ].join(" ");

  const SCHEMA = {
    type: "object",
    properties: {
      type: { type: "string", enum: ["text", "url", "wifi", "vcard", "email", "sms", "phone", "geo", "event"] },
      title: { type: "string" },
      fields: {
        type: "object",
        properties: {
          text: { type: "string" },
          url: { type: "string" },
          ssid: { type: "string" },
          password: { type: "string" },
          encryption: { type: "string", enum: ["WPA", "WEP", "nopass"] },
          hidden: { type: "boolean" },
          firstName: { type: "string" },
          lastName: { type: "string" },
          org: { type: "string" },
          jobTitle: { type: "string" },
          phone: { type: "string" },
          email: { type: "string" },
          website: { type: "string" },
          address: { type: "string" },
          subject: { type: "string" },
          body: { type: "string" },
          number: { type: "string" },
          lat: { type: "number" },
          lng: { type: "number" },
          summary: { type: "string" },
          location: { type: "string" },
          start: { type: "string" },
          end: { type: "string" }
        }
      }
    },
    required: ["type", "fields", "title"]
  };

  let sessionPromise = null;

  function message(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function supports() {
    return typeof self.LanguageModel !== "undefined";
  }

  function setStatus(text, isError) {
    const $status = $("#ai_qr_status").removeClass("text-danger text-muted").text(text);
    if (!text) {
      $status.addClass("d-none");
      return;
    }
    $status.addClass(isError ? "text-danger" : "text-muted").removeClass("d-none");
  }

  async function checkAvailability() {
    if (!supports()) return "unsupported";
    try {
      return await self.LanguageModel.availability(MODEL_OPTIONS);
    } catch (error) {
      return "unavailable";
    }
  }

  /* La sesión se crea una vez y se reutiliza; se destruye al cerrar la página. */
  function getSession(onProgress) {
    if (sessionPromise) return sessionPromise;

    sessionPromise = self.LanguageModel.create(
      Object.assign({}, MODEL_OPTIONS, {
        initialPrompts: [{ role: "system", content: SYSTEM_PROMPT }],
        monitor(monitor) {
          monitor.addEventListener("downloadprogress", function (event) {
            if (typeof onProgress === "function") onProgress(event.loaded);
          });
        }
      })
    ).catch(function (error) {
      sessionPromise = null;
      throw error;
    });

    return sessionPromise;
  }

  function normalize(parsed) {
    if (!parsed || typeof parsed !== "object") return null;

    const type = String(parsed.type || "").toLowerCase();
    if (!QRPayload.types().includes(type)) return null;

    const source = parsed.fields && typeof parsed.fields === "object" ? parsed.fields : {};
    const fields = {};

    QRPayload.fields(type).forEach(function (field) {
      const value = source[field.name];
      if (value === undefined || value === null || value === "") return;
      fields[field.name] = field.kind === "checkbox" ? value === true || value === "true" : String(value);
    });

    return { type, fields, title: String(parsed.title || "") };
  }

  function buildPrompt(request) {
    const today = new Date().toISOString().slice(0, 10);
    return `Today is ${today}.\nConvert this request into QR data.\n\nRequest: ${request}`;
  }

  async function suggest(request, onProgress) {
    const availability = await checkAvailability();
    if (availability !== "available" && availability !== "downloadable" && availability !== "downloading") {
      return { status: "unavailable" };
    }

    const session = await getSession(onProgress);
    const raw = await session.prompt(buildPrompt(request), {
      responseConstraint: SCHEMA,
      omitResponseConstraintInput: true
    });

    const data = normalize(JSON.parse(raw));
    return data ? Object.assign({ status: "ok" }, data) : { status: "error" };
  }

  function handleResult(result) {
    if (result.status === "ok") {
      // El aviso de "datos generados" o de campos que faltan sale bajo el botón.
      QRPresets.setValues(result.type, result.fields, true);
      setStatus("", false);
      return;
    }

    if (result.status === "unavailable") {
      setStatus(message("ai_qr_unavailable", "Built-in AI is not available on this device"), true);
      return;
    }

    setStatus(message("ai_qr_error", "Could not interpret the request"), true);
  }

  async function run() {
    const request = $("#ai_qr_prompt").val().trim();
    if (!request) return;

    const $button = $("#ai_qr_ask");
    $button.prop("disabled", true);
    setStatus(message("ai_qr_thinking", "Thinking..."), false);

    try {
      const result = await suggest(request, function (progress) {
        const percent = Math.round(progress * 100);
        setStatus(`${message("ai_qr_downloading", "Downloading model")} ${percent}%`, false);
      });
      handleResult(result);
    } catch (error) {
      setStatus(message("ai_qr_error", "Could not interpret the request"), true);
    } finally {
      $button.prop("disabled", false);
    }
  }

  function attach() {
    const $card = $("#ai-qr-card");
    if (!$card.length) return;

    if (!supports()) {
      $card.addClass("d-none");
      return;
    }

    $("#ai_qr_label").text(message("ai_qr_label", "AI assistant"));
    $("#ai_qr_ask").text(message("ai_qr_ask", "Generate with AI"));
    $("#ai_qr_prompt").attr("placeholder", message("ai_qr_placeholder", "Describe the QR you need"));
    $("#ai_qr_ask").on("click", run);

    // El formulario del QR escucha a todos sus inputs: no regenerar por cada tecla.
    $("#ai_qr_prompt").on("input", function (event) {
      event.stopPropagation();
    });

    $("#ai_qr_prompt").on("keydown", function (event) {
      if (event.key !== "Enter") return;
      event.preventDefault();
      run();
    });

    self.addEventListener("pagehide", function () {
      if (!sessionPromise) return;
      sessionPromise
        .then(function (session) {
          session.destroy();
        })
        .catch(function () {
          sessionPromise = null;
        });
      sessionPromise = null;
    });
  }

  return { attach, suggest, checkAvailability, supports };
})();
