# Roadmap: FinanzUp

Qué falta en la app entera y en qué orden: lo que no es de una sola pantalla. Arriba va lo pendiente y al final lo hecho, los dos con las mismas secciones numeradas. Al terminar algo, marcalo con `[x]`, pasalo a su sección dentro de "Hecho" y actualizá `CLAUDE.md` si cambió la arquitectura.

FinanzUp junta en un solo lugar las finanzas de una persona: los gastos de todos los días, sus categorías, el presupuesto, las cuentas, las tarjetas de crédito y el portfolio de inversiones. Empezó como Portfolio Tracker, con el portfolio solo. Cada pantalla tiene su roadmap:

| Pantalla | Dirección | Estado | Roadmap |
| --- | --- | --- | --- |
| Gestor de gastos (el inicio) | `/` | Primera versión | `roadmap-expenses.md` |
| Cuentas | `/accounts` | Primera versión | `roadmap-accounts.md` |
| Tarjetas de crédito | `/credit-card` | En uso | `roadmap-creditcard.md` |
| Presupuesto | `/budget` | Primera versión | `roadmap-budget.md` |
| Categorías | `/categories` | En uso | `roadmap-categories.md` |
| Estadísticas | `/stats` | Primera versión | `roadmap-stats.md` |
| Portfolio | `/portfolio` | En uso | `roadmap-portfolio.md` |
| Configuración | `/settings` | Primera versión | `roadmap-settings.md` |

## Pendiente

### 1. Nombre y estructura

- [ ] **Reescribir el `README.md`** para la app entera cuando salgan las pantallas nuevas: hoy dice que el inicio es el gestor de gastos, pero "Qué hace" sigue siendo la lista del portfolio, con las tarjetas y el presupuesto al final; las cuentas, el gestor de gastos, las categorías y las estadísticas casi no aparecen.
- [ ] **Cambiar de pantalla sin recargar.** Hoy cada enlace del menú recarga la página. Con ocho pantallas conviene un router chico (o uno propio sobre `history`), manteniendo que cada pantalla cargue solo su código.
- [ ] **Partir `App.css` por pantalla.** Un solo archivo para todas las pantallas va a crecer con cada una: dejar los tokens y lo común en uno y lo propio de cada pantalla aparte.

### 2. Datos compartidos entre pantallas

- [ ] **Una sola moneda para ver todo.** El portfolio guarda en dólares y las tarjetas en pesos: definir cómo se elige la moneda en las pantallas que mezclan las dos.

### 3. Resumen general

- [ ] **Panel con todo junto**: patrimonio (portfolio y efectivo menos lo que se debe en las tarjetas), cuánto entró y cuánto salió en el mes, y lo que vence.
- [ ] **Evolución del patrimonio** en el tiempo, con la historia del portfolio y los movimientos del gestor de gastos.

### 4. Usarla fuera de esta compu

- [ ] **Abrirla desde el celular** en la red de casa (hoy el servidor solo escucha en `127.0.0.1`), con las pantallas pensadas para pantalla chica.
- [ ] **Backup automático a una carpeta** (la de Google Drive para escritorio, OneDrive o Dropbox): elegir la carpeta en la configuración y que la app guarde ahí sola el backup completo cuando los datos cambian, conservando los últimos. Es gratis y no necesita cuenta ni permisos de Google: la sincronización la hace el programa de Drive. La alternativa, subirlo directo con la API de Drive, también es gratis pero pide un proyecto en Google Cloud, iniciar sesión con Google desde la app y mantener ese permiso: queda para después, si la carpeta no alcanza.

### 5. Calidad técnica

- [ ] **Agregar `.gitattributes`**: git avisa de cambios de fin de línea (LF a CRLF) en varios archivos.
- [ ] **Tests de los componentes.** Los cálculos, los validadores y la API tienen tests. De las pantallas, los tienen todos los componentes de tarjetas (ver `roadmap-creditcard.md`) parte de categorías (la pantalla, su formulario y el buscador de íconos), estadísticas (la pantalla), parte del gestor de gastos (el gráfico por mes y la lista con su búsqueda) y de cuentas (la historia del total), además del selector de moneda (`CurrencyToggle`); faltan portfolio, presupuesto, configuración y el resto de cuentas y del gestor de gastos. La forma de escribirlos ya está armada (Testing Library sobre jsdom).

