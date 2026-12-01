/*
 * SeguClick - Perfil del asesor ("Mi tarjeta") guardado en chrome.storage.local.
 * El QR se genera en local con los mismos datos: nada sale del navegador.
 */
const CardStore = (() => {
  const PROFILE_KEY = "profile";
  const DESIGN_KEY = "card_design";
  const MAX_LENGTH = 200;
  const MAX_LOGO = 300000;
  const STYLES = Object.freeze(["square", "rounded", "dots", "classy"]);
  const DEFAULT_DESIGN = Object.freeze({ style: "square", color: "#101828", logo: "" });
  const FIELDS = Object.freeze([
    "firstName",
    "lastName",
    "jobTitle",
    "org",
    "phone",
    "email",
    "website",
    "address"
  ]);

  function emptyProfile() {
    const profile = {};
    FIELDS.forEach(function (name) {
      profile[name] = "";
    });
    return profile;
  }

  function sanitize(profile) {
    const clean = emptyProfile();
    const source = profile || {};
    FIELDS.forEach(function (name) {
      const value = source[name];
      clean[name] = value === undefined || value === null ? "" : String(value).trim().slice(0, MAX_LENGTH);
    });
    return clean;
  }

  function sanitizeDesign(design) {
    const source = design || {};
    const clean = { style: DEFAULT_DESIGN.style, color: DEFAULT_DESIGN.color, logo: "" };

    if (STYLES.includes(source.style)) clean.style = source.style;
    if (/^#[0-9a-f]{6}$/i.test(source.color)) clean.color = source.color;
    if (typeof source.logo === "string" && source.logo.startsWith("data:image/") && source.logo.length <= MAX_LOGO) {
      clean.logo = source.logo;
    }
    return clean;
  }

  function read(key, fallback) {
    return new Promise(function (resolve) {
      if (typeof chrome === "undefined" || !chrome.storage) {
        resolve(fallback);
        return;
      }
      chrome.storage.local.get(key, function (data) {
        resolve(data && data[key] !== undefined ? data[key] : fallback);
      });
    });
  }

  function write(key, value) {
    return new Promise(function (resolve) {
      if (typeof chrome === "undefined" || !chrome.storage) {
        resolve(value);
        return;
      }
      chrome.storage.local.set({ [key]: value }, function () {
        resolve(value);
      });
    });
  }

  function load() {
    return read(PROFILE_KEY, emptyProfile()).then(sanitize);
  }

  function save(profile) {
    const clean = sanitize(profile);
    return write(PROFILE_KEY, clean).then(function () {
      return clean;
    });
  }

  function loadDesign() {
    return read(DESIGN_KEY, DEFAULT_DESIGN).then(sanitizeDesign);
  }

  function saveDesign(design) {
    const clean = sanitizeDesign(design);
    return write(DESIGN_KEY, clean).then(function () {
      return clean;
    });
  }

  /* Payload vCard; vacío si todavía no hay nombre. */
  function payload(profile) {
    return QRPayload.build("vcard", sanitize(profile));
  }

  function makeQR(data, size, design) {
    const style = sanitizeDesign(design);
    const corners = style.style === "dots" ? "dot" : "square";
    const options = {
      width: size,
      height: size,
      data: data,
      margin: 8,
      qrOptions: { errorCorrectionLevel: "M" },
      dotsOptions: { type: style.style, color: style.color },
      backgroundOptions: { color: "#ffffff" },
      cornersSquareOptions: { type: corners, color: style.color },
      cornersDotOptions: { type: corners, color: style.color }
    };

    if (style.logo) {
      options.image = style.logo;
      options.imageOptions = { hideBackgroundDots: true, imageSize: 0.35, margin: 4 };
    }

    return new QRCodeStyling(options);
  }

  function whatsappLink(profile) {
    const number = sanitize(profile).phone.replace(/\D/g, "");
    return number ? `https://wa.me/${number}` : "";
  }

  return {
    FIELDS,
    STYLES,
    DEFAULT_DESIGN,
    emptyProfile,
    sanitize,
    sanitizeDesign,
    load,
    save,
    loadDesign,
    saveDesign,
    payload,
    makeQR,
    whatsappLink
  };
})();
