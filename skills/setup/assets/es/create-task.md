Crea en este proyecto una tarea programada en la nube. Nombre: «{{task}}». Horario: `CRON_TZ={{timezone}} 7 8 * * *`. Déjala activa.

Si este proyecto ya tiene una tarea con ese nombre, corrige su texto y su horario. No la borres ni la crees otra vez: se perderían su dirección y su clave. Si hay dos, no cambies ninguna y dímelo.

No crees un disparador API ni una clave: eso lo hago yo en la web. No ejecutes la tarea ahora. Cuando la hayas guardado, dime su nombre, su horario y si está en este proyecto.

Este es el texto de la tarea, palabra por palabra:

---

{{>answer-task.md}}
