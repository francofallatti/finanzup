# Roadmap: gestor de gastos

Qué va a tener el gestor de gastos (`/`) y en qué orden. Hoy tiene los movimientos del mes, en pesos y en dólares, con su saldo, lo disponible en las cuentas (y el filtro por cuenta), tres gráficos (por día, por categoría con su variación, y la evolución por mes), la búsqueda en la lista, el formulario, los que se repiten y los pagos de las tarjetas. Arriba va lo pendiente y al final lo hecho.

Es el inicio de la app: lo que entra y lo que sale todos los días, en un solo lugar.

## Pendiente

### 4. Uso diario

- [ ] **Importar el resumen del banco o de la billetera** (CSV) en vez de cargar movimiento por movimiento.

## Hecho

- [x] **La dirección `/expenses`**, en el menú lateral.
- [x] **Pasó a ser el inicio** (`/`), primero en el menú. `/expenses` lo sigue mostrando, como cualquier dirección que no es una pantalla; el portfolio está en `/portfolio`.
- [x] **Documento de movimientos** (`movements.json`): `{ id, date, type, amount, description, categoryId? }`, con `type` en `income` o `expense`. Con su validador (`isValidMovement`), su endpoint (`/api/movements`) y sus tests. No se guarda nada derivado: saldos y totales se calculan (`utils/movements.js`).
- [x] **La pantalla**: el mes elegido arriba (lo que entró, lo que salió y el saldo), los movimientos agrupados por día y el formulario para agregar, editar y borrar.
- [x] **Navegar por mes**, con el mes actual al entrar.
- [x] **Categoría en cada movimiento**, opcional y del tipo del movimiento. Borrar una categoría en uso pregunta a dónde pasan sus movimientos, igual que con los gastos de las tarjetas.
- [x] **Gastos por categoría** del mes, en una torta, y **gastos por día**, en barras.
- [x] **Buscar y filtrar** los movimientos del mes por descripción, categoría (una principal trae sus subcategorías), cuenta y monto (desde y hasta), además de las pestañas de gastos e ingresos. Dice cuántos quedan y "Limpiar" vuelve a todos.
- [x] **Evolución por mes**: ingresos y gastos de los últimos seis meses, en barras, con la línea del ahorro (lo que entró menos lo que salió) y, debajo, cuánto se ahorró en total y por mes. Termina en el mes elegido y sigue la moneda de los gráficos.
- [x] **Variación de cada categoría** contra el mes anterior, al lado de la torta: "+50%" (rojo si se gastó más, verde si menos) o "nuevo" si el mes anterior no tuvo nada, con lo de ese mes en el `title`. Si el mes anterior no tiene gastos, no se muestra nada. Compara solo lo de esta pantalla, en la moneda del gráfico; Categorías (`/categories`) suma además las cuotas de las tarjetas.
- [x] **Cuenta en cada movimiento** (`accountId`, opcional): el formulario pregunta de qué cuenta en pesos sale el gasto o a cuál entra el ingreso, arranca con la última usada, y la cuenta sube o baja con él. Las transferencias entre cuentas están en la pantalla de cuentas.
- [x] **Categoría y cuenta obligatorias** al cargar o editar un movimiento. Los que ya estaban sin alguna de las dos se marcan con un punto ámbar en la lista.
- [x] **Pesos y dólares**, como en las tarjetas: cada movimiento en la moneda de su cuenta (`currency`) y los totales separados ("$ 150.000 y US$25.00"). Los gráficos muestran una moneda, con un selector si el mes tiene las dos.
- [x] **Las tarjetas de crédito adentro**: al pagar un resumen se elige cómo va al gestor de gastos: no va, va como un solo gasto ("Pago Visa") o va cada gasto del resumen con su categoría. Aparecen el día del pago, en pesos, y no se guardan como movimientos: se cambian desde la tarjeta.
- [x] **Backup propio** (`expenses-backup-YYYY-MM-DD.csv`), con el botón "Backup" de la lista. También lo aceptan `npm run restore` y el ejecutable.
- [x] **Plata que va al portfolio**: no es un gasto, es una transferencia a la cuenta atada al portfolio (en Cuentas), que carga sola el depósito o la compra de USDT ahí (ver `roadmap-accounts.md`).
- [x] **Movimientos que se repiten** (alquiler, sueldo, suscripciones): la casilla "Se repite todos los meses" del formulario crea una regla (`movement-recurring.json`) y el servidor carga el movimiento de cada mes, también los de los meses en que la app estuvo cerrada. Editar el último cambia lo que viene; borrar uno pregunta si deja de repetirse. Van en el backup del gestor.
- [x] **Cada día ordenado por la hora de carga**: un movimiento nuevo guarda a qué hora se cargó (`time`) y un pago de tarjeta la del pago; lo último cargado va arriba. Lo de antes cuenta como cargado a las 12:00 y sigue en el orden en que estaba.
- [x] **Duplicar un movimiento**: el botón a la izquierda del lápiz abre el formulario con todo lo del movimiento (también la fecha) y guardar agrega uno nuevo.
