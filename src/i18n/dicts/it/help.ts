import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Temperatura percepita',
      summary: 'La temperatura che il tuo corpo sente davvero, tenendo conto di umidità, vento e sole.',
      read: [
        'Più alta di quella reale: l’aria umida rallenta il raffreddamento del sudore.',
        'Più bassa di quella reale: il vento porta via il calore del corpo (effetto wind chill).',
        'Vestiti in base alla temperatura percepita, non al termometro.',
      ],
      why: 'È il dato migliore per decidere cosa indossare e quanto sforzarti.',
      ask: 'Perché la temperatura percepita è diversa da quella reale?',
    },
    uv: {
      title: 'Indice UV',
      summary: 'L’intensità della radiazione ultravioletta del sole, quella che scotta, su una scala da 0 a 11+.',
      read: [
        '0–2 Basso: nessuna protezione necessaria.',
        '3–5 Moderato: occhiali da sole e SPF 30 se stai a lungo fuori.',
        '6–7 Alto: ombra verso mezzogiorno, cappello e SPF 30+.',
        '8–10 Molto alto: la pelle non protetta può scottarsi in meno di 20 minuti.',
        '11+ Estremo: evita il sole di mezzogiorno.',
      ],
      why: 'Gli UV possono essere alti anche nelle giornate fresche o nuvolose, quindi la temperatura da sola non basta.',
      ask: 'Quando sono più bassi gli UV oggi?',
    },
    wind: {
      title: 'Vento',
      summary: 'La velocità media del vento, la direzione da cui soffia e le raffiche brevi più forti.',
      read: [
        'La direzione indica da dove arriva il vento: un vento da nord soffia da nord.',
        'Le raffiche sono colpi brevi che possono essere molto più forti della media.',
        'Il nome sulla scala Beaufort (per esempio «vento teso») descrive come lo senti all’aperto.',
      ],
      why: 'Le raffiche contano per la bici, i veicoli alti, gli ombrelli e tutto ciò che è libero all’aperto.',
      ask: 'Quanto vento ci sarà oggi?',
    },
    humidity: {
      title: 'Umidità e punto di rugiada',
      summary: 'L’umidità relativa dice quanto è satura l’aria; il punto di rugiada è la temperatura a cui si formerebbe la rugiada.',
      read: [
        'Il punto di rugiada è la guida migliore al comfort: sotto i 13° è fresco, 16–18° un po’ umido, sopra i 21° appiccicoso.',
        'Un’umidità relativa alta in una mattina fresca di solito significa foschia o rugiada, non disagio.',
      ],
      why: 'L’aria umida rende il caldo più difficile da sopportare, perché il sudore evapora più lentamente.',
      ask: 'Oggi sarà afoso?',
    },
    pressure: {
      title: 'Pressione atmosferica',
      summary: 'Il peso dell’atmosfera sopra di te, riportato al livello del mare, e se sta salendo o scendendo.',
      read: [
        'Una pressione in aumento di solito porta tempo stabile e più asciutto.',
        'Una pressione in calo spesso annuncia nuvole, vento o pioggia.',
        'La pressione tipica al livello del mare è di circa 1013 hPa.',
      ],
      why: 'La tendenza è un primo indizio di cambiamento del tempo, e alcune persone hanno mal di testa quando scende in fretta.',
      ask: 'Cosa significa la tendenza della pressione per oggi?',
    },
    visibility: {
      title: 'Visibilità',
      summary: 'Fin dove si vede con chiarezza; si riduce con nebbia, foschia, smog, pioggia forte o neve.',
      read: ['10 km o più: limpida.', '1–5 km: foschia.', 'Meno di 1 km: nebbia; guida con gli anabbaglianti.'],
      why: 'Conta soprattutto per guidare, volare e fotografare.',
      ask: 'La nebbia ostacolerà il mio tragitto?',
    },
    precipitation: {
      title: 'Pioggia e probabilità di pioggia',
      summary: 'La probabilità di una pioggia misurabile in ogni ora, e quanta ne dovrebbe cadere.',
      read: [
        'Una probabilità del 40% significa che piove in circa 4 situazioni simili su 10, non che piove per il 40% dell’ora.',
        'Quantità: meno di 1 mm è debole, 1–4 mm moderata e oltre 7,6 mm all’ora forte.',
        'Mappa della pioggia, dal riquadro Pioggia: la pioggia misurata da radar o satellite nelle ultime due ore e poi dove è attesa nelle prossime 12 ore. Puoi spostare e ingrandire la mappa.',
      ],
      why: 'Probabilità e quantità insieme ti dicono se vale la pena prendere l’ombrello o cambiare programmi.',
      ask: 'Mi serve l’ombrello oggi?',
    },
    sun: {
      title: 'Sole e ora d’oro',
      summary: 'Alba, tramonto e i momenti di luce morbida amati dai fotografi, calcolati dalla vera posizione del sole.',
      read: [
        'Ora d’oro: il sole è a meno di 6° sopra l’orizzonte, con una luce calda e radente.',
        'Ora blu: subito dopo il tramonto (o prima dell’alba), quando il cielo diventa blu intenso.',
        'L’arco mostra dove si trova il sole lungo il suo percorso di oggi.',
      ],
      why: 'Utile per la fotografia, lo sport all’aperto e per organizzare la serata.',
      ask: 'Quand’è l’ora d’oro oggi?',
    },
    moon: {
      title: 'Fase lunare',
      summary: 'Quanta parte della luna è illuminata e se sta crescendo o calando.',
      read: ['Luna nuova: il cielo più buio, ideale per le stelle.', 'Luna piena: notti luminose che coprono le stelle deboli.'],
      why: 'Dopo le nuvole, la luce della luna è ciò che influisce di più sull’osservazione delle stelle.',
      ask: 'Stanotte è buona per osservare le stelle?',
    },
    air: {
      title: 'Qualità dell’aria',
      summary: 'Un indice di qualità dell’aria riassume diversi inquinanti in un solo numero. Halcyon usa la scala ufficiale di ogni paese: l’AQI indiano (CPCB) in India, l’indice europeo in Europa e l’AQI statunitense altrove.',
      read: [
        'AQI indiano: 0–50 buona, 51–100 soddisfacente, 101–200 moderata, 201–300 scadente, 301–400 molto scadente, oltre 400 grave.',
        'In India il numero principale è la media su 24 ore, esattamente come la pubblica il CPCB. «Ultima ora» mostra il valore orario più recente, spesso più alto la sera e al mattino presto.',
        'Il PM2,5 è costituito da particelle fini di fumo, polvere e traffico che arrivano in profondità nei polmoni.',
        'Le barre degli inquinanti confrontano ogni valore con la linea guida sulle 24 ore dell’Organizzazione mondiale della sanità.',
      ],
      why: 'Ti dice quando spostare l’allenamento al chiuso, chiudere le finestre o mettere la mascherina.',
      ask: 'L’aria è abbastanza buona per fare sport oggi?',
      faq: [
        [
          'Perché è diverso da Google o da un’altra app?',
          'Le app usano scale e fonti diverse. L’AQI statunitense dà alla stessa aria un numero molto più alto della scala CPCB indiana, e l’Universal AQI di Google funziona al contrario (più alto significa più pulito). Alcune app mostrano anche una sola ora, mentre il CPCB fa la media su 24 ore. Halcyon mostra il numero ufficiale CPCB della centralina pubblica più vicina quando ce n’è una entro 25 km, e indica da dove viene ogni numero.',
        ],
        [
          'Di quale fonte si fida di più Halcyon?',
          'Prima della centralina più vicina del Central Pollution Control Board (la rete nazionale ufficiale), poi di una misura vicina del progetto World Air Quality Index, e solo dopo del modello atmosferico CAMS, che copre circa 40 km per cella.',
        ],
        [
          'Ogni quanto si aggiorna?',
          'Le centraline trasmettono ogni ora. Halcyon controlla ogni 10 minuti mentre l’app è aperta e appena ci torni, quindi un nuovo valore compare pochi minuti dopo la pubblicazione.',
        ],
      ],
    },
    outfit: {
      title: 'Cosa indossare',
      summary: 'Un consiglio sull’abbigliamento per le prossime 12 ore, in base a temperatura percepita, pioggia, vento e UV.',
      read: ['Si consigliano più strati quando la giornata varia di 8° o più.', 'Il consiglio sull’ombrello compare dal 30% di probabilità di pioggia.'],
      why: 'Ti evita di controllare cinque dati diversi prima di uscire.',
      ask: 'Cosa dovrei indossare oggi?',
    },
    activities: {
      title: 'Pianificatore di attività',
      summary: 'Ogni ora delle prossime 36 ore valutata per i tuoi programmi, con il momento migliore oggi, stasera o domani e i dati che lo spiegano.',
      read: [
        'Ogni attività pesa ciò che conta per lei: punto di rugiada e qualità dell’aria per la corsa, vento per la bici, nuvole e posizione della luna per le stelle, pioggia in arrivo e umidità per il bucato.',
        'Ottimo è un voto di 8 su 10 o più, Buono 6, Discreto 4; sotto è Scarso. I dati elencati per primi sono quelli che frenano l’attività.',
        'Tocca un’attività per vedere il grafico ora per ora, e usa Scegli le attività per decidere quali mostrare.',
      ],
      why: 'Trasforma le previsioni in un programma: sai quando, non solo cosa, e perché.',
      ask: 'Qual è la cosa migliore da fare all’aperto oggi?',
    },
    alerts: {
      title: 'Avvisi',
      summary: 'Halcyon segnala le condizioni importanti delle prossime 24 ore: temporali, pioggia forte, caldo, freddo, vento, UV, nebbia e aria inquinata.',
      read: [
        'Avviso: buono a sapersi. Attenzione: organizzati. Allerta: agisci.',
        'Derivano dai dati di previsione e non sono emessi da alcun ente ufficiale.',
      ],
      why: 'Per le allerte ufficiali segui sempre il servizio meteorologico nazionale e le autorità locali.',
      ask: 'Ci sono rischi meteo da conoscere?',
    },
  },

  faq: [
    [
      'Da dove vengono le previsioni?',
      'Halcyon usa Open-Meteo, che combina modelli meteo nazionali ad alta risoluzione (di servizi come ECMWF, NOAA, DWD e altri) in un’unica previsione iperlocale. Il dato «adesso» viene corretto con la stazione meteo dell’aeroporto più vicino. La qualità dell’aria arriva dalla centralina ufficiale CPCB più vicina in India, da altre stazioni di misura tramite il progetto World Air Quality Index, oppure dal modello atmosferico CAMS quando non c’è una stazione vicina.',
    ],
    [
      'Come funziona Halcyon AI?',
      'Le domande comuni ricevono una risposta immediata sul tuo dispositivo dal motore di analisi di Halcyon, anche offline. Con l’IA nel cloud attiva, le domande aperte passano da una funzione server sicura che aggiunge le tue previsioni attuali come contesto. Con l’IA nel cloud disattivata, la tua domanda non lascia mai il dispositivo.',
    ],
    [
      'La mia posizione resta privata?',
      'La tua posizione serve solo a scaricare le previsioni. Le coordinate vengono arrotondate a circa 100 metri prima dell’invio, e i tuoi luoghi e le impostazioni restano in questo browser. Solo se attivi gli avvisi il server di Halcyon conserva il luogo degli avvisi (arrotondato a circa 1 km) e le tue scelte, e cancella tutto quando li disattivi.',
    ],
    [
      'Perché gli avvisi sono diversi da quelli del servizio meteorologico nazionale?',
      'Gli avvisi di Halcyon sono calcolati dai dati di previsione per aiutarti a organizzarti. Non sono allerte ufficiali. In caso di maltempo segui sempre il servizio meteorologico nazionale e le autorità locali.',
    ],
    [
      'Come installo Halcyon sul telefono?',
      'Su Android apri il menu di Chrome e scegli «Installa app» o «Aggiungi a schermata Home». Su iPhone tocca Condividi in Safari e poi «Aggiungi alla schermata Home». Da quel momento Halcyon si apre a schermo intero, come un’app nativa.',
    ],
    [
      'Funziona senza internet?',
      'Sì. L’app e le tue ultime previsioni sono salvate sul dispositivo, quindi Halcyon si apre offline e l’assistente sul dispositivo continua a rispondere. I nuovi dati si caricano appena torni online.',
    ],
    [
      'Come cambio la lingua?',
      'Apri Impostazioni e tocca Lingua, in alto. Scegline una tra 30 e ogni schermata, suggerimento, avviso e Halcyon AI cambiano tutti insieme. L’inglese è la lingua predefinita.',
    ],
    [
      'Come cambio le unità, il tema o il modo in cui parla Halcyon AI?',
      'Apri Impostazioni. In Unità trovi temperatura, vento, pioggia, pressione, distanza, la scala della qualità dell’aria e l’orologio. In Aspetto trovi il tema (Dispositivo, Giorno o Notte), il colore d’accento, il cielo e il movimento. In Halcyon AI scegli il tono, un’altra lingua delle risposte e se leggere le risposte ad alta voce.',
    ],
    [
      'Come funzionano gli avvisi? Mi disturberanno?',
      'Dalla seconda visita, una scheda in Oggi ti propone di attivare gli avvisi: al massimo una volta ogni due settimane, e mai più se la chiudi due volte. Una volta consentiti, tutti gli avvisi sono attivi (in Impostazioni → Avvisi puoi sceglierli o spegnerli del tutto). Ricevi al massimo due bollettini al giorno (alle 7 e alle 18) e avvisi di pioggia, temporali o aria inquinata solo quando qualcosa sta per arrivare, mai più di quattro al giorno. Tra le 22 e le 7 passano solo i temporali. Su iPhone, aggiungi prima Halcyon alla schermata Home.',
    ],
    [
      'Come funzionano gli aggiornamenti?',
      'Halcyon si aggiorna da solo. Le nuove versioni si scaricano in background e si installano quando apri l’app, o quando la chiudi se eri impegnato. In Impostazioni → Aggiornamenti dell’app vedi la tua versione e puoi cercare aggiornamenti quando vuoi.',
    ],
    [
      'Come segnalo un problema o propongo un’idea?',
      'Apri Chiedi e tocca Segnala in alto a destra (c’è anche in questo centro assistenza). Scegli un argomento, racconta cosa è successo e inserisci la tua e-mail. Il team di Halcyon la riceve subito, e tu ricevi una conferma con un numero di riferimento. La tua e-mail serve solo per risponderti su quella segnalazione.',
    ],
    [
      'Come cancello i miei dati?',
      'In Impostazioni → Privacy e dati puoi cancellare la conversazione, rimuovere i luoghi salvati o reimpostare completamente Halcyon.',
    ],
  ],
};
