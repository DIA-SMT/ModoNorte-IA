/**
 * La guía de Migue dentro de las apps (estándar DIA, 05-migue §9: «Estás en
 * <pantalla>: estas son las dudas más comunes»). Tres apps, una por perfil:
 *
 *   · tucus: la billetera del vecino (/mis-tucus);
 *   · local: «Mi local», la app del comerciante (/negocios/panel);
 *   · admin: la administración municipal (/admin).
 *
 * Cada pantalla trae sus preguntas con la respuesta ya escrita: el chat las
 * contesta en el navegador, sin llamar al modelo y sin costo. Con todo junto
 * se arma la guía que va en el prompt de las preguntas libres: Migue no sabe
 * de la app nada que no esté acá.
 *
 * Los nombres de los botones y de las pantallas son los que se ven en la app.
 * Si una pantalla cambia, se cambia acá en el mismo cambio.
 *
 * Pura y sin nada del servidor: la leen el chat y las rutas.
 */

export const APPS_MIGUE = ["tucus", "local", "admin"] as const;
export type AppMigue = (typeof APPS_MIGUE)[number];

export function esApp(valor: unknown): valor is AppMigue {
  return typeof valor === "string" && (APPS_MIGUE as readonly string[]).includes(valor);
}

export interface PreguntaEscrita {
  pregunta: string;
  respuesta: string;
}

export interface PantallaMigue {
  /** Para el registro: minúsculas, números y guiones (el CHECK de consultas_migue). */
  id: string;
  app: AppMigue;
  nombre: string;
  /** Las rutas de la pantalla. La primera que coincide gana, así que las más específicas van antes. */
  ruta: RegExp;
  /** Qué se hace ahí, para la guía del modelo. */
  queEs: string;
  preguntas: readonly PreguntaEscrita[];
}

export const APPS: Record<AppMigue, { nombre: string; para: string; enlaces: ReadonlyArray<{ href: string; etiqueta: string }> }> = {
  tucus: {
    nombre: "Mis Tucus",
    para: "la billetera de Tucus del vecino: los puntos que le dan los locales, los beneficios y los cupones que pidió",
    enlaces: [
      { href: "/mis-tucus", etiqueta: "Inicio" },
      { href: "/mis-tucus/escanear", etiqueta: "Escanear el QR" },
      { href: "/mis-tucus/beneficios", etiqueta: "Beneficios" },
      { href: "/mis-tucus/cupones", etiqueta: "Mis cupones" },
      { href: "/mis-tucus/locales", etiqueta: "Locales" },
      { href: "/mis-tucus/actividad", etiqueta: "Actividad" },
      { href: "/mis-tucus/perfil", etiqueta: "Perfil" },
    ],
  },
  local: {
    nombre: "Mi local",
    para: "la app del comerciante: cargar Tucus en la caja, canjear cupones, publicar beneficios y mostrar el QR",
    enlaces: [
      { href: "/negocios/panel", etiqueta: "Inicio" },
      { href: "/negocios/panel/caja", etiqueta: "Caja" },
      { href: "/negocios/panel/canjear", etiqueta: "Canjear" },
      { href: "/negocios/panel/qr", etiqueta: "QR de la caja" },
      { href: "/negocios/panel/cupones", etiqueta: "Cupones" },
      { href: "/negocios/panel/cupones/nuevo", etiqueta: "Nuevo cupón" },
      { href: "/negocios/panel/tucus", etiqueta: "Regla y cartel QR" },
      { href: "/negocios/panel/movimiento", etiqueta: "Movimiento" },
      { href: "/negocios/panel/canjes", etiqueta: "Historial de canjes" },
      { href: "/negocios/panel/local", etiqueta: "Ficha del local" },
      { href: "/cuenta/clave", etiqueta: "Mi contraseña" },
    ],
  },
  admin: {
    nombre: "Administración de MODO NORTE+",
    para: "el panel municipal: revisar las postulaciones, las altas de los comercios y los cambios de sus fichas, crear cuentas, moderar cupones y auditar los Tucus",
    enlaces: [
      { href: "/admin", etiqueta: "Resumen" },
      { href: "/admin/datos", etiqueta: "Datos" },
      { href: "/admin/postulaciones", etiqueta: "Postulaciones" },
      { href: "/admin/comercios", etiqueta: "Comercios" },
      { href: "/admin/revisiones", etiqueta: "Revisiones" },
      { href: "/admin/cuentas", etiqueta: "Cuentas" },
      { href: "/admin/cupones", etiqueta: "Cupones" },
      { href: "/admin/canjes", etiqueta: "Canjes" },
      { href: "/admin/tucus", etiqueta: "Tucus" },
      { href: "/admin/qr-alta", etiqueta: "QR de alta" },
      { href: "/admin/actividad", etiqueta: "Actividad" },
    ],
  },
};

