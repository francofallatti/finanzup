# Roadmap: categorías

Qué va a tener la pantalla de categorías (`/categories`) y en qué orden. Hoy solo existe la dirección, que avisa que todavía no está implementada. Arriba va lo pendiente y al final lo hecho. Es una propuesta de arranque: se ajusta cuando se empiece.

Las categorías son de toda la app: las usa el gestor de gastos (`roadmap-expenses.md`) y los gastos de las tarjetas (`roadmap-creditcard.md`).

## Pendiente

### 1. Primera versión

- [ ] **Documento `categories.json`**: `{ id, name, color, icon, kind }`, con `kind` en `expense` o `income`. Con su validador, su endpoint (`/api/categories`) y sus tests, como los demás documentos.
- [ ] **La pantalla**: la lista de categorías, separadas en gastos e ingresos, con agregar, editar (nombre, color e ícono) y quitar.
- [ ] **Categorías de arranque** en una app vacía (supermercado, servicios, transporte, salud, salidas, sueldo…), que se pueden cambiar o borrar.
- [ ] **Quitar una categoría en uso**: no se puede borrar sin decir a cuál pasan sus gastos, o quedan "Sin categoría".
- [ ] **Sumarlas al backup.**

### 2. Usarlas en el resto de la app

- [ ] **Categoría en los gastos de las tarjetas** (`card-expenses.json`), opcional, elegida en el formulario del gasto y visible en la tabla.
- [ ] **Categoría en los movimientos del gestor de gastos**, que nace con ella.
- [ ] **Cuánto se gastó por categoría**: en esta pantalla, el total del mes de cada una y su variación contra el mes anterior.

### 3. Más adelante

- [ ] **Subcategorías** (Servicios → Luz, Gas, Internet).
- [ ] **Presupuesto por categoría**: un tope mensual, con su barra de avance y aviso al pasarlo.
- [ ] **Reglas para categorizar solo**: si la descripción dice "YPF", va a Transporte. Sirve sobre todo al importar un resumen.
- [ ] **Unir dos categorías** en una.
- [ ] **Archivar** una categoría que ya no se usa, sin perder su historia.

## Hecho

- [x] **La dirección `/categories`**, en el menú lateral, con el aviso de que todavía no está implementada.
