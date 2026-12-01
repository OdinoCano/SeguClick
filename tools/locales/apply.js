#!/usr/bin/env node
/*
 * Aplica las traducciones de tools/locales/<locale>.json a _locales/<locale>/messages.json.
 * Solo añade claves que falten: nunca sobrescribe una traducción existente.
 *
 * Uso: node tools/locales/apply.js
 */
const fs = require("node:fs");
const path = require("node:path");

const localesDir = path.resolve(__dirname, "..", "..", "_locales");
const base = JSON.parse(fs.readFileSync(path.join(localesDir, "en", "messages.json"), "utf8"));

function escapeMessage(text) {
  return text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

function appendKeys(locale, translations) {
  const file = path.join(localesDir, locale, "messages.json");
  const messages = JSON.parse(fs.readFileSync(file, "utf8"));
  const incoming = Object.keys(translations).filter(
    (key) => key in base && !(key in messages) && String(translations[key]).trim() !== ""
  );

  if (!incoming.length) {
    console.log(`${locale}: nada que aplicar`);
    return;
  }

  const raw = fs.readFileSync(file, "utf8").trim();
  const body = raw.slice(0, -1).trim();
  const lines = incoming.map((key) => `  "${key}": {"message": "${escapeMessage(String(translations[key]))}"}`);
  fs.writeFileSync(file, `${body},\n${lines.join(",\n")}\n}`, "utf8");

  JSON.parse(fs.readFileSync(file, "utf8"));
  console.log(`${locale}: ${incoming.length} claves aplicadas`);
}

const files = fs
  .readdirSync(__dirname)
  .filter((name) => name.endsWith(".json"))
  .sort();

if (!files.length) {
  console.log("No hay archivos <locale>.json. Ejecuta antes: node tools/locales/extract.js");
}

files.forEach((name) => {
  const locale = path.basename(name, ".json");
  const localeDir = path.join(localesDir, locale);
  const translations = JSON.parse(fs.readFileSync(path.join(__dirname, name), "utf8"));

  if (!fs.existsSync(localeDir)) {
    console.warn(`${locale}: no existe _locales/${locale}, se omite`);
    return;
  }
  appendKeys(locale, translations);
});
