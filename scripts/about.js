/* SeguClick - Acerca de: versión, actualizaciones, enlaces y términos. */
$(document).ready(function () {
  const GITHUB_API_URL = "https://api.github.com/repos/OdinoCano/SeguClick/releases/latest";
  const TLS_PREFIX = "tls-v";

  function message(key, fallback) {
    if (typeof chrome === "undefined" || !chrome.i18n) return fallback;
    return chrome.i18n.getMessage(key) || fallback;
  }

  function setStatus(text, kind) {
    const $status = $("#about_status");
    $status.removeClass("alert-warning alert-success alert-danger");

    if (!text) {
      $status.addClass("d-none").text("");
      return;
    }

    const styles = { ok: "alert-success", error: "alert-danger", warn: "alert-warning" };
    $status.addClass(styles[kind] || "alert-warning").removeClass("d-none").text(text);
  }

  function currentVersion() {
    const manifest = (typeof chrome !== "undefined" && chrome.runtime) ? chrome.runtime.getManifest() : {};
    return manifest.version || "2.0.1";
  }

  function describeRelease(release, version) {
    if (!release.tag_name || !release.tag_name.startsWith(TLS_PREFIX)) {
      return { text: message("about_no_tls", "No TLS release published"), kind: "warn", url: "" };
    }
    const latest = release.tag_name.replace(TLS_PREFIX, "");
    if (latest === version) {
      return { text: message("about_uptodate", "You are up to date"), kind: "ok", url: "" };
    }
    return {
      text: `${message("about_update_available", "New version available")}: ${latest}`,
      kind: "warn",
      url: release.html_url || ""
    };
  }

  function showRelease(result) {
    setStatus(result.text, result.kind);
    if (!result.url) return;

    $("<a>", {
      href: result.url,
      target: "_blank",
      rel: "noopener",
      class: "ms-2",
      text: message("about_open_release", "Open")
    }).appendTo("#about_status");
  }

  function checkUpdates() {
    setStatus(message("about_checking", "Checking..."), "warn");

    fetch(GITHUB_API_URL, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (response) {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then(function (release) {
        showRelease(describeRelease(release, currentVersion()));
      })
      .catch(function () {
        setStatus(message("about_check_error", "Could not check for updates"), "error");
      });
  }

  $("#about_title").text(message("about_title", "Acerca de SeguClick"));
  $("#about_comments").text(message("home_footer_comments", "Comentarios"));
  $("#about_donate").text(message("home_footer_donate", "Donar"));
  $("#about_check").text(message("about_check", "Buscar actualizaciones"));
  $("#about_tnc_title").text(message("title_tnc", "Términos y condiciones"));
  $("#about_tnc_description").text(message("description_tnc", ""));
  $("#about_version").text(`${message("home_version", "Versión")} ${currentVersion()}`);

  /* Texto e HTML vienen del propio paquete de la extensión (messages.json). */
  $("#about_terms").html(message("terms_content", ""));

  $("#about_check").on("click", checkUpdates);
});
