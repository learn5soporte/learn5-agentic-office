# Learn5 Agentic Office

> **Oficina Agéntica de Learn5.** Interfaz de gestión de la empresa operada por
> agentes. Proyecto independiente: no vive dentro de `professor-ai-web` ni
> depende de ningún proveedor de IA para que sus datos existan.

Oficina virtual interna de Learn5. **Sprint 1** (prototipo navegable) +
**Sprint 1.1** (escena por capas sobre el render) +
**Sprint 1.2** (integración visual del kit gráfico: render limpio, personajes 3D,
estados animados y recurso móvil) + **Bloque 0 del Sprint 2** (contrato de datos
versionado, idempotencia y errores visibles; sin
infraestructura nueva ni dependencias).

> **Qué es y qué no es.** La oficina abre con los datos reales de quien la usa:
> los encargos que crea en `#/trabajo`. Sin encargos está vacía y cuenta cero; no
> incluye datos de demostración. **No** hay servidor, ni CRM, ni correo, ni
> agentes ejecutando nada por su cuenta. Los detalles, en
> [orquestador/README.md](orquestador/README.md).

## Arranque

```bash
npm install
npm run dev      # desarrollo, http://localhost:5173
npm run build    # bundle de producción en dist/
npm run preview  # sirve dist/
npm test         # vitest
```

Node 18 o superior. No hay variables de entorno todavía; cuando exista backend
(Sprint 2) se añadirá un `.env.example` **sin secretos**, con la URL del proyecto
y la clave pública. Las credenciales de servicio nunca van en el cliente.

## La oficina en 3D isométrico (HQ-002)

La sede es circular: siete departamentos y la recepción alrededor de un atrio.
Cada departamento tiene además su propio espacio, y cada una de las 26
especialidades, un personaje propio. Todo está modelado desde cero con código en
`arte/` y se convierte en imágenes; la aplicación no dibuja 3D en el navegador.

La escena (`src/office/EscenaOficina.tsx`) se compone en capas sobre un encuadre 3:2:

| Capa | Qué es | Dónde |
|---|---|---|
| 1 · arte | el render; `<picture>` cambia a uno más ligero bajo 680 px | `assets/hq/sede.webp` |
| 2 · suelos | la planta de cada sala; se tiñe si tiene encargos o si se señala | `SEDE.suelos` |
| 3 · trazas | la luz que une el atrio con cada sala | `CapaTrazas` en `Nucleo.tsx` |
| 4 · personajes | uno por especialidad | `Figura.tsx` |
| 5 · zonas | botones reales con la forma de cada sala | `EscenaOficina.tsx` |
| 6 · atrio | el logotipo original y un anillo con un tramo por sala; lleva a `#/trabajo` | `Nucleo.tsx` |
| 7 · rótulos | función, nombre, situación y número de tareas | `rotulos.ts` |

`SalaDepartamento.tsx` hace lo mismo con el espacio de un departamento: cada
personaje es un enlace a la ficha de su especialidad (`#/agentes/:rol`).

**El movimiento es un dato.** Un personaje solo se mueve si su ficha está en
`trabajando`, es decir, si quien ejecuta el encargo avisó hace poco en la bandeja
de que empezaba. En los demás estados está quieto, con una marca y un aro del
color del estado. Sin encargos no lleva marca: es una especialidad configurada,
no una sesión de IA conectada. Con movimiento reducido no se mueve nada.

**La situación de una sala** sale de `actividadDe` (`src/office/actividad.ts`), que
solo mira sus tareas: bloqueo, espera tu decisión, en manos de alguien, en cola.
«En manos de Claude» significa que tiene el encargo, no que esté escribiendo.

**Rehacer el arte.** Hace falta Python 3.13 y `pip install bpy pillow numpy`, sin
ningún servicio de pago:

```bash
cd arte && mkdir -p /tmp/arte
python sede.py /tmp/arte      # la sede
python salas.py /tmp/arte     # los siete espacios
python figuras.py /tmp/arte   # los 26 personajes: quieto, gesto y retrato
python montar.py /tmp/arte ../src/assets/hq ../src/office/planos.json
```

Conviene lanzarlos de uno en uno: dos a la vez se estorban. `montar.py` escribe
también `planos.json`, con la posición de cada personaje, suelo y traza, así que
mover un mueble no obliga a recalibrar nada a mano. `PRUEBA=1` hace renders
rápidos.

