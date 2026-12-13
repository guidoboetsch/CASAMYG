# Gastos de casa

[Abrir el panel](https://guidoboetsch.github.io/CASAMYG/)

GitHub Pages sirve la interfaz. El flujo de main verifica el lector y publica la interfaz con una copia local de PDF.js. Firebase Realtime Database guarda el historial y los repartos cifrados con AES-GCM.

Ambas claves permiten editar. El nombre elegido se recuerda por navegador y acceso. Identifica al autor declarado de cada cambio. Ver como solo modifica la vista. El historial se guarda cifrado junto al cambio y la revisión evita que dos escrituras simultáneas se sobrescriban. La contraseña de edición se procesa en el navegador con PBKDF2 para abrir las credenciales cifradas. Las reglas de database.rules restringen la escritura de cambios y se administran por separado en Firebase. Los cambios se consultan al abrir un mes y al volver a la pestaña.

Mantené las claves y los resúmenes fuera del repositorio. Para sumar un resumen de tarjeta, elegí Importar PDF. El navegador lee el texto, propone gastos y permite revisar las filas. El cierre determina el mes. La confirmación guarda los movimientos seleccionados y una huella del archivo en los datos cifrados. No se sube el PDF.

El lector espera fechas y montos en el mismo renglón. No aplica OCR. Si el formato del banco difiere, compará con el original y agregá o corregí las filas antes de confirmar. Los meses agrupados del Excel no admiten superponer un detalle. Al migrar un mes a resúmenes, la marca `excel:AAAA-MM` en `archivedStatements` conserva el Excel como referencia fuera de los totales. Los cierres del mismo mes se suman una vez cada uno. Los gastos manuales se mantienen por su fecha. Las deudas pendientes se consultan desde los meses siguientes y cuentan únicamente en el mes de origen.

Para validar el lector, ejecutá npm ci --ignore-scripts --omit=optional y npm test con Node 24. Las pruebas usan datos ficticios.
