# Cambios

## 2.11.0

- **☀️ / 🌙 Modo claro y modo oscuro**: arriba, al lado de "Modo avanzado", hay un botón para cambiar los colores de toda la app. Se queda guardado para la próxima vez. Los mapas siguen oscuros para que se vean bien los puntos.
- **☀️ / 🌙 Light and dark mode**: a button at the top switches the colors of the whole app and remembers your choice.

## 2.10.1

- Se quitó **🔢 Cuántos hay** y el mod **`@LZ_Conteo`** de la app. Ese mod recorría todos los objetos del servidor de una sola vez cada 2 minutos, y con mucho loot y bases eso puede dar tirones (lag). Si lo tienes puesto en tu servidor, quítalo de `-serverMod=` (o saca la carpeta `Conteo` de tu PBO).
- Removed **🔢 How many** and the bundled **`@LZ_Conteo`** server mod: its 2-minute full scan of every object could cause server stutter.

## 2.10.0

- **📣 Publicar en Discord** (Inicio → Herramientas): pegas el link del webhook del canal que quieras (se guarda cifrado en tu PC, puedes tener varios canales) y mandas el anuncio desde la app, como **💬 texto normal** o como **🃏 tarjeta** (título, color, campos, imagen grande o pequeña, texto de abajo, fecha). Con vista previa igual a Discord, `@everyone` / `@here` / nadie, nombre y foto de quien publica, e imagen desde un link o desde tu PC.
- **Plantillas**: 🚀 Actualización (con tu formato: 🆕 Novedades, 🔧 Cambios, 🛠️ Correcciones y ⚠️ Aviso), 🔄 Reinicio, 🛠️ Mantenimiento, 🎉 Evento, 🧹 Wipe, y puedes guardar las tuyas.
- **Al terminar de subir** algo al servidor, la app te pregunta "¿Quieres hacer tu anuncio?" y lo arma con lo que acabas de cambiar, listo para mandar. Si no lo quieres, marca "No me preguntes más".
- **📣 Post to Discord**: save webhooks for your channels and send announcements as plain text or as a card, with a Discord-style preview, templates, images and mentions. After each upload the app offers to make the announcement.

## 2.9.1

- Arreglo: la actualización automática daba error al abrir el instalador ("spawn … EACCES"). Ahora lo abre pidiendo el permiso de Windows como debe ser.
- Arreglo: si el instalador de la versión nueva todavía se está armando en GitHub, ya no dice "estás al día": te dice que pruebes en unos minutos.
- Fix: auto-update no longer fails when opening the installer, and it tells you when the new installer is still being built.

## 2.9.0

- **🔧 Piezas de los vehículos** (Inicio → Cambiar): escoges un carro o todos, y con barritas dices qué tan seguido salen con 🔋 batería, ⚡ bujía, 💧 radiador, 🛞 llantas, 💡 focos, 🚪 puertas, capó y maletero, y con cuánto daño. Solo cambia lo que toques, con respaldo y Deshacer.
- **🔧 Vehicle parts** (Home → Change): pick one car or all of them and use sliders to set how often they spawn with each part and how much damage.

## 2.8.0

- **🏠 Inicio limpio**: arriba "¿Qué quieres hacer hoy?" con el buscador grande y el estado del servidor en botoncitos; las tareas van en 4 pestañas (➕ Agregar · 🎛️ Cambiar · 🔎 Revisar · 🧰 Herramientas) y se ve solo un grupo a la vez. "Lo último que hiciste" va plegado. Pestañas de arriba sin números, y Trabajo/Mapa/Proyecto solo se ven fuera del Inicio.
- **🌐 Español / English**: arriba a la derecha eliges el idioma y toda la app cambia (pantallas, ventanas, mensajes, diagnósticos y los cuadros de Windows). La primera vez usa el idioma de tu Windows.
- **English / Español**: pick the language at the top right and the whole app switches (screens, windows, messages, diagnostics and Windows dialogs). The first time it uses your Windows language.

## 2.7.0

