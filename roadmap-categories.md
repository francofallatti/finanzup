# Roadmap: categorías

Qué va a tener la pantalla de categorías (`/categories`) y en qué orden. Hoy tiene la primera versión: la lista de categorías con agregar, editar y quitar. Arriba va lo pendiente y al final lo hecho. Es una propuesta de arranque: se ajusta cuando se empiece.

Las categorías son de toda la app: las usa el gestor de gastos (`roadmap-expenses.md`) y los gastos de las tarjetas (`roadmap-creditcard.md`).

## Pendiente

### 1. Primera versión

- [ ] **Quitar una categoría en uso**: no se puede borrar sin decir a cuál pasan sus gastos, o quedan "Sin categoría".
- [ ] **Sumarlas al backup.**
- [ ] **Elegir otros íconos.** Hoy hay 30 fijos. Para sumar más hay que tocar dos archivos a la vez: `CATEGORY_ICONS` en `src/utils/categories.js` (el nombre; es lo que acepta el validador y lo que lista el selector) y `CATEGORY_ICON_COMPONENTS` en `src/components/categories/categoryIcons.js` (el ícono de Lucide con ese nombre). Si falta uno, falla `src/utils/categories.test.js`. Idea: que sea más fácil de ampliar, o un buscador de íconos en el formulario.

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

### 1. Primera versión

- [x] **Documento `categories.json`**: `{ id, name, color, icon, kind }`, con `kind` en `expense` o `income`, su validador (`isValidCategory`), su endpoint (`/api/categories`) y sus tests.
- [x] **La pantalla**: la lista de categorías, separadas en gastos e ingresos, con agregar, editar (nombre, color e ícono; el tipo queda fijo) y quitar (dos clics). No deja repetir un nombre dentro del mismo tipo.
- [x] **Categorías de arranque** en una app vacía y en la release (`server/starterCategories.js`): 11 de gastos (supermercado, comida y salidas, servicios, hogar, transporte, salud…) y 3 de ingresos (sueldo, inversiones, otros). Se pueden cambiar o borrar.
- [x] **La dirección `/categories`**, en el menú lateral, que primero avisaba que no estaba implementada.
