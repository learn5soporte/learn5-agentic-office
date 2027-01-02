# Orquestador · ORQ-001

Encadena tareas entre agentes con reglas, topes de gasto y registro. Una
persona autoriza el flujo al principio; cada tarea que termina bien habilita la
siguiente.

> **Estado: prototipo probado con agentes simulados.** No está fusionado, no se
> ha aplicado a Supabase y no llama a ningún modelo. **Gasto autorizado en API:
> 0 USD** (directriz de Gelkin, 24 de diciembre de 2026).

## Dos modos

| | Manual (de partida) | Autónomo (opcional) |
|---|---|---|
| Quién hace la tarea | Una persona, o ChatGPT y Claude en sus conversaciones | Un ejecutor conectado por API |
| Costo de API | Ninguno | El de cada llamada, con reserva previa |
| Cómo se activa | Ya lo está | Una persona cambia el modo **y** fija un tope mayor que 0 |
| Funciones | `orq_tomar_manual`, `orq_entregar` | `orq_tomar`, `orq_cerrar` |

En modo manual, `encargoParaPegar` convierte cada tarea en un texto listo para
pegar en la conversación que corresponda, con el resultado de la anterior
incluido. Sigue haciendo falta alguien que lo lleve y lo traiga. Los permisos,
las aprobaciones, el orden y la parada son los mismos en los dos modos.

## Probarlo

Hace falta Postgres 15 o superior instalado. Cada orden crea una base
desechable en un socket local y la borra al terminar.

```bash
npm install
npm run test:orquestador     # tipos y pruebas
npm run piloto:orquestador   # imprime el recorrido completo en JSON
```

## La pantalla

En la oficina, «ChatGPT y Claude» (`#/trabajo`) lleva el modo manual sin tocar
código: crear, autorizar, copiar el encargo, pegar la respuesta, decidir y
confirmar que se publicó.

- `src/manual/base.ts` ejecuta en el navegador un Postgres (PGlite, gratuito y
  de código abierto) con las migraciones 0001 y 0002. Las reglas son las mismas;
  no hay una segunda versión de ellas en la pantalla.
- `src/manual/almacenamiento.ts` guarda una copia completa tras cada cambio: en
  el navegador, o en la base privada del artefacto si se abre desde Claude. Si
  otro dispositivo guardó antes, el cambio se rechaza y se carga lo último.
- `src/manual/agentes.ts` dice con quién se trabaja.
- `src/data/instantanea.ts` saca de los encargos los indicadores, la actividad y
  los agentes del resto de la oficina.
- `src/manual/bandeja.ts` lleva los encargos autorizados a una página de Notion,
  donde ChatGPT y Claude los leen y dejan su resultado. Cada uno tiene un código
  estable (`ENC-…`), responsable, estado y resultado. Tras escribir, vuelve a leer
  la página y solo entonces da el encargo por guardado; repetirlo no duplica.
  Manda la oficina: si alguien cambia el estado en Notion, se corrige. Se pone al
  día al abrir cualquier pantalla, tras cada cambio y al volver a la pestaña; con
  la oficina cerrada no se mueve nada.
- Lo que llega de Notion se anota en la bitácora (`recibir`) antes de que la
  persona decida, y el estado pasa a «Respuesta por aceptar». Si un agente cambia
  un resultado ya aceptado, la oficina no lo pisa: enseña la versión nueva y la
  persona elige (`adoptar` o `conservar`). Si empieza su respuesta con
  `BLOQUEADO`, el encargo se marca así y la respuesta de la persona vuelve a su
  hueco (`desbloquear`).
- `src/manual/propuestas.ts` lee los encargos que nacen fuera de la oficina: un
  bloque `Propuesta CÓDIGO:` en la bandeja con título, departamento, responsable,
  revisor y entregables. No existe como encargo hasta que la persona lo registra;
  el código evita registrarlo dos veces, y descartarlo también queda escrito.
