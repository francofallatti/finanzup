# Roadmap: categorías

Qué va a tener la pantalla de categorías (`/categories`) y en qué orden. Hoy tiene casi todo lo planeado: las categorías y sus subcategorías, las palabras clave, ordenar, unir, archivar y su backup. Lo que se gastó en cada una por mes pasó a la pantalla de estadísticas (`roadmap-stats.md`). Arriba va lo pendiente y al final lo hecho.

Las categorías son de toda la app: las usa el gestor de gastos (`roadmap-expenses.md`) y los gastos de las tarjetas (`roadmap-creditcard.md`).

## Pendiente

Nada por ahora.

## Hecho

### 1. Primera versión

- [x] **Documento `categories.json`**: `{ id, name, color, icon, kind }`, con `kind` en `expense` o `income`, su validador (`isValidCategory`), su endpoint (`/api/categories`) y sus tests.
- [x] **La pantalla**: la lista de categorías, separadas en gastos e ingresos, con agregar, editar (nombre, color e ícono; el tipo queda fijo) y quitar (dos clics). No deja repetir un nombre dentro del mismo tipo.
- [x] **Categoría en los gastos de las tarjetas** (`categoryId` en `card-expenses.json`), opcional, elegida en el formulario del gasto y visible en la tabla. La API rechaza una categoría que no existe y bloquea borrar una que tiene gastos.
- [x] **Más íconos, por tema.** 244 íconos (Lucide actualizado a 1.x) en 14 grupos (`ICON_GROUPS`); el formulario muestra el principal de cada uno y "Más íconos" abre la lista completa.
- [x] **Categorías de arranque** en una app vacía y en la release (`server/starterCategories.js`): 11 de gastos (supermercado, comida y salidas, servicios, hogar, transporte, salud…) y 3 de ingresos (sueldo, inversiones, otros). Se pueden cambiar o borrar.
- [x] **Quitar una categoría en uso**: el tacho pregunta a qué categoría del mismo tipo pasan sus gastos, o los deja "Sin categoría". Cada fila dice cuántos gastos tiene.
- [x] **Ordenar las categorías y las subcategorías**: "Ordenar" en cada lista deja arrastrar cada una hasta su lugar; el orden se guarda y lo siguen el selector de categoría y el presupuesto.
- [x] **Backup propio** (`categories-backup-YYYY-MM-DD.csv`), con el botón "Backup" del encabezado. Al restaurar avisa cuántos gastos quedan sin categoría.
- [x] **La dirección `/categories`**, en el menú lateral, que primero avisaba que no estaba implementada.

### 2. Usarlas en el resto de la app

- [x] **Categoría en los movimientos del gestor de gastos** (`categoryId` en `movements.json`), del tipo del movimiento. Borrar una categoría en uso también mueve sus movimientos.
- [x] **Cuánto se gastó por categoría**: cada fila muestra lo del mes y su variación contra el mes anterior, y cada lista, su total. Suma las cuotas de las tarjetas que vencen ese mes y los movimientos del gestor de gastos; las flechas del encabezado cambian el mes. Después pasó, con el contador de gastos de cada fila, a la pantalla de estadísticas (`roadmap-stats.md`): acá quedan solo las categorías.

### 3. Más adelante

- [x] **Categoría obligatoria**: el formulario de un gasto de tarjeta no guarda sin categoría (el del gestor de gastos ya la pedía), importar un resumen no carga un consumo tildado sin la suya, y quitar una categoría en uso obliga a elegir a cuál pasan sus gastos. La API también la exige en cada guardado. El pago de un resumen entero, que no tiene categoría propia, se ve en el gestor con el ícono de una tarjeta.
- [x] **«Otros», la categoría de respaldo**: nada queda sin categoría. Lo que quedaría (se borró la última categoría de su tipo, o un backup no trae la suya) pasa a «Otros», con el signo de pregunta, que viene creada y se vuelve a crear sola cada vez que hace falta, aunque se haya borrado. Por eso "lo que no tiene categoría" salió del roadmap de estadísticas.
- [x] **Presupuesto por categoría**: pasó a su propia pantalla (`/budget`, ver `roadmap-budget.md`), donde las categorías se agrupan en partes del ingreso. El tope por categoría quedó pendiente ahí.
- [x] **Reglas para categorizar solo**: cada categoría tiene sus palabras clave ("YPF", "Shell"); al cargar un gasto de tarjeta o un movimiento, la descripción propone la categoría, y "Revisar y aplicar" categoriza lo que ya estaba cargado sin categoría. Usarlas al importar un resumen quedó como ítem aparte, en lo pendiente.
- [x] **Aprender las reglas del uso**: al elegir una categoría a mano en un gasto de tarjeta o en un movimiento, el formulario ofrece "Recordar para la próxima" y guarda la palabra clave, que se puede acortar antes.
- [x] **Unir dos categorías** en una: "Unir", en la barra de la lista, muestra el botón en cada fila (como "Ordenar"). Queda la categoría desde la que se abre, y "Invertir" lo da vuelta. Los gastos, las palabras clave, las subcategorías y el lugar en el presupuesto de la que se borra pasan a la que queda.
- [x] **Archivar** una categoría que ya no se usa, sin perder su historia: "Archivar", en la barra de la lista, muestra el botón en cada fila. Sus gastos siguen con su nombre y sus totales; deja de ofrecerse al cargar uno nuevo y va a "Archivadas", debajo de su lista, desde donde se desarchiva.
- [x] **Buscar un ícono** por nombre en la lista completa: cada ícono tiene sus nombres en español ("auto", "nafta", "mascota") y el buscador también encuentra por tema.
- [x] **Subcategorías** (Servicios → Luz, Gas, Internet): un nivel, con su nombre, ícono y color. Se agregan con el "+" de la categoría, se mueven con "Dentro de" y un gasto se puede cargar en la categoría o en una de sus subcategorías.
- [x] **Usar las reglas al importar un resumen**: cada consumo importado llega con la categoría que proponen las palabras clave, buscadas en el nombre del comercio ya limpio ("Uber") y, si no, en el texto del resumen.
