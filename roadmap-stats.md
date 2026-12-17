# Roadmap: estadísticas

Qué va a tener la pantalla de estadísticas (`/stats`) y en qué orden. La idea: juntar acá los números que ensucian las otras pantallas, o que no hace falta tener a mano todo el tiempo, así cada pantalla queda enfocada en lo suyo. No tiene datos propios ni edita nada: lee lo de las demás.

## Pendiente

### 1. Por categoría

- [ ] **La cantidad de gastos del mes**, no solo el total de todos los meses que muestra hoy cada fila.
- [ ] **Un rango de meses** (de tal mes a tal otro, o "últimos 3 / 6 / 12"), además de ir de un mes al otro con las flechas.
- [ ] **Filtrar**: por tipo, por cuenta o por tarjeta, y ocultar las categorías sin nada en el período.
- [ ] **La evolución de una categoría** mes a mes, en un gráfico.
- [ ] **Lo que no tiene categoría**: cuánto suma y cuántos son, con el enlace para categorizarlos.

### 2. Traer lo que está en otras pantallas

Cada uno se decide por separado: se mueve acá, o se deja allá y acá va la versión completa.

- [ ] **Del gestor de gastos**: la evolución por mes (ingresos, gastos y ahorro) y la torta por categoría.
- [ ] **De las tarjetas**: el gráfico de gastos por día, mes y año, y un análisis de sus gastos por categoría (supermercado, servicios, otros), con un gráfico.
- [ ] **Ingresos y gastos totales del mes**, de toda la app (tarjetas y gestor de gastos), con la variación contra el mes anterior.
- [ ] **De las cuentas**: la historia del total.
- [ ] **Del presupuesto**: cómo cerró cada parte en los meses anteriores.

### 3. De toda la app

- [ ] **El panel con todo junto** de `ROADMAP.md` (patrimonio, lo que entró y salió en el mes, lo que vence): definir si vive acá.
- [ ] **Comparar dos meses** lado a lado.
- [ ] **Descargar** lo que se ve, en CSV.

## Hecho

### 1. Primera versión

- [x] **La pantalla y su dirección** (`/stats`), en el menú lateral, debajo de Categorías.
- [x] **Lo que pasó por cada categoría en el mes**, que estaba en la pantalla de categorías: las dos listas (gastos e ingresos) con su total, cada categoría con sus subcategorías desplegables, lo del mes con su variación contra el anterior, cuántos gastos tiene y las flechas para cambiar de mes. Suma las cuotas de las tarjetas que vencen ese mes y los movimientos del gestor de gastos. Solo lectura.

### 2. Por categoría

- [x] **Los gastos de una categoría**: tocar el nombre de una fila abre un panel lateral con lo que la compone en el mes (las cuotas de tarjeta que vencen y los movimientos del gestor, con los de sus subcategorías), cuánto vino de cada lado y lo del mes anterior, con los enlaces a donde se editan.
