# Roadmap: presupuesto

Qué va a tener la pantalla de presupuesto (`/budget`) y en qué orden. La idea: partir el ingreso del mes en partes (gastos fijos, ocio, ahorro…), decir qué categorías entran en cada una y ver cómo se va llenando cada parte con los gastos. Hoy tiene la primera versión. Arriba va lo pendiente y al final lo hecho.

Depende de las categorías (`roadmap-categories.md`) y, por ahora, solo mira los gastos de las tarjetas: todavía no lee los movimientos del gestor de gastos (`roadmap-expenses.md`).

## Pendiente

### 1. Primera versión

- [ ] **Un botón "Backup" en la pantalla**, como las demás. Hoy el del presupuesto se maneja solo desde la configuración.
- [ ] **Quitar una categoría la saca de su parte.** Hoy queda su id guardado en la parte (no se muestra ni cuenta, y se limpia al editar la parte).
- [ ] **El dólar en el menú lateral** ("Conexiones"), como en la pantalla de tarjetas.

### 2. Más datos

- [ ] **Gastos e ingresos del gestor de gastos** (`movements.json`), que ya existe: el ingreso del mes deja de cargarse a mano y los gastos que no pasan por una tarjeta también llenan las partes.
- [ ] **Ver los gastos de una categoría** del mes, al tocarla.
- [ ] **Asignar categoría desde acá** a los gastos que caen en "Sin asignar".

### 3. Más adelante

- [ ] **Tope por categoría** dentro de una parte, con su barra.
- [ ] **Un presupuesto distinto por mes**: hoy es uno solo y los meses anteriores se miran contra el de ahora.
- [ ] **Aviso al acercarse o pasarse** de una parte.
- [ ] **Cómo viene el mes**: a este ritmo, cuánto se va a gastar al terminar.
- [ ] **Historia**: cuánto se gastó de cada parte en los últimos meses.
- [ ] **Una parte de ahorro** que se llene con lo que no se gastó, o con los aportes al portfolio.

## Hecho

### 1. Primera versión

- [x] **Documento `budget.json`**: `{ income, groups }`, con cada parte como `{ id, name, color, amount | percent, categoryIds }`. Con su validador (`isValidBudget`), su endpoint (`/api/budget`) y sus tests.
- [x] **Los cálculos** (`utils/budget.js`, con tests): lo gastado en un mes por categoría (las cuotas de las tarjetas que vencen ese mes) y cómo queda cada parte.
- [x] **La pantalla**: el ingreso del mes, las partes con su barra (gastado, presupuesto, lo que queda o por cuánto se pasó) y sus categorías, "Sin asignar" para lo que no entra en ninguna, y las flechas para mirar otros meses.
- [x] **Partes por monto fijo o por % del ingreso**, con agregar, editar y quitar. Una categoría va en una sola parte; una subcategoría va con su categoría, salvo que se la ponga en otra.
- [x] **Sumarlo al backup.** Tiene el suyo (`budget-backup-….csv`, desde la configuración) y va en el de toda la app.
