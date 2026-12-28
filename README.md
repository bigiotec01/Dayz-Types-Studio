# DayZ Types Studio

**Editor visual para la economía (Central Economy) de servidores de DayZ.** Le das tus PBO o tus classnames y te arma `types.xml`, `cfgspawnabletypes.xml`, `events.xml`, `cfgeventspawns.xml` y `globals.xml` completos y listos para tu servidor. Se puede conectar por **SFTP/FTP** a tu hosting para bajar tu misión, mostrarte qué cambia y subirla, y lee los logs del servidor para decirte en español qué está mal.

> 🇺🇸 *A Windows desktop editor for DayZ server economy files (types, spawnabletypes, events, eventspawns, globals). It reads classnames straight from mod PBOs, suggests values, places vehicle spawns with iZurvive, safely patches your mission over SFTP/FTP, and diagnoses server logs. Interface in Spanish.*

![Inicio](docs/00-inicio.png)

## Descargar

Ve a **[Releases](../../releases/latest)** y baja:

- `DayZTypesStudio-Setup-x.y.z.exe`: el instalador (recomendado).
- `DayZTypesStudio-Portable-x.y.z.exe`: la versión portable, que no se instala.

Funciona en Windows 10 y 11 de 64 bits.

> ⚠️ El instalador no está firmado con un certificado de pago, así que Windows SmartScreen puede decir *"Windows protegió tu PC"*. Toca **Más información → Ejecutar de todas formas**. El código está aquí completo para que cualquiera lo revise, y el `.exe` lo compila GitHub Actions directamente desde este código.

## Qué hace

Al abrirla te pregunta **¿Qué quieres hacer?**:
- 📦 **Agregar un mod nuevo**
- 🚗 **Poner un vehículo en el mapa**: lo eliges de la lista de tu servidor, te pregunta si ya tienes su type (si ya existe, no lo repite) y luego marcas dónde sale.
- 🔫 **Agregar un arma nueva**: das el PBO y eliges dónde sale, qué tan rara es, con qué cargador y qué accesorios (mira, supresor…).
- 🎚️ **Eventos de mi servidor**: prende o apaga eventos y cambia cuántos carros, helis o trenes quieres en el mapa.
- 🌐 **Español / English**: toda la app en los dos idiomas.
- 🧰 **Mis mods**: meter carpetas en un PBO, armar PBO, firmar (.bisign) y crear claves.
- 🔄 **Actualización automática**, 📣 **anuncio para Discord**, 🗺️ **dónde sale un item**, 📈 **historial del conteo** y 💾 **respaldo diario**.
- 🏠 **Inicio con el estado de tu servidor**, buscador de tareas e historial de lo que subiste con botón **Deshacer**.
- ⚖️ **Ajustar el loot en grupo** por categoría, zona y tier; 🎒 **equipo inicial**; 📢 **mensajes del servidor**; ☣️ **zonas contaminadas** en el mapa.
- ✅ **Revisión antes de reiniciar**: misión, .json, log, items sin type y última foto en un clic.
- 🕰️ **Fotos de mi misión**: guarda una copia de tu misión y vuelve a ella cuando quieras. Cada subida se puede deshacer. La persistencia nunca se toca.
- 🎄 **Temporada (Navidad / normal)**: prende o apaga de un golpe los items y eventos de temporada.

En **7. Servidor → 🧰 Más herramientas**:
- 🧩 Encontrar los items de tus mods que no tienen type y crearlos con un clic · 🔍 Buscar un item en toda la misión · 🤖 Revisar los loadouts de los bots de Expansion · 🧾 Leer el log de admin (.ADM) · ⚖️ Comparar tu economía con vanilla · ⏱️ Vigilar el servidor (avisa de errores nuevos, crashes y reinicios).
- 🩺 **Revisar mi servidor**

La app **te avisa si un item no va a salir** (por ejemplo zona contaminada con tier, o una zona sin edificios en tu mapa) y cuando un evento le pide a una caja más loot del que le cabe, y lo arregla con un clic.

Las pestañas de abajo están para quien quiere más control. Types, Spawnable y Persistencia aparecen al marcar **Modo avanzado**.

