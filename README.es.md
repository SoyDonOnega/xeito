<h1><img src="docs/logo.png" alt="" width="40" height="40" align="top"> Xeito</h1>

[English](README.md)

> **Beta.** Funciona y está probado con un proyecto de prueba, pero es nuevo. No conectes todavía un proyecto que pueda enviar mensajes, gastar dinero o borrar. [Por qué](SECURITY.md).

▶ El vídeo de 67 segundos, en inglés. Empieza sin sonido: actívalo en el reproductor.

https://github.com/user-attachments/assets/d6dfb492-4257-4ced-8be1-8802a9b98ba3

*Xeito* (se dice «sheito») es «manera» o «maña» en gallego.

Una sola bandeja para las preguntas de todos tus proyectos de Claude Code, en Naveta u Obsidian. El agente pregunta y recomienda. Tú contestas ahí y la respuesta llega sola al proyecto que toca.

Es para quien lleva varios proyectos de Claude Code en la nube a la vez, también con dos cuentas de Claude, y no quiere abrir cada conversación para ver quién le espera.

## Qué tienes

- **Una bandeja** en secciones que se pliegan: To Do (lo que te toca, por urgencia), Doing (tu respuesta va de camino), Waiting (pospuestas), Done (hechas) y Projects (cómo está cada uno). Una pregunta mal hecha sale la primera, en Broken, hasta que su proyecto la corrige.
- **Una ficha por proyecto** con su plan, cómo va y cuál es el siguiente paso.
- **Una guía** que lee cada agente: cómo preguntar, cómo recibir una respuesta y qué necesita tu sí.
- **Un registro de decisiones.**

## Dónde contestas

En Naveta, en Obsidian o en las dos. Las preguntas son archivos Markdown de un repositorio privado tuyo en GitHub, así que las dos enseñan lo mismo.