export const PANTALLAS: readonly PantallaMigue[] = [
  // ── Mis Tucus (vecino) ────────────────────────────────────────────────
  {
    id: "tucus-escanear",
    app: "tucus",
    nombre: "Escanear el QR de la caja",
    ruta: /^\/mis-tucus\/(escanear|caja\/)/,
    queEs: "Se abre la cámara para escanear el QR de los Tucus que cada local tiene en el mostrador. Al escanearlo, quien atiende te ve en su caja durante 15 minutos y te carga la compra o la visita.",
    preguntas: [
      {
        pregunta: "¿Cuándo escaneo el QR?",
        respuesta:
          "Cuando estés pagando. Escaneás el QR de los Tucus que está en el mostrador del local y le avisás a quien te atiende: te ve en su caja y te carga la compra. Los Tucus salen del importe y de la regla de ese local, y te llegan al momento.",
      },
      {
        pregunta: "¿Y si no compro nada?",
        respuesta: "El local igual te puede cargar la visita: una por día en cada local. Escaneás el QR de la caja como siempre y le avisás.",
      },
      {
        pregunta: "Dice «Se pasó el tiempo», ¿qué hago?",
        respuesta: "Después de escanear, la caja te ve durante 15 minutos. Si pasó ese tiempo sin que te carguen, volvé a escanear el QR y avisale a quien te atiende.",
      },
    ],
  },
  {
    id: "tucus-beneficios",
    app: "tucus",
    nombre: "Beneficios",
    ruta: /^\/mis-tucus\/beneficios/,
    queEs: "Los cupones que publican los locales. Los de regalo los ve todo el mundo; los que se canjean con Tucus aparecen solo en los locales donde ya tenés Tucus.",
    preguntas: [
      {
        pregunta: "¿Cómo uso un cupón?",
        respuesta:
          "Abrí el beneficio y tocá «Quiero este cupón»: te da un QR y un código que duran 10 minutos. Mostralos en el local y lo confirman en su mostrador. Si se vence sin usarlo, no perdiste nada: podés pedir otro.",
      },
      {
        pregunta: "¿Cómo canjeo mis Tucus?",
        respuesta:
          "Algunos cupones dicen «Se canjea con tus Tucus»: se pagan con los Tucus de ese local, y los ves solo si ya tenés Tucus ahí. Pedís el código como cualquier cupón y, cuando el local lo confirma, se descuentan de tu saldo de ese local.",
      },
      {
        pregunta: "¿Por qué no veo un cupón?",
        respuesta:
          "Puede que todavía no haya empezado, que haya vencido, que se hayan agotado los cupos o que el local lo tenga en pausa. Los que se canjean con Tucus aparecen solo si ya tenés Tucus de ese local.",
      },
    ],
  },
  {
    id: "tucus-cupones",
    app: "tucus",
    nombre: "Mis cupones",
    ruta: /^\/(mis-tucus\/cupones|mis-cupones)/,
    queEs: "Los cupones que pediste: «Para usar ahora», con el código para mostrar en el local, y «Vencidos y anulados».",
    preguntas: [
      {
        pregunta: "¿Dónde está el código para mostrar?",
        respuesta: "En «Para usar ahora». Abrí el cupón y mostrale el QR o el código a quien te atiende antes de que venza: dura 10 minutos.",
      },
      {
        pregunta: "Mi código venció, ¿lo perdí?",
        respuesta: "No. Un código vencido o anulado no cuenta como usado. Si el beneficio sigue vigente, lo podés pedir de nuevo.",
      },
    ],
  },
  {
    id: "tucus-locales",
    app: "tucus",
    nombre: "Locales",
    ruta: /^\/mis-tucus\/(locales|local\/)/,
    queEs: "Los locales donde tenés Tucus, con el saldo y los movimientos de cada uno.",
    preguntas: [
      {
        pregunta: "¿Puedo usar Tucus de un local en otro?",
        respuesta:
          "No. Cada local tiene los suyos: los que juntás en un local se usan en ese mismo local. Tampoco son dinero: no se compran, no se venden ni se pasan a otra persona.",
      },
      {
        pregunta: "¿Dónde veo cuántos Tucus tengo?",
        respuesta: "En el Inicio ves la tarjeta de cada local con tu saldo. Tocando un local, ves sus movimientos.",
      },
    ],
  },
  {
    id: "tucus-actividad",
    app: "tucus",
    nombre: "Actividad",
    ruta: /^\/mis-tucus\/(actividad|movimientos\/)/,
    queEs: "Todos tus movimientos de Tucus: compras, visitas, canjes y anulaciones, de todos los locales.",
    preguntas: [
      {
        pregunta: "Me anularon una carga, ¿por qué?",
        respuesta:
          "El local puede anular una carga dentro de las 24 horas, por ejemplo si se equivocó en el importe. Los Tucus de esa carga se descuentan. Si tenés dudas, consultalo con el local.",
      },
      {
        pregunta: "No me llegaron los Tucus de una compra",
        respuesta:
          "Los Tucus llegan apenas el local carga la compra. Si no aparecen en Actividad, puede que no te hayan cargado: consultalo con el local. Si el importe no alcanza para un Tucu según la regla del local, no se carga nada.",
      },
    ],
  },
  {
    id: "tucus-perfil",
    app: "tucus",
    nombre: "Perfil",
    ruta: /^\/mis-tucus\/perfil/,
    queEs: "Tu cuenta: instalar la app en el celular, cambiar la contraseña si entrás con una y salir.",
    preguntas: [
      {
        pregunta: "¿Cómo instalo la app en el celular?",
        respuesta:
          "En Perfil tocá «Instalar»: en Android la instala directo; en iPhone te muestra los pasos del navegador que estés usando (Compartir y después «Agregar a inicio»). No hace falta bajar nada de una tienda.",
      },
    ],
  },
  {
    id: "tucus-inicio",
    app: "tucus",
    nombre: "Inicio de Mis Tucus",
    ruta: /^\/mis-tucus/,
    queEs: "La billetera: una tarjeta por local con tus Tucus, tus últimos movimientos y el botón para escanear el QR de la caja.",
    preguntas: [
      {
        pregunta: "¿Qué son los Tucus?",
        respuesta:
          "Son los puntos que te dan los locales de MODO NORTE+ cuando les comprás. Cada local tiene los suyos y se usan en ese mismo local. No son dinero: no se compran, no se venden ni se pasan a otra persona.",
      },
      {
        pregunta: "¿Cómo junto Tucus?",
        respuesta:
          "Cuando pagás, escaneás el QR de los Tucus que está en el mostrador del local y le avisás a quien te atiende. Te carga la compra y los Tucus salen del importe y de la regla de ese local. Aunque no compres, te puede cargar la visita, una por día.",
      },
      {
        pregunta: "¿En qué los puedo usar?",
        respuesta: "En los cupones que dicen «Se canjea con tus Tucus», del mismo local donde los juntaste. Los encontrás en Beneficios.",
      },
    ],
  },

  // ── Mi local (comerciante) ───────────────────────────────────────────
  {
    id: "local-caja",
    app: "local",
    nombre: "Caja",
    ruta: /^\/negocios\/panel\/(caja|visita)/,
    queEs:
      "«Cargar Tucus» a quien está en la caja. En «En caja ahora» aparecen los clientes que escanearon el QR en los últimos 15 minutos. Se elige al cliente, se escribe el «Importe de la compra» (y el número de ticket, si hay) y se puede «Sumar la visita de hoy» en la misma carga. Antes de confirmar se ve cuántos Tucus va a sumar. En «Últimas 24 horas» están las cargas recientes, que se pueden anular.",
    preguntas: [
      {
        pregunta: "¿Cómo le cargo Tucus a un cliente?",
        respuesta:
          "Pedile que escanee el QR de la caja con su celular. Aparece en «En caja ahora»: tocalo, escribí el importe de la compra y confirmá. Los Tucus salen de la regla de tu local y al cliente le llegan al momento.",
      },
      {
        pregunta: "¿Cargo la compra y la visita juntas?",
        respuesta: "Sí. En la misma carga escribís el importe y marcás «Sumar la visita de hoy». La visita va una por día por cliente; si no compró nada, cargale solo la visita.",
      },
      {
        pregunta: "Me equivoqué en una carga, ¿la anulo?",
        respuesta:
          "Sí, desde «Últimas 24 horas», dentro de las 24 horas. Se le descuentan los Tucus al cliente. Si el cliente ya usó esos Tucus en tu local, la carga no se puede anular.",
      },
      {
        pregunta: "No aparece el cliente en la caja",
        respuesta: "Pedile que escanee de nuevo el QR de la caja: la caja lo muestra durante 15 minutos después de escanear. Fijate que sea el QR de tu local.",
      },
    ],
  },
  {
    id: "local-canjear",
    app: "local",
    nombre: "Canjear un cupón",
    ruta: /^\/negocios\/panel\/canjear/,
    queEs: "Se confirma el cupón de un cliente: escribiendo el código corto que te muestra en su celular, o escaneando con la cámara de tu celular el QR de su cupón, que abre esta misma pantalla. Si el cupón se canjea con Tucus, al confirmarlo se le descuentan de su saldo en tu local.",
    preguntas: [
      {
        pregunta: "¿Cómo canjeo un cupón?",
        respuesta: "Pedile al cliente el código de su cupón y escribilo en «Canjear un cupón», o escaneá con tu celular el QR que te muestra. Revisá lo que vas a canjear y confirmá. El código dura 10 minutos.",
      },
      {
        pregunta: "El código dice vencido",
        respuesta: "Los códigos duran 10 minutos. Si venció, el cliente pide otro desde su app y no pierde nada.",
      },
    ],
  },
  {
    id: "local-qr",
    app: "local",
    nombre: "QR de la caja",
    ruta: /^\/negocios\/panel\/qr/,
    queEs: "El QR de los Tucus de tu local en pantalla completa, para que el cliente lo escanee desde tu celular o tu computadora.",
    preguntas: [
      {
        pregunta: "¿Para qué sirve el QR de la caja?",
        respuesta: "El cliente lo escanea cuando paga y aparece en tu caja para que le cargues los Tucus. Podés mostrarlo en pantalla o imprimir el cartel desde «Regla y cartel QR».",
      },
    ],
  },
  {
    id: "local-nuevo-cupon",
    app: "local",
    nombre: "Nuevo cupón",
    ruta: /^\/negocios\/panel\/cupones\/nuevo/,
    queEs:
      "Se carga un cupón: título, detalle, sello (por ejemplo «20 %» o «2×1»), condiciones, vigencia, días y horarios, cupo total y límite por persona. Cada cupón es de regalo o se canjea con Tucus; si es con Tucus, el comerciante decide cuántos y Migue le puede sugerir un precio. Se guarda en borrador o se publica.",
    preguntas: [
      {
        pregunta: "¿Regalo o con Tucus?",
        respuesta:
          "De regalo lo ve todo el mundo y no cuesta Tucus. Con Tucus lo ven solo tus clientes que ya tienen Tucus de tu local, y al canjearlo se les descuentan. Vos decidís cuántos Tucus cuesta.",
      },
      {
        pregunta: "¿Cuántos Tucus le pongo?",
        respuesta:
          "Lo decidís vos. Al lado del precio, Migue te puede sugerir un estimado según la regla de tu local y lo que vale el beneficio: es una ayuda para no ir a ciegas, y la decisión es tuya.",
      },
      {
        pregunta: "¿Lo revisa la Municipalidad?",
        respuesta: "No: los cupones se publican sin revisión previa. Si uno no corresponde, la Municipalidad lo puede pausar con un motivo que vas a ver en tu panel.",
      },
    ],
  },
  {
    id: "local-cupones",
    app: "local",
    nombre: "Cupones",
    ruta: /^\/negocios\/panel\/cupones/,
    queEs: "Tus cupones: publicados, en borrador y vencidos, con cuántos canjes lleva cada uno. Desde acá se crea uno nuevo.",
    preguntas: [
      {
        pregunta: "¿Cómo publico un cupón?",
        respuesta: "Tocá «Nuevo cupón», completalo y publicalo. Si tu alta todavía está en revisión, lo podés dejar en borrador y publicarlo cuando la Municipalidad la apruebe.",
      },
      {
        pregunta: "La Municipalidad pausó mi cupón",
        respuesta: "Cuando la Municipalidad pausa un cupón deja un motivo, que ves al abrirlo. Mientras está en pausa no se ve ni se canjea.",
      },
    ],
  },
  {
    id: "local-regla",
    app: "local",
    nombre: "Regla y cartel QR",
    ruta: /^\/negocios\/panel\/tucus/,
    queEs: "La regla de tu local (cuántos Tucus da cada compra según el importe), con «Así quedaría» para ver el ejemplo antes de «Guardar la regla», y el cartel A4 con el QR de la caja para imprimir.",
    preguntas: [
      {
        pregunta: "¿Cómo funciona la regla?",
        respuesta:
          "Definís cuántos Tucus da tu local por importe de compra, por ejemplo 1 Tucu cada $1.000. «Así quedaría» te muestra el ejemplo antes de guardar. Los Tucus son de tu local y tus clientes los usan solo con vos.",
      },
      {
        pregunta: "¿Dónde imprimo el cartel del QR?",
        respuesta: "En esta misma pantalla está el cartel A4 con el QR de tu caja, listo para imprimir. Ponelo en el mostrador, a la vista de quien paga.",
      },
    ],
  },
  {
    id: "local-movimiento",
    app: "local",
    nombre: "Movimiento",
    ruta: /^\/negocios\/panel\/movimiento/,
    queEs: "Cómo viene el local: a cuánta gente atendiste, cuántos Tucus diste y cuántos te usaron, tus días y horarios con más movimiento y los beneficios más canjeados.",
    preguntas: [
      {
        pregunta: "¿Qué cuenta como una atención?",
        respuesta: "Cada vez que atendiste a alguien en tu mostrador: una compra con Tucus, un cupón canjeado o una visita sin compra. Si cargaste la compra y la visita juntas, es una sola. Lo que anulaste no cuenta.",
      },
      {
        pregunta: "¿Con qué se compara?",
        respuesta: "Con los mismos días de antes: si mirás 7 días, con los 7 anteriores hasta esta misma hora. Arriba elegís 7 días, 30 días o 12 semanas.",
      },
      {
        pregunta: "¿Quién ve estos números?",
        respuesta: "Vos, sólo los de tu local, y la Municipalidad. Los otros comerciantes no los ven.",
      },
    ],
  },
  {
    id: "local-canjes",
    app: "local",
    nombre: "Historial de canjes",
    ruta: /^\/negocios\/panel\/canjes/,
    queEs: "Los cupones que confirmaste en tu mostrador, del más reciente al más viejo.",
    preguntas: [
      {
        pregunta: "¿Qué veo en el historial?",
        respuesta: "Cada cupón que confirmaste, con el cupón y cuándo. Para canjear uno nuevo, andá a «Canjear».",
      },
    ],
  },
  {
    id: "local-ficha",
    app: "local",
    nombre: "Ficha del local",
    ruta: /^\/negocios\/panel\/local/,
    queEs: "Lo que ven los vecinos de tu local en el directorio: nombre, rubro, planta y número de local, horarios, descripción, contacto, logo y portada.",
    preguntas: [
      {
        pregunta: "¿Qué datos ve la gente?",
        respuesta: "Los de la ficha: nombre, rubro, ubicación, horarios, descripción, contacto y fotos. El responsable y el CUIT no se publican.",
      },
      {
        pregunta: "Cambié algo y no se ve, ¿por qué?",
        respuesta:
          "Con el local aprobado, los cambios de la ficha se revisan antes de publicarse, y mientras tanto se sigue viendo lo anterior. En la ficha ves qué está en revisión y, si algo no se publicó, el motivo. Lo que quitás se saca en el momento.",
      },
    ],
  },
  {
    id: "local-inicio",
    app: "local",
    nombre: "Inicio de Mi local",
    ruta: /^\/negocios\/panel/,
    queEs: "El resumen del local: el estado del alta, los accesos a Cargar Tucus, Canjear, Mostrar QR y Nuevo cupón, los primeros pasos si recién empezás, y cómo vienen la semana y tus cupones.",
    preguntas: [
      {
        pregunta: "¿Cómo le cargo Tucus a un cliente?",
        respuesta:
          "Desde «Cargar Tucus». El cliente escanea el QR de tu caja, aparece en tu pantalla, escribís el importe y confirmás. También podés sumarle la visita de hoy en la misma carga.",
      },
      {
        pregunta: "Mi alta está pendiente, ¿qué hago?",
        respuesta:
          "La Municipalidad revisa el alta antes de publicar tu local. Mientras tanto podés sumar el logo, las fotos y los horarios en la ficha, y preparar cupones en borrador. Si la rechaza, en tu panel ves el motivo y podés reenviarla.",
      },
      {
        pregunta: "¿Cómo instalo Mi local en el celular?",
        respuesta: "En el Inicio, tocá «Instalar»: en Android se instala directo; en iPhone te muestra los pasos del navegador que estés usando.",
      },
    ],
  },

  // ── Administración ───────────────────────────────────────────────────
  {
    id: "admin-datos",
    app: "admin",
    nombre: "Datos",
    ruta: /^\/admin\/datos/,
    queEs: "El tablero del programa: compras, canjes, Tucus entregados y usados, personas y locales con movimiento en 7 días, 30 días o 12 semanas, comparados con el período anterior.",
    preguntas: [
      {
        pregunta: "¿Qué es una atención?",
        respuesta: "Cada vez que un local registró a alguien en el mostrador: una compra, un canje o una visita sin compra. Si en la misma carga hubo compra y visita, cuenta una sola vez.",
      },
      {
        pregunta: "¿En qué se diferencia de los Datos del sitio?",
        respuesta: "Los del sitio son públicos: no nombran locales y los números muy chicos salen como «menos de 5». Acá van exactos y local por local, sólo para la administración.",
      },
    ],
  },
  {
    id: "admin-postulaciones",
    app: "admin",
    nombre: "Postulaciones",
    ruta: /^\/admin\/postulaciones/,
    queEs: "Las personas que quieren sumar su local y todavía no tienen cuenta. Aceptar una crea la cuenta y publica el local; rechazarla pide un motivo.",
    preguntas: [
      {
        pregunta: "¿Cómo acepto una postulación?",
        respuesta: "Abrila, verificá los datos, poné la planta y el número de local y tocá «Aceptar». Se crean la cuenta y el local, y te muestra una clave temporal una sola vez para que se la pases a la persona.",
      },
      {
        pregunta: "¿Cómo le aviso a la persona?",
        respuesta: "Con «Avisar por WhatsApp», que abre el mensaje ya escrito para que lo revises y lo mandes. El sistema no avisa solo.",
      },
    ],
  },
  {
    id: "admin-comercios",
    app: "admin",
    nombre: "Comercios",
    ruta: /^\/admin\/comercios/,
    queEs: "Las altas que pidieron los locales. Aprobar una la publica en el directorio; rechazarla o suspenderla la saca, con un motivo que el comerciante lee en su panel.",
    preguntas: [
      {
        pregunta: "¿Cómo apruebo un comercio?",
        respuesta: "Abrí el comercio, revisá la ficha y tocá aprobar: queda publicado en el directorio. Si rechazás o suspendés, escribí el motivo: el comerciante lo lee en su panel.",
      },
    ],
  },
  {
    id: "admin-revisiones",
    app: "admin",
    nombre: "Revisiones",
    ruta: /^\/admin\/revisiones/,
    queEs: "Los cambios de ficha que mandan los locales ya aprobados. Hasta que se decide, los vecinos ven lo anterior. El nombre, el rubro, la ubicación y el contacto los revisa siempre una persona.",
    preguntas: [
      {
        pregunta: "¿Cómo reviso un cambio?",
        respuesta: "Compará «Se ve ahora» con «Quiere poner» y tocá «Publicar». Si no corresponde, tocá «No publicar» y escribí el motivo: el comerciante lo lee en su panel y puede mandarlo de nuevo.",
      },
      {
        pregunta: "¿Qué es «Publicados por Migue»?",
        respuesta: "Los cambios de descripción, horarios, logo o portada que se publicaron solos después de una primera mirada automática. Si alguno no va, lo bajás con un motivo: vuelve lo anterior y, por 30 días, a ese local lo revisa sólo una persona.",
      },
    ],
  },
  {
    id: "admin-cuentas",
    app: "admin",
    nombre: "Cuentas",
    ruta: /^\/admin\/cuentas/,
    queEs: "Se crean las cuentas de comerciante, con correo y una clave temporal, mientras el ingreso con CiDiTuc no esté habilitado. Cada persona entra con la clave temporal, la cambia por una propia y carga los datos de su local.",
    preguntas: [
      {
        pregunta: "¿Cómo creo una cuenta de comerciante?",
        respuesta: "En «Crear una cuenta de comerciante» cargás los datos de la persona, con su correo, y se genera una clave temporal. Pasásela a la persona: al entrar, la cambia por una propia y completa la ficha de su local.",
      },
    ],
  },
  {
    id: "admin-cupones",
    app: "admin",
    nombre: "Cupones",
    ruta: /^\/admin\/cupones/,
    queEs: "Los cupones se publican sin revisión previa. Si uno no corresponde, se pausa con un motivo: deja de verse y de canjearse hasta que se levante la pausa.",
    preguntas: [
      {
        pregunta: "¿Cómo pauso un cupón?",
        respuesta: "Buscá el cupón y pausalo con un motivo. Deja de verse y de canjearse hasta que levantes la pausa, y el comerciante ve el motivo en su panel.",
      },
    ],
  },
  {
    id: "admin-canjes",
    app: "admin",
    nombre: "Canjes",
    ruta: /^\/admin\/canjes/,
    queEs: "Cada código que pidió un vecino y qué pasó con él. Es solo de lectura: los canjes se confirman y se anulan en el mostrador de cada local.",
    preguntas: [
      {
        pregunta: "¿Puedo anular un canje desde acá?",
        respuesta: "No: esta pantalla es solo de lectura. Los canjes se confirman y se anulan en el mostrador de cada local.",
      },
    ],
  },
  {
    id: "admin-tucus",
    app: "admin",
    nombre: "Tucus",
    ruta: /^\/admin\/tucus/,
    queEs: "El tablero de los Tucus: cuántos hay en circulación, cuántos se entregaron y se usaron por día, y local por local (al tocar un local, el gráfico muestra sólo lo suyo). También de dónde salió cada Tucu y si se ganó de verdad. Cada movimiento queda en una libreta encadenada que no se puede modificar sin que se note. Se busca una cuenta o se abre un local para ver sus movimientos, y a un local se le puede quitar la posibilidad de cargar Tucus mientras se revisan cargas sospechosas.",
    preguntas: [
      {
        pregunta: "¿Qué es la libreta encadenada?",
        respuesta: "Cada movimiento de Tucus queda anotado encadenado al anterior. Si alguien modificara la base por fuera de la aplicación, la pantalla lo avisa.",
      },
      {
        pregunta: "Veo cargas raras en un local",
        respuesta: "Abrí el local para ver sus movimientos. Mientras lo revisás, le podés quitar la posibilidad de cargar Tucus (compras y visitas); el resto del local sigue funcionando.",
      },
    ],
  },
  {
    id: "admin-actividad",
    app: "admin",
    nombre: "Actividad",
    ruta: /^\/admin\/actividad/,
    queEs: "Cada decisión tomada desde el panel, de la más reciente a la más vieja. Se anota sola y no se puede editar.",
    preguntas: [
      {
        pregunta: "¿Qué queda anotado?",
        respuesta: "Aprobar, rechazar o suspender un comercio, pausar un cupón, crear una cuenta y actuar sobre los Tucus. Se anota solo, con quién y cuándo, y no se puede editar.",
      },
    ],
  },
  {
    id: "admin-qr-alta",
    app: "admin",
    nombre: "QR de alta",
    ruta: /^\/admin\/qr-alta/,
    queEs: "Un cartel A4 para imprimir: quien lo escanea llega a la página donde un comercio pide sumarse a MODO NORTE+.",
    preguntas: [
      {
        pregunta: "¿Para qué sirve el QR de alta?",
        respuesta: "Es un cartel A4 para imprimir y repartir en el Mercado: quien lo escanea llega a la página donde un comercio pide sumarse a MODO NORTE+.",
      },
    ],
  },
  {
    id: "admin-resumen",
    app: "admin",
    nombre: "Resumen",
    ruta: /^\/admin/,
    queEs: "Lo que espera una decisión (postulaciones, altas y cambios) y un tablero de los últimos 30 días: compras, canjes, Tucus entregados y usados, y los últimos movimientos.",
    preguntas: [
      {
        pregunta: "¿Qué tengo pendiente?",
        respuesta: "En el Resumen ves lo que espera tu revisión: las postulaciones, las altas y los cambios de fichas. Cada uno tiene su botón.",
      },
    ],
  },
];

