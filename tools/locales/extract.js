#!/usr/bin/env node
/*
 * Genera un archivo <locale>.json con las claves que le faltan a cada idioma,
 * usando el inglés como referencia. Sirve para traducir por tandas.
 *
 * Uso: node tools/locales/extract.js
 */
const fs = require("node:fs");
const path = require("node:path");

const localesDir = path.resolve(__dirname, "..", "..", "_locales");
const basePath = path.join(localesDir, "en", "messages.json");
const base = JSON.parse(fs.readFileSync(basePath, "utf8"));
const baseKeys = Object.keys(base);

function readLocale(locale) {
  const file = path.join(localesDir, locale, "messages.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const locales = fs
  .readdirSync(localesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== "en")
  .map((entry) => entry.name)
  .sort();

let pending = 0;

locales.forEach((locale) => {
  const messages = readLocale(locale);
  const missing = baseKeys.filter((key) => !(key in messages));

  if (!missing.length) {
    console.log(`${locale}: completo (${baseKeys.length} claves)`);
    return;
  }

  const todo = {};
  missing.forEach((key) => {
    todo[key] = base[key].message;
  });

  fs.writeFileSync(path.join(__dirname, `${locale}.json`), `${JSON.stringify(todo, null, 2)}\n`, "utf8");
  pending += missing.length;
  console.log(`${locale}: ${missing.length} pendientes -> tools/locales/${locale}.json`);
});

console.log(`\nTotal pendiente: ${pending} cadenas en ${locales.length} idiomas.`);
