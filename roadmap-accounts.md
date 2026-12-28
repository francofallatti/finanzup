# Roadmap: cuentas

Qué va a tener la pantalla de cuentas (`/accounts`) y en qué orden. La idea: una cuenta por cada lugar donde hay plata (el banco, los dólares, las inversiones, la cripto, un fondo de emergencia), cada una con su saldo, y arriba el total de todas, en pesos o en dólares, al dólar que se elija en la configuración. Hoy tiene la primera versión, las transferencias, los movimientos de cada cuenta, las cuentas atadas al portfolio, el objetivo por cuenta y la historia del total. Arriba va lo pendiente y al final lo hecho.

Es la base del gestor de gastos (`roadmap-expenses.md`) y del presupuesto (`roadmap-budget.md`): cada movimiento del gestor de gastos ya sale de una cuenta o entra a una; el presupuesto las mira para no contar la plata reservada.

## Pendiente

### 4. Más adelante

- [ ] **Otras monedas** además de pesos y dólares.

## Hecho

### 1. Primera versión

- [x] **Documento `accounts.json`**: `{ id, name, color, currency, balance, reserved? }`, con `currency` en `ARS` o `USD`. Con su validador (`isValidAccount`), su endpoint (`/api/accounts`) y sus tests.
- [x] **Los cálculos** (`utils/accounts.js`, con tests): el total, lo reservado, lo disponible y el peso de cada cuenta.
- [x] **La pantalla**: el total de todas las cuentas en pesos o en dólares (selector "USD | ARS", como en el portfolio; arranca en pesos), al dólar que se elija en la configuración (de arranque, el oficial), lo disponible y lo reservado, y una tarjeta por cuenta con su saldo y su peso en el total. Con agregar, editar y quitar.
- [x] **Cuentas reservadas** (un fondo de emergencia): suman en el total, pero no en lo disponible.
- [x] **Backup propio** (`accounts-backup-YYYY-MM-DD.csv`), con el botón "Backup" de la pantalla: exporta las cuentas y las restaura, igual que los de las otras pantallas. También lo aceptan `npm run restore` y el ejecutable.
- [x] **Una barra con el reparto del total** arriba de las cuentas: un tramo por cuenta, en su color, con la leyenda. Reemplaza la barra de cada tarjeta. El encabezado muestra "Disponible" y "Reservado" solo si hay plata reservada, y cada tarjeta lleva al costado lo que vale en la otra moneda.
- [x] **Ordenar las cuentas** arrastrando, como las categorías: "Ordenar" en la barra de la lista, y cada tarjeta se arrastra hasta su lugar. El orden se guarda (`PUT /api/accounts`).
- [x] **Ícono por cuenta**, además del color: `icon` (opcional) en `accounts.json`, uno de los íconos de las categorías. Se elige en el formulario y va en el backup.

### 2. Movimientos

- [x] **Transferencias entre cuentas**, que no son ni ingreso ni gasto (pasar plata al fondo de emergencia, comprar dólares): documento `transfers.json` (`{ id, date, fromId, toId, amount, received? }`), con su validador, su endpoint (`/api/transfers`) y sus tests. "Transferir" en la pantalla, con lo que sale y lo que llega cuando las cuentas son de monedas distintas, y la lista de transferencias con editar y borrar. Lo que tiene cada cuenta pasa a ser el saldo cargado más sus transferencias. Van en el backup de las cuentas.
- [x] **Movimientos de una cuenta**: al tocarla, un panel con lo que tiene, lo que entró y lo que salió, y cada movimiento con el saldo que dejó. Empezó con sus transferencias; después se sumaron los pagos de tarjeta y los gastos e ingresos del gestor de gastos.
- [x] **El pago de un resumen de tarjeta** sale de una cuenta: el formulario de pago pregunta de cuál (en pesos, opcional), la cuenta baja por lo pagado (los dólares, a la cotización del pago) y el pago aparece entre sus movimientos.
- [x] **Cuenta en cada movimiento** del gestor de gastos (`accountId`; empezó opcional y en pesos, hoy el formulario la exige y el movimiento va en la moneda de su cuenta): un gasto baja lo que tiene su cuenta y un ingreso lo sube, y los dos aparecen entre sus movimientos. El saldo cargado a mano queda como saldo inicial.
- [x] **Transferir al portfolio o desde él**: una transferencia hacia o desde una cuenta atada al portfolio carga sola su lado ahí: un depósito o un retiro de efectivo en la parte de acciones, y una compra o una venta de USDT en la de cripto. Entre dos cuentas en pesos pide cuántos dólares son (`usd`), con el CCL del día como guía. Editar o borrar la transferencia cambia o quita esas transacciones, y el portfolio las muestra sin lápiz ni tacho.

### 3. Con el resto de la app

- [x] **El presupuesto sobre lo disponible**: el presupuesto no cuenta la plata reservada. Lo que cada mes se pasa a una cuenta reservada se descuenta del ingreso que se reparte, y lo que entra o se gasta directo en una de esas cuentas no cuenta.
- [x] **Cuentas atadas al portfolio**: una cuenta puede tomar su saldo de una parte del portfolio (`portfolio` en `accounts.json`: acciones y efectivo, o cripto) en vez de cargarlo a mano. Se elige en el formulario ("De dónde sale el saldo"), cada parte va en una sola cuenta y el saldo sigue las cotizaciones en vivo. En pesos, se elige a qué dólar de hoy se pasa (`dollar`: CCL, MEP, oficial o blue; arranca en el CCL, el del portfolio). Sus transferencias se listan pero no lo cambian, y ni el gestor de gastos ni el pago de un resumen la ofrecen.
- [x] **El total en el inicio**: arriba del saldo del mes, el gestor de gastos muestra lo disponible en las cuentas de las que se gasta (sin las reservadas ni las atadas al portfolio), pesos y dólares por separado, con un desplegable: "Total" o una cuenta. Elegir una muestra lo que tiene y deja los totales, los gráficos y la lista en lo que pasó por ella. El total completo, con todo convertido, sigue en Cuentas.

### 4. Más adelante

- [x] **Objetivo por cuenta** (llegar a tanto en el fondo de emergencia), con su barra: se carga en el formulario de la cuenta, en su moneda, y la tarjeta muestra cuánto lleva y cuánto falta ("45% de US$5,000.00 · faltan US$2,750.00") u "Objetivo alcanzado". Va en el backup de las cuentas.
- [x] **Historia del total**: cómo fue cambiando, cuenta por cuenta: un gráfico debajo de las cuentas con lo que tuvo cada una cada día y la línea del total, reconstruido con sus transferencias, pagos y movimientos, al dólar de hoy. No incluye las cuentas atadas al portfolio, que tienen su historia en Portfolio.