| | |
|---|---|
| **1. Importar** | Arrastra tus `.pbo` y la app lee `config.cpp` / `config.bin` (también comprimidos), resuelve la herencia entre PBO y detecta armas, ropa, comida, vehículos y sus piezas. También acepta classnames pegados o tus XML actuales. |
| **2. Types** | Editor con sugerencias por tipo de item (nominal, lifetime, categoría, zonas, tiers), mapa de tiers de Chernarus y edición en grupo. |
| **3. Spawnable** | Accesorios, cargo y daño con que aparece cada item. Se generan solos para armas y vehículos. |
| **4. Eventos** | Eventos de vehículos con posiciones: pegas coordenadas o las marcas en **iZurvive** dentro de la app. *Asistente de vehículo completo*: type, piezas, spawnable y evento en un paso. |
| **5. Persistencia** | Lifetime de vehículos, tiendas, barriles y bases, y todos los valores de `globals.xml` explicados. |
| **6. Exportar** | Eliges tu misión (carpeta o servidor) y la app escribe los archivos en `db/`, agrega las líneas a `cfgeconomycore.xml` y las posiciones a `cfgeventspawns.xml`. Antes te enseña todo en verde y rojo. Detecta restos de exportaciones viejas y duplicados. Siempre guarda `.bak`. |
| **7. Servidor** | Conexión **SFTP** (cifrada) o FTP a tu hosting (Pingperfect, Nitrado, GTX…). **Diagnóstico**: revisa la misión (XML roto, categorías que no existen, types repetidos, eventos sin posiciones…) y lee el `.RPT`, `script.log` y el log de LBmaster para explicarte los errores en español: items que no logran salir ("search overtime", 0 lugares según XMLEditor), armas rotas que pueden tumbar el servidor, errores de mods. Arreglos con un clic. |

Cada **trabajo** (un mod, un evento, un paquete) se guarda aparte, para que no queden rastros de un trabajo en otro.

<details>
<summary>📸 Más capturas</summary>

![Log de admin](docs/12-log-admin.png)
![Comparar con vanilla](docs/13-comparar-vanilla.png)
![Fotos de mi misión](docs/10-fotos.png)
![Temporada](docs/11-temporada.png)
![Agregar un arma](docs/08-agregar-arma.png)
![Eventos de mi servidor](docs/09-eventos-servidor.png)
![Poner un vehículo](docs/07-poner-vehiculo.png)
![Editor de types](docs/02-types.png)
![Importar](docs/01-importar.png)
![Asistente de vehículo](docs/03-asistente-vehiculo.png)
![Eventos y posiciones](docs/04-eventos.png)
![Exportar](docs/05-exportar.png)
![Servidor y diagnóstico](docs/06-servidor-diagnostico.png)

</details>

## Cómo se usa (lo básico)

1. **Trabajo nuevo** (＋ arriba): un trabajo es como la carpeta de un proyecto.
2. En **Inicio**, elige lo que quieres hacer y sigue los pasos.
3. **🚀 Exportar**: la frase de arriba te dice qué se agrega y qué se quita. Revisa y toca **Guardar**.
4. Deja que la app lo suba por SFTP (o súbelo tú) y reinicia el servidor.

## Seguridad

- **Nada se guarda sin que lo apruebes.** Siempre ves los cambios antes, y cada archivo que se reemplaza queda como `.bak`.
- **Tu contraseña** se guarda cifrada con la protección de Windows (DPAPI) y solo se usa para conectarse a tu servidor.
- Con **SFTP** todo va cifrado, y la app recuerda la *huella* de tu servidor: si cambia, no se conecta y te avisa.
- Cada subida guarda una foto de cómo estaban los archivos antes, para poder deshacerla. Las fotos nunca incluyen ni tocan la persistencia (`storage_*`).
- Antes de subir, la app revisa que nadie haya cambiado esos archivos en el servidor desde que se bajaron, así no se pisan cambios de otro admin.
- Revisa que cada archivo llegue completo, al bajarlo y al subirlo.
- La app no tiene telemetría ni manda datos a ningún lado. Solo se conecta a tu servidor y a iZurvive (el mapa).

Si encuentras un problema de seguridad, abre un *issue* o escribe al autor.

## Compilar desde el código

Requiere [Node.js](https://nodejs.org) 20 o más nuevo.

```bash
npm install
npm start        # abre la app
npm test         # pruebas
npm run dist     # instalador y portable para Windows (en dist/)
```

Cada vez que se publica una etiqueta `v*` (por ejemplo `v2.0.0`), GitHub Actions compila el instalador y lo sube a Releases.

## Créditos

- Hecho por **bigiotec01**, admin de **LATAM LATINOS Z**
- Mapa: [iZurvive](https://www.izurvive.com) (se abre dentro de la app; no está afiliado a este proyecto).
- DayZ es una marca de Bohemia Interactive. Este proyecto no está afiliado ni respaldado por Bohemia Interactive.

## Licencia

[MIT](LICENSE)
