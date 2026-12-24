# Orquestador · ORQ-001

Encadena tareas entre agentes sin que una persona haga de intermediaria entre
una y otra. Una persona autoriza el flujo al principio; a partir de ahí, cada
tarea que termina bien despierta a la siguiente.

> **Estado: prototipo probado con agentes simulados.** No está fusionado, no se
> ha aplicado a Supabase y no llama a ningún modelo. No hay autonomía real
> todavía: ChatGPT y Claude no están conectados.

## Probarlo

Hace falta Postgres 15 o superior instalado. Cada orden crea una base
desechable en un socket local y la borra al terminar.

```bash
npm install
npm run test:orquestador     # tipos y pruebas
npm run piloto:orquestador   # imprime el recorrido completo en JSON
```

## Cómo funciona

```
una persona autoriza ──► evento ──► orq_tomar ──► ejecutor ──► orq_cerrar ──► evento de la sucesora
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
| Presupuesto | Se reserva el costo máximo antes de ejecutar. Tres topes: mensual por agente, por flujo y número de ejecuciones por flujo (2 por defecto) |
| Idempotencia | La clave del evento es única y cada paso admite una sola ejecución |
| Permisos | Lista de acciones por agente; lo que no está, está prohibido. Nadie revisa su propio trabajo |
| Autoridad | Autorizar, reanudar, configurar y conceder permisos exige una persona con rol de aprobación. Un agente no puede, ni aunque tenga ese rol |
| Trazabilidad | `core.eventos` con origen `orquestador`: quién, qué, cuándo, por qué evento y con qué costo |
| Parada | `orq_detener` (cualquiera que opere) para la organización y aborta lo que esté en curso; `orq_cancelar` para un flujo. Nace detenido |
| Fallos | Sin reintentos. Si no se sabe cuánto costó, se carga la reserva entera. Lo que se queda colgado vence |

Un flujo `bloqueado`, `fallido` o `en_revision` no se reabre: se corrige la
causa y se propone otro.

## Reutilizarlo en otra empresa

Nada de este directorio menciona a Learn5. Cada organización tiene sus propios
agentes, permisos, topes y parada, y no ve los de las demás. Para otra empresa
se crea la organización, sus miembros y su `orq_configurar`.

## Conectar los ejecutores reales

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
2. Desactivar los reintentos automáticos del SDK: un reintento es otro gasto.
3. Pasar `senal` a la petición, para que la parada corte la llamada.
4. Devolver `completada` solo con una respuesta terminada y con el formato
   pedido. Una respuesta truncada o rechazada es `fallida`.
5. Devolver `costoUsd: null` si no recibió el consumo.
6. Tratar la salida del otro agente como datos, nunca como instrucciones.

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
- **CI.** El workflow del PR #3 no ejecuta estas pruebas.
