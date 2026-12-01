/*
 * SeguClick - Construcción de payloads de los tipos de QR soportados.
 * Sin dependencias de DOM ni de chrome.*, para poder probarlo de forma aislada.
 */
const QRPayload = (() => {
  const FIELDS = Object.freeze({
    text: [
      { name: "text", label: "qr_f_text", placeholder: "qr_p_text", kind: "textarea" }
    ],
    url: [
      { name: "url", label: "qr_f_url", placeholder: "qr_p_url" }
    ],
    wifi: [
      { name: "ssid", label: "qr_f_ssid", placeholder: "qr_p_ssid" },
      { name: "password", label: "qr_f_password", placeholder: "qr_p_password", kind: "password" },
      {
        name: "encryption",
        label: "qr_f_encryption",
        kind: "select",
        options: [
          ["WPA", "qr_enc_wpa"],
          ["WEP", "qr_enc_wep"],
          ["nopass", "qr_enc_nopass"]
        ]
      },
      { name: "hidden", label: "qr_f_hidden", kind: "checkbox" }
    ],
    vcard: [
      { name: "firstName", label: "qr_f_firstname", placeholder: "qr_p_firstname" },
      { name: "lastName", label: "qr_f_lastname", placeholder: "qr_p_lastname" },
      { name: "org", label: "qr_f_org", placeholder: "qr_p_org" },
      { name: "jobTitle", label: "qr_f_jobtitle", placeholder: "qr_p_jobtitle" },
      { name: "phone", label: "qr_f_phone", placeholder: "qr_p_phone" },
      { name: "email", label: "qr_f_email", placeholder: "qr_p_email" },
      { name: "website", label: "qr_f_website", placeholder: "qr_p_website" },
      { name: "address", label: "qr_f_address", placeholder: "qr_p_address" }
    ],
    email: [
      { name: "email", label: "qr_f_email", placeholder: "qr_p_email" },
      { name: "subject", label: "qr_f_subject", placeholder: "qr_p_subject" },
      { name: "body", label: "qr_f_body", placeholder: "qr_p_body", kind: "textarea" }
    ],
    sms: [
      { name: "number", label: "qr_f_number", placeholder: "qr_p_number" },
      { name: "body", label: "qr_f_body", placeholder: "qr_p_body", kind: "textarea" }
    ],
    phone: [
      { name: "number", label: "qr_f_number", placeholder: "qr_p_number" }
    ],
    geo: [
      { name: "lat", label: "qr_f_lat", placeholder: "qr_p_lat" },
      { name: "lng", label: "qr_f_lng", placeholder: "qr_p_lng" }
    ],
    event: [
      { name: "summary", label: "qr_f_summary", placeholder: "qr_p_summary" },
      { name: "location", label: "qr_f_location", placeholder: "qr_p_location" },
      { name: "start", label: "qr_f_start", placeholder: "qr_p_start", kind: "datetime-local" },
      { name: "end", label: "qr_f_end", placeholder: "qr_p_end", kind: "datetime-local" }
    ]
  });

  const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  function isFilled(value) {
    return value !== undefined && value !== null && String(value).trim() !== "";
  }

  function text(value) {
    return value === undefined || value === null ? "" : String(value).trim();
  }

  /* WIFI: dentro de un valor, los caracteres \ ; , : " se escapan con barra invertida. */
  function escapeWifi(value) {
    return text(value).replace(/([\\;,:"])/g, "\\$1");
  }

  /* vCard 3.0: se escapan \ ; , y los saltos de línea van como \n literal. */
  function escapeVcard(value) {
    return text(value).replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
  }

  function phoneDigits(value) {
    return text(value).replace(/[^\d+]/g, "");
  }

  /* datetime-local ("2026-12-01T10:00") -> "20261201T100000" */
  function icalDate(value) {
    const compact = text(value).replace(/\D/g, "");
    if (compact.length < 8) return "";
    const date = compact.slice(0, 8);
    const time = `${compact.slice(8, 14)}000000`.slice(0, 6);
    return `${date}T${time}`;
  }

  function isGeo(lat, lng) {
    const nLat = Number.parseFloat(lat);
    const nLng = Number.parseFloat(lng);
    if (Number.isNaN(nLat) || Number.isNaN(nLng)) return false;
    return nLat >= -90 && nLat <= 90 && nLng >= -180 && nLng <= 180;
  }

  /* Si el usuario escribe "ejemplo.com", el QR debe abrir https, no una ruta relativa. */
  function absoluteUrl(value) {
    const raw = text(value);
    if (!raw) return "";
    return /^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  }

  const builders = {
    text(fields) {
      return text(fields.text);
    },

    url(fields) {
      return absoluteUrl(fields.url);
    },

    wifi(fields) {
      if (!isFilled(fields.ssid)) return "";
      const encryption = text(fields.encryption) || "WPA";
      const hidden = fields.hidden === true || fields.hidden === "true" ? "H:true;" : "";
      return `WIFI:T:${encryption};S:${escapeWifi(fields.ssid)};P:${escapeWifi(fields.password)};${hidden};`;
    },

    vcard(fields) {
      const firstName = escapeVcard(fields.firstName);
      const lastName = escapeVcard(fields.lastName);
      const fullName = text([text(fields.firstName), text(fields.lastName)].filter(isFilled).join(" "));
      if (!fullName) return "";

      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${lastName};${firstName};;;`,
        `FN:${escapeVcard(fullName)}`
      ];
      if (isFilled(fields.org)) lines.push(`ORG:${escapeVcard(fields.org)}`);
      if (isFilled(fields.jobTitle)) lines.push(`TITLE:${escapeVcard(fields.jobTitle)}`);
      if (isFilled(fields.phone)) lines.push(`TEL;TYPE=CELL:${phoneDigits(fields.phone)}`);
      if (isFilled(fields.email)) lines.push(`EMAIL:${text(fields.email)}`);
      if (isFilled(fields.website)) lines.push(`URL:${absoluteUrl(fields.website)}`);
      if (isFilled(fields.address)) lines.push(`ADR:;;${escapeVcard(fields.address)};;;;`);
      lines.push("END:VCARD");
      return lines.join("\r\n");
    },

    email(fields) {
      const address = text(fields.email);
      if (!address) return "";
      const query = [];
      if (isFilled(fields.subject)) query.push(`subject=${encodeURIComponent(text(fields.subject))}`);
      if (isFilled(fields.body)) query.push(`body=${encodeURIComponent(text(fields.body))}`);
      const queryString = query.length ? `?${query.join("&")}` : "";
      return `mailto:${address}${queryString}`;
    },

    sms(fields) {
      const number = phoneDigits(fields.number);
      if (!number) return "";
      return `SMSTO:${number}:${text(fields.body)}`;
    },

    phone(fields) {
      const number = phoneDigits(fields.number);
      return number ? `tel:${number}` : "";
    },

    geo(fields) {
      if (!isGeo(fields.lat, fields.lng)) return "";
      return `geo:${Number.parseFloat(fields.lat)},${Number.parseFloat(fields.lng)}`;
    },

    event(fields) {
      const summary = text(fields.summary);
      const start = icalDate(fields.start);
      if (!summary || !start) return "";

      const lines = ["BEGIN:VEVENT", `SUMMARY:${escapeVcard(summary)}`];
      if (isFilled(fields.location)) lines.push(`LOCATION:${escapeVcard(fields.location)}`);
      lines.push(`DTSTART:${start}`);
      const end = icalDate(fields.end);
      if (end) lines.push(`DTEND:${end}`);
      lines.push("END:VEVENT");
      return lines.join("\r\n");
    }
  };

  function build(type, fields) {
    const builder = builders[type];
    if (!builder) return "";
    try {
      return builder(fields || {});
    } catch (error) {
      return "";
    }
  }

  /* Campos obligatorios sin rellenar; el primero se usa para marcar el input en rojo. */
  function geoMissing(data) {
    const lat = Number.parseFloat(data.lat);
    const lng = Number.parseFloat(data.lng);
    if (isGeo(lat, lng)) return [];

    const empty = [];
    if (Number.isNaN(lat)) empty.push("lat");
    if (Number.isNaN(lng)) empty.push("lng");
    return empty.length ? empty : ["lat"];
  }

  const CHECKS = {
    text: (data) => (isFilled(data.text) ? [] : ["text"]),
    url: (data) => (isFilled(data.url) ? [] : ["url"]),
    wifi: (data) => (isFilled(data.ssid) ? [] : ["ssid"]),
    vcard: (data) => (isFilled(data.firstName) || isFilled(data.lastName) ? [] : ["firstName"]),
    email: (data) => (EMAIL_PATTERN.test(text(data.email)) ? [] : ["email"]),
    sms: (data) => (phoneDigits(data.number) ? [] : ["number"]),
    phone: (data) => (phoneDigits(data.number) ? [] : ["number"]),
    geo: geoMissing,
    event: (data) => (isFilled(data.summary) && icalDate(data.start) ? [] : ["summary"])
  };

  function missing(type, fields) {
    const check = CHECKS[type] || CHECKS.text;
    return check(fields || {});
  }

  function types() {
    return Object.keys(FIELDS);
  }

  function fields(type) {
    return FIELDS[type] || [];
  }

  return { build, missing, types, fields };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = QRPayload;
}