- **🏠 Inicio más ordenado**, en 4 partes: ➕ Agregar cosas · 🎛️ Cambiar mi servidor · 🔎 Ver y revisar · 🛡️ Respaldos, mods y anuncios. Tarjetas más compactas.
- **🔄 Se actualiza sola**: al abrir te avisa si hay versión nueva en GitHub y con un clic la baja, la instala y se vuelve a abrir. También en "Buscar actualización".
- **🧰 Mis mods: PBO y firma**: meter una carpeta dentro de un PBO (ej. `Conteo` en LZ_Pack, si ya existe la reemplaza), armar un PBO de una carpeta, firmar con tu `.biprivatekey`, revisar firmas y crear claves nuevas. Antes de cambiar un PBO guarda copia en `Documentos\DayZ Types Studio\respaldos_pbo`. Probado contra tus firmas reales de Zephyr hechas con DS Utils. (Los PBO sin scripts `.c` hay que firmarlos con DS Utils.)
- **📣 Anuncio para Discord**: arma el anuncio con el formato de Latinos Z (🔵 novedades, 🟡 cambios, 🟢 correcciones, 🔴 aviso) con lo que subiste desde el último anuncio. Lo revisas, lo copias y lo pegas.
- **🗺️ ¿Dónde sale este item?**: te pinta en el mapa los edificios donde puede salir (zona + categoría + tier) y cerca de qué pueblos. Te avisa si no tiene dónde salir.
- **📈 Historial del conteo**: guarda un conteo por día y en "Cuántos hay en el mapa" sale la gráfica de los últimos 30 días.
- **💾 Respaldo diario automático**: con la app abierta saca una foto de la misión del servidor una vez al día (se guardan las últimas automáticas).
- El instalador ahora abre la app como usuario normal (no como administrador).

## 2.6.4

- **🔢 Cuántos hay en el mapa** ahora separa: 🌍 **en el mundo** (lo que está suelto ahora mismo: loot en el suelo y vehículos), **jugadores** (lo que llevan encima) y **guardado** (carpas, barriles, carros, puesto en puertas). El número grande es lo que está en el mundo.
- Conteo v2 (LZ_Conteo): hay que actualizar el LZ_Pack del servidor para verlo separado.

## 2.6.3

- **🔢 Cuántos hay en el mapa**: escribe un item (ej. `AKM`, o `AK` para ver todos los que lo contienen) y te dice cuántos existen ahora mismo en tu servidor, con su nominal al lado.
- Usa el mod **`@LZ_Conteo`** (solo de servidor, viene dentro de la app): la app lo sube a tu servidor con un botón; tú lo agregas a `-serverMod=` y reinicias. Cuenta lo que hay en el suelo, en bases, en vehículos y con los jugadores, y deja la lista cada 2 minutos en `profiles/LZ_Conteo/conteo.txt`. Código fuente en `extras/LZ_Conteo_src`.

## 2.6.2

- **📍 Ubicaciones en Eventos de mi servidor**: en cada evento (por ejemplo las avionetas) toca **📍 N posiciones** para ver sus lugares en el mapa, agregar uno nuevo tocando el mapa o pegando las coordenadas de iZurvive (con giro opcional, útil en pistas) y quitar los que no quieras. Solo cambia esas líneas de `cfgeventspawns.xml`; tus comentarios y lo demás se quedan igual.
- **Vehículos explicados fácil**: "Máximo en el mapa" (total, cuenta también los que los jugadores se llevaron), "lugares de spawn" (cuántos esperan a la vez), **máximo por modelo** (ej. del 182 no más de 3) y una frase que te dice qué va a pasar. Avisa si los máximos por modelo no llegan al total.
- Avisa cuando dos lugares están más cerca que la **separación (saferadius)** del evento (solo saldría uno) y la puedes cambiar en "más".
- El diagnóstico del log ya no dice que tener más vehículos que lugares es un error: es normal si quieres que se repongan cuando se los llevan.

## 2.6.1

- **🎒 Equipo inicial ahora lee tu ropa de inicio real**: si usas el **loadout de Expansion** (`profiles/ExpansionMod/Loadouts`, activado en SpawnSettings), te enseña lo que tiene cada parte del cuerpo y lo que va dentro de la ropa, y lo puedes cambiar, quitar o agregar. Sube con copia `.bak` al lado y se puede deshacer desde el Inicio.
- Si tu ropa de inicio está en el **init.c** (StartingEquipSetup), también la lee y la puedes cambiar sin romper el código.
- **☣️ Zonas contaminadas**: los círculos ahora se tocan fácil, botón 🔍 para acercar a la zona elegida (se ven separadas las que están juntas), nombres en el mapa y opción para mover una zona tocando el mapa. Los puntos verdes son los lugares seguros y no se editan.
- Ya no dice "equipo de fábrica" cuando la ropa viene de Expansion o del init.c.

