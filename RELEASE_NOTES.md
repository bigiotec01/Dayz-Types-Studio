## DayZ Types Studio 2.11.0: modo claro y oscuro

- **☀️ / 🌙 Modo claro y modo oscuro**: arriba, al lado de "Modo avanzado", hay un botón para cambiar los colores de toda la app. Se queda guardado para la próxima vez. Los mapas siguen oscuros para que se vean bien los puntos.
- **☀️ / 🌙 Light and dark mode**: a button at the top switches the colors of the whole app and remembers your choice.

### 2.10.1

- Se quitó **🔢 Cuántos hay** y el mod **`@LZ_Conteo`** de la app. Ese mod recorría todos los objetos del servidor de una sola vez cada 2 minutos, y con mucho loot y bases eso puede dar tirones (lag). Si lo tienes puesto en tu servidor, quítalo de `-serverMod=` (o saca la carpeta `Conteo` de tu PBO).
- Removed **🔢 How many** and the bundled **`@LZ_Conteo`** server mod: its 2-minute full scan of every object could cause server stutter.

### 2.10.0: publicar en Discord

- **📣 Publicar en Discord** (Inicio → Herramientas): pegas el link del webhook del canal que quieras (se guarda cifrado en tu PC, puedes tener varios canales) y mandas el anuncio desde la app, como **💬 texto normal** o como **🃏 tarjeta** (título, color, campos, imagen grande o pequeña, texto de abajo, fecha). Con vista previa igual a Discord, `@everyone` / `@here` / nadie, nombre y foto de quien publica, e imagen desde un link o desde tu PC.
- **Plantillas**: 🚀 Actualización (con tu formato: 🆕 Novedades, 🔧 Cambios, 🛠️ Correcciones y ⚠️ Aviso), 🔄 Reinicio, 🛠️ Mantenimiento, 🎉 Evento, 🧹 Wipe, y puedes guardar las tuyas.
- **Al terminar de subir** algo al servidor, la app te pregunta "¿Quieres hacer tu anuncio?" y lo arma con lo que acabas de cambiar, listo para mandar. Si no lo quieres, marca "No me preguntes más".
- **📣 Post to Discord**: save webhooks for your channels and send announcements as plain text or as a card, with a Discord-style preview, templates, images and mentions. After each upload the app offers to make the announcement.

### 2.9.1

- Arreglo: la actualización automática daba error al abrir el instalador ("spawn … EACCES"). Ahora lo abre pidiendo el permiso de Windows como debe ser.
- Arreglo: si el instalador de la versión nueva todavía se está armando en GitHub, ya no dice "estás al día": te dice que pruebes en unos minutos.
- Fix: auto-update no longer fails when opening the installer, and it tells you when the new installer is still being built.

### 2.9.0: piezas de los vehículos

- **🔧 Piezas de los vehículos** (Inicio → Cambiar): escoges un carro o todos, y con barritas dices qué tan seguido salen con 🔋 batería, ⚡ bujía, 💧 radiador, 🛞 llantas, 💡 focos, 🚪 puertas, capó y maletero, y con cuánto daño. Solo cambia lo que toques, con respaldo y Deshacer.
- **🔧 Vehicle parts** (Home → Change): pick one car or all of them and use sliders to set how often they spawn with each part and how much damage.

### 2.8

- **🏠 Inicio limpio**: arriba "¿Qué quieres hacer hoy?" con el buscador grande y el estado del servidor en botoncitos; las tareas van en 4 pestañas (➕ Agregar · 🎛️ Cambiar · 🔎 Revisar · 🧰 Herramientas) y se ve solo un grupo a la vez. "Lo último que hiciste" va plegado. Pestañas de arriba sin números, y Trabajo/Mapa/Proyecto solo se ven fuera del Inicio.
- **🌐 Español / English**: arriba a la derecha eliges el idioma y toda la app cambia (pantallas, ventanas, mensajes, diagnósticos y los cuadros de Windows). La primera vez usa el idioma de tu Windows.
- **English / Español**: pick the language at the top right and the whole app switches (screens, windows, messages, diagnostics and Windows dialogs). The first time it uses your Windows language.
- Incluye todo lo de la 2.7: actualización automática, PBO y firmas, anuncio para Discord, dónde sale un item, historial del conteo y respaldo diario.