/** La app de una ruta, o `null` si la ruta es del sitio. */
export function appDeRuta(ruta: string): AppMigue | null {
  if (/^\/mis-tucus(\/|$)|^\/mis-cupones(\/|$)/.test(ruta)) return "tucus";
  if (/^\/negocios\/panel(\/|$)/.test(ruta)) return "local";
  if (/^\/admin(\/|$)/.test(ruta)) return "admin";
  return null;
}

/** La pantalla de esa ruta dentro de la app (o la de inicio de la app). */
export function pantallaDe(app: AppMigue, ruta: string): PantallaMigue {
  const deLaApp = PANTALLAS.filter((p) => p.app === app);
  // La última de cada app es su inicio, que coincide con cualquier ruta de la app.
  return deLaApp.find((p) => p.ruta.test(ruta)) ?? (deLaApp[deLaApp.length - 1] as PantallaMigue);
}

export function pantallaPorId(id: unknown): PantallaMigue | null {
  return typeof id === "string" ? (PANTALLAS.find((p) => p.id === id) ?? null) : null;
}

/** Lo que va dentro de <guia> no puede cerrar la etiqueta. */
function escapar(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** La guía entera de una app, para el prompt. */
export function guiaDeLaApp(app: AppMigue): string {
  const a = APPS[app];
  const lineas = [`<guia app="${app}">`, `${a.nombre}: ${a.para}.`, "", "Pantallas (para ENLACE):"];
  for (const e of a.enlaces) lineas.push(`- ${e.href}: ${e.etiqueta}`);
  for (const p of PANTALLAS.filter((x) => x.app === app)) {
    lineas.push("", `## ${p.nombre}`, escapar(p.queEs));
    for (const q of p.preguntas) lineas.push(`- ${escapar(q.pregunta)} ${escapar(q.respuesta)}`);
  }
  lineas.push("</guia>");
  return lineas.join("\n");
}

/** Las rutas de una app que se pueden mostrar como botón, con su etiqueta. */
export function enlacesDeLaApp(app: AppMigue): Map<string, string> {
  return new Map(APPS[app].enlaces.map((e) => [e.href, e.etiqueta]));
}
