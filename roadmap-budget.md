# Roadmap: presupuesto

Qué va a tener la pantalla de presupuesto (`/budget`) y en qué orden. La idea: partir el ingreso del mes en partes (gastos fijos, ocio, ahorro…), decir qué categorías entran en cada una y ver cómo se va llenando cada parte con los gastos. Arriba va lo pendiente y al final lo hecho.

Depende de las categorías (`roadmap-categories.md`) y lee los gastos de las tarjetas y los movimientos del gestor de gastos (`roadmap-expenses.md`), de donde sale también el ingreso.

## Pendiente

Nada por ahora.

## Hecho

### 1. Primera versión

- [x] **Documento `budget.json`**: `{ income, groups }`, con cada parte como `{ id, name, color, amount | percent, categoryIds }`. Con su validador (`isValidBudget`), su endpoint (`/api/budget`) y sus tests.
- [x] **Los cálculos** (`utils/budget.js`, con tests): lo gastado en un mes por categoría (las cuotas de las tarjetas que vencen ese mes) y cómo queda cada parte.
- [x] **La pantalla**: el ingreso del mes, las partes con su barra (gastado, presupuesto, lo que queda o por cuánto se pasó) y sus categorías, "Sin asignar" para lo que no entra en ninguna, y las flechas para mirar otros meses.
- [x] **Partes por monto fijo o por % del ingreso**, con agregar, editar y quitar. Una categoría va en una sola parte; una subcategoría va con su categoría, salvo que se la ponga en otra.
- [x] **Un botón "Backup" en la pantalla**, como las demás: descarga y restaura el del presupuesto sin pasar por la configuración.
- [x] **El dólar en el menú lateral** ("Conexiones"), como en la pantalla de tarjetas: el de hoy y el histórico, en pausa si no hay gastos en dólares.
- [x] **Quitar una categoría la saca de su parte.** Antes quedaba su id guardado en la parte, y si la categoría se volvía a crear desde la configuración reaparecía ahí.
- [x] **Sumarlo al backup.** Tiene el suyo (`budget-backup-….csv`) y va en el de toda la app.

### 2. Más datos

- [x] **Gastos e ingresos del gestor de gastos**: los gastos que no pasan por una tarjeta también llenan las partes, y el ingreso sale de lo que entró en el mes. Mientras el mes en curso no pasa al anterior, cuenta el del anterior, así las partes en % sirven desde el primer día. Los dólares van al oficial de su día. El ingreso a mano queda solo para quien no carga ingresos en el gestor.
- [x] **Ver los gastos de una categoría** del mes, al tocarla: el mismo panel lateral de las estadísticas, con lo que suma esa fila, todo en pesos, y sus últimos 12 meses.
- [x] **Asignar desde acá** a una parte las categorías que caen en "Sin asignar": un botón en cada fila con las partes que hay, o una nueva. Se puede deshacer.

### 3. Más adelante

- [x] **Cómo viene el mes**: con cuánto se va a terminar, en total y en cada parte. A lo gastado le suma las cuotas, lo que se repite y lo que cada categoría suele gastar en los días que faltan (el promedio de los últimos 3 meses). No extrapola el ritmo del mes: un pago grande en los primeros días lo dispararía. Al tocarlo en una parte, muestra la cuenta por categoría.
- [x] **Un tope al repartir**: una parte no puede llevarse más de lo que las otras dejan del ingreso. El formulario dice cuánto queda, en % y en pesos, con "Usar todo".
- [x] **Historia**: debajo de las partes, cuánto se llevó cada una en los últimos 6 meses contra lo que valía ese mes, en cuáles se pasó y su promedio. Cada mes, contra las partes que tenía.
- [x] **Aviso al acercarse** al tope de una parte: desde el 90% la barra se pone amarilla y dice cuánto queda. Es en la pantalla; no hay notificaciones.
- [x] **Tope por categoría** dentro de una parte, opcional y en pesos por mes, con su barra debajo de la fila. Cuenta también las subcategorías que van con ella.
- [x] **Un presupuesto distinto por mes**: cada cambio vale desde el mes que se mira en adelante, o solo para ese. Los meses anteriores conservan el reparto que tenían.
- [x] **Una parte de ahorro**: se llena con lo que se pasa a una cuenta (también una atada al portfolio, con sus aportes) o con lo que no se gasta en el mes. Puede tener un objetivo y una fecha (unas vacaciones), y dice cuánto por mes hace falta o para cuándo se llega.
