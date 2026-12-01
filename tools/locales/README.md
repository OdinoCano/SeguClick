# Traducciones

Estado: los 12 idiomas están completos (345 claves cada uno).

Los idiomas que no tienen una clave caen al inglés automáticamente, así que la
extensión nunca se rompe. Este kit sirve para completarlas por tandas.

```bash
node tools/locales/extract.js   # crea tools/locales/<locale>.json con el inglés de referencia
# traduce los valores de esos archivos (o pásalos a quien traduzca)
node tools/locales/apply.js     # los añade a _locales/<locale>/messages.json
```

Reglas:

- `apply.js` solo añade claves que faltan: no pisa traducciones existentes.
- Una clave con valor vacío se ignora.
- Después de aplicar, recarga la extensión en `chrome://extensions` y cambia el
  idioma de Chrome para verlo.
- Los archivos `<locale>.json` son de trabajo y están en `.gitignore`.
