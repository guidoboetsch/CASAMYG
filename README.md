# Gastos de casa

[Abrir el panel privado](https://guidoboetsch.github.io/CASAMYG/)

GitHub Pages redirige al panel vigente. La sesión, los movimientos y los cambios de reparto siguen en el servicio privado. Editar este repositorio no actualiza automáticamente ese servicio.

La carpeta src contiene la interfaz y la lógica del servidor. Para compilar usá python build.py con la ruta de un JSON de meses externo al repositorio. El archivo generado en dist incluye los datos y debe mantenerse privado.

El servidor requiere un proxy de confianza que autentique y reemplace las cabeceras de identidad, las variables EDITOR_EMAIL y VIEWER_EMAIL en minúsculas y el almacenamiento EXPENSES. No se debe exponer directamente a internet.
