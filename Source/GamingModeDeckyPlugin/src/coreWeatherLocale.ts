// Eternal Core 3.4.6: the words of Core's weather setting (Core Dashboard > Settings > Look > Weather), 12 languages.
// Pure (tests/core346sys.test.mjs). Plain sentences only: no service, plugin or file names.

export type WeatherCopy = {
  title: string; on: string; onHint: string; units: string; fahrenheit: string; celsius: string; place: string; noPlace: string;
  now: string; find: string; findHint: string; search: string; searching: string; none: string; offline: string; tryAgain: string; chosen: string;
};

const copy: Record<string, WeatherCopy> = {
  en: { title: "Weather", on: "Weather in the top bar", onHint: "The temperature next to the clock, and on the screensaver.", units: "Temperature", fahrenheit: "°F (Fahrenheit)", celsius: "°C (Celsius)",
    place: "Place", noPlace: "No place chosen yet.", now: "{place} · {temp}", find: "Find a city", findHint: "Type a city name, then search.", search: "Search", searching: "Looking for places…",
    none: "No places found. Try another name.", offline: "Core couldn't reach the weather service. Try again.", tryAgain: "Try again", chosen: "Weather now follows {place}." },
  it: { title: "Meteo", on: "Meteo nella barra superiore", onHint: "La temperatura accanto all'orologio e nel salvaschermo.", units: "Temperatura", fahrenheit: "°F (Fahrenheit)", celsius: "°C (Celsius)",
    place: "Luogo", noPlace: "Nessun luogo scelto.", now: "{place} · {temp}", find: "Cerca una città", findHint: "Scrivi il nome di una città, poi cerca.", search: "Cerca", searching: "Cerco i luoghi…",
    none: "Nessun luogo trovato. Prova un altro nome.", offline: "Core non è riuscito a raggiungere il servizio meteo. Riprova.", tryAgain: "Riprova", chosen: "Il meteo ora segue {place}." },
  es: { title: "Tiempo", on: "El tiempo en la barra superior", onHint: "La temperatura junto al reloj y en el salvapantallas.", units: "Temperatura", fahrenheit: "°F (Fahrenheit)", celsius: "°C (Celsius)",
    place: "Lugar", noPlace: "Aún no hay ningún lugar.", now: "{place} · {temp}", find: "Buscar una ciudad", findHint: "Escribe el nombre de una ciudad y busca.", search: "Buscar", searching: "Buscando lugares…",
    none: "No se encontró ningún lugar. Prueba otro nombre.", offline: "Core no pudo conectar con el servicio del tiempo. Inténtalo de nuevo.", tryAgain: "Reintentar", chosen: "El tiempo ahora sigue a {place}." },
  fr: { title: "Météo", on: "Météo dans la barre du haut", onHint: "La température à côté de l'horloge et sur l'économiseur d'écran.", units: "Température", fahrenheit: "°F (Fahrenheit)", celsius: "°C (Celsius)",
    place: "Lieu", noPlace: "Aucun lieu choisi.", now: "{place} · {temp}", find: "Chercher une ville", findHint: "Tapez le nom d'une ville, puis lancez la recherche.", search: "Rechercher", searching: "Recherche des lieux…",
    none: "Aucun lieu trouvé. Essayez un autre nom.", offline: "Core n'a pas pu joindre le service météo. Réessayez.", tryAgain: "Réessayer", chosen: "La météo suit maintenant {place}." },
  de: { title: "Wetter", on: "Wetter in der oberen Leiste", onHint: "Die Temperatur neben der Uhr und im Bildschirmschoner.", units: "Temperatur", fahrenheit: "°F (Fahrenheit)", celsius: "°C (Celsius)",
    place: "Ort", noPlace: "Noch kein Ort gewählt.", now: "{place} · {temp}", find: "Stadt suchen", findHint: "Gib einen Städtenamen ein und suche.", search: "Suchen", searching: "Orte werden gesucht…",
    none: "Keine Orte gefunden. Versuche einen anderen Namen.", offline: "Core konnte den Wetterdienst nicht erreichen. Versuche es erneut.", tryAgain: "Erneut versuchen", chosen: "Das Wetter folgt jetzt {place}." },
  pt: { title: "Meteorologia", on: "Meteorologia na barra superior", onHint: "A temperatura ao lado do relógio e na proteção de ecrã.", units: "Temperatura", fahrenheit: "°F (Fahrenheit)", celsius: "°C (Celsius)",
    place: "Local", noPlace: "Ainda não há nenhum local.", now: "{place} · {temp}", find: "Procurar uma cidade", findHint: "Escreve o nome de uma cidade e procura.", search: "Procurar", searching: "A procurar locais…",
    none: "Nenhum local encontrado. Experimenta outro nome.", offline: "O Core não conseguiu contactar o serviço meteorológico. Tenta novamente.", tryAgain: "Tentar novamente", chosen: "A meteorologia segue agora {place}." },
  uk: { title: "Погода", on: "Погода на верхній панелі", onHint: "Температура поруч із годинником і на заставці.", units: "Температура", fahrenheit: "°F (Фаренгейт)", celsius: "°C (Цельсій)",
    place: "Місце", noPlace: "Місце ще не вибрано.", now: "{place} · {temp}", find: "Знайти місто", findHint: "Введіть назву міста й натисніть пошук.", search: "Шукати", searching: "Шукаю місця…",
    none: "Місць не знайдено. Спробуйте іншу назву.", offline: "Core не вдалося зв'язатися зі службою погоди. Спробуйте ще раз.", tryAgain: "Спробувати ще", chosen: "Погода тепер для {place}." },
  ru: { title: "Погода", on: "Погода на верхней панели", onHint: "Температура рядом с часами и на заставке.", units: "Температура", fahrenheit: "°F (Фаренгейт)", celsius: "°C (Цельсий)",
    place: "Место", noPlace: "Место ещё не выбрано.", now: "{place} · {temp}", find: "Найти город", findHint: "Введите название города и нажмите поиск.", search: "Искать", searching: "Ищу места…",
    none: "Места не найдены. Попробуйте другое название.", offline: "Core не удалось связаться со службой погоды. Попробуйте ещё раз.", tryAgain: "Повторить", chosen: "Погода теперь для {place}." },
  zh: { title: "天气", on: "在顶部栏显示天气", onHint: "在时钟旁和屏幕保护程序上显示温度。", units: "温度", fahrenheit: "°F（华氏）", celsius: "°C（摄氏）",
    place: "地点", noPlace: "尚未选择地点。", now: "{place} · {temp}", find: "查找城市", findHint: "输入城市名称，然后搜索。", search: "搜索", searching: "正在查找地点……",
    none: "没有找到地点。请换个名称试试。", offline: "Core 无法连接天气服务。请重试。", tryAgain: "重试", chosen: "天气现在显示 {place}。" },
  ja: { title: "天気", on: "トップバーに天気を表示", onHint: "時計の横とスクリーンセーバーに気温を表示します。", units: "気温", fahrenheit: "°F（華氏）", celsius: "°C（摂氏）",
    place: "場所", noPlace: "場所がまだ選ばれていません。", now: "{place} · {temp}", find: "都市を探す", findHint: "都市名を入力して検索してください。", search: "検索", searching: "場所を探しています…",
    none: "場所が見つかりません。別の名前で試してください。", offline: "Core が天気サービスに接続できませんでした。もう一度お試しください。", tryAgain: "再試行", chosen: "天気は {place} を表示します。" },
  ko: { title: "날씨", on: "상단 바에 날씨 표시", onHint: "시계 옆과 화면 보호기에 기온을 보여 줍니다.", units: "기온", fahrenheit: "°F (화씨)", celsius: "°C (섭씨)",
    place: "장소", noPlace: "아직 장소를 고르지 않았습니다.", now: "{place} · {temp}", find: "도시 찾기", findHint: "도시 이름을 입력한 뒤 검색하세요.", search: "검색", searching: "장소를 찾는 중…",
    none: "장소를 찾지 못했습니다. 다른 이름으로 해 보세요.", offline: "Core가 날씨 서비스에 연결하지 못했습니다. 다시 시도하세요.", tryAgain: "다시 시도", chosen: "이제 {place}의 날씨를 보여 줍니다." },
  hi: { title: "मौसम", on: "ऊपर की पट्टी में मौसम", onHint: "घड़ी के पास और स्क्रीनसेवर पर तापमान।", units: "तापमान", fahrenheit: "°F (फ़ारेनहाइट)", celsius: "°C (सेल्सियस)",
    place: "जगह", noPlace: "अभी कोई जगह नहीं चुनी गई।", now: "{place} · {temp}", find: "शहर खोजें", findHint: "शहर का नाम लिखें, फिर खोजें।", search: "खोजें", searching: "जगहें खोजी जा रही हैं…",
    none: "कोई जगह नहीं मिली। दूसरा नाम आज़माएँ।", offline: "Core मौसम सेवा तक नहीं पहुँच सका। फिर से कोशिश करें।", tryAgain: "फिर कोशिश करें", chosen: "मौसम अब {place} का है।" },
};

const language = (locale: string) => { const l = String(locale || "en").toLowerCase().split(/[-_]/)[0]; return l === "ua" ? "uk" : l; };
export const weatherLanguages = Object.keys(copy);
export const weatherCopy = (locale: string): WeatherCopy => copy[language(locale)] ?? copy.en;

export type WeatherPlace = { name: string; region?: string; country?: string; latitude: number; longitude: number };

// "Brooklyn, New York, United States": the parts a person reads, without repeats.
export function placeLabel(place: WeatherPlace | null | undefined): string {
  if (!place || typeof place.name !== "string") return "";
  const parts = [place.name, place.region, place.country].map(part => typeof part === "string" ? part.trim() : "").filter(Boolean);
  return parts.filter((part, index) => parts.indexOf(part) === index).join(", ").slice(0, 120);
}

export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (match, key) => key in values ? values[key] : match);
