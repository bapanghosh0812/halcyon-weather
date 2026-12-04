import { LANG_INFO, LANGS, type Lang } from '../../../shared/langs.ts';
import { CITIES, cityName, cityPath, hasLang, indexPath } from './catalog.ts';
import { dictFor, escapeHtml as esc } from './i18n/index.ts';
import { shell, type Alternate } from './shell.ts';

/**
 * The front page in each language (/hi, /bn, …; English is the app itself at /):
 * what Halcyon does, in the reader's language, with a way into the app already
 * set to that language and the most-visited cities.
 */

interface Landing {
  title: string;
  description: string;
  h1: string;
  sub: string;
  points: [string, string, string, string];
}

const L: Record<Lang, Landing> = {
  en: {
    title: 'Halcyon Weather: Live Forecast, Rain Alerts and Air Quality',
    description: 'Free weather app with live forecasts corrected by real weather stations, rain alerts, official warnings and air quality, a 14-day outlook and an AI assistant.',
    h1: 'Weather that speaks your language',
    sub: 'Live forecasts, rain alerts and air quality, explained in plain words. Free, private and it works offline.',
    points: ['Live weather for your exact spot, corrected by nearby weather stations', 'Rain alerts before it starts, and official warnings', 'Air quality from official monitors, with a 24-hour forecast', 'Halcyon AI tells you what to wear and when to go out'],
  },
  hi: {
    title: 'Halcyon Weather: लाइव मौसम, बारिश अलर्ट और वायु गुणवत्ता',
    description: 'मुफ़्त मौसम ऐप: मौसम स्टेशनों से सुधारा गया लाइव पूर्वानुमान, बारिश अलर्ट, आधिकारिक चेतावनियाँ, वायु गुणवत्ता, 14 दिन का पूर्वानुमान और हिंदी में जवाब देने वाला AI सहायक।',
    h1: 'आपकी भाषा में मौसम',
    sub: 'लाइव पूर्वानुमान, बारिश अलर्ट और वायु गुणवत्ता, आसान शब्दों में। मुफ़्त, निजी और ऑफ़लाइन भी चलता है।',
    points: ['आपकी सटीक जगह का लाइव मौसम, पास के मौसम स्टेशनों से सुधारा हुआ', 'बारिश शुरू होने से पहले अलर्ट, और आधिकारिक चेतावनियाँ', 'आधिकारिक केंद्रों से वायु गुणवत्ता, 24 घंटे के पूर्वानुमान के साथ', 'Halcyon AI बताता है क्या पहनें और कब बाहर जाएँ'],
  },
  bn: {
    title: 'Halcyon Weather: লাইভ আবহাওয়া, বৃষ্টির সতর্কতা ও বায়ুর মান',
    description: 'বিনামূল্যের আবহাওয়া অ্যাপ: আবহাওয়া কেন্দ্রের তথ্যে সংশোধিত লাইভ পূর্বাভাস, বৃষ্টির সতর্কতা, সরকারি সতর্কবার্তা, বায়ুর মান, ১৪ দিনের পূর্বাভাস এবং বাংলায় উত্তর দেওয়া AI সহকারী।',
    h1: 'আপনার ভাষায় আবহাওয়া',
    sub: 'লাইভ পূর্বাভাস, বৃষ্টির সতর্কতা আর বায়ুর মান, সহজ কথায়। বিনামূল্যে, ব্যক্তিগত, আর অফলাইনেও চলে।',
    points: ['আপনার সঠিক জায়গার লাইভ আবহাওয়া, কাছের আবহাওয়া কেন্দ্রের তথ্যে সংশোধিত', 'বৃষ্টি শুরুর আগেই সতর্কতা, সঙ্গে সরকারি সতর্কবার্তা', 'সরকারি কেন্দ্র থেকে বায়ুর মান, ২৪ ঘণ্টার পূর্বাভাস সহ', 'Halcyon AI বলে দেয় কী পরবেন আর কখন বেরোবেন'],
  },
  ta: {
    title: 'Halcyon Weather: நேரலை வானிலை, மழை எச்சரிக்கை மற்றும் காற்றின் தரம்',
    description: 'இலவச வானிலை செயலி: வானிலை நிலையங்களால் திருத்தப்பட்ட நேரலை முன்னறிவிப்பு, மழை எச்சரிக்கைகள், அதிகாரப்பூர்வ எச்சரிக்கைகள், காற்றின் தரம், 14 நாள் முன்னறிவிப்பு மற்றும் தமிழில் பதிலளிக்கும் AI உதவியாளர்.',
    h1: 'உங்கள் மொழியில் வானிலை',
    sub: 'நேரலை முன்னறிவிப்பு, மழை எச்சரிக்கை, காற்றின் தரம், எளிய சொற்களில். இலவசம், தனிப்பட்டது, இணையம் இல்லாமலும் இயங்கும்.',
    points: ['உங்கள் சரியான இடத்தின் நேரலை வானிலை, அருகிலுள்ள நிலையங்களால் திருத்தப்பட்டது', 'மழை தொடங்கும் முன் எச்சரிக்கை, அதிகாரப்பூர்வ எச்சரிக்கைகளுடன்', 'அதிகாரப்பூர்வ கண்காணிப்பு நிலையங்களின் காற்றின் தரம், 24 மணி நேர முன்னறிவிப்புடன்', 'என்ன அணிவது, எப்போது வெளியே செல்வது என Halcyon AI சொல்லும்'],
  },
  te: {
    title: 'Halcyon Weather: ప్రత్యక్ష వాతావరణం, వర్ష హెచ్చరికలు, గాలి నాణ్యత',
    description: 'ఉచిత వాతావరణ యాప్: వాతావరణ కేంద్రాలతో సరిదిద్దిన ప్రత్యక్ష సూచన, వర్ష హెచ్చరికలు, అధికారిక హెచ్చరికలు, గాలి నాణ్యత, 14 రోజుల సూచన మరియు తెలుగులో సమాధానం ఇచ్చే AI సహాయకుడు.',
    h1: 'మీ భాషలో వాతావరణం',
    sub: 'ప్రత్యక్ష సూచనలు, వర్ష హెచ్చరికలు, గాలి నాణ్యత, సులభమైన మాటల్లో. ఉచితం, ప్రైవేట్, ఆఫ్‌లైన్‌లో కూడా పనిచేస్తుంది.',
    points: ['మీ ఖచ్చితమైన ప్రదేశపు ప్రత్యక్ష వాతావరణం, సమీప కేంద్రాలతో సరిదిద్దినది', 'వర్షం మొదలయ్యే ముందే హెచ్చరిక, అధికారిక హెచ్చరికలతో', 'అధికారిక కేంద్రాల నుంచి గాలి నాణ్యత, 24 గంటల సూచనతో', 'ఏం వేసుకోవాలో, ఎప్పుడు బయటకు వెళ్లాలో Halcyon AI చెబుతుంది'],
  },
  mr: {
    title: 'Halcyon Weather: थेट हवामान, पावसाचे इशारे आणि हवेची गुणवत्ता',
    description: 'मोफत हवामान अ‍ॅप: हवामान केंद्रांनी दुरुस्त केलेला थेट अंदाज, पावसाचे इशारे, अधिकृत इशारे, हवेची गुणवत्ता, 14 दिवसांचा अंदाज आणि मराठीत उत्तर देणारा AI सहाय्यक.',
    h1: 'तुमच्या भाषेत हवामान',
    sub: 'थेट अंदाज, पावसाचे इशारे आणि हवेची गुणवत्ता, सोप्या शब्दांत. मोफत, खाजगी आणि ऑफलाइनही चालते.',
    points: ['तुमच्या नेमक्या ठिकाणचे थेट हवामान, जवळच्या केंद्रांनी दुरुस्त केलेले', 'पाऊस सुरू होण्याआधी इशारा, अधिकृत इशाऱ्यांसह', 'अधिकृत केंद्रांकडून हवेची गुणवत्ता, 24 तासांच्या अंदाजासह', 'काय घालावे आणि कधी बाहेर पडावे ते Halcyon AI सांगते'],
  },
  gu: {
    title: 'Halcyon Weather: લાઇવ હવામાન, વરસાદની ચેતવણી અને હવાની ગુણવત્તા',
    description: 'મફત હવામાન એપ: હવામાન કેન્દ્રોથી સુધારેલી લાઇવ આગાહી, વરસાદની ચેતવણી, સત્તાવાર ચેતવણીઓ, હવાની ગુણવત્તા, 14 દિવસની આગાહી અને ગુજરાતીમાં જવાબ આપતો AI સહાયક.',
    h1: 'તમારી ભાષામાં હવામાન',
    sub: 'લાઇવ આગાહી, વરસાદની ચેતવણી અને હવાની ગુણવત્તા, સરળ શબ્દોમાં. મફત, ખાનગી અને ઑફલાઇન પણ ચાલે છે.',
    points: ['તમારી ચોક્કસ જગ્યાનું લાઇવ હવામાન, નજીકના કેન્દ્રોથી સુધારેલું', 'વરસાદ શરૂ થાય તે પહેલાં ચેતવણી, સત્તાવાર ચેતવણીઓ સાથે', 'સત્તાવાર કેન્દ્રોમાંથી હવાની ગુણવત્તા, 24 કલાકની આગાહી સાથે', 'શું પહેરવું અને ક્યારે બહાર જવું તે Halcyon AI કહે છે'],
  },
  kn: {
    title: 'Halcyon Weather: ನೇರ ಹವಾಮಾನ, ಮಳೆ ಎಚ್ಚರಿಕೆ ಮತ್ತು ಗಾಳಿಯ ಗುಣಮಟ್ಟ',
    description: 'ಉಚಿತ ಹವಾಮಾನ ಆ್ಯಪ್: ಹವಾಮಾನ ಕೇಂದ್ರಗಳಿಂದ ಸರಿಪಡಿಸಿದ ನೇರ ಮುನ್ಸೂಚನೆ, ಮಳೆ ಎಚ್ಚರಿಕೆಗಳು, ಅಧಿಕೃತ ಎಚ್ಚರಿಕೆಗಳು, ಗಾಳಿಯ ಗುಣಮಟ್ಟ, 14 ದಿನಗಳ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಕನ್ನಡದಲ್ಲಿ ಉತ್ತರಿಸುವ AI ಸಹಾಯಕ.',
    h1: 'ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಹವಾಮಾನ',
    sub: 'ನೇರ ಮುನ್ಸೂಚನೆ, ಮಳೆ ಎಚ್ಚರಿಕೆ ಮತ್ತು ಗಾಳಿಯ ಗುಣಮಟ್ಟ, ಸರಳ ಪದಗಳಲ್ಲಿ. ಉಚಿತ, ಖಾಸಗಿ ಮತ್ತು ಆಫ್‌ಲೈನ್‌ನಲ್ಲೂ ಕೆಲಸ ಮಾಡುತ್ತದೆ.',
    points: ['ನಿಮ್ಮ ನಿಖರ ಸ್ಥಳದ ನೇರ ಹವಾಮಾನ, ಹತ್ತಿರದ ಕೇಂದ್ರಗಳಿಂದ ಸರಿಪಡಿಸಲಾಗಿದೆ', 'ಮಳೆ ಶುರುವಾಗುವ ಮೊದಲೇ ಎಚ್ಚರಿಕೆ, ಅಧಿಕೃತ ಎಚ್ಚರಿಕೆಗಳೊಂದಿಗೆ', 'ಅಧಿಕೃತ ಕೇಂದ್ರಗಳಿಂದ ಗಾಳಿಯ ಗುಣಮಟ್ಟ, 24 ಗಂಟೆಗಳ ಮುನ್ಸೂಚನೆಯೊಂದಿಗೆ', 'ಏನು ಧರಿಸಬೇಕು, ಯಾವಾಗ ಹೊರಗೆ ಹೋಗಬೇಕು ಎಂದು Halcyon AI ಹೇಳುತ್ತದೆ'],
  },
  ml: {
    title: 'Halcyon Weather: തത്സമയ കാലാവസ്ഥ, മഴ മുന്നറിയിപ്പ്, വായുവിന്റെ ഗുണനിലവാരം',
    description: 'സൗജന്യ കാലാവസ്ഥാ ആപ്പ്: കാലാവസ്ഥാ കേന്ദ്രങ്ങൾ തിരുത്തിയ തത്സമയ പ്രവചനം, മഴ മുന്നറിയിപ്പുകൾ, ഔദ്യോഗിക മുന്നറിയിപ്പുകൾ, വായുവിന്റെ ഗുണനിലവാരം, 14 ദിവസത്തെ പ്രവചനം, മലയാളത്തിൽ മറുപടി നൽകുന്ന AI സഹായി.',
    h1: 'നിങ്ങളുടെ ഭാഷയിൽ കാലാവസ്ഥ',
    sub: 'തത്സമയ പ്രവചനം, മഴ മുന്നറിയിപ്പ്, വായുവിന്റെ ഗുണനിലവാരം, ലളിതമായ വാക്കുകളിൽ. സൗജന്യം, സ്വകാര്യം, ഓഫ്‌ലൈനിലും പ്രവർത്തിക്കും.',
    points: ['നിങ്ങളുടെ കൃത്യമായ സ്ഥലത്തെ തത്സമയ കാലാവസ്ഥ, അടുത്തുള്ള കേന്ദ്രങ്ങൾ തിരുത്തിയത്', 'മഴ തുടങ്ങുംമുമ്പേ മുന്നറിയിപ്പ്, ഔദ്യോഗിക മുന്നറിയിപ്പുകൾക്കൊപ്പം', 'ഔദ്യോഗിക കേന്ദ്രങ്ങളിൽ നിന്നുള്ള വായുവിന്റെ ഗുണനിലവാരം, 24 മണിക്കൂർ പ്രവചനത്തോടെ', 'എന്ത് ധരിക്കണം, എപ്പോൾ പുറത്തിറങ്ങണം എന്ന് Halcyon AI പറയും'],
  },
  pa: {
    title: 'Halcyon Weather: ਲਾਈਵ ਮੌਸਮ, ਮੀਂਹ ਦੀ ਚੇਤਾਵਨੀ ਅਤੇ ਹਵਾ ਦੀ ਗੁਣਵੱਤਾ',
    description: 'ਮੁਫ਼ਤ ਮੌਸਮ ਐਪ: ਮੌਸਮ ਸਟੇਸ਼ਨਾਂ ਨਾਲ ਸੁਧਾਰਿਆ ਲਾਈਵ ਪੂਰਵ ਅਨੁਮਾਨ, ਮੀਂਹ ਦੀਆਂ ਚੇਤਾਵਨੀਆਂ, ਸਰਕਾਰੀ ਚੇਤਾਵਨੀਆਂ, ਹਵਾ ਦੀ ਗੁਣਵੱਤਾ, 14 ਦਿਨਾਂ ਦਾ ਪੂਰਵ ਅਨੁਮਾਨ ਅਤੇ ਪੰਜਾਬੀ ਵਿੱਚ ਜਵਾਬ ਦੇਣ ਵਾਲਾ AI ਸਹਾਇਕ।',
    h1: 'ਤੁਹਾਡੀ ਭਾਸ਼ਾ ਵਿੱਚ ਮੌਸਮ',
    sub: 'ਲਾਈਵ ਪੂਰਵ ਅਨੁਮਾਨ, ਮੀਂਹ ਦੀਆਂ ਚੇਤਾਵਨੀਆਂ ਅਤੇ ਹਵਾ ਦੀ ਗੁਣਵੱਤਾ, ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ। ਮੁਫ਼ਤ, ਨਿੱਜੀ ਅਤੇ ਆਫ਼ਲਾਈਨ ਵੀ ਚੱਲਦਾ ਹੈ।',
    points: ['ਤੁਹਾਡੀ ਸਹੀ ਥਾਂ ਦਾ ਲਾਈਵ ਮੌਸਮ, ਨੇੜਲੇ ਸਟੇਸ਼ਨਾਂ ਨਾਲ ਸੁਧਾਰਿਆ', 'ਮੀਂਹ ਸ਼ੁਰੂ ਹੋਣ ਤੋਂ ਪਹਿਲਾਂ ਚੇਤਾਵਨੀ, ਸਰਕਾਰੀ ਚੇਤਾਵਨੀਆਂ ਸਮੇਤ', 'ਸਰਕਾਰੀ ਕੇਂਦਰਾਂ ਤੋਂ ਹਵਾ ਦੀ ਗੁਣਵੱਤਾ, 24 ਘੰਟਿਆਂ ਦੇ ਪੂਰਵ ਅਨੁਮਾਨ ਨਾਲ', 'ਕੀ ਪਹਿਨਣਾ ਹੈ ਅਤੇ ਕਦੋਂ ਬਾਹਰ ਜਾਣਾ ਹੈ, Halcyon AI ਦੱਸਦਾ ਹੈ'],
  },
  or: {
    title: 'Halcyon Weather: ସିଧାସଳଖ ପାଣିପାଗ, ବର୍ଷା ଚେତାବନୀ ଓ ବାୟୁ ଗୁଣବତ୍ତା',
    description: 'ମାଗଣା ପାଣିପାଗ ଆପ୍: ପାଣିପାଗ କେନ୍ଦ୍ରଗୁଡ଼ିକ ଦ୍ୱାରା ସଂଶୋଧିତ ସିଧାସଳଖ ପୂର୍ବାନୁମାନ, ବର୍ଷା ଚେତାବନୀ, ସରକାରୀ ଚେତାବନୀ, ବାୟୁ ଗୁଣବତ୍ତା, 14 ଦିନର ପୂର୍ବାନୁମାନ ଏବଂ ଓଡ଼ିଆରେ ଉତ୍ତର ଦେଉଥିବା AI ସହାୟକ।',
    h1: 'ଆପଣଙ୍କ ଭାଷାରେ ପାଣିପାଗ',
    sub: 'ସିଧାସଳଖ ପୂର୍ବାନୁମାନ, ବର୍ଷା ଚେତାବନୀ ଓ ବାୟୁ ଗୁଣବତ୍ତା, ସହଜ ଶବ୍ଦରେ। ମାଗଣା, ଘରୋଇ ଏବଂ ଅଫଲାଇନରେ ମଧ୍ୟ ଚାଲେ।',
    points: ['ଆପଣଙ୍କ ସଠିକ ସ୍ଥାନର ସିଧାସଳଖ ପାଣିପାଗ, ନିକଟସ୍ଥ କେନ୍ଦ୍ର ଦ୍ୱାରା ସଂଶୋଧିତ', 'ବର୍ଷା ଆରମ୍ଭ ପୂର୍ବରୁ ଚେତାବନୀ, ସରକାରୀ ଚେତାବନୀ ସହିତ', 'ସରକାରୀ କେନ୍ଦ୍ରରୁ ବାୟୁ ଗୁଣବତ୍ତା, 24 ଘଣ୍ଟାର ପୂର୍ବାନୁମାନ ସହିତ', 'କ’ଣ ପିନ୍ଧିବେ ଓ କେବେ ବାହାରକୁ ଯିବେ, Halcyon AI କହେ'],
  },
  es: {
    title: 'Halcyon Weather: tiempo en directo, alertas de lluvia y calidad del aire',
    description: 'App del tiempo gratuita: previsión en directo corregida con estaciones reales, alertas de lluvia, avisos oficiales, calidad del aire, previsión a 14 días y un asistente con IA que responde en español.',
    h1: 'El tiempo, en tu idioma',
    sub: 'Previsión en directo, alertas de lluvia y calidad del aire, explicadas con palabras sencillas. Gratis, privada y funciona sin conexión.',
    points: ['El tiempo en directo de tu ubicación exacta, corregido con estaciones cercanas', 'Alertas antes de que empiece a llover, y avisos oficiales', 'Calidad del aire de estaciones oficiales, con previsión a 24 horas', 'Halcyon AI te dice qué ponerte y cuándo salir'],
  },
  pt: {
    title: 'Halcyon Weather: tempo ao vivo, alertas de chuva e qualidade do ar',
    description: 'App de tempo gratuito: previsão ao vivo corrigida por estações reais, alertas de chuva, alertas oficiais, qualidade do ar, previsão de 14 dias e um assistente com IA que responde em português.',
    h1: 'O tempo, no seu idioma',
    sub: 'Previsão ao vivo, alertas de chuva e qualidade do ar, explicados em palavras simples. Grátis, privado e funciona offline.',
    points: ['O tempo ao vivo no seu local exato, corrigido por estações próximas', 'Alertas antes de a chuva começar, e alertas oficiais', 'Qualidade do ar de estações oficiais, com previsão de 24 horas', 'O Halcyon AI diz o que vestir e quando sair'],
  },
  fr: {
    title: 'Halcyon Weather : météo en direct, alertes pluie et qualité de l’air',
    description: 'Appli météo gratuite : prévisions en direct corrigées par de vraies stations, alertes pluie, alertes officielles, qualité de l’air, prévisions à 14 jours et un assistant IA qui répond en français.',
    h1: 'La météo, dans votre langue',
    sub: 'Prévisions en direct, alertes pluie et qualité de l’air, expliquées simplement. Gratuite, respectueuse de la vie privée, et elle fonctionne hors ligne.',
    points: ['La météo en direct de votre position exacte, corrigée par les stations voisines', 'Une alerte avant que la pluie commence, et les alertes officielles', 'La qualité de l’air des stations officielles, avec une prévision sur 24 heures', 'Halcyon AI vous dit comment vous habiller et quand sortir'],
  },
  de: {
    title: 'Halcyon Weather: Live-Wetter, Regenwarnungen und Luftqualität',
    description: 'Kostenlose Wetter-App: Live-Vorhersage, korrigiert mit echten Wetterstationen, Regenwarnungen, amtliche Warnungen, Luftqualität, 14-Tage-Vorhersage und ein KI-Assistent, der auf Deutsch antwortet.',
    h1: 'Wetter in deiner Sprache',
    sub: 'Live-Vorhersage, Regenwarnungen und Luftqualität, einfach erklärt. Kostenlos, privat und auch offline nutzbar.',
    points: ['Live-Wetter für deinen genauen Standort, korrigiert mit Stationen in der Nähe', 'Warnung, bevor der Regen beginnt, und amtliche Warnungen', 'Luftqualität von amtlichen Messstellen, mit 24-Stunden-Vorhersage', 'Halcyon AI sagt dir, was du anziehen und wann du rausgehen solltest'],
  },
  it: {
    title: 'Halcyon Weather: meteo in diretta, allerte pioggia e qualità dell’aria',
    description: 'App meteo gratuita: previsioni in diretta corrette con stazioni reali, allerte pioggia, allerte ufficiali, qualità dell’aria, previsioni a 14 giorni e un assistente IA che risponde in italiano.',
    h1: 'Il meteo nella tua lingua',
    sub: 'Previsioni in diretta, allerte pioggia e qualità dell’aria, spiegate in modo semplice. Gratis, privata e funziona anche offline.',
    points: ['Il meteo in diretta nel punto esatto in cui sei, corretto con le stazioni vicine', 'Un avviso prima che inizi a piovere, e le allerte ufficiali', 'Qualità dell’aria dalle centraline ufficiali, con previsione a 24 ore', 'Halcyon AI ti dice cosa indossare e quando uscire'],
  },
  nl: {
    title: 'Halcyon Weather: live weer, regenwaarschuwingen en luchtkwaliteit',
    description: 'Gratis weer-app: live verwachting gecorrigeerd met echte weerstations, regenwaarschuwingen, officiële waarschuwingen, luchtkwaliteit, 14-daagse verwachting en een AI-assistent die in het Nederlands antwoordt.',
    h1: 'Het weer in jouw taal',
    sub: 'Live verwachting, regenwaarschuwingen en luchtkwaliteit, in gewone woorden. Gratis, privé en werkt ook offline.',
    points: ['Live weer voor je exacte plek, gecorrigeerd met stations in de buurt', 'Een seintje voordat de regen begint, en officiële waarschuwingen', 'Luchtkwaliteit van officiële meetstations, met 24-uursverwachting', 'Halcyon AI vertelt wat je aan moet en wanneer je naar buiten kunt'],
  },
  pl: {
    title: 'Halcyon Weather: pogoda na żywo, ostrzeżenia o deszczu i jakość powietrza',
    description: 'Darmowa aplikacja pogodowa: prognoza na żywo korygowana przez prawdziwe stacje, ostrzeżenia o deszczu, oficjalne ostrzeżenia, jakość powietrza, prognoza 14-dniowa i asystent AI odpowiadający po polsku.',
    h1: 'Pogoda w Twoim języku',
    sub: 'Prognoza na żywo, ostrzeżenia o deszczu i jakość powietrza, prostymi słowami. Za darmo, prywatnie i działa offline.',
    points: ['Pogoda na żywo dla Twojego miejsca, korygowana przez pobliskie stacje', 'Ostrzeżenie, zanim zacznie padać, oraz oficjalne ostrzeżenia', 'Jakość powietrza z oficjalnych stacji, z prognozą na 24 godziny', 'Halcyon AI podpowie, co założyć i kiedy wyjść'],
  },
  ru: {
    title: 'Halcyon Weather: погода онлайн, предупреждения о дожде и качество воздуха',
    description: 'Бесплатное приложение погоды: прогноз онлайн, уточнённый по реальным метеостанциям, предупреждения о дожде, официальные предупреждения, качество воздуха, прогноз на 14 дней и ИИ-помощник, который отвечает по-русски.',
    h1: 'Погода на вашем языке',
    sub: 'Прогноз онлайн, предупреждения о дожде и качество воздуха простыми словами. Бесплатно, конфиденциально и работает офлайн.',
    points: ['Погода онлайн для вашей точки, уточнённая по ближайшим станциям', 'Предупреждение до начала дождя и официальные предупреждения', 'Качество воздуха с официальных постов и прогноз на 24 часа', 'Halcyon AI подскажет, что надеть и когда выйти'],
  },
  uk: {
    title: 'Halcyon Weather: погода онлайн, попередження про дощ і якість повітря',
    description: 'Безкоштовний застосунок погоди: прогноз онлайн, уточнений за реальними метеостанціями, попередження про дощ, офіційні попередження, якість повітря, прогноз на 14 днів і ШІ-помічник, що відповідає українською.',
    h1: 'Погода вашою мовою',
    sub: 'Прогноз онлайн, попередження про дощ і якість повітря простими словами. Безкоштовно, приватно й працює офлайн.',
    points: ['Погода онлайн для вашої точки, уточнена за найближчими станціями', 'Попередження ще до початку дощу та офіційні попередження', 'Якість повітря з офіційних постів і прогноз на 24 години', 'Halcyon AI підкаже, що вдягнути й коли вийти'],
  },
  tr: {
    title: 'Halcyon Weather: canlı hava durumu, yağmur uyarıları ve hava kalitesi',
    description: 'Ücretsiz hava durumu uygulaması: gerçek istasyonlarla düzeltilen canlı tahmin, yağmur uyarıları, resmî uyarılar, hava kalitesi, 14 günlük tahmin ve Türkçe yanıt veren bir yapay zekâ asistanı.',
    h1: 'Kendi dilinde hava durumu',
    sub: 'Canlı tahmin, yağmur uyarıları ve hava kalitesi, sade bir dille. Ücretsiz, gizliliğe saygılı ve çevrimdışı da çalışır.',
    points: ['Tam bulunduğun yerin canlı hava durumu, yakındaki istasyonlarla düzeltilmiş', 'Yağmur başlamadan uyarı ve resmî uyarılar', 'Resmî ölçüm istasyonlarından hava kalitesi, 24 saatlik tahminle', 'Halcyon AI ne giyeceğini ve ne zaman çıkacağını söyler'],
  },
  ar: {
    title: 'Halcyon Weather: الطقس المباشر وتنبيهات المطر وجودة الهواء',
    description: 'تطبيق طقس مجاني: توقعات مباشرة مصححة بمحطات رصد حقيقية، وتنبيهات المطر، والتحذيرات الرسمية، وجودة الهواء، وتوقعات 14 يومًا، ومساعد بالذكاء الاصطناعي يجيب بالعربية.',
    h1: 'الطقس بلغتك',
    sub: 'توقعات مباشرة وتنبيهات المطر وجودة الهواء بكلمات بسيطة. مجاني وخاص ويعمل دون اتصال.',
    points: ['الطقس المباشر لموقعك بدقة، مصححًا بمحطات الرصد القريبة', 'تنبيه قبل بدء المطر، مع التحذيرات الرسمية', 'جودة الهواء من محطات الرصد الرسمية مع توقعات 24 ساعة', 'يخبرك Halcyon AI بما ترتديه ومتى تخرج'],
  },
  fa: {
    title: 'Halcyon Weather: هوای زنده، هشدار باران و کیفیت هوا',
    description: 'اپ رایگان آب‌وهوا: پیش‌بینی زنده که با ایستگاه‌های واقعی اصلاح می‌شود، هشدار باران، هشدارهای رسمی، کیفیت هوا، پیش‌بینی 14 روزه و دستیار هوش مصنوعی که به فارسی پاسخ می‌دهد.',
    h1: 'آب‌وهوا به زبان شما',
    sub: 'پیش‌بینی زنده، هشدار باران و کیفیت هوا، به زبان ساده. رایگان، خصوصی و بدون اینترنت هم کار می‌کند.',
    points: ['هوای زنده برای مکان دقیق شما، اصلاح‌شده با ایستگاه‌های نزدیک', 'هشدار پیش از شروع باران، همراه با هشدارهای رسمی', 'کیفیت هوا از ایستگاه‌های رسمی، با پیش‌بینی 24 ساعته', 'Halcyon AI می‌گوید چه بپوشید و کی بیرون بروید'],
  },
  ur: {
    title: 'Halcyon Weather: براہِ راست موسم، بارش کے انتباہات اور ہوا کا معیار',
    description: 'مفت موسم ایپ: اصل موسمی اسٹیشنوں سے درست کی گئی براہِ راست پیش گوئی، بارش کے انتباہات، سرکاری انتباہات، ہوا کا معیار، 14 دن کی پیش گوئی اور اردو میں جواب دینے والا AI معاون۔',
    h1: 'آپ کی زبان میں موسم',
    sub: 'براہِ راست پیش گوئی، بارش کے انتباہات اور ہوا کا معیار، آسان الفاظ میں۔ مفت، نجی اور آف لائن بھی چلتی ہے۔',
    points: ['آپ کی درست جگہ کا براہِ راست موسم، قریبی اسٹیشنوں سے درست کیا ہوا', 'بارش شروع ہونے سے پہلے انتباہ، سرکاری انتباہات کے ساتھ', 'سرکاری مراکز سے ہوا کا معیار، 24 گھنٹے کی پیش گوئی کے ساتھ', 'Halcyon AI بتاتا ہے کیا پہنیں اور کب باہر جائیں'],
  },
  id: {
    title: 'Halcyon Weather: cuaca langsung, peringatan hujan, dan kualitas udara',
    description: 'Aplikasi cuaca gratis: prakiraan langsung yang dikoreksi stasiun cuaca nyata, peringatan hujan, peringatan resmi, kualitas udara, prakiraan 14 hari, dan asisten AI yang menjawab dalam bahasa Indonesia.',
    h1: 'Cuaca dalam bahasamu',
    sub: 'Prakiraan langsung, peringatan hujan, dan kualitas udara, dijelaskan dengan kata-kata sederhana. Gratis, privat, dan bisa dipakai offline.',
    points: ['Cuaca langsung untuk lokasimu yang tepat, dikoreksi stasiun terdekat', 'Peringatan sebelum hujan turun, plus peringatan resmi', 'Kualitas udara dari stasiun resmi, dengan prakiraan 24 jam', 'Halcyon AI memberi tahu apa yang dipakai dan kapan keluar'],
  },
  vi: {
    title: 'Halcyon Weather: thời tiết trực tiếp, cảnh báo mưa và chất lượng không khí',
    description: 'Ứng dụng thời tiết miễn phí: dự báo trực tiếp được hiệu chỉnh bằng trạm thời tiết thật, cảnh báo mưa, cảnh báo chính thức, chất lượng không khí, dự báo 14 ngày và trợ lý AI trả lời bằng tiếng Việt.',
    h1: 'Thời tiết bằng ngôn ngữ của bạn',
    sub: 'Dự báo trực tiếp, cảnh báo mưa và chất lượng không khí, giải thích bằng lời đơn giản. Miễn phí, riêng tư và dùng được khi ngoại tuyến.',
    points: ['Thời tiết trực tiếp tại đúng vị trí của bạn, được hiệu chỉnh bằng trạm gần nhất', 'Cảnh báo trước khi mưa, kèm cảnh báo chính thức', 'Chất lượng không khí từ trạm quan trắc chính thức, kèm dự báo 24 giờ', 'Halcyon AI cho bạn biết nên mặc gì và khi nào ra ngoài'],
  },
  th: {
    title: 'Halcyon Weather: สภาพอากาศสด แจ้งเตือนฝน และคุณภาพอากาศ',
    description: 'แอปสภาพอากาศฟรี: พยากรณ์สดที่ปรับด้วยสถานีตรวจอากาศจริง แจ้งเตือนฝน คำเตือนอย่างเป็นทางการ คุณภาพอากาศ พยากรณ์ 14 วัน และผู้ช่วย AI ที่ตอบเป็นภาษาไทย',
    h1: 'สภาพอากาศในภาษาของคุณ',
    sub: 'พยากรณ์สด แจ้งเตือนฝน และคุณภาพอากาศ อธิบายด้วยคำง่ายๆ ฟรี เป็นส่วนตัว และใช้งานออฟไลน์ได้',
    points: ['สภาพอากาศสดตรงจุดที่คุณอยู่ ปรับด้วยสถานีใกล้เคียง', 'แจ้งเตือนก่อนฝนตก พร้อมคำเตือนอย่างเป็นทางการ', 'คุณภาพอากาศจากสถานีตรวจวัดทางการ พร้อมพยากรณ์ 24 ชั่วโมง', 'Halcyon AI บอกว่าควรใส่อะไรและออกไปข้างนอกเมื่อไร'],
  },
  zh: {
    title: 'Halcyon Weather：实时天气、降雨提醒和空气质量',
    description: '免费天气应用：经真实气象站校正的实时预报、降雨提醒、官方预警、空气质量、14 天预报，以及用中文回答的 AI 助手。',
    h1: '说你的语言的天气应用',
    sub: '实时预报、降雨提醒和空气质量，用简单的话讲清楚。免费、保护隐私，离线也能用。',
    points: ['你所在位置的实时天气，经附近气象站校正', '下雨前提醒你，并显示官方预警', '来自官方监测站的空气质量，附 24 小时预报', 'Halcyon AI 告诉你穿什么、什么时候出门'],
  },
  ja: {
    title: 'Halcyon Weather：リアルタイムの天気、雨の通知、空気の質',
    description: '無料の天気アプリ：実際の観測所で補正したリアルタイム予報、雨の通知、公式の警報、空気の質、14日間予報、日本語で答える AI アシスタント。',
    h1: 'あなたの言語で天気を',
    sub: 'リアルタイムの予報、雨の通知、空気の質をわかりやすい言葉で。無料、プライバシーに配慮、オフラインでも使えます。',
    points: ['今いる場所のリアルタイムの天気を、近くの観測所で補正', '雨が降り出す前に通知、公式の警報も', '公式観測所の空気の質と24時間予報', 'Halcyon AI が服装と出かけるタイミングを教えます'],
  },
  ko: {
    title: 'Halcyon Weather: 실시간 날씨, 비 알림, 대기질',
    description: '무료 날씨 앱: 실제 관측소로 보정한 실시간 예보, 비 알림, 공식 특보, 대기질, 14일 예보, 그리고 한국어로 답하는 AI 도우미.',
    h1: '내 언어로 보는 날씨',
    sub: '실시간 예보, 비 알림, 대기질을 쉬운 말로. 무료이고, 개인정보를 지키며, 오프라인에서도 작동해요.',
    points: ['지금 있는 곳의 실시간 날씨, 가까운 관측소로 보정', '비가 오기 전에 알림, 공식 특보도 함께', '공식 측정소의 대기질과 24시간 예보', 'Halcyon AI가 옷차림과 외출하기 좋은 때를 알려 줘요'],
  },
};

