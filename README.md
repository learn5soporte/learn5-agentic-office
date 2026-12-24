# Learn5 Agentic Office

> **Oficina Agéntica de Learn5.** Interfaz de gestión de la empresa operada por
> agentes. Proyecto independiente: no vive dentro de `professor-ai-web` ni
> depende de ningún proveedor de IA para que sus datos existan.

Oficina virtual interna de Learn5. **Sprint 1** (prototipo navegable) +
**Sprint 1.1** (escena por capas sobre el render) +
**Sprint 1.2** (integración visual del kit gráfico: render limpio, personajes 3D,
estados animados y recurso móvil) + **Bloque 0 del Sprint 2** (contrato de datos
versionado, idempotencia, errores visibles y separación Demo/Real reforzada; sin
infraestructura nueva ni dependencias).

> **Qué es y qué no es.** Es una aplicación React navegable con un conjunto de
> datos de demostración. **No** está conectada a ningún sistema de Learn5: no hay
> backend, ni CRM, ni correo, ni agentes ejecutando nada. El modo Real existe y
> funciona, pero muestra «Sin datos» y «Desconectado» a propósito, porque todavía
> no hay una fuente verificada que mostrar.

## Arranque

```bash
npm install
npm run dev      # desarrollo, http://localhost:5173
npm run build    # bundle de producción en dist/
npm run preview  # sirve dist/
npm test         # 21 pruebas (vitest)
```

Node 18 o superior. No hay variables de entorno todavía; cuando exista backend
(Sprint 2) se añadirá un `.env.example` **sin secretos**, con la URL del proyecto
y la clave pública. Las credenciales de servicio nunca van en el cliente.

## La escena, por capas (Sprint 1.1 → VIS-001)

El arte parte del render del kit gráfico (1536 × 1024), retocado en VIS-001: sin
la escultura del infinito y sin morados. La escena se compone en capas
independientes sobre el mismo encuadre 3:2:

| Capa | Qué es | Dónde |
|---|---|---|
| 1 · arte | el render; `<picture>` cambia a la versión móvil bajo 680 px | `office-base.webp` · `office-mobile.webp` |
| 2 · trazas | la luz que une el núcleo con cada sala; se enciende si la sala tiene encargos | `CapaTrazas` en `Nucleo.tsx` |
| 3 · personajes | el personaje 3D del kit, uno por agente en su puesto | `CapaPersonajes.tsx` |
| 4 · rótulos | icono de la función, nombre, situación y número de tareas | `EscenaOficina.tsx` |
| 5 · hotspots | botones reales, invisibles, sobre cada sala | `EscenaOficina.tsx` |
| 6 · núcleo | el logotipo original y un anillo con un tramo por departamento; lleva a `#/trabajo` | `Nucleo.tsx` |

Debajo, ocho tarjetas dicen lo mismo con texto: función, situación y tarea.

**Actividad real.** Todo lo anterior sale de `actividadDe` (`src/office/actividad.ts`),
que solo mira las tareas del departamento. Manda lo que más atención pide:
bloqueo o fallo, espera tu decisión, en manos de alguien, en cola. Sin tareas,
«En reposo». «En manos de Claude» significa que tiene el encargo, no que esté
escribiendo en ese momento.

**Identidad.** Paleta y tipografía de learn5.pro en `tokens.css`; Plus Jakarta
Sans va incluida en el paquete, sin pedirla a terceros. Otra organización cambia
`tokens.css`, `logo-learn5.png` y, si quiere, el render.

**Calibración.** Todas las posiciones viven en `src/office/salas.ts`: `SALAS`
(hotspots), `ROTULOS`, `PUESTOS` (personajes) y `NUCLEO`, en porcentaje del
encuadre, y `TRAZAS`, en píxeles del arte. Un render nuevo con el mismo encuadre
solo obliga a recalibrar ese archivo.

**Personajes.** Cada agente es ahora el personaje del kit (`agent-idle.webp`,
una pose estática) plantado en su puesto, con los pies sobre el suelo de su
planta. La escala no es uniforme: cada departamento tiene su altura en
`ALTO_PERSONAJE`, ajustada al mobiliario de esa planta en el render — 8 % del
encuadre en Strategy, 8,5 % en las plantas intermedias, 9 % en Finance y Tech,
12 % en el lobby, que está más cerca de cámara. El ancho sale de la proporción
real del archivo (280 × 384), no de un valor a ojo.

**Estados.** Un indicador circular sobre la cabeza lleva el color del estado, y
la animación es discreta y distinta por estado: quien ejecuta respira (3,4 s,
1,2 % de escala), quien espera aprobación tiene un indicador que late despacio,
y el error parpadea en pasos. No hay sprites de caminar ni de teclear: el kit
trae una sola pose y no invento movimiento que no existe. Con movimiento
reducido activo —o `prefers-reduced-motion` en el sistema— no se mueve nada; el
color del indicador sigue diciendo lo mismo.

**El latido manda.** Un agente se pinta «ejecutando» solo si su latido está
vigente (menos de 30 min). Por eso el conjunto de demostración genera el latido
de los que ejecutan contra el reloj: si fuera una hora fija, la oficina se
apagaría sola al día siguiente. El resto del conjunto es fijo y determinista.

