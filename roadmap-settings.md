# Roadmap: configuración

Qué va a tener la pantalla de configuración (`/settings`) y en qué orden. La idea: un solo lugar para lo que hoy está repartido por la app (la key de Finnhub en el menú, un botón "Backup" en cada pantalla, las preferencias que cada pantalla recuerda por su lado) y para lo que vale para toda la app. Por ahora tiene los backups (el de cada pantalla, el de toda la app y el automático), las conexiones y la key de Finnhub, el dólar del total de las cuentas y el de una tarjeta nueva, los nombres de comercios, empezar de cero, el historial de cambios, las copias anteriores, importar de otra app, las categorías de arranque y la versión; lo demás sigue repartido. Arriba va lo pendiente y al final lo hecho.

Lo de abajo son sugerencias para ir eligiendo: nada está decidido.

## Pendiente

### 2. Monedas y dólar

- [ ] **La moneda de arranque** de cada pantalla (USD o ARS). Hoy cada una recuerda la última elegida en el navegador (`localStorage`), y en uno nuevo vuelve a la de fábrica.
- [ ] **Una sola moneda para ver todo** (está en `ROADMAP.md`): que el selector USD | ARS valga para toda la app.

### 3. Preferencias de la app

- [ ] **Las preferencias con los datos, no con el navegador**: la moneda, el menú abierto o cerrado, el orden de la tabla, "Top 5 | Todos", el último color y la fecha del último backup viven en `localStorage`, así que no viajan a otra compu ni entran en un backup. Pasarlas a `settings.json`.
- [ ] **Pantalla de inicio**: elegir cuál se abre en `/` (hoy es siempre el gestor de gastos).
- [ ] **Qué pantallas se ven en el menú** y en qué orden, para esconder las que no se usan.
- [ ] **Volver a los valores de fábrica**: borrar lo recordado en el navegador.
- [ ] **Tema**: hoy solo hay tema oscuro.

### 4. Datos

- [ ] **Dónde están los datos**: la carpeta (`src/data/` o `data/` al lado del ejecutable) y cuánto hay en cada documento.
- [ ] **Importar de otra app, lo que falta**: crear una subcategoría desde un tag, guardar el comentario de una transferencia y leer el export de otras apps. Decidir qué hacer con cada movimiento se descartó: con miles de filas no se puede revisar una por una; para eso están el rango de fechas y los parecidos.

### 5. Acerca de

- [ ] **Enlaces a los roadmaps** o a un resumen de lo que viene.

## Hecho

### 1. Lo que ya existe, en un solo lugar

- [x] **Borrar copias anteriores** desde "Copias anteriores": cada una con su tacho, y "Dejar solo las 5 más nuevas" cuando hay más.
- [x] **La pantalla en el menú** ("Configuración", `/settings`). Al principio avisaba que no estaba implementada.
- [x] **Los backups juntos**: exportar y restaurar el de cada pantalla (portfolio, tarjetas, categorías, cuentas, gestor de gastos) desde una sola lista, con la fecha del último que se descargó y un aviso si los datos cambiaron desde entonces. Los botones "Backup" de cada pantalla quedaron.
- [x] **Un backup de toda la app**: "Descargar todo" baja un solo archivo con las seis pantallas y "Restaurar todo" lo restaura, mostrando antes qué cambia en cada una. El presupuesto, que no entraba en ninguno, tiene su fila en la lista.
- [x] **La key de Finnhub**: cargarla, cambiarla o quitarla desde acá, en la fila de Finnhub. El botón del menú del portfolio quedó.
- [x] **Estado de las conexiones** (Binance, Finnhub, Yahoo, dolarapi, argentinadatos): todas juntas, con para qué se usa cada una y si responde ahora; "Probar de nuevo" las vuelve a consultar.
- [x] **Sin recuadro**: las secciones son listas apoyadas sobre el fondo, como la tabla del portfolio, y el backup completo es la primera fila de la lista.

### 2. Monedas y dólar

- [x] **Elegir el dólar** con el que se suma el total de las cuentas: oficial (el de arranque), CCL, MEP o blue. Se elige acá, en "Monedas y dólar", y se recuerda en el navegador; la pantalla de cuentas muestra al lado de "USD | ARS" cuál es y a cuánto está. Es también el del "≈" de cada cuenta y el de la guía al transferir entre monedas.
- [x] **El dólar de arranque de una tarjeta nueva** (tarjeta u oficial): "Dólar de una tarjeta nueva", en "Monedas y dólar". Se recuerda en el navegador y el formulario de una tarjeta nueva arranca con él; las que ya están no cambian.

### 4. Datos

- [x] **Empezar de cero**: vaciar una pantalla, varias o toda la app, que quedan como en una app recién instalada. Antes guarda una copia en `backups/`, como hace la restauración, y avisa si hay cambios que no están en ningún backup descargado.
- [x] **Copias anteriores**: la lista de lo que reemplazó cada restauración, importación y vaciado (`backups/`), con su fecha, su motivo y cuánto tenía, y volver a una en dos clics. Volver guarda antes lo que hay, así se deshace.
- [x] **Importar de otra app** (primera versión, para probar con datos reales): el `.xlsx` que exporta "Gestor de gastos: Ingresos", con sus gastos, ingresos y transferencias. Tres vistas: a qué categoría va cada categoría y cada tag, a qué cuenta va cada cuenta (o si se ignora), y la revisión, con los gastos que se parecen a uno de una tarjeta o a un movimiento ya cargado sin tildar. Se guarda como una restauración, con copia en `backups/`. Los tags se mapean dentro de cada categoría, se elige con cuánto queda cada cuenta (con la historia, como está hoy u otro monto) y avisa qué parecidos, si quedan afuera, no salen de ninguna cuenta. Se puede importar solo un rango de fechas ("Desde" y "Hasta"), y el formulario tiene tests.
- [x] **Historial de cambios**: cada cosa que se agrega, edita o borra queda anotada en palabras ("Se borró el gasto «Gimnasio» ($ 8.500 · 12/08/2026 · Salud · Banco)") en `changelog.txt`, al lado de los datos, y "Datos" → "Historial de cambios" muestra los últimos 30 días, lo más nuevo arriba, con filtros (agregados, editados, borrados) y buscador. Es solo para mirar, pero lo borrado y lo editado guardan cómo estaban.
- [x] **Categorías de arranque**: la configuración dice cuáles de las de fábrica faltan y las vuelve a crear, sin tocar las que hay. Una que se renombró no vuelve duplicada.

### 5. Acerca de

- [x] **Versión de la app** y enlace a la última publicada: la configuración muestra la versión del ejecutable y avisa si en GitHub hay una más nueva. Cada Release lleva su versión adentro.

### 6. Importación

- [x] **Gestionar descripción** (los nombres de comercios), en la sección "Tarjetas de crédito": una lista donde cada comercio tiene el nombre con el que se guarda y los textos con los que lo trae el resumen ("UBER", "UBR PENDING" → "Uber"). Un texto coincide si contiene alguno, sin mirar mayúsculas ni acentos, y gana el más largo. Con "Probar" se pega un texto del resumen y se ve cómo quedaría. Van en el backup de las categorías. Los usa la importación de resúmenes (`roadmap-creditcard.md`).
- [x] **Guardar una descripción desde la vista previa de una importación**: la que se escribe sobre un texto del resumen queda como comercio nuevo, o como un texto más del que ya tiene ese nombre ("Recordar las descripciones que cambié").