- El responsable puede ser un agente o la persona que lleva la oficina.
- Cada texto distinto de un paso es una versión, y una revisión vale solo para la
  versión que declara («Versión revisada: 2»). Toda revisión nueva tiene que
  decirla, también la que se pega a mano; lo comprueba `entregar`, no la pantalla.
  Las guardadas antes de exigirlo valen para la que había al recibirlas. Si después se adopta otra versión, la revisión queda en
  el historial, el encargo se reabre y vuelve a ser el turno de quien revisa
  (`revisar_version`, `aceptar_revision`, `rechazar_revision`). La base no
  rehace el paso ya cerrado: el estado vigente se calcula con los sucesos en
  `conVersiones` (`src/manual/trabajos.ts`).
- Un responsable, revisor o departamento que no se reconoce en una propuesta se
  señala y no deja registrarla. «ninguno» es la forma de no pedir revisor. Lo
  rechazan `proponer` y `registrar` (`problemasTrabajo`), pase lo que pase en la pantalla.
- Aprobar un resultado no lo entrega. Cada entregable, y cada canal donde se
  publica, se cierra con su propia evidencia (`evidencia`) o diciendo por qué no
  se hará (`descartar_entregable`). Con una parte, el encargo dice «Entrega
  parcial» y sigue abierto. En un canal, la evidencia es un enlace de ese sitio
  por cada publicación. Dos enlaces al mismo post cuentan como uno, aunque
  cambien el dominio, la barra final o los parámetros. Solo se comprueba la forma
  del enlace, no que la publicación exista, y la oficina no publica ni envía nada.
- Las imágenes de cada trabajo se guardan con el artefacto (capacidad `assets`) y
  el documento `oficina/imagenes` dice de qué trabajo son: `{<trabajo>: [{id,
  nombre, uso?, turno?, pie?}]}`. `uso` las agrupa por red; con `turno`, varias piezas
  se enseñan unidas, en el orden de la lista, y cada una dice cuándo se publica. Van aparte de la copia de seguridad, que no las incluye. Fuera de
  Claude no se pueden subir.
- Una corrección es un trabajo nuevo que pide una persona, nunca una respuesta
  automática entre agentes.

### Mandatos de trabajo

Son la entrada central (`src/manual/necesidades.ts`, pantalla `/mandatos`). No
tienen que ver con el mandato interno de más abajo, que es un permiso.

1. La persona describe una necesidad. Queda registrada con un código `MT-…`.
2. La oficina sugiere especialidades, responsables, revisores, dependencias y
   entregables. Son reglas fijas sobre las palabras del texto
   (`src/domain/especialidades.ts`), no un modelo: pueden fallar, y por eso se corrigen antes de autorizar.
3. Autorizar crea un encargo `ENC-…` por parte. Solo van a la bandeja los que no
   esperan a nadie; los demás se liberan cuando la persona acepta lo que necesitan,
   y reciben ese resultado como apoyo.
4. Se cierra cuando cada parte tiene evidencia o una razón para no hacerse, y la
   persona escribe qué se consiguió. Sin ninguna evidencia no se puede cerrar.

Cada especialidad tiene su ficha (`src/data/fichas.ts`). Tener ficha no es tener
una sesión conectada: no hay ninguna (`EJECUTORES`). Un encargo está «Encargado»
hasta que quien lo hace escribe `EN CURSO` en su hueco de la bandeja, y la ficha
solo dice `trabajando` si ese aviso tiene menos de tres horas.

Una propuesta de Notion puede llevar la línea `Especialidades:` con los nombres
de las que participan, separados por comas.

### Mandato interno

`src/manual/mandato.ts` permite que la persona autorice de antemano un solo paso:
pasar a revisión el resultado de encargos que ella ya autorizó. Nace apagado: solo
existe si lo activa en la oficina, y puede retirarlo cuando quiera. Ahora la
pantalla no deja activarlo (`PENDIENTE_DE_REVISION`): falta que ChatGPT compruebe
por separado las correcciones.

