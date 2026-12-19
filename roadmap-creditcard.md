# Roadmap: tarjetas de crédito

Qué falta en la pantalla de tarjetas (`/credit-card`) y en qué orden. Arriba va lo pendiente y al final lo hecho. Cómo funciona está en `CLAUDE.md`, sección "Tarjetas de crédito".

Lo que es de toda la app está en `ROADMAP.md`.

## Pendiente

### 2. Lo que quedó afuera de la imagen de referencia

- [ ] **Descargar un reporte** del gráfico de gastos.

### 3. Uso diario

- [ ] **Buscar en los gastos** (por descripción, por monto), ahora que la tabla muestra solo el resumen abierto.
- [ ] **Importar resúmenes de otros bancos y en CSV.** Hoy lee el PDF de Visa y de Mastercard del Banco Galicia (`readStatement`): otro formato es otro lector que entregue las mismas filas.
- [ ] **Los impuestos y las percepciones de un resumen importado**: hoy vienen como una fila más, sin tildar, y se elige cuáles cargar. Falta pulir: una categoría propia y recordar cuáles se cargan siempre.
- [ ] **Aviso al pasar el límite** al cargar un gasto. Hoy se puede cargar igual y la barra queda en rojo.

### 5. No necesario ahora (a futuro)

- [ ] **Intereses del saldo financiado.** Lo que queda sin pagar de un resumen pasa al siguiente, pero los intereses hay que cargarlos a mano como un gasto. Falta estimarlos (con la tasa de la tarjeta) o un tipo de gasto propio para ellos.
- [ ] **Cuotas con interés.** Hoy el total se divide en partes iguales: no hay forma de cargar un plan con recargo salvo poniendo el total ya financiado.

## Hecho

### Primera versión

- [x] **Pantalla en `/credit-card`**, con el estilo del portfolio. El home sigue siendo el portfolio.
- [x] **Tarjetas.** Agregar, editar y quitar, con nombre, límite, color y los últimos 4 dígitos (opcionales). Se ven apiladas, con el marco vacío para sumar otra, y un botón las despliega todas.
- [x] **Límite en uso.** Una barra que se va llenando: del total, o de la tarjeta elegida. Desplegadas, cada tarjeta tiene la suya. Se pone roja desde el 90%.
- [x] **Gráfico de gastos** por día, por mes o por año. Por mes y por año muestra las cuotas que caen en cada período, y las que todavía no vencieron van en línea punteada.
- [x] **Tabla de gastos**, con fecha, descripción, tarjeta, cuotas, monto y lo que resta pagar. Se agregan, editan y borran, y se filtran por tarjeta.
- [x] **Cuotas.** Un gasto se carga con su total y la cantidad de cuotas; cada una cae en un mes.
- [x] **Día de cierre y de vencimiento por tarjeta.** Lo comprado después del cierre entra en el resumen siguiente, y cada cuota se da por pagada cuando pasa su vencimiento. "Vence este mes" y "Vence el mes que viene" salen de esas fechas, igual que el gráfico por mes. Una tarjeta sin esos días sigue como antes: cada cuota vence a fin de mes.
- [x] **Fechas reales de cada resumen.** El banco corre el cierre y el vencimiento unos días cada mes: en el formulario de la tarjeta se corrigen las fechas del resumen del mes pasado, de este y del que viene. Los que no se cargan siguen estimados con los días fijos.
- [x] **Aviso de fechas estimadas.** El panel de tarjetas avisa mientras el resumen abierto, o el que cerró y todavía no venció, sigue con fechas estimadas (hoy, un punto amarillo en la rueda, y un calendario al lado de esa tarjeta para cargarlas). En el formulario de la tarjeta, "Ver resúmenes anteriores" deja corregir los más viejos que el del mes pasado.
- [x] **Los resúmenes cerrados no se mueven.** Cambiar el día de cierre o de vencimiento de una tarjeta vale para los resúmenes abiertos: los que ya cerraron quedan guardados con las fechas que tenían, así los gastos viejos no cambian de resumen.
- [x] **Gastos en dólares.** Un gasto se carga en pesos o en dólares. Los de dólares se ven en dólares en la tabla y cuentan en pesos, al dólar tarjeta de hoy, en el límite y el gráfico.
- [x] **Pago mínimo o parcial.** El pago de un resumen se carga en un formulario: fecha, todo o una parte (o nada). Lo que queda sin pagar pasa al resumen siguiente, sigue ocupando límite y se ve como saldo financiado.
- [x] **Dólar de cada resumen.** Los dólares de un resumen quedan en dólares; al pagarlo se elige a cuál se pagaron (tarjeta, oficial u otro) y se guarda la cotización, que se puede corregir. Los resúmenes viejos sin pago cargado usan el dólar del día de su vencimiento, y lo que falta pagar, el de hoy. Cada tarjeta elige cuál usa mientras tanto.
- [x] **Historial de resúmenes.** "Resúmenes" lista los que ya cerraron: cuánto sumó cada uno en pesos y en dólares, cómo se pagó, a qué dólar y cuánto fue todo en pesos.
- [x] **Pesos y dólares separados.** Lo que se debe se ve por moneda, como en el resumen del banco: "$ 150.000 y US$25.00". Los dólares se pasan a pesos solo para medir el límite y en el gráfico.
- [x] **Pagar un resumen antes del vencimiento.** Un resumen que ya cerró se marca como pagado y deja de ocupar límite desde ese día, sin esperar al vencimiento. Lo comprado después del cierre sigue en el resumen que viene.
- [x] **Backup de las tarjetas.** El botón "Backup" de la tabla de gastos descarga un CSV con las tarjetas y sus gastos, y restaura desde uno. Es aparte del backup del portfolio: cada pantalla tiene el suyo y ninguno toca los datos del otro.
- [x] **Un enlace entre las dos pantallas.** El menú lateral, igual en las dos, lleva de una a otra.
- [x] **Datos aparte**: `cards.json` y `card-expenses.json`, sin tocar los del portfolio.
- [x] **La pantalla en el `README.md`**: qué hace y su backup.

