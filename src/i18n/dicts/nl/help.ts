import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Gevoelstemperatuur',
      summary: 'De temperatuur die je lichaam echt voelt, rekening houdend met luchtvochtigheid, wind en zon.',
      read: [
        'Hoger dan de echte: vochtige lucht remt de afkoeling door zweet.',
        'Lager dan de echte: de wind voert lichaamswarmte af (windchill).',
        'Kleed je naar de gevoelstemperatuur, niet naar de thermometer.',
      ],
      why: 'Het is het beste getal om te kiezen wat je aantrekt en hoe hard je je inspant.',
      ask: 'Waarom wijkt de gevoelstemperatuur af van de echte temperatuur?',
    },
    uv: {
      title: 'Uv-index',
      summary: 'De sterkte van de ultraviolette straling van de zon, die verbranding veroorzaakt, op een schaal van 0 tot 11+.',
      read: [
        '0–2 Laag: geen bescherming nodig.',
        '3–5 Matig: zonnebril en SPF 30 als je lang buiten bent.',
        '6–7 Hoog: rond het middaguur schaduw, een hoed en SPF 30+.',
        '8–10 Zeer hoog: onbeschermde huid kan binnen 20 minuten verbranden.',
        '11+ Extreem: vermijd de middagzon.',
      ],
      why: 'De uv kan ook op koele of bewolkte dagen hoog zijn, dus de temperatuur alleen zegt weinig.',
      ask: 'Wanneer is de uv vandaag het laagst?',
    },
    wind: {
      title: 'Wind',
      summary: 'De gemiddelde windsnelheid, de richting waar hij vandaan komt en de sterkste korte windstoten.',
      read: [
        'De richting geeft aan waar de wind vandaan komt: een noordenwind waait uit het noorden.',
        'Windstoten zijn korte vlagen die veel harder kunnen zijn dan het gemiddelde.',
        'De naam op de schaal van Beaufort (bijvoorbeeld ‘frisse bries’) beschrijft hoe het buiten voelt.',
      ],
      why: 'Windstoten zijn belangrijk voor fietsen, hoge voertuigen, paraplu’s en alles wat buiten los staat.',
      ask: 'Hoe hard waait het vandaag?',
    },
    humidity: {
      title: 'Luchtvochtigheid en dauwpunt',
      summary: 'De relatieve luchtvochtigheid zegt hoe verzadigd de lucht is; het dauwpunt is de temperatuur waarbij dauw zou ontstaan.',
      read: [
        'Het dauwpunt is de beste maat voor comfort: onder 13° fris, 16–18° wat vochtig, boven 21° plakkerig.',
        'Een hoge relatieve vochtigheid op een koele ochtend betekent meestal nevel of dauw, geen ongemak.',
      ],
      why: 'Vochtige lucht maakt hitte zwaarder om te verdragen, omdat zweet langzamer verdampt.',
      ask: 'Wordt het vandaag benauwd?',
    },
    pressure: {
      title: 'Luchtdruk',
      summary: 'Het gewicht van de atmosfeer boven je, omgerekend naar zeeniveau, en of die stijgt of daalt.',
      read: [
        'Stijgende luchtdruk brengt meestal rustiger, droger weer.',
        'Dalende luchtdruk kondigt vaak wolken, wind of regen aan.',
        'De gebruikelijke luchtdruk op zeeniveau ligt rond 1013 hPa.',
      ],
      why: 'Het verloop is een vroeg teken van weersverandering, en sommige mensen krijgen hoofdpijn als hij snel daalt.',
      ask: 'Wat betekent het verloop van de luchtdruk voor vandaag?',
    },
    visibility: {
      title: 'Zicht',
      summary: 'Hoe ver je duidelijk kunt zien; het neemt af bij mist, nevel, smog, zware regen of sneeuw.',
      read: ['10 km of meer: helder.', '1–5 km: nevel.', 'Minder dan 1 km: mist; rij met dimlicht.'],
      why: 'Vooral belangrijk bij autorijden, vliegen en fotograferen.',
      ask: 'Hindert mist mijn woon-werkverkeer?',
    },
    precipitation: {
      title: 'Regen en kans op regen',
      summary: 'De kans op meetbare regen in elk uur, en hoeveel er naar verwachting valt.',
      read: [
        '40% kans betekent dat het in ongeveer 4 van de 10 vergelijkbare situaties regent, niet dat het 40% van het uur regent.',
        'Hoeveelheden: minder dan 1 mm is licht, 1–4 mm matig en meer dan 7,6 mm per uur zwaar.',
        'Regenkaart, via de tegel Regen: de regen die radar of satelliet de afgelopen twee uur heeft gemeten en daarna waar de komende 12 uur regen wordt verwacht. Je kunt de kaart verschuiven en zoomen.',
      ],
      why: 'Kans en hoeveelheid samen vertellen of een paraplu of andere plannen de moeite waard zijn.',
      ask: 'Heb ik vandaag een paraplu nodig?',
    },
    sun: {
      title: 'Zon en gouden uur',
      summary: 'Zonsopkomst, zonsondergang en de momenten met zacht licht waar fotografen dol op zijn, berekend uit de echte stand van de zon.',
      read: [
        'Gouden uur: de zon staat minder dan 6° boven de horizon, met warm, laag licht.',
        'Blauwe uur: vlak na zonsondergang (of voor zonsopkomst), als de lucht diepblauw wordt.',
        'De boog laat zien waar de zon vandaag op haar baan staat.',
      ],
      why: 'Handig voor fotografie, buiten sporten en het plannen van je avond.',
      ask: 'Wanneer is het gouden uur vandaag?',
    },
    moon: {
      title: 'Maanfase',
      summary: 'Hoeveel van de maan verlicht is, en of ze groeit (wassend) of krimpt (afnemend).',
      read: ['Nieuwe maan: de donkerste hemel, ideaal voor sterren.', 'Volle maan: lichte nachten die zwakke sterren overstralen.'],
      why: 'Na de bewolking heeft het maanlicht de meeste invloed op sterren kijken.',
      ask: 'Is het vannacht goed om sterren te kijken?',
    },
    air: {
      title: 'Luchtkwaliteit',
      summary: 'Een luchtkwaliteitsindex vat verschillende verontreinigende stoffen samen in één getal. Halcyon gebruikt de officiële schaal van elk land: de Indiase AQI (CPCB) in India, de Europese index in Europa en de Amerikaanse AQI elders.',
      read: [
        'Indiase AQI: 0–50 goed, 51–100 voldoende, 101–200 matig, 201–300 slecht, 301–400 zeer slecht, boven 400 ernstig.',
        'In India is het hoofdgetal het gemiddelde over 24 uur, precies zoals het CPCB het publiceert. ‘Laatste uur’ toont de meest recente uurwaarde, die ’s avonds en vroeg in de ochtend vaak hoger is.',
        'PM2,5 zijn fijne deeltjes van rook, stof en verkeer die diep in de longen komen.',
        'De balken voor verontreinigende stoffen vergelijken elke meting met de 24-uursrichtlijn van de Wereldgezondheidsorganisatie.',
      ],
      why: 'Vertelt je wanneer je beter binnen traint, de ramen sluit of een masker draagt.',
      ask: 'Is de lucht vandaag goed genoeg om te sporten?',
      faq: [
        [
          'Waarom verschilt dit van Google of een andere app?',
          'Apps gebruiken verschillende schalen en bronnen. De Amerikaanse AQI geeft dezelfde lucht een veel hoger getal dan de Indiase CPCB-schaal, en de Universal AQI van Google werkt omgekeerd (hoger betekent schoner). Sommige apps tonen ook maar één uur, terwijl het CPCB over 24 uur middelt. Halcyon toont het officiële CPCB-getal van het dichtstbijzijnde openbare meetstation als er een binnen 25 km is, en vertelt waar elk getal vandaan komt.',
        ],
        [
          'Welke bron vertrouwt Halcyon het meest?',
          'Eerst het dichtstbijzijnde meetstation van de Central Pollution Control Board (het officiële nationale netwerk), daarna een meting in de buurt van het project World Air Quality Index, en pas daarna het atmosfeermodel CAMS, dat ongeveer 40 km per rastercel beslaat.',
        ],
        [
          'Hoe vaak wordt het bijgewerkt?',
          'Meetstations melden elk uur. Halcyon controleert elke 10 minuten zolang de app openstaat en zodra je terugkomt, dus een nieuwe meting verschijnt een paar minuten nadat die is gepubliceerd.',
        ],
      ],
    },
    outfit: {
      title: 'Wat trek je aan',
      summary: 'Een kledingadvies voor de komende 12 uur, op basis van gevoelstemperatuur, regen, wind en uv.',
      read: ['Laagjes worden aangeraden als de dag 8° of meer schommelt.', 'Het paraplu-advies verschijnt vanaf 30% kans op regen.'],
      why: 'Scheelt je vijf verschillende getallen checken voor je de deur uitgaat.',
      ask: 'Wat moet ik vandaag aantrekken?',
    },
    activities: {
      title: 'Activiteitenplanner',
      summary: 'Elk uur van de komende 36 uur beoordeeld voor je plannen, met het beste moment vandaag, vanavond of morgen en de gegevens erachter.',
      read: [
        'Elke activiteit weegt wat ertoe doet: dauwpunt en luchtkwaliteit bij hardlopen, wind bij fietsen, bewolking en maanstand bij sterren, naderende regen en vochtigheid bij de was.',
        'Uitstekend is een 8 uit 10 of hoger, Goed een 6, Redelijk een 4; daaronder is het Slecht. De gegevens die als eerste staan, zijn de dingen die de activiteit tegenhouden.',
        'Tik op een activiteit voor de grafiek per uur, en gebruik Activiteiten kiezen om te bepalen welke er verschijnen.',
      ],
      why: 'Maakt van de verwachting een plan: je weet wanneer, niet alleen wat, en waarom.',
      ask: 'Wat kan ik vandaag het best buiten doen?',
    },
    alerts: {
      title: 'Waarschuwingen',
      summary: 'Halcyon licht belangrijke omstandigheden in de komende 24 uur uit: onweer, zware regen, hitte, kou, wind, uv, mist en slechte lucht.',
      read: [
        'Advies: goed om te weten. Let op: houd er rekening mee. Waarschuwing: onderneem actie.',
        'Ze komen uit de verwachtingsgegevens en worden door geen enkele officiële instantie uitgegeven.',
      ],
      why: 'Volg voor officiële waarschuwingen altijd je nationale weerdienst en de lokale autoriteiten.',
      ask: 'Zijn er weerrisico’s waar ik rekening mee moet houden?',
    },
  },

  faq: [
    [
      'Waar komt de verwachting vandaan?',
      'Halcyon gebruikt Open-Meteo, dat nationale weermodellen met hoge resolutie (van diensten zoals ECMWF, NOAA, DWD en andere) combineert tot één hyperlokale verwachting. De waarde voor ‘nu’ wordt bijgesteld met het weerstation van het dichtstbijzijnde vliegveld. De luchtkwaliteit komt in India van het dichtstbijzijnde officiële CPCB-meetstation, elders van meetstations via het project World Air Quality Index, of van het atmosfeermodel CAMS als er geen station in de buurt is.',
    ],
    [
      'Hoe werkt Halcyon AI?',
      'Veelgestelde vragen worden direct op je apparaat beantwoord door de analyse-engine van Halcyon, ook offline. Met cloud-AI aan gaan open vragen naar een beveiligde serverfunctie die je huidige verwachting als context toevoegt. Met cloud-AI uit verlaat je vraag nooit het apparaat.',
    ],
    [
      'Blijft mijn locatie privé?',
      'Je locatie wordt alleen gebruikt om de verwachting op te halen. Coördinaten worden voor verzending afgerond op ongeveer 100 meter, en je plaatsen en instellingen blijven in deze browser. Alleen als je meldingen aanzet, bewaart de Halcyon-server de meldingsplaats (afgerond op ongeveer 1 km) en je keuzes, en wist alles zodra je ze uitzet.',
    ],
    [
      'Waarom verschillen de waarschuwingen van die van de nationale weerdienst?',
      'De waarschuwingen van Halcyon worden berekend uit de verwachtingsgegevens om je te helpen plannen. Het zijn geen officiële waarschuwingen. Volg bij zwaar weer altijd je nationale weerdienst en de lokale autoriteiten.',
    ],
    [
      'Hoe installeer ik Halcyon op mijn telefoon?',
      'Open op Android het menu van Chrome en kies ‘App installeren’ of ‘Toevoegen aan startscherm’. Tik op een iPhone in Safari op Deel en daarna op ‘Zet op beginscherm’. Daarna opent Halcyon schermvullend, net als een gewone app.',
    ],
    [
      'Werkt het zonder internet?',
      'Ja. De app en je laatste verwachting worden op het apparaat bewaard, dus Halcyon opent offline en de assistent op het apparaat blijft antwoorden. Nieuwe gegevens worden geladen zodra je weer verbinding hebt.',
    ],
    [
      'Hoe verander ik de taal?',
      'Open Instellingen en tik helemaal bovenaan op Taal. Kies uit 30 talen en elk scherm, elke tip, elke melding en Halcyon AI wisselen in één keer. Engels is de standaard.',
    ],
    [
      'Hoe verander ik de eenheden, het thema of hoe Halcyon AI praat?',
      'Open Instellingen. Onder Eenheden vind je temperatuur, wind, regen, luchtdruk, afstand, de luchtkwaliteitsschaal en de klok. Onder Weergave vind je het thema (Apparaat, Dag of Nacht), de accentkleur, de lucht en beweging. Onder Halcyon AI kies je de toon, een andere antwoordtaal en of antwoorden worden voorgelezen.',
    ],
    [
      'Hoe werken meldingen? Gaan ze me storen?',
      'Vanaf je tweede bezoek biedt een kaart op Vandaag aan om meldingen aan te zetten: hoogstens één keer per twee weken, en nooit meer als je hem twee keer sluit. Zodra je ze toestaat, staan alle meldingen aan (onder Instellingen → Meldingen kun je ze kiezen of helemaal uitzetten). Je krijgt hoogstens twee berichten per dag (om 7 en 18 uur), en regen-, onweer- of luchtmeldingen alleen als er iets aankomt, nooit meer dan vier per dag. Tussen 22 en 7 uur komt alleen onweer door. Zet Halcyon op een iPhone eerst op je beginscherm.',
    ],
    [
      'Hoe werken updates?',
      'Halcyon werkt zichzelf bij. Nieuwe versies worden op de achtergrond gedownload en geïnstalleerd als je de app opent, of als je hem verlaat als je bezig was. Onder Instellingen → App-updates zie je je versie en kun je altijd naar updates zoeken.',
    ],
    [
      'Hoe meld ik een probleem of stel ik een idee voor?',
      'Open Vragen en tik rechtsboven op Melden (het staat ook in dit helpcentrum). Kies een onderwerp, vertel wat er gebeurde en vul je e-mailadres in. Het Halcyon-team krijgt het meteen, en jij krijgt een bevestiging met een referentienummer. Je e-mailadres wordt alleen gebruikt om je over die melding te antwoorden.',
    ],
    [
      'Hoe wis ik mijn gegevens?',
      'Onder Instellingen → Privacy en gegevens kun je het gesprek wissen, de opgeslagen plaatsen verwijderen of Halcyon helemaal resetten.',
    ],
  ],
};
