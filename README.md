# Gastos de casa

[Abrir el panel](https://guidoboetsch.github.io/CASAMYG/)

GitHub Pages sirve la interfaz. El flujo de main publica index.html, style.css, app.js y vault.mjs. Firebase Realtime Database guarda el historial y los repartos cifrados con AES-GCM.

Cada clave personal da acceso directo a su perfil. La contraseña de edición se procesa en el navegador con PBKDF2 para abrir las credenciales cifradas. Las reglas de database.rules restringen la escritura de cambios y se administran por separado en Firebase. Los cambios se consultan al abrir un mes y al volver a la pestaña.

Mantené las claves y los resúmenes fuera del repositorio. Para sumar meses, actualizá el historial cifrado desde un entorno privado y preservá los identificadores de los movimientos y el registro de cambios.
