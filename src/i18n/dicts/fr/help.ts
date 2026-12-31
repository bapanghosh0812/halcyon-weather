import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Température ressentie',
      summary: 'La température que votre corps ressent vraiment, en tenant compte de l’humidité, du vent et du soleil.',
      read: [
        'Plus élevée que la réelle : l’air humide ralentit le refroidissement par la transpiration.',
        'Plus basse que la réelle : le vent emporte la chaleur du corps (refroidissement éolien).',
        'Habillez-vous selon le ressenti, pas selon le thermomètre.',
      ],
      why: 'C’est le meilleur chiffre pour décider quoi porter et à quel point vous dépenser.',
      ask: 'Pourquoi le ressenti diffère-t-il de la température réelle ?',
    },
    uv: {
      title: 'Indice UV',
      summary: 'La force du rayonnement ultraviolet du soleil, celui qui fait brûler la peau, sur une échelle de 0 à 11+.',
      read: [
        '0–2 Faible : pas besoin de protection.',
        '3–5 Modéré : lunettes de soleil et SPF 30 pour les longues sorties.',
        '6–7 Élevé : ombre vers midi, chapeau et SPF 30+.',
        '8–10 Très élevé : une peau non protégée peut brûler en moins de 20 minutes.',
        '11+ Extrême : évitez le soleil de midi.',
      ],
      why: 'Les UV peuvent être forts même par temps frais ou nuageux, la température seule n’est donc pas un bon repère.',
      ask: 'Quand les UV sont-ils le moins forts aujourd’hui ?',
    },
    wind: {
      title: 'Vent',
      summary: 'La vitesse moyenne du vent, la direction d’où il souffle et les rafales brèves les plus fortes.',
      read: [
        'La direction indique d’où vient le vent : un vent du nord souffle depuis le nord.',
        'Les rafales sont des coups brefs qui peuvent être bien plus forts que la moyenne.',
        'Le nom sur l’échelle de Beaufort (par exemple « bonne brise ») décrit ce que l’on ressent dehors.',
      ],
      why: 'Les rafales comptent pour le vélo, la conduite de véhicules hauts, les parapluies et tout ce qui n’est pas fixé dehors.',
      ask: 'Y aura-t-il beaucoup de vent aujourd’hui ?',
    },
    humidity: {
      title: 'Humidité et point de rosée',
      summary: 'L’humidité relative indique à quel point l’air est saturé ; le point de rosée est la température à laquelle il formerait de la rosée.',
      read: [
        'Le point de rosée est le meilleur repère de confort : sous 13° c’est frais, 16–18° un peu humide, au-dessus de 21° poisseux.',
        'Une humidité relative élevée par un matin frais signifie souvent brume ou rosée, pas inconfort.',
      ],
      why: 'L’air humide rend la chaleur plus difficile à supporter, car la transpiration s’évapore plus lentement.',
      ask: 'Fera-t-il lourd aujourd’hui ?',
    },
    pressure: {
      title: 'Pression atmosphérique',
      summary: 'Le poids de l’atmosphère au-dessus de vous, ramené au niveau de la mer, et s’il augmente ou diminue.',
      read: [
        'Une pression en hausse annonce souvent un temps stable et plus sec.',
        'Une pression en baisse annonce souvent des nuages, du vent ou de la pluie.',
        'La pression habituelle au niveau de la mer tourne autour de 1013 hPa.',
      ],
      why: 'La tendance est un indice précoce d’un changement de temps, et certaines personnes ont mal à la tête quand elle chute vite.',
      ask: 'Que signifie la tendance de la pression pour aujourd’hui ?',
    },
    visibility: {
      title: 'Visibilité',
      summary: 'La distance à laquelle on voit nettement ; elle baisse avec le brouillard, la brume, la pollution, la forte pluie ou la neige.',
      read: ['10 km ou plus : dégagé.', '1–5 km : brume.', 'Moins de 1 km : brouillard ; roulez avec les feux de croisement.'],
      why: 'Compte surtout pour la conduite, l’aviation et la photographie.',
      ask: 'Le brouillard va-t-il gêner mon trajet ?',
    },
    precipitation: {
      title: 'Pluie et risque de pluie',
      summary: 'La probabilité d’une pluie mesurable à chaque heure, et la quantité attendue.',
      read: [
        'Un risque de 40 % signifie qu’il pleut dans environ 4 situations semblables sur 10, pas qu’il pleut pendant 40 % de l’heure.',
        'Quantités : moins de 1 mm est faible, 1–4 mm modéré, et plus de 7,6 mm par heure fort.',
        'Carte des pluies, depuis la fiche Pluie : la pluie mesurée par radar ou satellite au cours des deux dernières heures, puis les endroits où elle est attendue sur les 12 prochaines heures. Vous pouvez déplacer la carte et zoomer.',
      ],
      why: 'Le risque et la quantité ensemble indiquent s’il vaut la peine de prendre un parapluie ou de changer vos projets.',
      ask: 'Ai-je besoin d’un parapluie aujourd’hui ?',
    },
    sun: {
      title: 'Soleil et heure dorée',
      summary: 'Le lever et le coucher du soleil, et les moments de lumière douce qu’aiment les photographes, calculés d’après la vraie position du soleil.',
      read: [
        'Heure dorée : le soleil est à moins de 6° au-dessus de l’horizon, avec une lumière chaude et rasante.',
        'Heure bleue : juste après le coucher du soleil (ou avant son lever), quand le ciel prend un bleu profond.',
        'L’arc montre où se trouve le soleil sur sa course du jour.',
      ],
      why: 'Utile pour la photo, le sport en extérieur et pour organiser vos soirées.',
      ask: 'Quand est l’heure dorée aujourd’hui ?',
    },
    moon: {
      title: 'Phase de la lune',
      summary: 'La part éclairée de la lune, et si elle grandit (croissante) ou diminue (décroissante).',
      read: ['Nouvelle lune : le ciel le plus sombre, idéal pour les étoiles.', 'Pleine lune : des nuits claires qui effacent les étoiles faibles.'],
      why: 'Après les nuages, la clarté de la lune est ce qui influence le plus l’observation des étoiles.',
      ask: 'Ce soir est-il bon pour observer les étoiles ?',
    },
    air: {
      title: 'Qualité de l’air',
      summary: 'Un indice de qualité de l’air résume plusieurs polluants en un seul chiffre. Halcyon utilise l’échelle officielle de chaque pays : l’IQA indien (CPCB) en Inde, l’indice européen en Europe et l’AQI américain ailleurs.',
      read: [
        'IQA indien : 0–50 bonne, 51–100 satisfaisante, 101–200 moyenne, 201–300 mauvaise, 301–400 très mauvaise, au-delà de 400 grave.',
        'En Inde, le chiffre principal est la moyenne sur 24 heures, exactement comme le publie le CPCB. « Dernière heure » montre le niveau horaire le plus récent, souvent plus élevé le soir et tôt le matin.',
        'Les PM2,5 sont de fines particules issues de la fumée, de la poussière et du trafic, qui pénètrent profondément dans les poumons.',
        'Les barres des polluants comparent chaque mesure à la ligne directrice sur 24 heures de l’Organisation mondiale de la santé.',
      ],
      why: 'Indique quand faire votre sport à l’intérieur, fermer les fenêtres ou porter un masque.',
      ask: 'L’air est-il assez sain pour faire du sport aujourd’hui ?',
      faq: [
        [
          'Pourquoi est-ce différent de Google ou d’une autre app ?',
          'Les apps utilisent des échelles et des sources différentes. L’AQI américain donne au même air un chiffre bien plus élevé que l’échelle CPCB indienne, et l’Universal AQI de Google fonctionne à l’envers (plus haut signifie plus propre). Certaines apps affichent aussi une seule heure, alors que le CPCB fait la moyenne sur 24 heures. Halcyon affiche le chiffre officiel du CPCB de la station publique la plus proche quand il y en a une à moins de 25 km, et indique la source de chaque chiffre.',
        ],
        [
          'À quelle source Halcyon fait-il le plus confiance ?',
          'D’abord à la station la plus proche du Central Pollution Control Board (le réseau national officiel), puis à une mesure proche du projet World Air Quality Index, et seulement ensuite au modèle atmosphérique CAMS, qui couvre environ 40 km par maille.',
        ],
        [
          'À quelle fréquence est-ce mis à jour ?',
          'Les stations transmettent toutes les heures. Halcyon vérifie toutes les 10 minutes tant que l’app est ouverte et dès que vous y revenez, donc une nouvelle mesure apparaît quelques minutes après sa publication.',
        ],
      ],
    },
    outfit: {
      title: 'Que porter',
      summary: 'Une suggestion de tenue pour les 12 prochaines heures, d’après le ressenti, la pluie, le vent et les UV.',
      read: ['Des couches sont conseillées quand la journée varie de 8° ou plus.', 'Le conseil parapluie apparaît à partir de 30 % de risque de pluie.'],
      why: 'Vous évite de vérifier cinq chiffres différents avant de sortir.',
      ask: 'Que dois-je porter aujourd’hui ?',
    },
    activities: {
      title: 'Planificateur d’activités',
      summary: 'Chaque heure des 36 prochaines heures notée pour vos activités, avec le meilleur créneau aujourd’hui, ce soir ou demain, et les données qui l’expliquent.',
      read: [
        'Chaque activité pèse ce qui compte pour elle : le point de rosée et la qualité de l’air pour la course, le vent pour le vélo, les nuages et la position de la lune pour les étoiles, la pluie à venir et l’humidité pour le linge.',
        'Excellent correspond à 8 sur 10 ou plus, Bon à 6, Correct à 4 ; en dessous, c’est Mauvais. Les données citées en premier sont celles qui freinent l’activité.',
        'Touchez une activité pour voir son graphique heure par heure, et utilisez Choisir les activités pour décider lesquelles s’affichent.',
      ],
      why: 'Transforme les prévisions en plan : vous savez quand, pas seulement quoi, et pourquoi.',
      ask: 'Quelle est la meilleure activité en plein air aujourd’hui ?',
    },
    alerts: {
      title: 'Avertissements',
      summary: 'Halcyon signale les conditions importantes des prochaines 24 heures : orages, fortes pluies, chaleur, froid, vent, UV, brouillard et air pollué.',
      read: [
        'Info : bon à savoir. Vigilance : prévoyez en conséquence. Alerte : agissez.',
        'Ils proviennent des données de prévision et ne sont émis par aucun organisme officiel.',
      ],
      why: 'Pour les alertes officielles, suivez toujours votre service météo national et les autorités locales.',
      ask: 'Y a-t-il des risques météo à connaître ?',
    },
  },

  faq: [
    [
      'D’où viennent les prévisions ?',
      'Halcyon utilise Open-Meteo, qui combine des modèles météo nationaux à haute résolution (de services comme l’ECMWF, la NOAA, le DWD et d’autres) en une seule prévision hyperlocale. Le « maintenant » est corrigé grâce à la station météo de l’aéroport le plus proche. La qualité de l’air vient de la station officielle du CPCB la plus proche en Inde, d’autres stations de mesure via le projet World Air Quality Index, ou du modèle atmosphérique CAMS quand aucune station n’est proche.',
    ],
    [
      'Comment fonctionne Halcyon AI ?',
      'Les questions courantes reçoivent une réponse immédiate sur votre appareil, grâce au moteur d’analyse de Halcyon, même hors ligne. Avec l’IA dans le cloud activée, les questions ouvertes passent par une fonction serveur sécurisée qui ajoute vos prévisions actuelles comme contexte. Avec l’IA dans le cloud désactivée, votre question ne quitte jamais l’appareil.',
    ],
    [
      'Ma position reste-t-elle privée ?',
      'Votre position sert uniquement à récupérer les prévisions. Les coordonnées sont arrondies à environ 100 mètres avant l’envoi, et vos lieux et réglages restent dans ce navigateur. Ce n’est que si vous activez les alertes que le serveur de Halcyon conserve le lieu des alertes (arrondi à environ 1 km) et vos choix, et il efface tout quand vous les désactivez.',
    ],
    [
      'Pourquoi les avertissements diffèrent-ils de ceux du service météo national ?',
      'Les avertissements de Halcyon sont calculés à partir des données de prévision pour vous aider à vous organiser. Ce ne sont pas des alertes officielles. En cas de temps violent, suivez toujours votre service météo national et les autorités locales.',
    ],
    [
      'Comment installer Halcyon sur mon téléphone ?',
      'Sur Android, ouvrez le menu de Chrome et choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ». Sur iPhone, touchez Partager dans Safari, puis « Sur l’écran d’accueil ». Halcyon s’ouvre ensuite en plein écran, comme une app native.',
    ],
    [
      'Est-ce que ça marche sans Internet ?',
      'Oui. L’app et vos dernières prévisions sont enregistrées sur l’appareil, donc Halcyon s’ouvre hors ligne et l’assistant de l’appareil continue de répondre. Les nouvelles données se chargent dès que vous êtes reconnecté.',
    ],
    [
      'Comment changer la langue ?',
      'Ouvrez Réglages et touchez Langue, tout en haut. Choisissez parmi 30 langues et chaque écran, astuce, alerte ainsi que Halcyon AI changent d’un coup. L’anglais est la langue par défaut.',
    ],
    [
      'Comment changer les unités, le thème ou la façon dont Halcyon AI s’exprime ?',
      'Ouvrez Réglages. Unités regroupe la température, le vent, la pluie, la pression, la distance, l’échelle de qualité de l’air et l’horloge. Apparence regroupe le thème (Appareil, Jour ou Nuit), la couleur d’accent, le ciel et les animations. Halcyon AI vous permet de choisir le ton, une autre langue de réponse et la lecture des réponses à voix haute.',
    ],
    [
      'Comment fonctionnent les alertes ? Vont-elles me déranger ?',
      'À partir de votre deuxième visite, une carte dans Aujourd’hui propose d’activer les alertes : au plus une fois toutes les deux semaines, et plus jamais si vous la fermez deux fois. Une fois autorisées, toutes les alertes sont activées (dans Réglages → Alertes, vous pouvez les choisir ou les couper pour de bon). Vous recevez au maximum deux points par jour (à 7 h et à 18 h), et des alertes pluie, orage ou air pollué seulement quand quelque chose arrive, jamais plus de quatre par jour. Entre 22 h et 7 h, seuls les orages passent. Sur iPhone, ajoutez d’abord Halcyon à l’écran d’accueil.',
    ],
    [
      'Comment fonctionnent les mises à jour ?',
      'Halcyon se met à jour tout seul. Les nouvelles versions se téléchargent en arrière-plan et s’installent quand vous ouvrez l’app, ou quand vous la quittez si vous étiez occupé. Dans Réglages → Mises à jour de l’app, vous voyez votre version et pouvez rechercher des mises à jour à tout moment.',
    ],
    [
      'Comment signaler un problème ou proposer une idée ?',
      'Ouvrez Demander et touchez Signaler en haut à droite (c’est aussi dans ce centre d’aide). Choisissez un sujet, décrivez ce qui s’est passé et indiquez votre e-mail. L’équipe Halcyon le reçoit tout de suite, et vous recevez une confirmation avec un numéro de référence. Votre e-mail sert uniquement à vous répondre à propos de ce signalement.',
    ],
    [
      'Comment effacer mes données ?',
      'Dans Réglages → Confidentialité et données, vous pouvez effacer la conversation, supprimer les lieux enregistrés ou réinitialiser complètement Halcyon.',
    ],
  ],
};
