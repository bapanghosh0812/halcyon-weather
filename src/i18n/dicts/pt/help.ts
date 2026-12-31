import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Sensação térmica',
      summary: 'A temperatura que seu corpo realmente sente, levando em conta a umidade, o vento e o sol.',
      read: [
        'Mais alta que a real: o ar úmido atrasa o resfriamento do suor.',
        'Mais baixa que a real: o vento leva embora o calor do corpo (efeito do vento).',
        'Vista-se pela sensação térmica, não pelo termômetro.',
      ],
      why: 'É o melhor número para decidir o que vestir e quanto se esforçar.',
      ask: 'Por que a sensação é diferente da temperatura real?',
    },
    uv: {
      title: 'Índice UV',
      summary: 'A força da radiação ultravioleta do sol, a que queima a pele, numa escala de 0 a 11+.',
      read: [
        '0–2 Baixo: não precisa de proteção.',
        '3–5 Moderado: óculos de sol e FPS 30 para longos períodos fora.',
        '6–7 Alto: sombra perto do meio-dia, chapéu e FPS 30+.',
        '8–10 Muito alto: a pele pode queimar em menos de 20 minutos.',
        '11+ Extremo: evite o sol do meio-dia.',
      ],
      why: 'O UV pode ser alto mesmo em dias frescos ou nublados, então só a temperatura não é um bom guia.',
      ask: 'Quando o UV é mais seguro hoje?',
    },
    wind: {
      title: 'Vento',
      summary: 'A velocidade média do vento, de onde ele sopra e as rajadas curtas mais fortes.',
      read: [
        'A direção é de onde o vento vem: um vento norte sopra do norte.',
        'Rajadas são golpes curtos que podem ser bem mais fortes que a média.',
        'O nome da escala Beaufort (por exemplo, “brisa fresca”) descreve como ele se sente lá fora.',
      ],
      why: 'As rajadas importam para pedalar, dirigir veículos altos, guarda-chuvas e qualquer coisa solta ao ar livre.',
      ask: 'Quanto vento vai fazer hoje?',
    },
    humidity: {
      title: 'Umidade e ponto de orvalho',
      summary: 'A umidade relativa é o quanto o ar está saturado; o ponto de orvalho é a temperatura em que ele viraria orvalho.',
      read: [
        'O ponto de orvalho é o melhor guia de conforto: abaixo de 13° é fresco, 16–18° um pouco úmido, acima de 21° pegajoso.',
        'Umidade relativa alta numa manhã fria geralmente significa neblina ou orvalho, não desconforto.',
      ],
      why: 'O ar úmido deixa o calor mais difícil de aguentar porque o suor evapora mais devagar.',
      ask: 'Vai estar abafado hoje?',
    },
    pressure: {
      title: 'Pressão atmosférica',
      summary: 'O peso da atmosfera sobre você, medido ao nível do mar, e se está subindo ou caindo.',
      read: [
        'Pressão em alta costuma trazer tempo firme e mais seco.',
        'Pressão em queda muitas vezes anuncia nuvens, vento ou chuva.',
        'A pressão típica ao nível do mar fica em torno de 1013 hPa.',
      ],
      why: 'A tendência é uma pista antecipada de mudança no tempo, e algumas pessoas sentem dor de cabeça quando ela cai rápido.',
      ask: 'O que a tendência da pressão significa para hoje?',
    },
    visibility: {
      title: 'Visibilidade',
      summary: 'Até onde dá para ver com clareza; diminui com nevoeiro, neblina, névoa, chuva forte ou neve.',
      read: ['10 km ou mais: limpo.', '1–5 km: névoa ou neblina.', 'Menos de 1 km: nevoeiro; dirija com farol baixo.'],
      why: 'Importa principalmente para dirigir, voar e fotografar.',
      ask: 'O nevoeiro vai atrapalhar meu trajeto?',
    },
    precipitation: {
      title: 'Chuva e chance de chuva',
      summary: 'A chance de chuva mensurável em cada hora e quanto deve cair.',
      read: [
        '40% de chance significa que chove em cerca de 4 de cada 10 situações parecidas, não que chova 40% da hora.',
        'Quantidades: menos de 1 mm é fraca, 1–4 mm moderada e acima de 7,6 mm por hora forte.',
        'Mapa de chuva, no cartão Chuva: a chuva medida por radar ou satélite nas últimas duas horas e, depois, onde ela é esperada nas próximas 12 horas. Você pode mover e ampliar o mapa.',
      ],
      why: 'Juntar chance e quantidade diz se vale levar guarda-chuva ou mudar os planos.',
      ask: 'Preciso de guarda-chuva hoje?',
    },
    sun: {
      title: 'Sol e hora dourada',
      summary: 'Nascer e pôr do sol e as janelas de luz suave que os fotógrafos adoram, calculados pela posição real do sol.',
      read: [
        'Hora dourada: o sol está a menos de 6° acima do horizonte, com luz quente e baixa.',
        'Hora azul: logo depois do pôr do sol (ou antes do nascer), quando o céu fica azul intenso.',
        'O arco mostra onde o sol está no seu caminho hoje.',
      ],
      why: 'Útil para fotografia, treinos ao ar livre e para planejar a noite.',
      ask: 'Quando é a hora dourada hoje?',
    },
    moon: {
      title: 'Fase da lua',
      summary: 'Quanto da lua está iluminado e se ela está crescendo (crescente) ou diminuindo (minguante).',
      read: ['Lua nova: o céu mais escuro, ideal para ver estrelas.', 'Lua cheia: noites claras que apagam as estrelas fracas.'],
      why: 'Depois das nuvens, a luz da lua é o que mais influencia na observação das estrelas.',
      ask: 'Esta noite é boa para ver estrelas?',
    },
    air: {
      title: 'Qualidade do ar',
      summary: 'Um índice de qualidade do ar transforma vários poluentes em um só número. O Halcyon usa a escala oficial de cada país: o IQA da Índia (CPCB) na Índia, o IQA europeu na Europa e o IQA dos EUA nos demais lugares.',
      read: [
        'IQA da Índia: 0–50 boa, 51–100 satisfatória, 101–200 moderada, 201–300 ruim, 301–400 muito ruim, acima de 400 grave.',
        'Na Índia, o número principal é a média de 24 horas, exatamente como o CPCB publica. “Última hora” mostra o nível horário mais recente, que costuma ser mais alto à noite e no começo da manhã.',
        'PM2,5 são partículas finas de fumaça, poeira e trânsito que chegam ao fundo dos pulmões.',
        'As barras de poluentes comparam cada leitura com a diretriz de 24 horas da Organização Mundial da Saúde.',
      ],
      why: 'Diz quando levar o treino para dentro, fechar as janelas ou usar máscara.',
      ask: 'O ar está seguro para fazer exercício hoje?',
      faq: [
        [
          'Por que é diferente do Google ou de outro app?',
          'Os apps usam escalas e fontes diferentes. O IQA dos EUA dá ao mesmo ar um número bem maior que a escala CPCB da Índia, e o Universal AQI do próprio Google funciona ao contrário (mais alto significa mais limpo). Alguns apps também mostram uma única hora, enquanto o CPCB faz a média de 24 horas. O Halcyon mostra o número oficial do CPCB do monitor público mais próximo quando há um a menos de 25 km, e diz de onde vem cada número.',
        ],
        [
          'Em qual fonte o Halcyon mais confia?',
          'Primeiro no monitor mais próximo do Conselho Central de Controle da Poluição (a rede nacional oficial), depois numa medição próxima do projeto World Air Quality Index e só então no modelo atmosférico CAMS, que cobre cerca de 40 km por célula.',
        ],
        [
          'Com que frequência atualiza?',
          'Os monitores informam a cada hora. O Halcyon verifica a cada 10 minutos enquanto o app está aberto e assim que você volta a ele, então uma nova leitura aparece poucos minutos depois de publicada.',
        ],
      ],
    },
    outfit: {
      title: 'O que vestir',
      summary: 'Uma sugestão de roupa para as próximas 12 horas, a partir da sensação térmica, chuva, vento e UV.',
      read: ['Camadas são sugeridas quando o dia varia 8° ou mais.', 'A dica de guarda-chuva aparece a partir de 30% de chance de chuva.'],
      why: 'Poupa você de checar cinco números diferentes antes de sair.',
      ask: 'O que devo vestir hoje?',
    },
    activities: {
      title: 'Planejador de atividades',
      summary: 'Cada hora do próximo dia e meio pontuada para seus planos, com o melhor horário hoje, hoje à noite ou amanhã e os dados por trás.',
      read: [
        'Cada plano pesa o que importa para ele: ponto de orvalho e qualidade do ar para correr, vento para pedalar, nuvens e posição da lua para ver estrelas, chuva chegando e umidade para secar roupa.',
        'Ótimo é nota 8 ou mais de 10, Bom 6, Razoável 4; abaixo disso é Ruim. Os dados listados primeiro são os que seguram o plano.',
        'Toque num plano para ver o gráfico hora a hora e use Escolher atividades para decidir quais planos aparecem.',
      ],
      why: 'Transforma a previsão num plano: você sabe quando, não só o quê, e por quê.',
      ask: 'Qual é a melhor coisa para fazer ao ar livre hoje?',
    },
    alerts: {
      title: 'Avisos',
      summary: 'O Halcyon destaca condições importantes nas próximas 24 horas: tempestades, chuva forte, calor, frio, vento, UV, nevoeiro e ar ruim.',
      read: [
        'Aviso: vale saber. Atenção: planeje-se. Alerta: tome providências.',
        'Eles vêm dos dados de previsão, não são emitidos por nenhum órgão oficial.',
      ],
      why: 'Para alertas oficiais, siga sempre o serviço meteorológico nacional e as autoridades locais.',
      ask: 'Há algum risco do tempo que eu deva saber?',
    },
  },

  faq: [
    [
      'De onde vem a previsão?',
      'O Halcyon usa o Open-Meteo, que combina modelos meteorológicos nacionais de alta resolução (de serviços como ECMWF, NOAA, DWD e outros) numa única previsão hiperlocal. O “agora” é corrigido com a estação meteorológica do aeroporto mais próximo. A qualidade do ar vem do monitor oficial do CPCB mais próximo na Índia, de outras estações de medição pelo projeto World Air Quality Index ou do modelo atmosférico CAMS quando não há estação perto.',
    ],
    [
      'Como o Halcyon AI funciona?',
      'As perguntas comuns são respondidas na hora, no seu aparelho, pelo mecanismo de análise do Halcyon, mesmo sem conexão. Com a IA na nuvem ativada, perguntas abertas vão para uma função de servidor segura que acrescenta a previsão atual como contexto. Com a IA na nuvem desativada, sua pergunta nunca sai do aparelho.',
    ],
    [
      'Minha localização fica privada?',
      'Sua localização só é usada para buscar a previsão. As coordenadas são arredondadas para cerca de 100 metros antes do envio, e seus locais e configurações ficam só neste navegador. Só se você ativar os alertas o servidor do Halcyon guarda o local dos alertas (arredondado para cerca de 1 km) e suas escolhas, e apaga tudo quando você os desativa.',
    ],
    [
      'Por que os avisos são diferentes do serviço meteorológico nacional?',
      'Os avisos do Halcyon são calculados a partir dos dados de previsão para ajudar você a se planejar. Não são alertas oficiais. Em tempo severo, siga sempre o serviço meteorológico nacional e as autoridades locais.',
    ],
    [
      'Como instalo o Halcyon no celular?',
      'No Android, abra o menu do Chrome e escolha “Instalar app” ou “Adicionar à tela inicial”. No iPhone, toque em Compartilhar no Safari e depois em “Adicionar à Tela de Início”. Depois disso o Halcyon abre em tela cheia, como um app nativo.',
    ],
    [
      'Funciona sem internet?',
      'Sim. O app e sua previsão mais recente ficam salvos no aparelho, então o Halcyon abre sem conexão e o assistente do aparelho continua respondendo. Os dados novos carregam assim que você se reconecta.',
    ],
    [
      'Como mudo o idioma?',
      'Abra Configurações e toque em Idioma, no topo. Escolha qualquer um dos 30 idiomas e todas as telas, dicas, alertas e o Halcyon AI mudam de uma vez. O inglês é o padrão.',
    ],
    [
      'Como mudo as unidades, o tema ou o jeito de o Halcyon AI falar?',
      'Abra Configurações. Em Unidades estão temperatura, vento, chuva, pressão, distância, a escala de qualidade do ar e o relógio. Em Aparência ficam o tema (Aparelho, Dia ou Noite), a cor de destaque, o céu e o movimento. Em Halcyon AI você escolhe o tom, outro idioma de resposta e se as respostas são lidas em voz alta.',
    ],
    [
      'Como funcionam os alertas? Eles vão me incomodar?',
      'A partir da segunda visita, um cartão em Hoje oferece ativar os alertas: no máximo uma vez a cada duas semanas, e nunca mais depois de você fechá-lo duas vezes. Ao permitir, todos os alertas ficam ativados (em Configurações → Alertas você escolhe ou desativa de vez). Você recebe no máximo dois resumos por dia (às 7h e às 18h), e alertas de chuva, tempestade ou ar ruim só quando algo está para acontecer, nunca mais de quatro por dia. Entre 22h e 7h só passam tempestades. No iPhone, adicione primeiro o Halcyon à Tela de Início.',
    ],
    [
      'Como funcionam as atualizações?',
      'O Halcyon se atualiza sozinho. As novas versões são baixadas em segundo plano e instaladas quando você abre o app, ou quando sai dele se estava ocupado. Em Configurações → Atualizações do app você vê sua versão e pode procurar atualizações a qualquer momento.',
    ],
    [
      'Como relato um problema ou sugiro uma ideia?',
      'Abra Perguntar e toque em Relatar no canto superior direito (também está nesta central de ajuda). Escolha um assunto, conte o que aconteceu e informe seu e-mail. A equipe do Halcyon recebe na hora, e você recebe uma confirmação com um número de referência. Seu e-mail só é usado para responder sobre esse relato.',
    ],
    [
      'Como apago meus dados?',
      'Em Configurações → Privacidade e dados você pode limpar a conversa, remover os locais salvos ou redefinir o Halcyon por completo.',
    ],
  ],
};
