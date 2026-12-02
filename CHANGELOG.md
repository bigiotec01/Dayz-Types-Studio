# Cambios

## 2.0.0 — primera versión pública

**Nuevo**
- Pestaña **7. Servidor**: conexión **SFTP** (cifrada, con huella del servidor) o FTP a tu hosting. Baja la misión, enseña los cambios y la sube.
- **Diagnóstico de la misión**: XML roto, archivos que faltan, categorías y zonas que no existen, types repetidos, eventos sin posiciones, restos que no se cargan. Arreglos con un clic.
- **Lector de logs** (`.RPT`, `script.log` y `crash.log`): explica en español los errores de la economía y de los mods (dice qué mod falló), y enseña lo que el log dice de tu trabajo. Lee los logs aunque el servidor siga escribiendo en ellos, y si no puede leerlos lo dice en vez de dar un falso "todo bien".
- Exportar no reescribe los archivos que no cambiaron.

**Seguridad**
- La ventana nunca sale de la app. Los enlaces solo se abren si son web (http/https).
- La app solo escribe en la carpeta que elegiste o en la copia que bajó del servidor.
- Antes de subir revisa que nadie haya cambiado el servidor. No sube nada si los archivos no llegaron completos.
- Permisos del navegador bloqueados; solo se permite el portapapeles para iZurvive.
- Electron 45.

**Arreglos**
- Los PBO dañados ya no pueden congelar la app, y los PBO grandes cargan más rápido (solo se descomprime el config).
- Se adivina mejor el tipo por el nombre (`hoodie` ya no sale como pieza de vehículo, `_mag_` sale como cargador, camiones con `_truck`, etc.).
- Las clases vacías que solo sirven de base ya no salen como items nuevos.
- Un valor inválido nunca se escribe como `NaN` en el XML.

## 1.x
Versiones privadas usadas en LATAM LATINOS Z: importar PBO, types, spawnable, eventos con iZurvive, persistencia, globals, asistente de vehículo, trabajos separados y exportar a la misión.