## 2.6.0

- **🏠 Inicio nuevo**: arriba ves cómo está tu servidor (misión, último log, última foto, vigilancia, items sin type) con un botón para cada cosa.
- **🔎 Buscador**: escribe lo que quieres hacer ("más comida", "apagar helicrash", "mensajes") o el nombre de un item ("LZ_G36") y te lleva directo.
- **🕘 Historial con Deshacer**: cada vez que subes algo queda anotado en el Inicio con un botón ↩️ Deshacer que pone esos archivos como estaban.
- **⚖️ Ajustar el loot en grupo**: una barra por categoría (comida, armas, ropa…) para subir o bajar todo en %, con filtro por zona y tier. Ves el total en el mapa antes y después.
- **🎒 Equipo inicial**: edita con qué aparecen los jugadores (ropa por parte del cuerpo y lo de los bolsillos). Si usas el de fábrica, te crea uno propio.
- **📢 Mensajes del servidor**: bienvenida al conectarse, mensajes cada X minutos y cuenta regresiva (`db/messages.xml`).
- **☣️ Zonas contaminadas**: mapa con tus zonas; cambia el lugar y el radio, copia o quita zonas (`cfgeffectarea.json`).
- **✅ Revisión antes de reiniciar**: en un clic revisa la misión, los .json, el último log, los items sin type de tus mods y tu última foto, y te dice si está listo.
- Los .json se validan antes de guardar.

## 2.5.1

- **🧩 Items sin type ahora también lee los mods directo de tu servidor** (☁️): ve tus carpetas `@…` junto a mpmissions, eliges cuáles revisar y lee por SFTP/FTP solo el encabezado y el config de cada PBO (unos KB por archivo, sin bajar modelos ni texturas). También sigue funcionando con una carpeta de tu PC.

## 2.5.0: items de mis mods sin type

- **🧩 Items de mis mods sin type** (pestaña 7. Servidor → Más herramientas):
  1. Eliges la carpeta de tus mods (por ejemplo `@LatinosZ`).
  2. La app lee todos sus PBO (solo la parte de configuración, así que es rápido aunque pesen mucho) y los compara con los types de tu misión.
  3. Te lista los items que **no tienen type** (que por eso nunca salen), agrupados por PBO, con el type que propone para cada uno: categoría, cantidad y zonas según lo que es.
  4. Marcas los que quieres y la app crea un trabajo nuevo con esos types y abre Exportar. Ahí se crea el archivo en `db/` y se registra en `cfgeconomycore.xml`. Antes de subir te enseña todo.
  - No lista lo que no es loot: edificios, animales, zombis, versiones "ruined" o "hologram", clases base.
  - El log del servidor no avisa cuando a un item le falta el type: esta es la forma de encontrarlos.

## 2.4.2

- "🔧 Qué hacer" ya no dice "error de un mod" cuando el error es del propio DayZ (por ejemplo el NULL pointer del casco Mich2001).

## 2.4.1: arreglos en el diagnóstico de logs

- **Leer el último log del servidor** ahora baja tu misión sola (solo para leer) si todavía no la revisaste. Antes, sin tocar primero "Revisar misión", no salía ningún arreglo.
- **Cada aviso dice "🔧 Qué hacer"** cuando no tiene botón de arreglo: si es un error de un mod, si es solo informativo, si ya está arreglado o qué tocar.
- Arriba se ve cuántos avisos tienen **arreglo de un clic**.
- **Vehículos que no salen** (nuevo): cuando el log dice "VehicleRespawner … Failed to spawn the requested amount", la app revisa ese evento en tu misión y te dice por qué:
  - no tiene posiciones;
  - pide más de las que tiene (y te deja bajar "cuántos" con un clic);
  - un modelo no tiene type;
  - o la posición está tapada, inclinada u ocupada.
- Bots de Expansion: ya no marca como "sin type" los nombres de grupo de Expansion (CHEMLIGHT, WEAPON, FOOD…).