### 1. Para que los números coincidan con el resumen

- [x] **"PERCEP.AFIP RG 4815 30%": no sumar.** Al importar un resumen, los impuestos y las percepciones vienen como una fila más, sin tildar: no se suman salvo que se elijan.

### 2. Lo que quedó afuera de la imagen de referencia

- [x] **Límite de gasto mensual**, con su barra de avance (empezó como un anillo): un tope propio para lo que se compra con las tarjetas en el mes, aparte del límite del banco. Es uno solo para todas las tarjetas, en pesos; cuenta cada compra entera el mes en que se hace, aunque sea en cuotas. La barra se pone roja al pasarse y dice cuánto queda o por cuánto se pasó. Va en el backup de las tarjetas.

### 3. Uso diario

- [x] **Pagar los dólares de un resumen desde una cuenta en dólares**: el formulario de pago elige si salen de la cuenta en pesos, a una cotización, o en dólares de una cuenta en dólares; las cuentas y el gestor de gastos los llevan en dólares.
- [x] **Aviso de posible gasto duplicado** (issue #3): al cargar un gasto igual a otro del mismo mes en la misma tarjeta (mismo monto y moneda), pregunta antes de guardarlo.
- [x] **La tabla de gastos por resumen**: muestra solo el resumen abierto, con la cuota que cada gasto tiene en él y el total al pie para compararlo con el PDF. Los anteriores se ven en "Resúmenes", que con todas las tarjetas tiene una pestaña por tarjeta, y su ojo los muestra en la tabla.
- [x] **El pago de un resumen siempre va al gestor de gastos**: sin "No lo paso"; se elige un solo gasto o el detalle.
- [x] **Un resumen pagado sale de "Resúmenes para pagar"**: la franja queda solo para lo que falta pagar (y el saldo financiado); el pago se ve y se edita en "Resúmenes".
- [x] **La cuenta del pago de un resumen es obligatoria**: ya no está "Ninguna: no lo descuento de una cuenta". Un pago nuevo arranca en la cuenta principal en pesos (la primera que no es reservada) y, sin ninguna cuenta en pesos, manda a crearla.
- [x] **Devoluciones y reintegros**: un gasto con monto negativo, que se carga desde el formulario ("Compra | Devolución") y resta del resumen, del límite, de lo gastado en el mes y de su categoría. Al importar un resumen, una devolución (y la de una percepción, "DEV PER…") se lee como un renglón más, en negativo.
- [x] **Gastos que se repiten** (suscripciones, débitos automáticos): se marcan con "Se repite todos los meses" y la app carga uno cada mes, en su día, también los de los meses en que estuvo cerrada. Cada mes es un gasto aparte: cambiar el precio en el último vale para lo que viene y no toca los anteriores. Al borrar uno pregunta si es solo ese o si no se repite más.
- [x] **Los gastos que se repiten en "Vence el mes que viene".** Lo que las suscripciones van a cargar de acá a fin del mes que viene ya cuenta en "Vence este mes" y "Vence el mes que viene", cada cargo en el resumen que le toca. No ocupa límite ni aparece en la tabla hasta que llega su día.
- [x] **Recordar la vista del gráfico** (día, mes o año) y la tarjeta elegida entre visitas, en el navegador.
- [x] **Carrusel de tarjetas y pantalla que no se mueve** (issue #1 del repo público): los botones redondos debajo de la tarjeta pasan a la anterior y a la siguiente (todas, cada una, y de vuelta a todas); la lista para editar y quitar se abre con la rueda del encabezado ("Configuración de tarjetas"), en un formulario aparte (`ManageCardsModal`). El gráfico de gastos ya no se estira con el panel, y las columnas de la tabla de gastos tienen ancho fijo.
- [x] **Tarjetas como un mazo animado**: se pasa de una a otra deslizando la de arriba (o con las flechas), que al pasar el mouse se levanta, se inclina y brilla. Cada tarjeta lleva chip, contactless y el logo de su marca (Visa, Mastercard o American Express: se elige en su formulario o sale del nombre), y una de color oscuro tiene texto claro y más reflejo.
- [x] **Importar el resumen** del banco: "Importar resumen", en la barra de la tabla, lee el PDF (Visa y Mastercard del Banco Galicia) sin que salga de la compu y muestra cada consumo con la descripción con la que se guarda (por los nombres de comercios), su categoría (por las palabras clave) y su cuota, todo editable antes de confirmar. Una cuota se carga como su compra entera, en su fecha. Los impuestos y las percepciones vienen como una fila más, sin tildar. Marca lo ya importado (por comprobante y día) y lo parecido a algo cargado a mano (mismo día y monto, sin mirar los centavos ni el último dígito en pesos), que arranca sin tildar y dice a cuál se parece, carga las fechas de cierre y vencimiento que trae el resumen y recuerda las descripciones corregidas.

### 4. Calidad técnica

- [x] **Tests de componentes**, con Testing Library sobre jsdom: todos los de la pantalla (las tarjetas y su límite, el formulario de una tarjeta con sus resúmenes, el de un gasto, la tabla, el pago de un resumen, los resúmenes cerrados, el aviso al borrar un gasto que se repite, el selector del gráfico) y el botón de dos clics.