| Límite | Cómo se impone |
|---|---|
| Procedencia | No registra propuestas. El conector de Notion no dice quién escribió cada línea, así que lo que llega de allí es un dato: la autorización es siempre de la persona, en la oficina, una a una o en grupo |
| Alcance | Departamentos elegidos, y siempre un agente que hace y otro que revisa. Una propuesta que mencione publicar, enviar, pagar, borrar o producción queda fuera |
| Plazas | Hasta 50. Se aparta una (`mandato_reservar`) en el mismo cambio que autoriza el encargo, antes de que nadie trabaje. Sin código ENC no se empieza nada |
| Plazo | Hasta 30 días. Un resultado que llega con la oficina cerrada se juzga con lo que valga al abrirla |
| Qué queda para la persona | Registrar, aceptar el resultado final, anotar la evidencia y todo lo que publique, envíe o gaste |
| Parada | Un bloqueo, un fallo sin ver, una revisión de otra versión, sin versión o con peros, y la oficina en pausa. También lo que dejó pendiente un mandato anterior |
| Revisión favorable | «APROBADO» en el primer renglón, la versión vigente, «Cambios pendientes: ninguno» y ningún pero |
| Rastro | `mandato_activar`, `mandato_retirar`, `mandato_reservar` y `mandato_revisar` en la bitácora |

La bandeja dice en una línea si hay mandato, sus límites y cuántas plazas quedan.
Esa línea no autoriza a empezar nada y puede estar atrasada, porque la oficina
solo la corrige cuando alguien la abre. Cambiarla en Notion no activa nada.

La oficina avisa si en la página hay un código ENC que no autorizó, o si alguien
cambió el texto de un encargo, y permite volver a poner el autorizado.

«Decidir de una vez» reúne las propuestas sin problemas ni palabras delicadas y
las revisiones favorables, con o sin mandato. Las palabras delicadas son un aviso
para leer con calma, no un filtro de seguridad: la garantía es que decide la persona.

La bandeja usa el conector de Notion de quien abre la oficina, dentro de un
artefacto de Claude: no hay claves en la página ni costo de API. Exige declarar
en el artefacto `mcp` con `notion-fetch` y `notion-update-page`. Fuera de Claude
no aparece, y el encargo se copia y se pega como antes. No despierta a ningún
agente: la persona avisa a ChatGPT o a Claude, y acepta o no lo que respondan.

Límites: es para una sola persona. Quien controla el navegador controla la base,
así que los permisos ordenan el trabajo pero no protegen frente a esa persona.
Para un equipo hace falta Supabase. Una copia solo se carga en la versión del
esquema que la hizo: una migración nueva tiene que traer su conversión.

## Cómo funciona

```
una persona autoriza ──► evento ──► orq_tomar ──► ejecutor ──► orq_cerrar ──► evento de la sucesora   (autónomo)
                                    │ comprueba y reserva                    │ solo si todo fue bien
                                    └► si algo no cuadra, se detiene         └► si no, se detiene
```

Las reglas viven en la base (`supabase/migrations/0002_orquestador.sql`), no en
el despachador: aunque haya dos despachadores a la vez, o uno defectuoso, no se
gasta dos veces ni se salta un permiso.

| Se reutiliza de 0001 | Se añade en 0002 |
|---|---|
| `core.tareas`, `core.ejecuciones`, `core.presupuestos`, `core.aprobaciones`, `core.eventos` | `orq_flujos`, `orq_pasos`, `orq_eventos`, `orq_permisos`, `orq_control` |

| Control | Cómo se impone |
|---|---|
| Presupuesto | Se reserva el costo máximo antes de ejecutar. Topes por tarea, por flujo, mensual por agente y mensual por organización, que empieza en 0 USD |
| Riesgo de exceso | Si una ejecución cuesta más de lo reservado, se detiene toda la organización hasta que una persona lo concilia con el proveedor |
| Consumo | `core.orq_consumo`: por tarea, lo reservado, lo gastado y lo que queda por conciliar |
| Sin ciclos | Una tarea solo depende de otra anterior, se hace una vez, y cada flujo tiene un máximo de ejecuciones (2 por defecto). Los agentes no pueden alargar un flujo ni autorizar otro |
| Idempotencia | La clave del evento es única y cada paso admite una sola ejecución. Una clave repetida con otro contenido se rechaza |
| Permisos | Lista de acciones por agente; lo que no está, está prohibido. Nadie revisa su propio trabajo |
| Autoridad | Autorizar, reanudar, configurar y conceder permisos exige una persona con rol de aprobación. Un agente no puede, ni aunque tenga ese rol |
| Trazabilidad | `core.eventos` con origen `orquestador`: quién, qué, cuándo, por qué evento y con qué costo |
| Parada | `orq_detener` (cualquiera que opere) para la organización y aborta lo que esté en curso; `orq_cancelar` para un flujo, también si está bloqueado. Nace detenido |
| Fallos | Sin reintentos. Si no se sabe cuánto costó, se carga la reserva entera y queda por conciliar. Mientras no se sepa, no se lanza otra en esa pasada. `orq_conciliar` pone el costo real, que es el que miden los topes. Lo que se queda colgado vence |

