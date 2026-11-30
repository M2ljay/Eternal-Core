// Eternal Core 3.3.11: the words of Quick Access > Core as one list (ControlCenter.tsx). Other languages fall back to
// English.

export type CoreQamCopy = {
  quick: string; alwaysOpen: string; display: string; sound: string; performance: string; power: string;
  sleep: string; restart: string; shutDown: string; turnOff: string; displayGraphics: string; controller: string; downloads: string;
  look: string; system: string; stores: string; shortcuts: string; menuInput: string; menuInputHint: string; fullPanels: string; fullPanelsHint: string; storeTheme: string; storeThemeHint: string;
  // 3.3.12 (second pass, the QAMCore board).
  displayPerformance: string; performanceProfile: string; gameGraphics: string; voice: string; homeAssistant: string; steamUpdates: string;
};

const en: CoreQamCopy = {
  quick: "Quick", alwaysOpen: "always open", display: "Display", sound: "Sound", performance: "Performance", power: "Power",
  sleep: "Sleep", restart: "Restart", shutDown: "Shut down", turnOff: "Turn off", displayGraphics: "Display & graphics", controller: "Controller",
  downloads: "Downloads", look: "Look", system: "System", stores: "Stores", shortcuts: "Shortcuts",
  fullPanels: "Full-height Steam menu and Quick Access", fullPanelsHint: "Experimental: the two panels cover the top bar and the footer. Turn off if a panel looks wrong.",
  storeTheme: "Store theme", storeThemeHint: "Experimental: Core's colours on Steam store pages (home, games, search, wishlist, sales). Cart, checkout, sign-in and account pages always stay Valve's.",
  displayPerformance: "Display & performance", performanceProfile: "Performance profile", gameGraphics: "This game's graphics", voice: "Voice",
  homeAssistant: "Home Assistant", steamUpdates: "Steam updates",
  menuInput: "Back buttons and trackpads in menus", menuInputHint: "Experimental. Outside games, L4 is A, R4 is B and the trackpads move the pointer. Games keep their own controls.",
};

