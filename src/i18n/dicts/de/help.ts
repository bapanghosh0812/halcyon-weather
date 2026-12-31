import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Gefühlte Temperatur',
      summary: 'Die Temperatur, die dein Körper wirklich spürt, unter Berücksichtigung von Luftfeuchtigkeit, Wind und Sonne.',
      read: [
        'Höher als die echte: Feuchte Luft bremst die Abkühlung durch Schweiß.',
        'Niedriger als die echte: Der Wind trägt Körperwärme ab (Windchill).',
        'Zieh dich nach der gefühlten Temperatur an, nicht nach dem Thermometer.',
      ],
      why: 'Sie ist der beste Wert, um zu entscheiden, was du anziehst und wie sehr du dich anstrengst.',
      ask: 'Warum weicht die gefühlte von der echten Temperatur ab?',
    },
    uv: {
      title: 'UV-Index',
      summary: 'Die Stärke der ultravioletten Sonnenstrahlung, die Sonnenbrand verursacht, auf einer Skala von 0 bis 11+.',
      read: [
        '0–2 Niedrig: kein Schutz nötig.',
        '3–5 Mäßig: Sonnenbrille und LSF 30 bei längerer Zeit draußen.',
        '6–7 Hoch: mittags Schatten, Hut und LSF 30+.',
        '8–10 Sehr hoch: Ungeschützte Haut kann in weniger als 20 Minuten verbrennen.',
        '11+ Extrem: Mittagssonne meiden.',
      ],
      why: 'Die UV-Strahlung kann auch an kühlen oder bewölkten Tagen hoch sein, die Temperatur allein ist also kein guter Maßstab.',
      ask: 'Wann ist die UV-Strahlung heute am geringsten?',
    },
    wind: {
      title: 'Wind',
      summary: 'Die mittlere Windgeschwindigkeit, die Richtung, aus der er weht, und die stärksten kurzen Böen.',
      read: [
        'Die Richtung gibt an, woher der Wind kommt: Ein Nordwind weht aus Norden.',
        'Böen sind kurze Stöße, die deutlich stärker sein können als der Mittelwert.',
        'Der Name auf der Beaufort-Skala (zum Beispiel „Frische Brise“) beschreibt, wie es sich draußen anfühlt.',
      ],
      why: 'Böen sind wichtig beim Radfahren, für hohe Fahrzeuge, Regenschirme und alles, was draußen nicht befestigt ist.',
      ask: 'Wie windig wird es heute?',
    },
    humidity: {
      title: 'Luftfeuchtigkeit und Taupunkt',
      summary: 'Die relative Luftfeuchtigkeit zeigt, wie gesättigt die Luft ist; der Taupunkt ist die Temperatur, bei der sich Tau bilden würde.',
      read: [
        'Der Taupunkt ist der beste Maßstab für Behaglichkeit: unter 13° frisch, 16–18° etwas feucht, über 21° schwül.',
        'Hohe relative Feuchte an einem kühlen Morgen bedeutet meist Dunst oder Tau, nicht Unbehagen.',
      ],
      why: 'Feuchte Luft macht Hitze schwerer erträglich, weil Schweiß langsamer verdunstet.',
      ask: 'Wird es heute schwül?',
    },
    pressure: {
      title: 'Luftdruck',
      summary: 'Das Gewicht der Atmosphäre über dir, auf Meereshöhe umgerechnet, und ob er steigt oder fällt.',
      read: [
        'Steigender Luftdruck bringt meist ruhigeres, trockeneres Wetter.',
        'Fallender Luftdruck kündigt oft Wolken, Wind oder Regen an.',
        'Der übliche Luftdruck auf Meereshöhe liegt bei etwa 1013 hPa.',
      ],
      why: 'Die Tendenz ist ein früher Hinweis auf einen Wetterwechsel, und manche Menschen bekommen Kopfschmerzen, wenn er schnell fällt.',
      ask: 'Was bedeutet die Luftdrucktendenz für heute?',
    },
    visibility: {
      title: 'Sicht',
      summary: 'Wie weit du klar sehen kannst; sie sinkt bei Nebel, Dunst, Smog, starkem Regen oder Schnee.',
      read: ['10 km oder mehr: klar.', '1–5 km: Dunst.', 'Unter 1 km: Nebel; mit Abblendlicht fahren.'],
      why: 'Vor allem wichtig beim Fahren, Fliegen und Fotografieren.',
      ask: 'Wird Nebel meinen Arbeitsweg beeinträchtigen?',
    },
    precipitation: {
      title: 'Regen und Regenwahrscheinlichkeit',
      summary: 'Die Wahrscheinlichkeit für messbaren Regen in jeder Stunde und wie viel fallen dürfte.',
      read: [
        '40 % Wahrscheinlichkeit heißt, dass es in etwa 4 von 10 ähnlichen Lagen regnet, nicht, dass es 40 % der Stunde regnet.',
        'Mengen: unter 1 mm ist leicht, 1–4 mm mäßig und über 7,6 mm pro Stunde stark.',
        'Regenkarte, über die Kachel Regen: der Regen, den Radar oder Satelliten in den letzten zwei Stunden gemessen haben, und danach, wo er in den nächsten 12 Stunden erwartet wird. Die Karte lässt sich verschieben und zoomen.',
      ],
      why: 'Wahrscheinlichkeit und Menge zusammen zeigen, ob sich ein Schirm oder eine Planänderung lohnt.',
      ask: 'Brauche ich heute einen Regenschirm?',
    },
    sun: {
      title: 'Sonne und goldene Stunde',
      summary: 'Sonnenaufgang und -untergang und die Zeitfenster mit weichem Licht, die Fotografen lieben, berechnet nach dem echten Sonnenstand.',
      read: [
        'Goldene Stunde: Die Sonne steht weniger als 6° über dem Horizont, mit warmem, flachem Licht.',
        'Blaue Stunde: kurz nach Sonnenuntergang (oder vor Sonnenaufgang), wenn der Himmel tiefblau wird.',
        'Der Bogen zeigt, wo die Sonne heute auf ihrer Bahn steht.',
      ],
      why: 'Praktisch für Fotografie, Sport im Freien und die Abendplanung.',
      ask: 'Wann ist heute die goldene Stunde?',
    },
    moon: {
      title: 'Mondphase',
      summary: 'Wie viel vom Mond beleuchtet ist und ob er zunimmt oder abnimmt.',
      read: ['Neumond: der dunkelste Himmel, ideal für Sterne.', 'Vollmond: helle Nächte, die schwache Sterne überstrahlen.'],
      why: 'Nach den Wolken beeinflusst das Mondlicht die Sternbeobachtung am stärksten.',
      ask: 'Ist heute Nacht gut zum Sternebeobachten?',
    },
    air: {
      title: 'Luftqualität',
      summary: 'Ein Luftqualitätsindex fasst mehrere Schadstoffe in einer Zahl zusammen. Halcyon nutzt die offizielle Skala des jeweiligen Landes: den indischen AQI (CPCB) in Indien, den europäischen Index in Europa und den US-AQI anderswo.',
      read: [
        'Indischer AQI: 0–50 gut, 51–100 zufriedenstellend, 101–200 mäßig, 201–300 schlecht, 301–400 sehr schlecht, über 400 gravierend.',
        'In Indien ist die Hauptzahl das 24-Stunden-Mittel, genau wie der CPCB es veröffentlicht. „Letzte Stunde“ zeigt den neuesten Stundenwert, der abends und am frühen Morgen oft höher liegt.',
        'PM2,5 sind feine Partikel aus Rauch, Staub und Verkehr, die tief in die Lunge gelangen.',
        'Die Schadstoffbalken vergleichen jeden Messwert mit dem 24-Stunden-Leitwert der Weltgesundheitsorganisation.',
      ],
      why: 'Zeigt dir, wann du das Training nach drinnen verlegen, die Fenster schließen oder eine Maske tragen solltest.',
      ask: 'Ist die Luft heute gut genug für Sport?',
      faq: [
        [
          'Warum weicht das von Google oder einer anderen App ab?',
          'Apps nutzen unterschiedliche Skalen und Quellen. Der US-AQI gibt derselben Luft eine deutlich höhere Zahl als die indische CPCB-Skala, und Googles Universal AQI läuft umgekehrt (höher heißt sauberer). Manche Apps zeigen außerdem nur eine einzelne Stunde, während der CPCB über 24 Stunden mittelt. Halcyon zeigt die offizielle CPCB-Zahl der nächsten öffentlichen Messstelle, wenn eine im Umkreis von 25 km liegt, und sagt dir, woher jede Zahl stammt.',
        ],
        [
          'Welcher Quelle vertraut Halcyon am meisten?',
          'Zuerst der nächsten Messstelle des Central Pollution Control Board (des offiziellen nationalen Netzes), dann einer nahen Messung des Projekts World Air Quality Index und erst danach dem Atmosphärenmodell CAMS, das etwa 40 km pro Gitterzelle abdeckt.',
        ],
        [
          'Wie oft wird aktualisiert?',
          'Die Messstellen melden stündlich. Halcyon prüft alle 10 Minuten, solange die App offen ist, und sofort, wenn du zurückkehrst, daher erscheint ein neuer Wert wenige Minuten nach der Veröffentlichung.',
        ],
      ],
    },
    outfit: {
      title: 'Was anziehen',
      summary: 'Ein Kleidungsvorschlag für die nächsten 12 Stunden, nach gefühlter Temperatur, Regen, Wind und UV.',
      read: ['Schichten werden empfohlen, wenn der Tag um 8° oder mehr schwankt.', 'Der Schirm-Hinweis erscheint ab 30 % Regenwahrscheinlichkeit.'],
      why: 'Erspart dir, vor dem Losgehen fünf verschiedene Werte zu prüfen.',
      ask: 'Was soll ich heute anziehen?',
    },
    activities: {
      title: 'Aktivitätenplaner',
      summary: 'Jede Stunde der nächsten 36 Stunden, bewertet für deine Pläne, mit dem besten Zeitfenster heute, heute Abend oder morgen und den Daten dahinter.',
      read: [
        'Jede Aktivität gewichtet, was für sie zählt: Taupunkt und Luftqualität beim Laufen, Wind beim Radfahren, Wolken und Mondstand bei den Sternen, kommender Regen und Luftfeuchtigkeit bei der Wäsche.',
        'Sehr gut ist eine Note von 8 von 10 oder mehr, Gut 6, Mittel 4; darunter ist es Schlecht. Die zuerst genannten Daten sind die, die eine Aktivität ausbremsen.',
        'Tippe auf eine Aktivität für ihr stündliches Diagramm, und nutze Aktivitäten wählen, um festzulegen, welche angezeigt werden.',
      ],
      why: 'Macht aus der Vorhersage einen Plan: Du weißt, wann, nicht nur was, und warum.',
      ask: 'Was kann ich heute draußen am besten unternehmen?',
    },
    alerts: {
      title: 'Hinweise',
      summary: 'Halcyon hebt wichtige Bedingungen der nächsten 24 Stunden hervor: Gewitter, Starkregen, Hitze, Kälte, Wind, UV, Nebel und schlechte Luft.',
      read: [
        'Hinweis: gut zu wissen. Achtung: plane damit. Warnung: handle.',
        'Sie stammen aus den Vorhersagedaten und werden von keiner offiziellen Stelle herausgegeben.',
      ],
      why: 'Für offizielle Warnungen folge immer deinem nationalen Wetterdienst und den Behörden vor Ort.',
      ask: 'Gibt es Wetterrisiken, die ich kennen sollte?',
    },
  },

  faq: [
    [
      'Woher kommt die Vorhersage?',
      'Halcyon nutzt Open-Meteo, das hochauflösende nationale Wettermodelle (von Diensten wie ECMWF, NOAA, DWD und weiteren) zu einer hyperlokalen Vorhersage vereint. Der „Jetzt“-Wert wird mit der Wetterstation des nächsten Flughafens abgeglichen. Die Luftqualität stammt in Indien von der nächsten offiziellen CPCB-Messstelle, sonst von Messstationen über das Projekt World Air Quality Index oder vom Atmosphärenmodell CAMS, wenn keine Station in der Nähe ist.',
    ],
    [
      'Wie funktioniert Halcyon AI?',
      'Häufige Fragen werden sofort auf deinem Gerät von Halcyons Analyse-Engine beantwortet, auch offline. Mit eingeschalteter Cloud-KI gehen offene Fragen an eine sichere Serverfunktion, die deine aktuelle Vorhersage als Kontext ergänzt. Mit ausgeschalteter Cloud-KI verlässt deine Frage nie das Gerät.',
    ],
    [
      'Bleibt mein Standort privat?',
      'Dein Standort wird nur verwendet, um die Vorhersage abzurufen. Die Koordinaten werden vor dem Senden auf etwa 100 Meter gerundet, und deine Orte und Einstellungen bleiben in diesem Browser. Nur wenn du Benachrichtigungen einschaltest, speichert der Halcyon-Server den Benachrichtigungsort (auf etwa 1 km gerundet) und deine Auswahl, und er löscht alles, sobald du sie ausschaltest.',
    ],
    [
      'Warum unterscheiden sich die Hinweise von denen des nationalen Wetterdienstes?',
      'Halcyons Hinweise werden aus den Vorhersagedaten berechnet, um dir bei der Planung zu helfen. Sie sind keine offiziellen Warnungen. Bei Unwetter folge immer deinem nationalen Wetterdienst und den Behörden vor Ort.',
    ],
    [
      'Wie installiere ich Halcyon auf meinem Telefon?',
      'Öffne auf Android das Chrome-Menü und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“. Tippe auf dem iPhone in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Danach öffnet sich Halcyon im Vollbild wie eine native App.',
    ],
    [
      'Funktioniert es ohne Internet?',
      'Ja. Die App und deine letzte Vorhersage werden auf dem Gerät gespeichert, daher öffnet sich Halcyon offline und der Assistent auf dem Gerät antwortet weiter. Neue Daten werden geladen, sobald du wieder online bist.',
    ],
    [
      'Wie ändere ich die Sprache?',
      'Öffne Einstellungen und tippe ganz oben auf Sprache. Wähle eine von 30 Sprachen, und alle Bildschirme, Tipps, Benachrichtigungen sowie Halcyon AI wechseln auf einmal. Standard ist Englisch.',
    ],
    [
      'Wie ändere ich Einheiten, Design oder die Art, wie Halcyon AI spricht?',
      'Öffne Einstellungen. Unter Einheiten findest du Temperatur, Wind, Regen, Luftdruck, Entfernung, die Luftqualitätsskala und die Uhr. Unter Darstellung findest du das Design (Gerät, Tag oder Nacht), die Akzentfarbe, den Himmel und die Bewegung. Unter Halcyon AI wählst du den Tonfall, eine andere Antwortsprache und ob Antworten vorgelesen werden.',
    ],
    [
      'Wie funktionieren Benachrichtigungen? Nerven sie?',
      'Ab deinem zweiten Besuch bietet dir eine Karte unter Heute an, Benachrichtigungen einzuschalten: höchstens alle zwei Wochen, und nie wieder, wenn du sie zweimal schließt. Sobald du sie erlaubst, sind alle Benachrichtigungen aktiv (unter Einstellungen → Benachrichtigungen kannst du sie auswählen oder ganz abschalten). Du bekommst höchstens zwei Berichte am Tag (um 7 und um 18 Uhr) und Regen-, Gewitter- oder Luftwarnungen nur, wenn etwas bevorsteht, nie mehr als vier am Tag. Zwischen 22 und 7 Uhr kommen nur Gewitter durch. Füge Halcyon auf dem iPhone zuerst zum Home-Bildschirm hinzu.',
    ],
    [
      'Wie funktionieren Updates?',
      'Halcyon aktualisiert sich selbst. Neue Versionen werden im Hintergrund geladen und installiert, wenn du die App öffnest, oder wenn du sie verlässt, falls du gerade beschäftigt warst. Unter Einstellungen → App-Updates siehst du deine Version und kannst jederzeit nach Updates suchen.',
    ],
    [
      'Wie melde ich ein Problem oder schlage eine Idee vor?',
      'Öffne Fragen und tippe oben rechts auf Melden (es ist auch in diesem Hilfe-Center). Wähle ein Thema, beschreibe, was passiert ist, und gib deine E-Mail-Adresse an. Das Halcyon-Team erhält es sofort, und du bekommst eine Bestätigung mit einer Referenznummer. Deine E-Mail-Adresse wird nur genutzt, um dir zu dieser Meldung zu antworten.',
    ],
    [
      'Wie lösche ich meine Daten?',
      'Unter Einstellungen → Datenschutz & Daten kannst du den Chat löschen, die gespeicherten Orte entfernen oder Halcyon komplett zurücksetzen.',
    ],
  ],
};