export const landingPath = (lang: Lang) => (lang === 'en' ? '/' : `/${lang}`);

const POPULAR = 24;

export function renderLanding(lang: Lang, site: string): string {
  const t = dictFor(lang);
  const words = L[lang];
  const path = landingPath(lang);
  const cities = CITIES.filter((c) => hasLang(c, lang)).slice(0, POPULAR);
  const open = `/?lang=${lang}`;
  const body = `
<h1>${esc(words.h1)}</h1>
<p class="sub">${esc(words.sub)}</p>
<p class="open"><a class="cta big" href="${esc(`${open}&install=1`)}">${esc(t.install)}</a> <a class="ghost" href="${esc(open)}">${esc(t.openApp)}</a></p>
<section aria-label="${esc(words.title)}"><ul class="points">${words.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>
<section aria-labelledby="popular"><h2 id="popular">${esc(t.popular)}</h2><ul class="links">${cities.map((c) => `<li><a href="${esc(cityPath(c, lang))}">${esc(cityName(c, lang))}</a></li>`).join('')}</ul>
<p><a href="${esc(indexPath(lang))}">${esc(t.byCity)}</a></p></section>`;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Halcyon Weather',
      url: `${site}${path}`,
      description: words.description,
      inLanguage: LANG_INFO[lang].tag,
      applicationCategory: 'WeatherApplication',
      operatingSystem: 'Any',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@type': 'Person', name: 'Bapan Ghosh' },
    },
  ];
  const alternates: Alternate[] = LANGS.map((l) => ({ lang: l, path: landingPath(l) }));
  return shell({ site, lang, path, title: words.title, description: words.description, body, ld, alternates });
}
