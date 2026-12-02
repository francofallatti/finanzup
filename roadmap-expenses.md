# Roadmap: gestor de gastos

Qué va a tener el gestor de gastos (`/expenses`) y en qué orden. Hoy solo existe la dirección, que avisa que todavía no está implementado. Arriba va lo pendiente y al final lo hecho. Es una propuesta de arranque: se ajusta cuando se empiece.

Va a ser el inicio de la app (ver `ROADMAP.md`): lo que entra y lo que sale todos los días, en un solo lugar.

## Pendiente

### 1. Primera versión

- [ ] **Documento de movimientos**: `{ id, date, type, amount, currency?, description, categoryId?, accountId? }`, con `type` en `income` o `expense`. Con su validador, su endpoint y sus tests. No se guarda nada derivado: saldos y totales se calculan.
- [ ] **La pantalla**: el mes elegido arriba (lo que entró, lo que salió y el saldo), la tabla de movimientos y el formulario para agregar, editar y borrar.
- [ ] **Navegar por mes**, con el mes actual al entrar.
- [ ] **Pesos y dólares**, como en las tarjetas: cada movimiento en su moneda y los totales separados.
- [ ] **Sumarlo al backup.**

### 2. Categorías y análisis

- [ ] **Categoría en cada movimiento** (necesita `roadmap-categories.md`).
- [ ] **Gastos por categoría** del mes, en una torta, y su variación contra el mes anterior.
- [ ] **Evolución por mes**: ingresos, gastos y ahorro de los últimos meses.
- [ ] **Buscar y filtrar** la tabla por descripción, categoría, cuenta y monto.

### 3. Cuentas y tarjetas

- [ ] **Cuentas**: efectivo, banco, billetera virtual. Cada movimiento sale de una o entra a una, y cada cuenta tiene su saldo.
- [ ] **Transferencias entre cuentas**, que no son ni ingreso ni gasto.
- [ ] **Las tarjetas de crédito adentro**: los gastos de las tarjetas se ven en el mes en que vencen, y el pago del resumen no se cuenta dos veces.
- [ ] **Plata que va al portfolio**: un depósito en el portfolio es una transferencia, no un gasto.

### 4. Uso diario

- [ ] **Movimientos que se repiten** (alquiler, sueldo, suscripciones): cargarlos una vez y que aparezcan cada mes.
- [ ] **Presupuesto mensual**, total y por categoría, con su avance.
- [ ] **Importar el resumen del banco o de la billetera** (CSV) en vez de cargar movimiento por movimiento.
- [ ] **Pasar a ser el inicio** (`/`) cuando esté estable.

## Hecho

- [x] **La dirección `/expenses`**, en el menú lateral, con el aviso de que todavía no está implementado.
