import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Sensación térmica',
      summary: 'La temperatura que nota de verdad tu cuerpo, teniendo en cuenta la humedad, el viento y el sol.',
      read: [
        'Más alta que la real: el aire húmedo frena el enfriamiento del sudor.',
        'Más baja que la real: el viento se lleva el calor del cuerpo (efecto del viento).',
        'Vístete según la sensación térmica, no según el termómetro.',
      ],
      why: 'Es el mejor dato único para decidir qué ponerte y cuánto esforzarte.',
      ask: '¿Por qué la sensación es distinta de la temperatura real?',
    },
    uv: {
      title: 'Índice UV',
      summary: 'La fuerza de la radiación ultravioleta del sol, la que quema la piel, en una escala de 0 a 11+.',
      read: [
        '0–2 Bajo: no hace falta protección.',
        '3–5 Moderado: gafas de sol y SPF 30 si vas a estar mucho rato fuera.',
        '6–7 Alto: sombra a mediodía, sombrero y SPF 30+.',
        '8–10 Muy alto: la piel puede quemarse en menos de 20 minutos.',
        '11+ Extremo: evita el sol del mediodía.',
      ],
      why: 'El UV puede ser alto incluso en días frescos o nublados, así que la temperatura sola no sirve de guía.',
      ask: '¿Cuándo es más seguro el UV hoy?',
    },
    wind: {
      title: 'Viento',
      summary: 'La velocidad media del viento, de dónde sopla y las rachas cortas más fuertes.',
      read: [
        'La dirección indica de dónde viene el viento: un viento del norte sopla desde el norte.',
        'Las rachas son golpes breves que pueden ser mucho más fuertes que la media.',
        'El nombre de Beaufort (por ejemplo, “brisa fresca”) describe cómo se nota fuera.',
      ],
      why: 'Las rachas importan para ir en bici, conducir vehículos altos, los paraguas y cualquier cosa suelta al aire libre.',
      ask: '¿Cuánto viento hará hoy?',
    },
    humidity: {
      title: 'Humedad y punto de rocío',
      summary: 'La humedad relativa indica lo saturado que está el aire; el punto de rocío, la temperatura a la que se formaría rocío.',
      read: [
        'El punto de rocío es mejor guía de confort: por debajo de 13° es fresco, 16–18° algo húmedo y por encima de 21° pegajoso.',
        'Una humedad relativa alta en una mañana fría suele significar neblina o rocío, no incomodidad.',
      ],
      why: 'El aire húmedo hace más difícil soportar el calor porque el sudor se evapora más despacio.',
      ask: '¿Se notará la humedad hoy?',
    },
    pressure: {
      title: 'Presión atmosférica',
      summary: 'El peso de la atmósfera sobre ti, medido a nivel del mar, y si sube o baja.',
      read: [
        'Una presión en aumento suele traer tiempo estable y más seco.',
        'Una presión en descenso suele anunciar nubes, viento o lluvia.',
        'La presión habitual a nivel del mar ronda los 1013 hPa.',
      ],
      why: 'La tendencia es una pista temprana de cambio de tiempo, y algunas personas notan dolor de cabeza cuando baja deprisa.',
      ask: '¿Qué significa la tendencia de la presión para hoy?',
    },
    visibility: {
      title: 'Visibilidad',
      summary: 'Hasta dónde se ve con claridad; la reducen la niebla, la neblina, la bruma, la lluvia intensa o la nieve.',
      read: ['10 km o más: despejado.', '1–5 km: bruma o neblina.', 'Menos de 1 km: niebla; conduce con las luces de cruce.'],
      why: 'Importa sobre todo para conducir, volar y hacer fotos.',
      ask: '¿La niebla afectará a mi trayecto?',
    },
    precipitation: {
      title: 'Lluvia y probabilidad',
      summary: 'La probabilidad de lluvia apreciable en cada hora y cuánta se espera.',
      read: [
        'Un 40% significa que llueve en unas 4 de cada 10 situaciones parecidas, no que llueva el 40% de la hora.',
        'Cantidades: menos de 1 mm es débil, 1–4 mm moderada y más de 7,6 mm por hora fuerte.',
        'Mapa de lluvia, en la tarjeta Lluvia: la lluvia que midieron el radar o los satélites en las dos últimas horas y, después, dónde se espera en las próximas 12 horas. Puedes mover y ampliar el mapa.',
      ],
      why: 'Combinar probabilidad y cantidad te dice si llevar paraguas o cambiar de planes.',
      ask: '¿Necesito paraguas hoy?',
    },
    sun: {
      title: 'Sol y hora dorada',
      summary: 'Amanecer, atardecer y las franjas de luz suave que adoran los fotógrafos, calculados con la posición real del sol.',
      read: [
        'Hora dorada: el sol está a menos de 6° sobre el horizonte y da una luz cálida y baja.',
        'Hora azul: justo después del atardecer (o antes del amanecer), cuando el cielo brilla en azul intenso.',
        'El arco muestra dónde está hoy el sol en su recorrido.',
      ],
      why: 'Útil para la fotografía, el ejercicio al aire libre y planear la tarde.',
      ask: '¿Cuándo es la hora dorada hoy?',
    },
    moon: {
      title: 'Fase lunar',
      summary: 'Qué parte de la luna está iluminada y si crece (creciente) o mengua (menguante).',
      read: ['Luna nueva: los cielos más oscuros, ideales para ver estrellas.', 'Luna llena: noches claras que apagan las estrellas débiles.'],
      why: 'Después de las nubes, la luz de la luna es lo que más influye al ver estrellas.',
      ask: '¿Esta noche es buena para ver estrellas?',
    },
    air: {
      title: 'Calidad del aire',
      summary: 'Un índice de calidad del aire convierte varios contaminantes en un solo número. Halcyon usa la escala oficial de cada país: el AQI de la India (CPCB) en la India, el índice europeo en Europa y el AQI de EE. UU. en el resto.',
      read: [
        'AQI de la India: 0–50 buena, 51–100 satisfactoria, 101–200 moderada, 201–300 mala, 301–400 muy mala, más de 400 grave.',
        'En la India la cifra principal es la media de 24 horas, tal como la publica el CPCB. “Última hora” muestra el nivel horario más reciente, que suele ser más alto al anochecer y a primera hora.',
        'Las PM2,5 son partículas finas del humo, el polvo y el tráfico que llegan al fondo de los pulmones.',
        'Las barras de contaminantes comparan cada lectura con la guía de 24 horas de la Organización Mundial de la Salud.',
      ],
      why: 'Te indica cuándo pasar el ejercicio a interiores, cerrar ventanas o ponerte mascarilla.',
      ask: '¿Es seguro el aire para hacer ejercicio hoy?',
      faq: [
        [
          '¿Por qué es distinto de Google o de otra app?',
          'Cada app usa escalas y fuentes distintas. El AQI de EE. UU. da al mismo aire un número mucho más alto que la escala CPCB de la India, y el Universal AQI de Google funciona al revés (más alto significa más limpio). Algunas apps muestran una sola hora, mientras que el CPCB hace la media de 24 horas. Halcyon muestra la cifra oficial del CPCB del monitor público más cercano cuando hay uno a menos de 25 km, y dice de dónde sale cada número.',
        ],
        [
          '¿De qué fuente se fía más Halcyon?',
          'Primero, del monitor más cercano de la Junta Central de Control de la Contaminación (la red nacional oficial); después, de una medición cercana del proyecto World Air Quality Index; y solo entonces del modelo atmosférico CAMS, que cubre unos 40 km por celda.',
        ],
        [
          '¿Cada cuánto se actualiza?',
          'Los monitores informan cada hora. Halcyon comprueba cada 10 minutos mientras la app está abierta y en cuanto vuelves a ella, así que una lectura nueva aparece a los pocos minutos de publicarse.',
        ],
      ],
    },
    outfit: {
      title: 'Qué ponerse',
      summary: 'Una sugerencia de ropa para las próximas 12 horas, según la sensación térmica, la lluvia, el viento y el UV.',
      read: ['Se sugieren capas cuando el día varía 8° o más.', 'El consejo del paraguas aparece desde un 30% de probabilidad de lluvia.'],
      why: 'Te ahorra mirar cinco datos distintos antes de salir.',
      ask: '¿Qué me pongo hoy?',
    },
    activities: {
      title: 'Planificador de actividades',
      summary: 'Cada hora del próximo día y medio puntuada para tus planes, con el mejor momento de hoy, esta noche o mañana y los datos que lo explican.',
      read: [
        'Cada plan valora lo que le importa: punto de rocío y calidad del aire para correr, viento para la bici, nubes y posición de la luna para ver estrellas, lluvia próxima y humedad para tender la ropa.',
        'Excelente es una nota de 8 o más sobre 10, Bueno 6 y Aceptable 4; por debajo es Malo. Los datos que aparecen primero son los que frenan el plan.',
        'Toca un plan para ver su gráfico hora a hora y usa Elegir actividades para decidir qué planes aparecen.',
      ],
      why: 'Convierte el pronóstico en un plan: sabes cuándo, no solo qué, y por qué.',
      ask: '¿Qué es lo mejor para hacer al aire libre hoy?',
    },
    alerts: {
      title: 'Avisos',
      summary: 'Halcyon señala las condiciones destacables de las próximas 24 horas: tormentas, lluvia intensa, calor, frío, viento, UV, niebla y aire contaminado.',
      read: [
        'Aviso: conviene saberlo. Vigilancia: planifícate en función de ello. Alerta: actúa.',
        'Se calculan a partir de datos de pronóstico; no los emite ningún organismo oficial.',
      ],
      why: 'Para las alertas oficiales, sigue siempre a tu servicio meteorológico nacional y a las autoridades locales.',
      ask: '¿Hay algún riesgo meteorológico que deba conocer?',
    },
  },

  faq: [
    [
      '¿De dónde sale el pronóstico?',
      'Halcyon usa Open-Meteo, que combina modelos meteorológicos nacionales de alta resolución (de servicios como ECMWF, NOAA, DWD y otros) en un único pronóstico hiperlocal. “Ahora” se corrige con la estación meteorológica del aeropuerto más cercano. La calidad del aire procede del monitor oficial del CPCB más cercano en la India, de otras estaciones de medición a través del proyecto World Air Quality Index o, si no hay ninguna cerca, del modelo atmosférico CAMS.',
    ],
    [
      '¿Cómo funciona Halcyon AI?',
      'Las preguntas habituales las responde al instante en tu dispositivo el motor de análisis de Halcyon, incluso sin conexión. Con la IA en la nube activada, las preguntas abiertas van a una función de servidor segura que añade el pronóstico actual como contexto. Con la IA en la nube desactivada, tu pregunta nunca sale del dispositivo.',
    ],
    [
      '¿Mi ubicación es privada?',
      'Tu ubicación solo se usa para obtener el pronóstico. Las coordenadas se redondean a unos 100 metros antes de enviarse, y tus lugares y ajustes viven solo en este navegador. Solo si activas las alertas, el servidor de Halcyon guarda el lugar de las alertas (redondeado a 1 km) y tus preferencias, y los borra cuando las desactivas.',
    ],
    [
      '¿Por qué los avisos no coinciden con mi servicio meteorológico nacional?',
      'Los avisos de Halcyon se calculan a partir de datos de pronóstico para ayudarte a planificar. No son alertas oficiales. Sigue siempre a tu servicio meteorológico nacional y a las autoridades locales cuando haga mal tiempo.',
    ],
    [
      '¿Cómo instalo Halcyon en el móvil?',
      'En Android, abre el menú de Chrome y elige “Instalar aplicación” o “Añadir a pantalla de inicio”. En iPhone, toca Compartir en Safari y luego “Añadir a pantalla de inicio”. A partir de ahí Halcyon se abre a pantalla completa, como una app nativa.',
    ],
    [
      '¿Funciona sin internet?',
      'Sí. La app y tu pronóstico más reciente se guardan en el dispositivo, así que Halcyon abre sin conexión y el asistente del dispositivo sigue respondiendo. Los datos nuevos se cargan en cuanto vuelves a conectarte.',
    ],
    [
      '¿Cómo cambio el idioma?',
      'Abre Ajustes y toca Idioma, arriba del todo. Elige cualquiera de los 30 idiomas y todas las pantallas, consejos, alertas y Halcyon AI cambian a la vez. El inglés es el idioma predeterminado.',
    ],
    [
      '¿Cómo cambio las unidades, el tema o cómo habla Halcyon AI?',
      'Abre Ajustes. En Unidades están la temperatura, el viento, la lluvia, la presión, la distancia, la escala de calidad del aire y el reloj. En Apariencia tienes el tema (Dispositivo, Día o Noche), el color de acento, el cielo y el movimiento. En Halcyon AI puedes elegir el tono, otro idioma de respuesta y si las respuestas se leen en voz alta.',
    ],
    [
      '¿Cómo funcionan las alertas? ¿Me molestarán?',
      'A partir de tu segunda visita, una tarjeta en Hoy te ofrece activar las alertas: como mucho una vez cada dos semanas, y nunca más si la cierras dos veces. Si lo permites, todas las alertas quedan activadas (en Ajustes → Alertas puedes elegirlas o desactivarlas para siempre). Recibes como mucho dos resúmenes al día (a las 7:00 y a las 18:00), y alertas de lluvia, tormenta o aire contaminado solo cuando algo está a punto de pasar, nunca más de cuatro al día. Entre las 22:00 y las 7:00 solo pasan las tormentas. En iPhone, añade primero Halcyon a la pantalla de inicio.',
    ],
    [
      '¿Cómo se actualiza?',
      'Halcyon se actualiza sola. Las nuevas versiones se descargan en segundo plano y se instalan al abrir la app, o al salir de ella si estabas ocupado. En Ajustes → Actualizaciones de la app ves tu versión y puedes buscar actualizaciones cuando quieras.',
    ],
    [
      '¿Cómo informo de un problema o sugiero una idea?',
      'Abre Preguntar y toca Informar arriba a la derecha (también está en este centro de ayuda). Elige un tema, cuenta qué ha pasado y añade tu correo. El equipo de Halcyon lo recibe al momento y tú recibes una confirmación con un número de referencia. Tu correo solo se usa para responder sobre ese informe.',
    ],
    [
      '¿Cómo borro mis datos?',
      'En Ajustes → Privacidad y datos puedes borrar la conversación, eliminar los lugares guardados o restablecer Halcyon por completo.',
    ],
  ],
};