**Otra organización** cambia los colores en `arte/base.py` y `tokens.css`, el
logotipo `logo-learn5.png`, el mobiliario en `arte/salas.py` y los personajes en
`ELENCO` (`arte/personajes.py`): ropa, pelo, piel, herramienta y postura.

**Identidad.** Paleta y tipografía de learn5.pro en `tokens.css`; Plus Jakarta
Sans va incluida en el paquete, sin pedirla a terceros.

**El latido manda.** Un agente se pinta «ejecutando» solo si su latido está
vigente (menos de 30 min). En modo manual nadie envía latidos: quien tomó un
encargo figura «con encargo», que es lo único que se sabe.

**Móvil.** Por debajo de 680 px los rótulos se reducen a icono y cifra; los
nombres y la situación se leen en las tarjetas de debajo.

## Estructura

```
src/
  domain/        tipos, los 8 espacios, método y capacidades
  data/          adaptador (contrato), instantanea.ts (indicadores), real.ts, provider.tsx
  app/           Cabecera, Lateral, PanelActividad
  office/        la sede, las salas, los personajes y sus posiciones
  components/    RejillaKPI, TableroTareas, TarjetaAgente, ColaAprobaciones,
                 SolicitudTrabajo, Metodo
  manual/        oficina de verdad: base, guardado y bandeja de Notion
  routes/        Lobby, Departamento, Especialidad (ficha), Agentes, Trabajo
  test/          pruebas de dominio, adaptadores e interfaz
arte/            el código 3D que genera las imágenes de la oficina
```

**Adaptadores.** `src/data/adaptador.ts` define un contrato único. Lo
implementan `real.ts` y, solo en las pruebas, `src/test/datos-ejemplo.ts`. Conectar Supabase (u otra infraestructura) significa
escribir otro adaptador con ese mismo contrato: la UI no cambia.

## Los ocho espacios

Lobby (entrada) · Strategy Hub (nivel 1) · Growth Hub y Creative Studio (2) ·
Operations Center e Innovation Lab (3) · Finance Center y Tech Lab (4).

Ruta: `#/departments/:slug`. Se usa `HashRouter` para que el build funcione
servido desde cualquier subcarpeta sin configurar reescrituras en el servidor;
con dominio propio se cambia a `BrowserRouter` en `src/App.tsx`.

## Reglas respetadas del documento maestro

- **Solo datos reales**: ni una cifra inventada. Los datos de ejemplo viven en las
  pruebas y no entran en lo que se publica.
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
| Contrato de datos versionado | `CONTRATO_DATOS` en `adaptador.ts`; cada `Instantanea` lo declara | Cualquier cliente externo puede leer la versión antes de interpretar los datos |
| Identificadores únicos | `nuevoId()` con `crypto.randomUUID` y respaldo | Los `tk-n1` secuenciales colisionan en cuanto escriben dos clientes |
| Idempotencia | `crearTarea(t, idemKey)` | Un agente que reintenta no debe duplicar el registro |
| Errores visibles | `provider.tsx` + aviso con «Reintentar» | Antes, un fallo de carga dejaba la pantalla cargando para siempre y en silencio |

`npm test` las corre; `npm run typecheck` comprueba tipos sin compilar.

## Limitaciones reales de esta entrega

1. **Una postura y un gesto por personaje.** Cada uno tiene su postura quieta y un
   gesto de trabajo; no caminan ni se sientan.
2. **El movimiento depende de un aviso.** Si ChatGPT o Claude no escriben en la
   bandeja que empezaron, el personaje sigue quieto aunque estén trabajando.
3. **Para una sola persona**: los datos se guardan en el navegador, o en la cuenta
   de Claude si se abre como artefacto. Un equipo necesita Supabase.
4. **Sin más integraciones que Notion**: ni Gmail, ni calendario, ni redes, ni repositorio. No
   audité el repositorio de Learn5 porque no tengo acceso a él.

## Pendientes antes del Sprint 2

- Dar acceso al repositorio actual de Learn5 para auditarlo antes de decidir
  backend (el documento pide no reescribir sin auditar).
- Decidir infraestructura (Supabase u otra) y aprobar costos y accesos.
- Definir la fuente canónica de tareas, pipeline y decisiones.