| Pantalla | Qué es | Cómo se abre |
|---|---|---|
| [Naveta](https://github.com/SoyDonOnega/naveta) | Una página junto al chat | `/xeito:open`, al lado de Claude Code |
| Obsidian, en el ordenador | Una página en tu bóveda | Su propio plugin, que pone la instalación |

Naveta y Obsidian envían tu respuesta mientras están abiertos. En las dos, el pulpo de arriba a la derecha enseña cuántas preguntas te esperan o se han parado, y te lleva a ellas desde cualquier nota. Cmd+Intro (Ctrl+Intro) envía la respuesta que estás escribiendo. Puedes adjuntarle archivos, de hasta 25 MB cada uno.

Si una pregunta tiene unas pocas respuestas posibles, cada una es un botón. Al final de la página, **Projects** dice cómo está cada proyecto: te espera, está trabajando, no tiene nada que hacer o, en rojo, lleva 30 horas sin dar señales de vida.

Pulsa la campana de arriba en una de las dos y el sistema te avisa, una vez, cuando una pregunta para un proyecto entero, una respuesta se atasca o un proyecto no da señales de vida. Nada más manda avisos. Cuando un proyecto ha terminado, propone cerrarse con una pregunta más, y solo tu respuesta lo cierra.

## Posponer

¿Ahora no? Pospón la pregunta y sale de la lista y del número hasta su hora: en 3 horas, mañana a las 9:00, el lunes a las 9:00 o en la fecha que elijas. Funciona como los hilos de T3 Code:

- El proyecto sigue con todo lo demás. Una pregunta pospuesta no es una respuesta.
- Vuelve sola a su hora, o antes si la despiertas o si algo nuevo la hace urgente.
- Las pospuestas pasan a Waiting, con la hora a la que vuelven.

Usa el reloj de arriba a la derecha de la pregunta. Tienes 5 segundos para deshacerlo.

## Colores

Cuatro colores, siempre con texto: rojo (bloquea, vencida o atascada), naranja (vence en 3 días o menos), azul (tu respuesta va de camino) y verde (aplicada).

## El camino de una respuesta

1. El agente crea una pregunta, con recomendación y plazo, y sigue con otra cosa. Si es un mensaje, la pregunta enseña el texto exacto y a quién va.
2. Pulsas **De acuerdo**, o escribes una respuesta y la envías. Con una vez basta: la pregunta no vuelve.
3. Una acción de GitHub arranca una tarea programada en ese proyecto de Claude.
4. La tarea la recoge, aplica la respuesta, escribe el resultado con un enlace y la pasa a «Aplicada».
5. La misma ejecución sigue con el plan hasta que vuelve a necesitarte, y te pregunta en la bandeja. Contestas, avanza y pregunta.
6. Para fusionar una PR solo pulsas **De acuerdo**: tu equipo fusiona ese commit exacto con tu cuenta de GitHub.
7. Si algo se para en otro sitio, como una tarjeta de permiso o una persona que no responde, también te llega como pregunta.
8. Si nadie recoge una respuesta, la Action lo intenta otra vez cada 3 horas, y una vez al día la tarea mira por su cuenta.

## Requisitos

- Claude Code con acceso a proyectos en la nube y tareas programadas.
- Un repositorio privado de GitHub, y git con acceso a él en tu equipo.
- Python 3.9 o posterior en tu equipo. Para Naveta, también Node 20 o posterior y la propia [Naveta](https://github.com/SoyDonOnega/naveta).
- Para fusionar desde la bandeja, [`gh`](https://cli.github.com) de GitHub con la sesión iniciada en tu equipo.
- Un Mac o Linux. Solo está probado en un Mac.

## Instalar

```
claude plugin install xeito --marketplace SoyDonOnega/xeito
```

Después, en Claude Code:

```
/xeito:setup
```

Claude te pregunta qué pantallas quieres, el idioma y tus proyectos, y lo crea todo en tu repositorio privado. Luego te guía para conectar cada proyecto: un permiso y un mensaje que pegas en el proyecto, para que Claude cree su tarea programada, y la clave de esa tarea, que guardas como secreto en GitHub. Al final comprueba que una respuesta llega. Empieza con un solo proyecto.

| Comando | Qué hace |
|---|---|
| `/xeito:setup` | Instalación completa |
| `/xeito:setup add <proyecto>` | Añade un proyecto |
| `/xeito:setup check` | Prueba todos los proyectos |
| `/xeito:setup update` | Pone al día la guía y los textos de las tareas |
| `/xeito:setup remove` | Lo quita |
| `/xeito:open` | Abre la bandeja en Naveta |

## Límites

- Cada respuesta arranca una ejecución en la nube y gasta de tu plan de Claude. Las programadas también, aunque no haya nada que hacer. Lo que más gasta es seguir con el plan: una ejecución con código puede durar horas.
- Claude decide sus propios permisos, y una tarjeta de permiso solo se puede contestar en su conversación. Xeito evita casi todas: pegas un permiso una vez en cada proyecto, las PR las fusiona tu propio equipo y el agente para al primer bloqueo. Si aun así aparece una tarjeta, una pregunta te lleva a ella.
- La llamada a la tarea es experimental: Anthropic puede cambiarla. Tiene límites por hora, por tarea y por cuenta. Están en la [documentación de tareas programadas](https://code.claude.com/docs/en/routines.md).
- La clave y su secreto se ponen a mano, una vez por proyecto. Calcula unos cinco minutos cada uno.
- Una respuesta tarda alrededor de un minuto en aplicarse. La entrega no está garantizada. Si una ejecución se corta a medias, la siguiente la retoma pasadas 4 horas. Un aviso en rojo enseña las respuestas que nadie ha recogido en 30 minutos y el trabajo que lleva 4 horas sin moverse.
- Tu respuesta también autoriza envíos, gastos y borrados, si la pregunta los enseña. Cualquiera que pueda editar la bandeja puede dar ese permiso.

Lee [SECURITY.md](SECURITY.md) antes de compartir la bandeja con alguien.

## Cambiarlo

Todos los nombres visibles están en `skills/setup/assets/names.json`. Los textos están en `skills/setup/assets/en` y `skills/setup/assets/es`. Cámbialos antes de instalar.

## Qué viene después

Está en [ROADMAP.md](ROADMAP.md), en inglés. También tiene lo que hace falta para seguir con el trabajo: cómo está hecho, qué se ha probado y cómo se publica.

## Desarrollar

```
python3 tests/all.py
claude plugin validate .
node tests/page.mjs <carpeta de Naveta>
```

La última abre la página en un navegador de verdad, con una copia de Naveta y una bandeja que luego borra. Necesita `npm install` en Naveta.

## Licencia

MIT
