# DayZ Types Studio

**Editor visual para la economía (Central Economy) de servidores de DayZ.** Le das tus PBO o tus classnames y te arma `types.xml`, `cfgspawnabletypes.xml`, `events.xml`, `cfgeventspawns.xml` y `globals.xml` completos y listos para tu servidor. Se puede conectar por **SFTP/FTP** a tu hosting para bajar tu misión, mostrarte qué cambia y subirla, y lee los logs del servidor para decirte en español qué está mal.

> 🇺🇸 *A Windows desktop editor for DayZ server economy files (types, spawnabletypes, events, eventspawns, globals). It reads classnames straight from mod PBOs, suggests values, places vehicle spawns with iZurvive, safely patches your mission over SFTP/FTP, and diagnoses server logs. Interface in Spanish.*

![Editor de types](docs/02-types.png)

## Descargar

Ve a **[Releases](../../releases/latest)** y baja:

- `DayZTypesStudio-Setup-x.y.z.exe`: el instalador (recomendado).
- `DayZTypesStudio-Portable-x.y.z.exe`: la versión portable, que no se instala.

Funciona en Windows 10 y 11 de 64 bits.

> ⚠️ El instalador no está firmado con un certificado de pago, así que Windows SmartScreen puede decir *"Windows protegió tu PC"*. Toca **Más información → Ejecutar de todas formas**. El código está aquí completo para que cualquiera lo revise, y el `.exe` lo compila GitHub Actions directamente desde este código.

## Qué hace

| | |
|---|---|
| **1. Importar** | Arrastra tus `.pbo` y la app lee `config.cpp` / `config.bin` (también comprimidos), resuelve la herencia entre PBO y detecta armas, ropa, comida, vehículos y sus piezas. También acepta classnames pegados o tus XML actuales. |
| **2. Types** | Editor con sugerencias por tipo de item (nominal, lifetime, categoría, zonas, tiers), mapa de tiers de Chernarus y edición en grupo. |
| **3. Spawnable** | Accesorios, cargo y daño con que aparece cada item. Se generan solos para armas y vehículos. |
| **4. Eventos** | Eventos de vehículos con posiciones: pegas coordenadas o las marcas en **iZurvive** dentro de la app. *Asistente de vehículo completo*: type, piezas, spawnable y evento en un paso. |
| **5. Persistencia** | Lifetime de vehículos, tiendas, barriles y bases, y todos los valores de `globals.xml` explicados. |
| **6. Exportar** | Eliges tu misión (carpeta o servidor) y la app escribe los archivos en `db/`, agrega las líneas a `cfgeconomycore.xml` y las posiciones a `cfgeventspawns.xml`. Antes te enseña todo en verde y rojo. Detecta restos de exportaciones viejas y duplicados. Siempre guarda `.bak`. |
| **7. Servidor** | Conexión **SFTP** (cifrada) o FTP a tu hosting (Pingperfect, Nitrado, GTX…). **Diagnóstico**: revisa la misión (XML roto, categorías que no existen, types repetidos, eventos sin posiciones…) y lee el `.RPT` / `script.log` para explicarte los errores en español. Arreglos con un clic. |

Cada **trabajo** (un mod, un evento, un paquete) se guarda aparte, para que no queden rastros de un trabajo en otro.

<details>
<summary>📸 Más capturas</summary>

![Importar](docs/01-importar.png)
![Asistente de vehículo](docs/03-asistente-vehiculo.png)
![Eventos y posiciones](docs/04-eventos.png)
![Exportar](docs/05-exportar.png)
![Servidor y diagnóstico](docs/06-servidor-diagnostico.png)

</details>

## Cómo se usa (lo básico)

1. **Trabajo nuevo** (＋ arriba) con el nombre del mod.
2. **1. Importar**: arrastra los PBO del mod y toca **✨ Sugerir valores a los nuevos**.
3. Si es un vehículo: **🚗 Asistente: vehículo completo** y después marca dónde aparece en **4. Eventos**.
4. **6. Exportar → 🚀 Exportar**, revisa los cambios y toca **Guardar**.
5. Sube los archivos que te indica (o deja que la app los suba por SFTP) y reinicia el servidor.

## Seguridad

- **Nada se guarda sin que lo apruebes.** Siempre ves los cambios antes, y cada archivo que se reemplaza queda como `.bak`.
- **Tu contraseña** se guarda cifrada con la protección de Windows (DPAPI) y solo se usa para conectarse a tu servidor.
- Con **SFTP** todo va cifrado, y la app recuerda la *huella* de tu servidor: si cambia, no se conecta y te avisa.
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

- Hecho por **bigiotec01**, admin de **LATAM LATINOS Z**, con ayuda de Claude.
- Mapa: [iZurvive](https://www.izurvive.com) (se abre dentro de la app; no está afiliado a este proyecto).
- DayZ es una marca de Bohemia Interactive. Este proyecto no está afiliado ni respaldado por Bohemia Interactive.

## Licencia

[MIT](LICENSE)
