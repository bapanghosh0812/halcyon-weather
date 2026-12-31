import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Temperatura odczuwalna',
      summary: 'Temperatura, którą naprawdę czuje twoje ciało, z uwzględnieniem wilgotności, wiatru i słońca.',
      read: [
        'Wyższa niż rzeczywista: wilgotne powietrze spowalnia chłodzenie przez pot.',
        'Niższa niż rzeczywista: wiatr odbiera ciepło ciała (wychłodzenie wiatrem).',
        'Ubieraj się według temperatury odczuwalnej, a nie termometru.',
      ],
      why: 'To najlepsza liczba, by zdecydować, co założyć i jak bardzo się wysilać.',
      ask: 'Dlaczego temperatura odczuwalna różni się od rzeczywistej?',
    },
    uv: {
      title: 'Indeks UV',
      summary: 'Siła promieniowania ultrafioletowego słońca, które powoduje oparzenia, w skali od 0 do 11+.',
      read: [
        '0–2 Niski: ochrona niepotrzebna.',
        '3–5 Umiarkowany: okulary przeciwsłoneczne i SPF 30 przy dłuższym pobycie na zewnątrz.',
        '6–7 Wysoki: cień w południe, kapelusz i SPF 30+.',
        '8–10 Bardzo wysoki: nieosłonięta skóra może się poparzyć w niecałe 20 minut.',
        '11+ Ekstremalny: unikaj słońca w południe.',
      ],
      why: 'UV może być wysokie nawet w chłodne lub pochmurne dni, więc sama temperatura nie wystarczy.',
      ask: 'Kiedy dziś UV jest najniższe?',
    },
    wind: {
      title: 'Wiatr',
      summary: 'Średnia prędkość wiatru, kierunek, z którego wieje, i najsilniejsze krótkie porywy.',
      read: [
        'Kierunek mówi, skąd wieje wiatr: wiatr północny wieje z północy.',
        'Porywy to krótkie podmuchy, które mogą być znacznie silniejsze niż średnia.',
        'Nazwa w skali Beauforta (na przykład „dość silny wiatr”) opisuje, jak odczuwasz go na zewnątrz.',
      ],
      why: 'Porywy mają znaczenie dla rowerzystów, wysokich pojazdów, parasoli i wszystkiego, co luźno stoi na zewnątrz.',
      ask: 'Jak bardzo będzie dziś wiało?',
    },
    humidity: {
      title: 'Wilgotność i punkt rosy',
      summary: 'Wilgotność względna mówi, jak bardzo powietrze jest nasycone; punkt rosy to temperatura, w której pojawiłaby się rosa.',
      read: [
        'Punkt rosy najlepiej mówi o komforcie: poniżej 13° świeżo, 16–18° nieco wilgotno, powyżej 21° lepko.',
        'Wysoka wilgotność względna w chłodny poranek zwykle oznacza zamglenie lub rosę, a nie dyskomfort.',
      ],
      why: 'Wilgotne powietrze utrudnia znoszenie upału, bo pot paruje wolniej.',
      ask: 'Czy dziś będzie parno?',
    },
    pressure: {
      title: 'Ciśnienie atmosferyczne',
      summary: 'Ciężar atmosfery nad tobą, przeliczony na poziom morza, oraz to, czy rośnie, czy spada.',
      read: [
        'Rosnące ciśnienie zwykle przynosi stabilną, suchszą pogodę.',
        'Spadające ciśnienie często zapowiada chmury, wiatr lub deszcz.',
        'Typowe ciśnienie na poziomie morza wynosi około 1013 hPa.',
      ],
      why: 'Tendencja to wczesna wskazówka zmiany pogody, a niektóre osoby dostają bólu głowy, gdy ciśnienie szybko spada.',
      ask: 'Co tendencja ciśnienia oznacza na dziś?',
    },
    visibility: {
      title: 'Widoczność',
      summary: 'Jak daleko widać wyraźnie; spada przy mgle, zamgleniu, smogu, ulewie lub śniegu.',
      read: ['10 km lub więcej: przejrzyście.', '1–5 km: zamglenie.', 'Poniżej 1 km: mgła; jedź na światłach mijania.'],
      why: 'Liczy się głównie w czasie jazdy, lotów i fotografowania.',
      ask: 'Czy mgła utrudni mi dojazd?',
    },
    precipitation: {
      title: 'Deszcz i szansa na deszcz',
      summary: 'Szansa na mierzalny deszcz w każdej godzinie i ile może go spaść.',
      read: [
        'Szansa 40% oznacza, że pada w około 4 na 10 podobnych sytuacji, a nie że pada przez 40% godziny.',
        'Ilości: poniżej 1 mm to słaby deszcz, 1–4 mm umiarkowany, a powyżej 7,6 mm na godzinę silny.',
        'Mapa opadów, z kafelka Deszcz: deszcz zmierzony przez radar lub satelitę w ostatnich dwóch godzinach, a potem miejsca, gdzie jest spodziewany przez najbliższe 12 godzin. Mapę można przesuwać i powiększać.',
      ],
      why: 'Szansa i ilość razem mówią, czy warto brać parasol lub zmieniać plany.',
      ask: 'Czy dziś potrzebuję parasola?',
    },
    sun: {
      title: 'Słońce i złota godzina',
      summary: 'Wschód i zachód słońca oraz okna miękkiego światła, które kochają fotografowie, liczone z prawdziwego położenia słońca.',
      read: [
        'Złota godzina: słońce jest mniej niż 6° nad horyzontem, a światło jest ciepłe i niskie.',
        'Niebieska godzina: tuż po zachodzie (lub przed wschodem) słońca, gdy niebo robi się głęboko niebieskie.',
        'Łuk pokazuje, gdzie dziś jest słońce na swojej drodze.',
      ],
      why: 'Przydatne do fotografii, treningów na zewnątrz i planowania wieczoru.',
      ask: 'Kiedy dziś jest złota godzina?',
    },
    moon: {
      title: 'Faza księżyca',
      summary: 'Jaka część księżyca jest oświetlona i czy przybywa, czy ubywa.',
      read: ['Nów: najciemniejsze niebo, idealne do obserwacji gwiazd.', 'Pełnia: jasne noce, które przyćmiewają słabe gwiazdy.'],
      why: 'Po chmurach to światło księżyca najbardziej wpływa na obserwację gwiazd.',
      ask: 'Czy dzisiejsza noc jest dobra do obserwacji gwiazd?',
    },
    air: {
      title: 'Jakość powietrza',
      summary: 'Indeks jakości powietrza łączy kilka zanieczyszczeń w jedną liczbę. Halcyon używa oficjalnej skali każdego kraju: indyjskiego AQI (CPCB) w Indiach, europejskiego indeksu w Europie i amerykańskiego AQI w pozostałych miejscach.',
      read: [
        'Indyjski AQI: 0–50 dobra, 51–100 zadowalająca, 101–200 umiarkowana, 201–300 zła, 301–400 bardzo zła, powyżej 400 krytyczna.',
        'W Indiach główna liczba to średnia z 24 godzin, dokładnie tak, jak publikuje ją CPCB. „Ostatnia godzina” pokazuje najnowszy odczyt godzinowy, który wieczorem i wcześnie rano bywa wyższy.',
        'PM2,5 to drobne cząstki z dymu, pyłu i ruchu ulicznego, które docierają głęboko do płuc.',
        'Paski zanieczyszczeń porównują każdy odczyt z 24-godzinną wytyczną Światowej Organizacji Zdrowia.',
      ],
      why: 'Podpowiada, kiedy przenieść trening do środka, zamknąć okna lub założyć maseczkę.',
      ask: 'Czy powietrze jest dziś dobre do ćwiczeń?',
      faq: [
        [
          'Dlaczego to się różni od Google lub innej aplikacji?',
          'Aplikacje używają różnych skal i źródeł. Amerykański AQI daje temu samemu powietrzu znacznie wyższą liczbę niż indyjska skala CPCB, a Universal AQI Google działa odwrotnie (wyżej znaczy czyściej). Niektóre aplikacje pokazują też jedną godzinę, podczas gdy CPCB uśrednia 24 godziny. Halcyon pokazuje oficjalną liczbę CPCB z najbliższej publicznej stacji, jeśli jest w promieniu 25 km, i mówi, skąd pochodzi każda liczba.',
        ],
        [
          'Któremu źródłu Halcyon ufa najbardziej?',
          'Najpierw najbliższej stacji Central Pollution Control Board (oficjalnej sieci krajowej), potem pobliskiemu pomiarowi projektu World Air Quality Index, a dopiero potem modelowi atmosferycznemu CAMS, który obejmuje około 40 km na komórkę.',
        ],
        [
          'Jak często dane się aktualizują?',
          'Stacje nadają co godzinę. Halcyon sprawdza co 10 minut, gdy aplikacja jest otwarta, i od razu, gdy do niej wracasz, więc nowy odczyt pojawia się kilka minut po publikacji.',
        ],
      ],
    },
    outfit: {
      title: 'Co na siebie',
      summary: 'Propozycja ubioru na najbliższe 12 godzin na podstawie temperatury odczuwalnej, deszczu, wiatru i UV.',
      read: ['Warstwy są polecane, gdy dzień zmienia się o 8° lub więcej.', 'Rada o parasolu pojawia się od 30% szansy na deszcz.'],
      why: 'Oszczędza sprawdzania pięciu różnych liczb przed wyjściem.',
      ask: 'Co powinienem dziś założyć?',
    },
    activities: {
      title: 'Planer aktywności',
      summary: 'Każda godzina najbliższych 36 godzin oceniona pod twoje plany, z najlepszym momentem dziś, wieczorem lub jutro i danymi, które za tym stoją.',
      read: [
        'Każda aktywność waży to, co dla niej ważne: punkt rosy i jakość powietrza przy bieganiu, wiatr przy rowerze, chmury i położenie księżyca przy gwiazdach, nadchodzący deszcz i wilgotność przy praniu.',
        'Świetnie to ocena 8 na 10 lub więcej, Dobrze 6, Przeciętnie 4; poniżej jest Słabo. Dane wymienione jako pierwsze to te, które ograniczają aktywność.',
        'Dotknij aktywności, by zobaczyć wykres godzinowy, i użyj opcji Wybierz aktywności, by zdecydować, które się pokazują.',
      ],
      why: 'Zamienia prognozę w plan: wiesz kiedy, nie tylko co, i dlaczego.',
      ask: 'Co najlepiej dziś robić na zewnątrz?',
    },
    alerts: {
      title: 'Ostrzeżenia',
      summary: 'Halcyon wskazuje ważne warunki w ciągu najbliższych 24 godzin: burze, ulewy, upał, mróz, wiatr, UV, mgłę i złe powietrze.',
      read: [
        'Informacja: warto wiedzieć. Uwaga: zaplanuj z tym. Ostrzeżenie: działaj.',
        'Pochodzą z danych prognozy i nie są wydawane przez żadną oficjalną instytucję.',
      ],
      why: 'W sprawie oficjalnych ostrzeżeń zawsze kieruj się krajową służbą meteorologiczną i lokalnymi władzami.',
      ask: 'Czy są jakieś zagrożenia pogodowe, o których powinienem wiedzieć?',
    },
  },

  faq: [
    [
      'Skąd pochodzi prognoza?',
      'Halcyon korzysta z Open-Meteo, który łączy krajowe modele pogodowe wysokiej rozdzielczości (m.in. ECMWF, NOAA, DWD) w jedną hiperlokalną prognozę. Wartość „teraz” jest korygowana według stacji meteorologicznej najbliższego lotniska. Jakość powietrza pochodzi z najbliższej oficjalnej stacji CPCB w Indiach, z innych stacji pomiarowych przez projekt World Air Quality Index albo z modelu atmosferycznego CAMS, gdy w pobliżu nie ma stacji.',
    ],
    [
      'Jak działa Halcyon AI?',
      'Na częste pytania odpowiada od razu silnik analizy Halcyon na twoim urządzeniu, nawet offline. Gdy AI w chmurze jest włączone, otwarte pytania trafiają do bezpiecznej funkcji serwerowej, która dodaje twoją aktualną prognozę jako kontekst. Gdy jest wyłączone, twoje pytanie nigdy nie opuszcza urządzenia.',
    ],
    [
      'Czy moja lokalizacja pozostaje prywatna?',
      'Lokalizacja służy tylko do pobrania prognozy. Współrzędne są zaokrąglane do około 100 metrów przed wysłaniem, a twoje miejsca i ustawienia zostają w tej przeglądarce. Tylko gdy włączysz alerty, serwer Halcyon przechowuje miejsce alertów (zaokrąglone do około 1 km) i twoje wybory, a po ich wyłączeniu wszystko usuwa.',
    ],
    [
      'Dlaczego ostrzeżenia różnią się od komunikatów krajowej służby meteorologicznej?',
      'Ostrzeżenia Halcyon są wyliczane z danych prognozy, żeby pomóc ci planować. Nie są oficjalnymi komunikatami. Przy groźnej pogodzie zawsze kieruj się krajową służbą meteorologiczną i lokalnymi władzami.',
    ],
    [
      'Jak zainstalować Halcyon na telefonie?',
      'Na Androidzie otwórz menu Chrome i wybierz „Zainstaluj aplikację” lub „Dodaj do ekranu głównego”. Na iPhonie dotknij Udostępnij w Safari, a potem „Do ekranu początkowego”. Od tej chwili Halcyon otwiera się na pełnym ekranie jak zwykła aplikacja.',
    ],
    [
      'Czy działa bez internetu?',
      'Tak. Aplikacja i ostatnia prognoza są zapisane na urządzeniu, więc Halcyon otwiera się offline, a asystent na urządzeniu dalej odpowiada. Nowe dane wczytają się, gdy tylko wrócisz do sieci.',
    ],
    [
      'Jak zmienić język?',
      'Otwórz Ustawienia i dotknij Język na samej górze. Wybierz jeden z 30 języków, a wszystkie ekrany, wskazówki, alerty i Halcyon AI zmienią się naraz. Domyślnie jest angielski.',
    ],
    [
      'Jak zmienić jednostki, motyw lub sposób, w jaki mówi Halcyon AI?',
      'Otwórz Ustawienia. W Jednostkach są temperatura, wiatr, deszcz, ciśnienie, odległość, skala jakości powietrza i zegar. W Wyglądzie są motyw (Urządzenie, Dzień lub Noc), kolor akcentu, niebo i ruch. W Halcyon AI wybierzesz ton, inny język odpowiedzi i czytanie odpowiedzi na głos.',
    ],
    [
      'Jak działają alerty? Czy będą mi przeszkadzać?',
      'Od drugiej wizyty karta w zakładce Dziś proponuje włączenie alertów: najwyżej raz na dwa tygodnie, a po dwukrotnym zamknięciu już nigdy. Po zgodzie wszystkie alerty są włączone (w Ustawienia → Alerty możesz je wybrać albo wyłączyć całkiem). Dostajesz najwyżej dwa podsumowania dziennie (o 7:00 i 18:00), a alerty o deszczu, burzach lub złym powietrzu tylko wtedy, gdy coś nadciąga, nigdy więcej niż cztery dziennie. Między 22:00 a 7:00 przechodzą tylko burze. Na iPhonie najpierw dodaj Halcyon do ekranu początkowego.',
    ],
    [
      'Jak działają aktualizacje?',
      'Halcyon aktualizuje się sam. Nowe wersje pobierają się w tle i instalują, gdy otwierasz aplikację, albo gdy ją zamykasz, jeśli byłeś zajęty. W Ustawienia → Aktualizacje aplikacji widzisz swoją wersję i możesz w każdej chwili sprawdzić aktualizacje.',
    ],
    [
      'Jak zgłosić problem lub zaproponować pomysł?',
      'Otwórz Zapytaj i dotknij Zgłoś w prawym górnym rogu (jest też w tym centrum pomocy). Wybierz temat, opisz, co się stało, i podaj e-mail. Zespół Halcyon dostanie to od razu, a ty otrzymasz potwierdzenie z numerem zgłoszenia. Twój e-mail służy tylko do odpowiedzi na to zgłoszenie.',
    ],
    [
      'Jak usunąć moje dane?',
      'W Ustawienia → Prywatność i dane możesz wyczyścić rozmowę, usunąć zapisane miejsca albo całkowicie zresetować Halcyon.',
    ],
  ],
};
