# Roadmap: estadísticas

Qué va a tener la pantalla de estadísticas (`/stats`) y en qué orden. La idea: juntar acá los números que ensucian las otras pantallas, o que no hace falta tener a mano todo el tiempo, así cada pantalla queda enfocada en lo suyo. No tiene datos propios ni edita nada: lee lo de las demás.

## Pendiente

### 1. Por categoría

- [ ] **Un rango de meses** (de tal mes a tal otro, o "últimos 3 / 6 / 12"), además de ir de un mes al otro con las flechas.

### 2. Traer lo que está en otras pantallas

Cada uno se decide por separado: se mueve acá, o se deja allá y acá va la versión completa.

- [ ] **Del gestor de gastos**: la evolución por mes (ingresos, gastos y ahorro) y la torta por categoría.
- [ ] **De las tarjetas**: el gráfico de gastos por día, mes y año, y un análisis de sus gastos por categoría (supermercado, servicios, otros), con un gráfico.
- [ ] **De las cuentas**: la historia del total.
- [ ] **Del presupuesto**: cómo cerró cada parte en los meses anteriores.

### 3. De toda la app

- [ ] **El panel con todo junto** de `ROADMAP.md` (patrimonio, lo que entró y salió en el mes, lo que vence): definir si vive acá.
- [ ] **Descargar** lo que se ve, en CSV.

## Hecho

### 1. Primera versión

- [x] **La pantalla y su dirección** (`/stats`), en el menú lateral, debajo de Categorías.
- [x] **Comparar dos meses** lado a lado: "Comparar", al lado del mes, elige el otro (de arranque, el anterior; cualquiera de los últimos 3 años) y cada fila muestra los dos montos con la variación; las tarjetas de totales dicen lo de ese mes. El otro mes queda fijo mientras las flechas mueven el de pantalla.
- [x] **Filtrar por tarjeta o por cuenta**, y ocultar las categorías sin nada en el mes: arriba, "Todo" y una pastilla por cada tarjeta con gastos y cada cuenta con movimientos; todo lo de abajo (las tarjetas de totales, las listas y el panel de una categoría) cuenta solo eso. "Ocultar las que están en 0" se recuerda en el navegador. Filtrar por tipo no hizo falta: las listas ya van separadas en gastos e ingresos.
- [x] **Ingresos, gastos y ahorro del mes**, de toda la app, en tres tarjetas arriba de las listas: cada uno con su variación contra el mes anterior, los gastos con cuánto vino de las tarjetas y cuánto del gestor, y el ahorro con qué % de lo que entró es ("Gastaste de más" si salió más de lo que entró). Los totales que iban en el título de cada lista pasaron ahí.
- [x] **Lo que pasó por cada categoría en el mes**, que estaba en la pantalla de categorías: las dos listas (gastos e ingresos) con su total, cada categoría con sus subcategorías desplegables, lo del mes con su variación contra el anterior, cuántos gastos tiene y las flechas para cambiar de mes. Suma las cuotas de las tarjetas que vencen ese mes y los movimientos del gestor de gastos. Solo lectura.

### 2. Por categoría

- [x] **La cantidad de gastos del mes** (issue #2): el contador de cada fila cuenta lo del mes elegido, no todo el historial: las cuotas de tarjeta que vencen en él y los movimientos con fecha en él.
- [x] **Los gastos de una categoría**: tocar el nombre de una fila abre un panel lateral con lo que la compone en el mes (las cuotas de tarjeta que vencen y los movimientos del gestor, con los de sus subcategorías), cuánto vino de cada lado y lo del mes anterior, con los enlaces a donde se editan.
- [x] **La evolución de una categoría** mes a mes: en su panel, un gráfico de barras con los últimos 12 meses hasta el elegido (el elegido resaltado), la línea del promedio de los meses que tuvieron algo y, con dólares, el selector ARS | USD. Tocar una barra lleva a ese mes.