## 2.4.0: más herramientas en Servidor

Nuevo en la pestaña **7. Servidor**, sección "🧰 Más herramientas":
- **🔍 Buscar un item en mi misión**: escribes el classname y te dice dónde está su type (y si está repetido, cuál vale), con qué cantidades, zonas y tiers, si tiene spawnable, en qué otros objetos sale puesto, en qué presets y en qué eventos. También avisa si así no va a salir.
- **🤖 Revisar los bots de Expansion**: lee los loadouts de los bots (`profiles/ExpansionMod/Loadouts`, del servidor o de tu PC) y te dice:
  - si llevan **armas peligrosas** (las que el log de LBmaster marca se agregan solas a la lista);
  - qué loadouts están **rotos** (con la línea exacta);
  - qué clases no tienen type en tu misión (nombres mal escritos).
- **🧾 Leer el log de admin (.ADM)**:
  - jugadores, conexiones y muertes PvP (quién, a quién, con qué y a cuántos metros);
  - muertes a **más de 600 m** y otras muertes (zombis, hambre…);
  - **desarmes de bases**.
- **⚖️ Comparar con vanilla**: compara tus types con el `types.xml` original de Bohemia (se baja de GitHub). Te muestra qué cambiaste, qué items son de mods, qué vanilla no tienes y cuánto loot hay por categoría comparado con vanilla.
- **⏱️ Vigilar el servidor**: mientras la app está abierta, revisa el log cada 5 minutos y te avisa con una notificación de Windows de errores nuevos, crashes y reinicios.
- **Revisar misión** ahora también revisa `cfggameplay.json`, `cfgeffectarea.json`, `cfgundergroundtriggers.json` y los .json que usa cfggameplay. Si alguno tiene un error de formato (el servidor lo ignoraría completo), te dice la línea exacta y qué es: coma de más, comentario, comillas…
- La misión que se baja del servidor ahora incluye esos .json (solo para revisar).

## 2.3.2

- **Arreglar lo marcado**: ya no dice "Marca al menos un arreglo" cuando sí marcaste. Antes, si lo marcado ya estaba arreglado en tu misión (por ejemplo la G36 a la que ya le quitaste el tier, porque el log viejo la sigue mencionando), no había nada que cambiar y salía ese mensaje confuso. Ahora la app prueba cada arreglo antes de enseñarlo:
  - si ya está así, no lo ofrece y te dice "✔ En tu misión ya está así";
  - solo enseña opciones que de verdad cambian algo;
  - si igual no hay nada que guardar, te dice cuáles ya estaban así.
- Los avisos de items vanilla (por ejemplo R12 o SSG82 con pocos "search overtime") ya no vienen marcados solos para cambiarles la zona.

## 2.3.1

- **Poner un vehículo en el mapa**: si el vehículo **ya sale en el mapa** (por ejemplo los carros vanilla), la app te lo dice (evento, cuántos y cuántas posiciones tiene) y te pregunta qué quieres. **Solo cambiar cuántos salen** abre el editor de eventos con ese evento, y no te pide posiciones. **Crear un evento nuevo en otros lugares** es lo de antes, con posiciones nuevas.

## 2.3.0 — volver atrás

- **🕰️ Fotos de mi misión**: guarda una copia completa de tu misión (types, eventos, cfggameplay, clima, carpetas extra…) del servidor o de una carpeta, y **vuelve a ella** cuando quieras. Te enseña qué archivos cambian y puedes desmarcar los que no quieres.
  - La persistencia (`storage_*`: bases, carros, jugadores) **nunca** se copia ni se toca.
  - Antes de volver, guarda sola una foto de cómo está el servidor en ese momento (🛟), por si te arrepientes.
  - **Cada subida guarda sola cómo estaban esos archivos antes** (⬆️), así se puede deshacer cualquier subida.
  - Lo que agregaste después de la foto no se borra.
