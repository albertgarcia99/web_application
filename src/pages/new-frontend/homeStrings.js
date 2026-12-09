// Texts of the home page design (public/prototypes/agc-v28.html), keyed by
// their English text as it appears on the page (spaces collapsed).
// Each value is [ES, DE, FR, IT], the order of UI_LANGUAGE_ORDER.
// A text missing here stays in English. Used by ./homeTranslate.js.

export const HOME_STRINGS = {
  // Top bar and hero
  'Explore': ['Explorar', 'Entdecken', 'Explorer', 'Esplora'],
  'Life at AGC': ['La vida en AGC', 'Leben bei AGC', 'La vie à AGC', 'La vita ad AGC'],
  'Reviews': ['Opiniones', 'Bewertungen', 'Avis', 'Recensioni'],
  'Contact': ['Contacto', 'Kontakt', 'Contact', 'Contatti'],
  'BOOK A TRIAL ↗': ['RESERVA UNA PRUEBA ↗', 'PROBELEKTION BUCHEN ↗', 'RÉSERVER UN ESSAI ↗', 'PRENOTA UNA PROVA ↗'],
  'VILLMERGEN, SWITZERLAND / FROM FIRST STEPS UNTIL COMPETITION': [
    'VILLMERGEN, SUIZA / DE LOS PRIMEROS PASOS A LA COMPETICIÓN',
    'VILLMERGEN, SCHWEIZ / VON DEN ERSTEN SCHRITTEN BIS ZUM WETTKAMPF',
    'VILLMERGEN, SUISSE / DES PREMIERS PAS À LA COMPÉTITION',
    'VILLMERGEN, SVIZZERA / DAI PRIMI PASSI ALLA COMPETIZIONE',
  ],
  'PLAY. LEARN. GROW.': ['JUEGA. APRENDE. CRECE.', 'SPIELEN. LERNEN. WACHSEN.', 'JOUE. APPRENDS. GRANDIS.', 'GIOCA. IMPARA. CRESCI.'],
  'DISCOVER AGC ↗': ['DESCUBRE AGC ↗', 'AGC ENTDECKEN ↗', 'DÉCOUVRIR AGC ↗', 'SCOPRI AGC ↗'],
  'DISCOVER AGC': ['DESCUBRE AGC', 'AGC ENTDECKEN', 'DÉCOUVRIR AGC', 'SCOPRI AGC'],
  'Choose a photo': ['Elige una foto', 'Foto auswählen', 'Choisir une photo', 'Scegli una foto'],
  'Photo 1': ['Foto 1', 'Foto 1', 'Photo 1', 'Foto 1'],
  'Photo 2': ['Foto 2', 'Foto 2', 'Photo 2', 'Foto 2'],
  'Photo 3': ['Foto 3', 'Foto 3', 'Photo 3', 'Foto 3'],
  'Camps & Trips': ['Campus y viajes', 'Camps & Reisen', 'Camps et voyages', 'Camp e viaggi'],
  'Tournaments': ['Torneos', 'Turniere', 'Tournois', 'Tornei'],

  // Find your game
  'Find your': ['Encuentra tu', 'Finde dein', 'Trouve ton', 'Trova il tuo'],
  'game.': ['juego.', 'Spiel.', 'jeu.', 'gioco.'],
  'Kids, adults and trips. Pick a door into the academy.': [
    'Niños, adultos y viajes. Elige tu puerta a la academia.',
    'Kinder, Erwachsene und Reisen. Wähle deinen Weg in die Academy.',
    'Enfants, adultes et voyages. Choisis ta porte d’entrée dans l’académie.',
    'Bambini, adulti e viaggi. Scegli la tua porta per l’accademia.',
  ],
  'Kids, adults, trips and tournaments. Pick a door into the academy.': [
    'Niños, adultos, viajes y torneos. Elige tu puerta a la academia.',
    'Kinder, Erwachsene, Reisen und Turniere. Wähle deinen Weg in die Academy.',
    'Enfants, adultes, voyages et tournois. Choisis ta porte d’entrée dans l’académie.',
    'Bambini, adulti, viaggi e tornei. Scegli la tua porta per l’accademia.',
  ],
  'KIDS': ['NIÑOS', 'KIDS', 'ENFANTS', 'BAMBINI'],
  'Kids': ['Niños', 'Kids', 'Enfants', 'Bambini'],
  'ADULTS': ['ADULTOS', 'ERWACHSENE', 'ADULTES', 'ADULTI'],
  'Adults': ['Adultos', 'Erwachsene', 'Adultes', 'Adulti'],
  'TRIPS': ['VIAJES', 'REISEN', 'VOYAGES', 'VIAGGI'],
  'Trips': ['Viajes', 'Reisen', 'Voyages', 'Viaggi'],
  'TOURNAMENTS': ['TORNEOS', 'TURNIERE', 'TOURNOIS', 'TORNEI'],

  // Kids
  'FROM FIRST STEPS UNTIL COMPETITION': [
    'DE LOS PRIMEROS PASOS A LA COMPETICIÓN',
    'VON DEN ERSTEN SCHRITTEN BIS ZUM WETTKAMPF',
    'DES PREMIERS PAS À LA COMPÉTITION',
    'DAI PRIMI PASSI ALLA COMPETIZIONE',
  ],
  'Little players.': ['Pequeños jugadores.', 'Kleine Spieler.', 'Petits joueurs.', 'Piccoli giocatori.'],
  'Big dreams.': ['Grandes sueños.', 'Grosse Träume.', 'Grands rêves.', 'Grandi sogni.'],
  'From their first rally to their first competition. A place to learn, play, make friends and grow with confidence.': [
    'Desde su primer peloteo hasta su primera competición. Un lugar para aprender, jugar, hacer amigos y crecer con confianza.',
    'Vom ersten Ballwechsel bis zum ersten Turnier. Ein Ort zum Lernen, Spielen, Freunde finden und mit Selbstvertrauen wachsen.',
    'De leur premier échange à leur première compétition. Un lieu pour apprendre, jouer, se faire des amis et grandir en confiance.',
    'Dal primo scambio alla prima competizione. Un posto per imparare, giocare, fare amicizia e crescere con fiducia.',
  ],
  'PADEL ACADEMY · AGES 4–16': ['ACADEMIA DE PÁDEL · 4–16 AÑOS', 'PADEL ACADEMY · 4–16 JAHRE', 'ACADÉMIE DE PADEL · 4–16 ANS', 'ACCADEMIA DI PADEL · 4–16 ANNI'],
  'DISCOVER KIDS ACADEMY ↗': ['DESCUBRE LA KIDS ACADEMY ↗', 'KIDS ACADEMY ENTDECKEN ↗', 'DÉCOUVRIR LA KIDS ACADEMY ↗', 'SCOPRI LA KIDS ACADEMY ↗'],
  'Kids Academy': ['Kids Academy', 'Kids Academy', 'Kids Academy', 'Kids Academy'],

  // Adults
  'ALL LEVELS': ['TODOS LOS NIVELES', 'ALLE NIVEAUS', 'TOUS NIVEAUX', 'TUTTI I LIVELLI'],
  'ADULT TRAINING': ['ENTRENAMIENTO DE ADULTOS', 'TRAINING FÜR ERWACHSENE', 'ENTRAÎNEMENT ADULTES', 'ALLENAMENTO ADULTI'],
  'YOUR GAME.': ['TU JUEGO.', 'DEIN SPIEL.', 'TON JEU.', 'IL TUO GIOCO.'],
  'YOUR NEXT': ['TU SIGUIENTE', 'DEIN NÄCHSTES', 'TON PROCHAIN', 'IL TUO PROSSIMO'],
  'LEVEL.': ['NIVEL.', 'LEVEL.', 'NIVEAU.', 'LIVELLO.'],
  'From your first rally to competitive match play. Professional coaching built around your goals.': [
    'Desde tu primer peloteo hasta el partido de competición. Entrenamiento profesional pensado para tus objetivos.',
    'Vom ersten Ballwechsel bis zum Wettkampfmatch. Professionelles Training, abgestimmt auf deine Ziele.',
    'De ton premier échange au match de compétition. Un coaching professionnel construit autour de tes objectifs.',
    'Dal primo scambio alla partita di competizione. Allenamento professionale costruito sui tuoi obiettivi.',
  ],
  'FIND YOUR TRAINING': ['ENCUENTRA TU ENTRENAMIENTO', 'FINDE DEIN TRAINING', 'TROUVE TON ENTRAÎNEMENT', 'TROVA IL TUO ALLENAMENTO'],
  'Adult Training': ['Entrenamiento de adultos', 'Training für Erwachsene', 'Entraînement adultes', 'Allenamento adulti'],

  // More than padel
  'THE PEOPLE BEHIND THE GAME': ['LAS PERSONAS DETRÁS DEL JUEGO', 'DIE MENSCHEN HINTER DEM SPIEL', 'LES PERSONNES DERRIÈRE LE JEU', 'LE PERSONE DIETRO IL GIOCO'],
  'More than': ['Más que', 'Mehr als', 'Plus que', 'Più che'],
  'padel.': ['pádel.', 'Padel.', 'du padel.', 'padel.'],
  'Click a shape. Tilt it. Scatter it. Every photo lives in a different form.': [
    'Haz clic en una forma. Inclínala. Dispérsalas. Cada foto vive en una forma distinta.',
    'Klicke auf eine Form. Kipp sie. Verteil sie. Jedes Foto lebt in einer anderen Form.',
    'Clique sur une forme. Incline-la. Disperse-les. Chaque photo vit dans une forme différente.',
    'Clicca su una forma. Inclinala. Sparpagliale. Ogni foto vive in una forma diversa.',
  ],
  'Academy life': ['Vida en la academia', 'Academy-Leben', 'La vie de l’académie', 'Vita in accademia'],
  'On court': ['En la pista', 'Auf dem Platz', 'Sur le terrain', 'In campo'],
  'Between games': ['Entre partidos', 'Zwischen den Spielen', 'Entre les matchs', 'Tra una partita e l’altra'],
  'The group': ['El grupo', 'Die Gruppe', 'Le groupe', 'Il gruppo'],
  'After training': ['Después del entreno', 'Nach dem Training', 'Après l’entraînement', 'Dopo l’allenamento'],
  'Scatter': ['Dispersar', 'Verteilen', 'Disperser', 'Sparpaglia'],
  'Five forms. Pick one.': ['Cinco formas. Elige una.', 'Fünf Formen. Wähle eine.', 'Cinq formes. Choisis-en une.', 'Cinque forme. Scegline una.'],

  // Reviews
  'OUR COMMUNITY': ['NUESTRA COMUNIDAD', 'UNSERE COMMUNITY', 'NOTRE COMMUNAUTÉ', 'LA NOSTRA COMMUNITY'],
  'Words that': ['Palabras que', 'Worte, die', 'Des mots qui', 'Parole che'],
  'matter.': ['importan.', 'zählen.', 'comptent.', 'contano.'],
  'Families and players are at the heart of everything we do.': [
    'Las familias y los jugadores están en el centro de todo lo que hacemos.',
    'Familien und Spieler stehen im Mittelpunkt von allem, was wir tun.',
    'Les familles et les joueurs sont au cœur de tout ce que nous faisons.',
    'Famiglie e giocatori sono al centro di tutto ciò che facciamo.',
  ],

  // Instagram
  'FOLLOW THE JOURNEY': ['SIGUE EL CAMINO', 'FOLGE DER REISE', 'SUIS L’AVENTURE', 'SEGUI IL VIAGGIO'],
  'See you': ['Nos vemos', 'Wir sehen uns', 'On se voit', 'Ci vediamo'],
  'on court.': ['en la pista.', 'auf dem Platz.', 'sur le terrain.', 'in campo.'],
  'Training. Tournaments. Behind the scenes. Our academy community.': [
    'Entrenos. Torneos. Detrás de las cámaras. La comunidad de nuestra academia.',
    'Training. Turniere. Hinter den Kulissen. Unsere Academy-Community.',
    'Entraînements. Tournois. Les coulisses. La communauté de notre académie.',
    'Allenamenti. Tornei. Dietro le quinte. La community della nostra accademia.',
  ],
  'VISIT INSTAGRAM ↗': ['VISITA INSTAGRAM ↗', 'INSTAGRAM BESUCHEN ↗', 'VOIR INSTAGRAM ↗', 'VISITA INSTAGRAM ↗'],
  'FOLLOW OUR JOURNEY ↗': ['SIGUE NUESTRO CAMINO ↗', 'FOLGE UNSERER REISE ↗', 'SUIS NOTRE AVENTURE ↗', 'SEGUI IL NOSTRO VIAGGIO ↗'],
  'Logo de Instagram': ['Logo de Instagram', 'Instagram-Logo', 'Logo Instagram', 'Logo di Instagram'],

  // Join
  'YOUR NEXT CHAPTER': ['TU PRÓXIMO CAPÍTULO', 'DEIN NÄCHSTES KAPITEL', 'TON PROCHAIN CHAPITRE', 'IL TUO PROSSIMO CAPITOLO'],
  'Ready to join': ['¿Listo para unirte', 'Bereit für', 'Prêt à rejoindre', 'Pronto a entrare'],
  'the AGC family?': ['a la familia AGC?', 'die AGC-Familie?', 'la famille AGC ?', 'nella famiglia AGC?'],
  'Discover your level. Meet your coach. Start playing.': [
    'Descubre tu nivel. Conoce a tu entrenador. Empieza a jugar.',
    'Entdecke dein Niveau. Lerne deinen Coach kennen. Fang an zu spielen.',
    'Découvre ton niveau. Rencontre ton coach. Commence à jouer.',
    'Scopri il tuo livello. Conosci il tuo coach. Inizia a giocare.',
  ],
  'BOOK YOUR TRIAL LESSON ↗': ['RESERVA TU CLASE DE PRUEBA ↗', 'BUCHE DEINE PROBELEKTION ↗', 'RÉSERVE TON COURS D’ESSAI ↗', 'PRENOTA LA TUA LEZIONE DI PROVA ↗'],
  'Back to top': ['Volver arriba', 'Nach oben', 'Retour en haut', 'Torna su'],

  // Footer of the design (hidden on the site, translated for completeness)
  'From first steps until competition.': [
    'De los primeros pasos a la competición.',
    'Von den ersten Schritten bis zum Wettkampf.',
    'Des premiers pas à la compétition.',
    'Dai primi passi alla competizione.',
  ],
  'Padel & Sports Villmergen, Switzerland.': [
    'Padel & Sports Villmergen, Suiza.',
    'Padel & Sports Villmergen, Schweiz.',
    'Padel & Sports Villmergen, Suisse.',
    'Padel & Sports Villmergen, Svizzera.',
  ],
  'EXPLORE': ['EXPLORAR', 'ENTDECKEN', 'EXPLORER', 'ESPLORA'],
  'Camps & Tournaments': ['Campus y torneos', 'Camps & Turniere', 'Camps et tournois', 'Camp e tornei'],
  'GET IN TOUCH': ['CONTACTO', 'KONTAKT', 'CONTACT', 'CONTATTI'],

  // Photo descriptions (alt texts)
  'Kids Academy — AGC Padel Academy': [
    'Kids Academy — AGC Padel Academy',
    'Kids Academy — AGC Padel Academy',
    'Kids Academy — AGC Padel Academy',
    'Kids Academy — AGC Padel Academy',
  ],
  'AGC Padel Academy — entrenaments reals a Villmergen': [
    'AGC Padel Academy — entrenamientos reales en Villmergen',
    'AGC Padel Academy — echtes Training in Villmergen',
    'AGC Padel Academy — de vrais entraînements à Villmergen',
    'AGC Padel Academy — allenamenti veri a Villmergen',
  ],
  'A young player preparing a forehand at AGC Padel Academy': [
    'Un joven jugador preparando una derecha en AGC Padel Academy',
    'Ein junger Spieler bereitet eine Vorhand vor, AGC Padel Academy',
    'Un jeune joueur prépare un coup droit à AGC Padel Academy',
    'Un giovane giocatore prepara un dritto ad AGC Padel Academy',
  ],
  'Kids training at AGC Padel Academy': [
    'Niños entrenando en AGC Padel Academy',
    'Kinder beim Training in der AGC Padel Academy',
    'Des enfants à l’entraînement à AGC Padel Academy',
    'Bambini in allenamento ad AGC Padel Academy',
  ],
  'Adult coaching at AGC Padel Academy': [
    'Entrenamiento de adultos en AGC Padel Academy',
    'Erwachsenentraining bei AGC Padel Academy',
    'Entraînement adultes à AGC Padel Academy',
    'Allenamento adulti ad AGC Padel Academy',
  ],
};