### 6. Conexiones y configuración

- [ ] **Conexiones nuevas**: otras APIs de precios o una conexión con IA, cada una con su key. Hoy la única key que se carga es la de Finnhub. El panel con el estado de todas las conexiones va en la pantalla de configuración (ver `roadmap-settings.md`).

## Hecho

### 1. Nombre y estructura

- [x] **El gestor de gastos como inicio.** `/` es el gestor de gastos, primero en el menú, y el portfolio se mudó a `/portfolio`. Cualquier dirección que no existe muestra el inicio, también `/expenses`, donde estaba.
- [x] **Carpeta del proyecto renombrada** a `FinanzUp`, lo último que conservaba el nombre viejo. La memoria de Claude Code, que va por ruta, se movió con ella.
- [x] **La app se llama FinanzUp**, con su ícono (el `chart-spline` de Lucide) en la pestaña del navegador y en el menú lateral. Cambiaron también el título de cada pantalla y el nombre del ejecutable (`FinanzUp.exe`).
- [x] **Pantallas en una sola lista** (`src/screens.js`): el menú, la app y el servidor local la leen, así sumar una pantalla es agregarla ahí con su ícono y su contenido.
- [x] **Gestor de gastos y Categorías en el menú**, en `/expenses` y `/categories`. Al principio avisaban que no estaban implementadas; hoy cada una tiene su pantalla.
- [x] **Repos renombrados**: el público es `finanzup` y el privado `finanzup-private`. GitHub redirige los enlaces viejos.
- [x] **Un roadmap por pantalla** y este, el general. El que había pasó a ser el del portfolio.
- [x] **Menú lateral.** Un botón en el encabezado despliega la barra con las pantallas (Portfolio, Tarjetas de crédito) y, abajo, las conexiones con su estado (Binance, Finnhub y su key, dólar). Es el lugar donde se suman las pantallas nuevas.

### 2. Datos compartidos entre pantallas

- [x] **Categorías compartidas.** Las categorías son un solo documento (`categories.json`) que usan los movimientos del gestor de gastos y los gastos de las tarjetas (ver `roadmap-categories.md`).
- [x] **Las tarjetas dentro del gestor de gastos.** Al pagar un resumen se elige cómo va: no va, va como un solo gasto o va cada gasto del resumen con su categoría. No se guardan como movimientos, así nada se cuenta dos veces (ver `roadmap-expenses.md`).
- [x] **Un backup de toda la app**, además del de cada pantalla: un solo archivo con todo, que se descarga y se restaura desde la configuración. El presupuesto (`budget.json`), que no entraba en ninguno, tiene el suyo y va en el completo.

### 4. Usarla fuera de esta compu

- [x] **Ejecutable con el nombre nuevo.** El Release `v2026.12.01.5` publicó `FinanzUp.exe`; las notas avisan que reemplaza a `PortfolioTracker.exe` y que la carpeta `data` es la misma.
- [x] **Ejecutable que corre sin Node** (`npm run build:exe`, con Bun): un `.exe` que se abre con doble clic, guarda los datos en una carpeta `data/` a su lado y se publica en los Releases del repo público. La API local salió de `vite.config.js` a `server/api.js`, que usan el dev server y el ejecutable, y la app ya no importa los JSON: los pide al arrancar.

### 5. Calidad técnica

- [x] **Escritura atómica y backup**: cada guardado escribe a un temporal y lo renombra (`writeJson` en `server/jsonFile.js`, que usan la API y `restoreData`), y la API deja antes lo que tenía el documento en `<archivo>.bak`.
- [x] **Dev server protegido:** Vite 5.4.21 y los endpoints de escritura rechazan pedidos de otro origen.
- [x] **Vitest 5 y Vite 8.** Vitest pasó de 3.2 a 5.1, que pide Vite 6.4 o más nuevo, así que Vite pasó de 5.4 a 8.4 (y `@vitejs/plugin-react` a 6.3). `npm audit` quedó en 0 avisos (antes 5, dos críticos). Piden Node 22.12 o más nuevo.
- [x] **ESLint** con las reglas de hooks de React (`npm run lint`).
