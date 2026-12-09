# Roadmap: cuentas

Qué va a tener la pantalla de cuentas (`/accounts`) y en qué orden. La idea: una cuenta por cada lugar donde hay plata (el banco, los dólares, las inversiones, la cripto, un fondo de emergencia), cada una con su saldo, y arriba el total de todas, en pesos o en dólares, al dólar oficial. Hoy tiene la primera versión. Arriba va lo pendiente y al final lo hecho.

Es la base del gestor de gastos (`roadmap-expenses.md`) y del presupuesto (`roadmap-budget.md`): cada movimiento va a salir de una cuenta o entrar a una.

## Pendiente

### 3. Con el resto de la app

- [ ] **Cuentas atadas al portfolio**: que la cuenta de inversiones y la de cripto tomen su saldo del valor del portfolio (acciones y efectivo, cripto) en vez de cargarlo a mano.
- [ ] **El presupuesto sobre lo disponible**: que el presupuesto no cuente la plata reservada.
- [ ] **El total en el inicio**, cuando el gestor de gastos pase a ser el inicio.

### 4. Más adelante

- [ ] **Historia del total**: cómo fue cambiando, cuenta por cuenta.
- [ ] **Objetivo por cuenta** (llegar a tanto en el fondo de emergencia), con su barra.
- [ ] **Otras monedas** además de pesos y dólares.
- [ ] **Detalle** pulir detalle de una cuenta.

## Hecho

### 1. Primera versión

- [x] **Documento `accounts.json`**: `{ id, name, color, currency, balance, reserved? }`, con `currency` en `ARS` o `USD`. Con su validador (`isValidAccount`), su endpoint (`/api/accounts`) y sus tests.
- [x] **Los cálculos** (`utils/accounts.js`, con tests): el total, lo reservado, lo disponible y el peso de cada cuenta.
- [x] **La pantalla**: el total de todas las cuentas en pesos o en dólares (selector "USD | ARS", como en el portfolio; arranca en pesos), al dólar oficial, lo disponible y lo reservado, y una tarjeta por cuenta con su saldo y su peso en el total. Con agregar, editar y quitar.
- [x] **Cuentas reservadas** (un fondo de emergencia): suman en el total, pero no en lo disponible.
- [x] **Backup propio** (`accounts-backup-YYYY-MM-DD.csv`), con el botón "Backup" de la pantalla: exporta las cuentas y las restaura, igual que los de las otras pantallas. También lo aceptan `npm run restore` y el ejecutable.
- [x] **Una barra con el reparto del total** arriba de las cuentas: un tramo por cuenta, en su color, con la leyenda. Reemplaza la barra de cada tarjeta. El encabezado muestra "Disponible" y "Reservado" solo si hay plata reservada, y cada tarjeta lleva al costado lo que vale en la otra moneda.
- [x] **Ordenar las cuentas** arrastrando, como las categorías: "Ordenar" en la barra de la lista, y cada tarjeta se arrastra hasta su lugar. El orden se guarda (`PUT /api/accounts`).
- [x] **Ícono por cuenta**, además del color: `icon` (opcional) en `accounts.json`, uno de los íconos de las categorías. Se elige en el formulario y va en el backup.

### 2. Movimientos

- [x] **Transferencias entre cuentas**, que no son ni ingreso ni gasto (pasar plata al fondo de emergencia, comprar dólares): documento `transfers.json` (`{ id, date, fromId, toId, amount, received? }`), con su validador, su endpoint (`/api/transfers`) y sus tests. "Transferir" en la pantalla, con lo que sale y lo que llega cuando las cuentas son de monedas distintas, y la lista de transferencias con editar y borrar. Lo que tiene cada cuenta pasa a ser el saldo cargado más sus transferencias. Van en el backup de las cuentas.
- [x] **Movimientos de una cuenta**: al tocarla, un panel con lo que tiene, lo que entró y lo que salió, y cada movimiento con el saldo que dejó. Hoy son sus transferencias; los ingresos y gastos se suman con "Cuenta en cada movimiento".
- [x] **El pago de un resumen de tarjeta** sale de una cuenta: el formulario de pago pregunta de cuál (en pesos, opcional), la cuenta baja por lo pagado (los dólares, a la cotización del pago) y el pago aparece entre sus movimientos.
- [x] **Cuenta en cada movimiento** del gestor de gastos (`accountId`, opcional, en pesos): un gasto baja lo que tiene su cuenta y un ingreso lo sube, y los dos aparecen entre sus movimientos. El saldo cargado a mano queda como saldo inicial.