const copies: Record<string, Partial<CoreQamCopy>> = {
  it: { turnOff: "Spegni", storeTheme: "Tema dello store", storeThemeHint: "Sperimentale: i colori di Core nelle pagine dello store di Steam (home, giochi, ricerca, lista dei desideri, saldi). Carrello, pagamento, accesso e account restano sempre di Valve.", displayPerformance: "Schermo e prestazioni", performanceProfile: "Profilo prestazioni", gameGraphics: "Grafica di questo gioco", voice: "Voce", homeAssistant: "Home Assistant", steamUpdates: "Aggiornamenti di Steam", quick: "Rapide", alwaysOpen: "sempre aperto", display: "Schermo", sound: "Audio", performance: "Prestazioni", power: "Alimentazione",
    sleep: "Sospendi", restart: "Riavvia", shutDown: "Spegni", displayGraphics: "Schermo e grafica", controller: "Controller",
    downloads: "Download", look: "Aspetto", system: "Sistema", stores: "Store", shortcuts: "Scorciatoie" , menuInput: "Tasti posteriori e trackpad nei menu", menuInputHint: "Fuori dai giochi L4 è A, R4 è B e i trackpad muovono il puntatore. I giochi mantengono i propri comandi." },
  es: { turnOff: "Apagar", storeTheme: "Tema de la tienda", storeThemeHint: "Experimental: los colores de Core en la tienda de Steam (inicio, juegos, búsqueda, lista de deseados, ofertas). Carrito, pago, inicio de sesión y cuenta siguen siendo de Valve.", displayPerformance: "Pantalla y rendimiento", performanceProfile: "Perfil de rendimiento", gameGraphics: "Gráficos de este juego", voice: "Voz", homeAssistant: "Home Assistant", steamUpdates: "Actualizaciones de Steam", quick: "Rápido", alwaysOpen: "siempre abierto", display: "Pantalla", sound: "Sonido", performance: "Rendimiento", power: "Energía",
    sleep: "Suspender", restart: "Reiniciar", shutDown: "Apagar", displayGraphics: "Pantalla y gráficos", controller: "Mando",
    downloads: "Descargas", look: "Aspecto", system: "Sistema", stores: "Tiendas", shortcuts: "Atajos" , menuInput: "Botones traseros y paneles táctiles en los menús", menuInputHint: "Fuera de los juegos, L4 es A, R4 es B y los paneles mueven el puntero. Los juegos conservan sus controles." },
  fr: { turnOff: "Éteindre", storeTheme: "Thème de la boutique", storeThemeHint: "Expérimental : les couleurs de Core sur la boutique Steam (accueil, jeux, recherche, liste de souhaits, soldes). Panier, paiement, connexion et compte restent ceux de Valve.", displayPerformance: "Affichage et performances", performanceProfile: "Profil de performances", gameGraphics: "Graphismes de ce jeu", voice: "Voix", homeAssistant: "Home Assistant", steamUpdates: "Mises à jour de Steam", quick: "Rapide", alwaysOpen: "toujours ouvert", display: "Affichage", sound: "Son", performance: "Performances", power: "Alimentation",
    sleep: "Veille", restart: "Redémarrer", shutDown: "Éteindre", displayGraphics: "Affichage et graphismes", controller: "Manette",
    downloads: "Téléchargements", look: "Apparence", system: "Système", stores: "Boutiques", shortcuts: "Raccourcis" , menuInput: "Boutons arrière et pavés tactiles dans les menus", menuInputHint: "Hors des jeux, L4 est A, R4 est B et les pavés déplacent le pointeur. Les jeux gardent leurs commandes." },
  de: { turnOff: "Ausschalten", storeTheme: "Store-Design", storeThemeHint: "Experimentell: Cores Farben im Steam-Shop (Start, Spiele, Suche, Wunschliste, Angebote). Warenkorb, Kasse, Anmeldung und Konto bleiben immer von Valve.", displayPerformance: "Anzeige und Leistung", performanceProfile: "Leistungsprofil", gameGraphics: "Grafik dieses Spiels", voice: "Sprache", homeAssistant: "Home Assistant", steamUpdates: "Steam-Updates", quick: "Schnell", alwaysOpen: "immer offen", display: "Anzeige", sound: "Ton", performance: "Leistung", power: "Energie",
    sleep: "Ruhezustand", restart: "Neu starten", shutDown: "Herunterfahren", displayGraphics: "Anzeige und Grafik", controller: "Controller",
    downloads: "Downloads", look: "Aussehen", system: "System", stores: "Stores", shortcuts: "Kurzbefehle" , menuInput: "Rücktasten und Trackpads in Menüs", menuInputHint: "Außerhalb von Spielen ist L4 A, R4 B und die Trackpads bewegen den Zeiger. Spiele behalten ihre Steuerung." },
  pt: { turnOff: "Desligar", storeTheme: "Tema da loja", storeThemeHint: "Experimental: as cores do Core na loja Steam (início, jogos, busca, lista de desejos, promoções). Carrinho, pagamento, login e conta continuam da Valve.", displayPerformance: "Tela e desempenho", performanceProfile: "Perfil de desempenho", gameGraphics: "Gráficos deste jogo", voice: "Voz", homeAssistant: "Home Assistant", steamUpdates: "Atualizações do Steam", quick: "Rápido", alwaysOpen: "sempre aberto", display: "Tela", sound: "Som", performance: "Desempenho", power: "Energia",
    sleep: "Suspender", restart: "Reiniciar", shutDown: "Desligar", displayGraphics: "Tela e gráficos", controller: "Controle",
    downloads: "Downloads", look: "Aparência", system: "Sistema", stores: "Lojas", shortcuts: "Atalhos" , menuInput: "Botões traseiros e trackpads nos menus", menuInputHint: "Fora dos jogos, L4 é A, R4 é B e os trackpads movem o ponteiro. Os jogos mantêm seus controles." },
};

export function coreQamCopy(locale: string): CoreQamCopy {
  const key = String(locale ?? "").toLowerCase().slice(0, 2);
  return { ...en, ...(copies[key] ?? {}) };
}
