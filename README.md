# FinanzUp

Tus finanzas personales en un solo lugar: lo que gastás todos los días, tus cuentas, las tarjetas de crédito, el presupuesto y tus inversiones en cripto y acciones. Corre en tu computadora: los datos quedan en archivos locales y no se suben a ningún lado. Antes se llamaba Portfolio Tracker.

## Qué hace

Tiene ocho pantallas, y se pasa de una a otra desde el menú lateral (el botón de arriba a la izquierda).

- **Gestor de gastos** (el inicio): lo que entra y lo que sale cada mes, en pesos y en dólares, con cuánto te queda en las cuentas. Gráficos por día, por categoría (con la variación contra el mes anterior) y la evolución de los últimos meses. Movimientos que se repiten todos los meses (el alquiler, el sueldo), búsqueda en la lista y la categoría propuesta mientras escribís la descripción.
- **Cuentas**: una por cada lugar donde tenés plata (el banco, los dólares, un fondo de emergencia), con su saldo, el total en pesos o en dólares al dólar que elijas, transferencias entre ellas, un objetivo por cuenta y la historia del total. Una cuenta puede seguir el valor de tus inversiones.
- **Tarjetas de crédito**: límite en uso, cuotas, cierre y vencimiento de cada resumen, gastos en pesos o en dólares, pagos (enteros o en parte), devoluciones, suscripciones y un límite de gasto mensual propio. Importa el PDF del resumen del Banco Galicia (Visa y Mastercard) y te avisa de los consumos que ya habías cargado, para que elijas con cuál quedarte.
- **Presupuesto**: el ingreso del mes partido en partes (gastos fijos, ocio, ahorro…), cada una con sus categorías, y cuánto de cada una ya se gastó, con las tarjetas y con lo que cargás en el gestor. El ingreso sale solo del gestor de gastos.
- **Categorías**: de gastos y de ingresos, con subcategorías, íconos, palabras clave que categorizan solas, y para ordenar, unir y archivar.
- **Estadísticas**: cuánto pasó por cada categoría en el mes, con la variación contra el anterior y el detalle de cada una.
- **Portfolio**: total, beneficio histórico y variación del día, con cotizaciones en vivo. La historia del valor reconstruida con precios pasados, tenencias con PPC y resultado, el gráfico de precio de cada activo con tus compras y ventas marcadas, y la asignación objetivo con cuánto comprar o vender para volver a ella. Compras, ventas, rentas (dividendos, staking), splits, depósitos y retiros, con liquidación en USDT para cripto. Los CEDEARs y las acciones argentinas se cargan en pesos y se ven en dólares, con el ratio y el dólar CCL del día.
- **Configuración**: los backups de cada pantalla y el de toda la app, el estado de las conexiones, la key de Finnhub, el dólar de cada cosa, los nombres de comercios para importar resúmenes, empezar de cero, volver a una copia anterior, importar la historia de otra app de gastos y la versión que tenés.

## Cómo usarlo (Windows, sin instalar nada)

1. Bajá `FinanzUp.exe` de la [última versión](https://github.com/francofallatti/finanzup/releases/latest) y guardalo en una carpeta propia (por ejemplo `Documentos\FinanzUp`).
2. Abrilo con doble clic. La primera vez Windows avisa que no conoce el programa: "Más información" → "Ejecutar de todas formas".
3. Se abre el navegador con la app, en el gestor de gastos. Arrancá por las cuentas: creá una por cada lugar donde tenés plata, y después cargá tu primer gasto con "Agregar movimiento".

Queda abierta una ventana negra: es la app corriendo. Dejala abierta mientras la usás y cerrala para apagarla.

Para cotizar y buscar acciones y ETFs en el portfolio hace falta una key gratis de [Finnhub](https://finnhub.io/register): la app la pide la primera vez que abrís el portfolio, y se carga o se cambia después en Configuración → "Conexiones". Sin key, cripto y el resto de la app funcionan igual.

Para actualizar, reemplazá el `.exe` por el nuevo: los datos no se tocan. En Configuración → "Acerca de" ves si hay una versión más nueva. Si tenías `PortfolioTracker.exe`, poné `FinanzUp.exe` en la misma carpeta y borrá el viejo: usa la misma carpeta `data`.

## Cómo correrlo desde el código

Necesitás [Node.js](https://nodejs.org) 22.12 o más nuevo.

```bash
npm install
npm run dev
```

Abrí http://localhost:5173. La app necesita su servidor local (el ejecutable o `npm run dev`) para leer y guardar: no está pensada para deployarse.

## De dónde salen los precios

| Qué | Fuente | Key |
| --- | --- | --- |
| Cripto en vivo y precios pasados | Binance (API pública) | No |
| Acciones y ETFs en vivo, buscador | [Finnhub](https://finnhub.io) (plan gratis) | Sí, se carga en la app |
| Precios pasados de acciones | Yahoo Finance (API no oficial, por el servidor local) | No |
| Dólar de hoy (oficial, tarjeta, CCL, MEP, blue) | dolarapi.com | No |
| Dólar de días pasados | argentinadatos.com | No |

En Configuración → "Conexiones" podés probar si cada una responde.

## Tus datos

Con el ejecutable están en la carpeta `data`, al lado de `FinanzUp.exe`; desde el código, en `src/data`. Son archivos JSON, uno por cosa (las transacciones, las tarjetas, los movimientos, las cuentas…), más `settings.json` con tu key de Finnhub. No se guarda nada calculado: saldos, cuotas, PPC y resultados salen de esos archivos cada vez.

**Backups.** En Configuración están todos: uno por pantalla y uno de toda la app en un solo archivo (CSV), con la fecha del último que descargaste. Cada pantalla tiene además su botón "Backup". Guardalos fuera de la compu (por ejemplo en Drive) y no los abras con Excel, que cambia los números.

- **Backup automático**: en Configuración elegí la carpeta de Google Drive para escritorio, OneDrive o Dropbox, y la app guarda ahí sola el backup completo cada vez que cambian los datos, conservando los últimos. El programa de la nube lo sube.
- Para volver a un backup, "Restaurar" y elegí el archivo. Si la app no abre, arrastrá el CSV sobre `FinanzUp.exe` (o, desde el código, `npm run restore -- <backup.csv>`).
- Antes de cada restauración, importación o "Empezar de cero", la app guarda una copia de cómo estaba todo en la carpeta `backups`. Desde Configuración → "Copias anteriores" volvés a una o borrás las viejas.

`src/data` está en `.gitignore`: tus datos no se suben con el código. Si falta, la app la crea vacía al arrancar.

## Comandos

- `npm run dev`: la app, en http://localhost:5173.
- `npm test`: los tests (Vitest), de los cálculos, los componentes y el servidor local.
- `npm run restore -- <backup.csv>`: restaura un backup sin abrir la app.
- `npm run lint`: ESLint.
- `npm run build`: build de producción (la app sola, sin su servidor local).
- `npm run build:exe`: arma el ejecutable en `dist-exe/`. Necesita [Bun](https://bun.com).

## Para seguir desarrollando

El proyecto está hecho con [Claude Code](https://claude.com/claude-code). `CLAUDE.md` explica la arquitectura, los datos y las reglas de cálculo; `ROADMAP.md` tiene lo pendiente de la app entera, y cada pantalla tiene el suyo (`roadmap-*.md`).

Stack: React 18, Vite 8, Recharts 3 y CSS plano, en JavaScript. El ejecutable se compila con Bun.