**Agente ↔ tarea.** El estado que se ve en la escena, en la ficha del agente y en
la tarjeta de la tarea sale del mismo dato (`tareaDeAgente`), nunca de una
animación suelta.

**Móvil.** Por debajo de 680 px los rótulos se reducen a icono y cifra; los
nombres y la situación se leen en las tarjetas de debajo.

## Estructura

```
src/
  domain/        tipos, los 8 espacios, método y capacidades
  data/          adaptador (contrato), demo.ts, real.ts, provider.tsx
  app/           Cabecera, Lateral, PanelActividad
  office/        EscenaOficina.tsx, Nucleo.tsx, actividad.ts, salas.ts
  components/    RejillaKPI, TableroTareas, TarjetaAgente, ColaAprobaciones,
                 SolicitudTrabajo, Metodo
  routes/        Lobby, Departamento
  test/          pruebas de dominio, adaptadores e interfaz
```

**Adaptadores.** `src/data/adaptador.ts` define un contrato único que implementan
`demo.ts` y `real.ts`. Conectar Supabase (u otra infraestructura) significa
escribir un tercer adaptador con ese mismo contrato: la UI no cambia.

## Los ocho espacios

Lobby (entrada) · Strategy Hub (nivel 1) · Growth Hub y Creative Studio (2) ·
Operations Center e Innovation Lab (3) · Finance Center y Tech Lab (4).

Ruta: `#/departments/:slug`. Se usa `HashRouter` para que el build funcione
servido desde cualquier subcarpeta sin configurar reescrituras en el servidor;
con dominio propio se cambia a `BrowserRouter` en `src/App.tsx`.

## Reglas respetadas del documento maestro

- **Demo vs Real**: separados por adaptador, nunca mezclados. El modo queda
  guardado en el navegador. En Real no se muestra ni una cifra inventada.
- **Indicadores**: cada uno lleva fuente, fecha de cálculo y definición; cuando
  no hay fuente dice «Sin datos» en vez de rellenar.
- **Estado de agente**: `working` solo se muestra con latido vigente (30 min);
  si caducó, pasa a «Sin estado». Nunca se deriva de una animación.
- **Aprobación humana**: envíos externos, publicaciones y decisiones sensibles
  pasan por la cola de aprobaciones. La app no ejecuta ninguna acción externa.
- **Accesibilidad**: cada sala es un `<button>` real con nombre accesible,
  alcanzable por teclado; hay enlace de salto, foco visible y conmutador de
  movimiento reducido (además de respetar `prefers-reduced-motion`).
- **Nomenclatura**: no se usa la palabra «Cerebro» (hay una prueba que lo vigila).

## Bloque 0 · lo que se endureció antes de elegir infraestructura

Son cambios que no cuestan nada ni comprometen ninguna ruta de backend.

| Qué | Dónde | Por qué |
|---|---|---|
| El build vuelve a comprobar tipos | `package.json` (`tsc -b`, sin `--noCheck`) | `--noCheck` ocultaba errores reales; al quitarlo aparecieron dos en el acto |
| Contrato de datos versionado | `CONTRATO_DATOS = '1.0.0'` en `adaptador.ts`; cada `Instantanea` lo declara | Cualquier cliente externo puede leer la versión antes de interpretar los datos |
| Identificadores únicos | `nuevoId()` con `crypto.randomUUID` y respaldo | Los `tk-n1` secuenciales colisionan en cuanto escriben dos clientes |
| Idempotencia | `crearTarea(t, idemKey)` | Un agente que reintenta no debe duplicar el registro |
| Errores visibles | `provider.tsx` + aviso con «Reintentar» | Antes, un fallo de carga dejaba la pantalla cargando para siempre y en silencio |
| Sin datos del modo anterior | la instantánea se vacía al cambiar de modo y se descarta la que no coincide | Mostrar datos de demostración mientras carga el modo Real rompe la separación estricta |

Pruebas: 35, incluidas las de contrato, idempotencia, colisión de identificadores
y la que comprueba que al pasar a Real no queda nada del conjunto de demostración
en pantalla. `npm test` las corre; `npm run typecheck` comprueba tipos sin compilar.

## Limitaciones reales de esta entrega

1. **Una sola pose de personaje.** `agent-idle.webp` es estática: lo que cambia
   entre estados es el indicador y una animación mínima, no la postura. Para
   distinguir «teclea» de «espera» de un vistazo harían falta más poses.
2. **Los personajes no están colocados sobre un escritorio concreto**, sino
   sobre la línea de suelo de cada planta, a la altura del mobiliario. Si el
   render cambia, se recalibra `PUESTOS` en `salas.ts`, sin tocar código.
3. **Sin persistencia**: lo que crees o muevas vive en memoria y se pierde al
   recargar. Es Sprint 2.
4. **Sin integraciones**: ni Gmail, ni calendario, ni redes, ni repositorio. No
   audité el repositorio de Learn5 porque no tengo acceso a él.

## Pendientes antes del Sprint 2

- Dar acceso al repositorio actual de Learn5 para auditarlo antes de decidir
  backend (el documento pide no reescribir sin auditar).
- Decidir infraestructura (Supabase u otra) y aprobar costos y accesos.
- Definir la fuente canónica de tareas, pipeline y decisiones.