- **🎄 Temporada (Navidad / normal)**: prende o apaga de un golpe los items y eventos de temporada (árbol, regalos, Santa, ropa de invierno…). Encuentra sola los de Navidad, puedes agregar cualquier otro y recuerda tu lista y cuántos salen cuando está prendida.
- **📦 Cajas que piden más loot del que cabe**: detecta cuando un evento le pide a un objeto más loot del que le cabe según `mapgroupproto.xml` (por ejemplo las SupplyBox del avión, que vienen así en vanilla: piden 8 y caben 4). Aparece al revisar la misión y al leer los logs ("Sum of container LootMax is lower…", "Wanting to spawn more loot than possible"), y se arregla con un clic bajando el `lootmax` en `events.xml`.
- La ventana de espera muestra cuántos archivos van al bajar la misión completa.

## 2.2.0 — que todo salga

- **Detector "esto no va a salir"**: avisa en rojo cuando un item no tiene dónde salir, y lo arregla con un clic. Revisa:
  - zona contaminada, parque o histórico **con tier** (en vanilla esas zonas nunca llevan tier; con tier queda en 0 lugares);
  - zonas sin ningún edificio en tu mapa y categorías o tags que ningún edificio acepta (lee `mapgroupproto.xml`);
  - costa en Tier4.
  Sale en la pestaña Types (⛔ "no sale" en la lista), antes de exportar y en **Revisar misión** (para todos los types de mods del servidor).
- **Diagnóstico de logs**:
  - lee los items que el servidor **no logra poner** ("search overtime") y te deja arreglar su type;
  - lee el conteo de lugares de **XMLEditor (GameLabs)** y avisa cuando un item tiene **0 lugares**;
  - avisa de **armas rotas que pueden tumbar el servidor** (aviso de LBmaster) y ofrece ponerles nominal 0;
  - ahora puedes abrir **varios logs a la vez** (RPT + script.log + LBmaster).
- **Asistente "Agregar un arma nueva"**: das el PBO, eliges dónde sale, qué tan rara es, con qué cargador y qué accesorios (mira, supresor…), con su probabilidad. Arma el types y el cfgspawnabletypes y abre Exportar.
- **Eventos de mi servidor**: prende o apaga cualquier evento (helis, trenes, animales, zombis…) y cambia **cuántos** quieres en el mapa. En vehículos ajusta solo el mínimo, el máximo y los modelos. Avisa si pides más de los que caben en las posiciones.
- La misión que se baja del servidor ahora incluye `mapgroupproto.xml` (solo para leer; nunca se sube).
- Los cambios se muestran solo con las líneas que cambian.

## 2.1.0 — más fácil

- **Pantalla de inicio "¿Qué quieres hacer?"** con 3 botones: agregar un mod, poner un vehículo en el mapa y revisar el servidor.
- **Modo avanzado**: las pestañas Types, Spawnable y Persistencia quedan escondidas hasta que lo actives.
- **Asistente "Poner un vehículo en el mapa"**: eliges el vehículo de la lista de tu servidor, la app **pregunta si ya tienes su type** (y te dice en qué archivo está) y no lo crea si ya existe. El evento sale bien armado (nombre `Vehicle…`, Children, cantidades, remove_damaged).
- **Exportar más claro**:
  - una frase arriba dice qué vas a agregar y qué se quita;
  - se esconden los nombres de archivos que no se usan;
  - los types y spawnable que ya tienes en otro archivo **no se vuelven a subir**, con la opción "subirlos igual";
  - nunca marca para borrar un archivo solo porque esta vez no subes types.
- **Ayuda ❓** en cada campo de eventos y types, en lenguaje simple.

## 2.0.1

**Arreglos importantes**
- Exportar ya **no ofrece borrar posiciones de eventos que sí existen**. Antes solo miraba los eventos de la carpeta `db`, y si un evento estaba en otra carpeta que carga `cfgeconomycore.xml`, lo marcaba como resto y venía seleccionado para borrar. Ahora busca en todos los archivos de la misión, esa opción viene **desmarcada** y no aparece si falta algún archivo.
- Ahora se pueden **exportar solo los eventos** (por ejemplo, un vehículo cuyo type ya está en el servidor) sin volver a subir los types.
- Avisa si un evento no tiene modelos en *Children* o si su nombre no empieza con `Vehicle`.
- El diagnóstico muestra qué revisó (archivos, types, eventos, posiciones) y avisa si se saltó algo.
- Errores de script del juego base ya no se atribuyen a un mod llamado "scripts".
- Explicación correcta de las piezas que se sueltan de un vehículo al cargar.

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