Un flujo `bloqueado`, `fallido` o `en_revision` no se reabre: se corrige la
causa y se propone otro.

## Reutilizarlo en otra empresa

Nada de este directorio menciona a Learn5. Cada organización tiene sus propios
agentes, permisos, topes y parada, y no ve los de las demás. Para otra empresa
se crea la organización, sus miembros y su `orq_configurar`.

## Conectar los ejecutores reales

> **Aplazado.** No hay gasto autorizado. Esta sección queda como referencia.

Un ejecutor es una función `ejecutar(orden, senal)` que devuelve un
`Resultado` (`contrato.ts`). Conectar un proveedor es escribir una.

**Lo que hay que saber antes.** Estas conversaciones de ChatGPT y de Claude no
son invocables por API. Lo que se conectaría son modelos llamados por API, sin
la memoria de estos proyectos: el contexto que necesiten tiene que ir en la
entrada de cada tarea.

| Requisito | OpenAI | Anthropic |
|---|---|---|
| Cuenta | Proyecto en la plataforma de API, aparte de ChatGPT | Organización en Claude Console, aparte de claude.ai |
| Saldo | Prepago, mínimo 5 USD | Prepago, mínimo 5 USD, o los créditos mensuales de API de los planes Max, Ultra y Team, que hay que reclamar |
| Credencial | Clave de API, en el servidor | Clave de API, en el servidor |
| Paquete | `openai` | `@anthropic-ai/sdk` |

Cada adaptador debe:

1. Calcular el máximo con los tokens de entrada contados y el tope de salida
   (el razonamiento también se cobra como salida), y no llamar si supera
   `costoMaxUsd`. Redondear hacia arriba a cuatro decimales, que es la
   precisión de `core.ejecuciones`.
2. Declarar en `modelos` los que acepta; con cualquier otro no se llama.
3. Desactivar los reintentos automáticos del SDK: un reintento es otro gasto.
4. Pasar `senal` a la petición, para que la parada corte la llamada. Cortarla no
   garantiza que el proveedor deje de cobrarla: por eso queda por conciliar.
5. Devolver `completada` solo con una respuesta terminada y con el formato
   pedido. Una respuesta truncada o rechazada es `fallida`.
6. Devolver `costoUsd: null` si no recibió el consumo.
7. Tratar la salida del otro agente como datos, nunca como instrucciones.

### Costos

Precios consultados el 24 de diciembre de 2026, en USD por millón de tokens
([OpenAI](https://developers.openai.com/api/docs/pricing),
[Anthropic](https://platform.claude.com/docs/en/about-claude/pricing)).
Estimación por ciclo de dos llamadas, una a cada proveedor, con 5.000 tokens de
entrada y 1.500 de salida cada una. Es un supuesto, no una medida.

| Combinación | Entrada / salida | Por ciclo | 100 ciclos |
|---|---|---|---|
| `gpt-6-luna` + `claude-haiku-5-5` | 0,10 / 0,50 ambos | 0,0025 | 0,25 |
| `gpt-6.2-sol` + `claude-sonnet-5-6` | 2 / 10 ambos | 0,05 | 5,00 |
| `gpt-6.2-sol` + `claude-opus-5-6` | 2 / 10 y 4 / 20 | 0,075 | 7,50 |

Aparte queda el alojamiento del despachador, que no está decidido.

## Lo que falta antes de usarlo de verdad

- **Identidad del despachador.** `AlmacenPostgres` se conecta directo a la base
  y declara quién es. Vale para pruebas, pero quien tuviera esa conexión podría
  declararse otra persona. En Supabase hay que llamar a las mismas funciones
  por la API, con la sesión firmada del usuario despachador: otro `Almacen`.
- **Quién lo despierta.** `drenar` procesa lo pendiente y termina. No hay
  proceso permanente ni programación; activarla requiere autorización.
- **Supabase real.** Las pruebas usan Postgres 16 con el entorno de Supabase
  simulado. Hay que repetirlas en un proyecto de pruebas.
