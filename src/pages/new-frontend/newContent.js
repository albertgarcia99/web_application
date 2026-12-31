/**
 * Academy copy for the New frontend, in the five site languages.
 * Text between **double stars** is shown in bold.
 * Every language must keep the same keys (newContent.test.js checks it).
 */

export const DEFAULT_LANGUAGE = 'EN';

export const LANGUAGES = [
  { code: 'EN', name: 'English' },
  { code: 'ES', name: 'Español' },
  { code: 'DE', name: 'Deutsch' },
  { code: 'FR', name: 'Français' },
  { code: 'IT', name: 'Italiano' },
];

const CLUB_ADDRESS = 'Padel & Sports Villmergen, Durisolstrasse 3, 5612 Villmergen';
const COACH_NAME = 'Albert García Costa';
const ASSISTANT_NAME = 'Diego Rizzo';

const PRICE_ROWS = (day, days) => [
  [`1 ${day}`, 'CHF 25.00', 'CHF 37.50'],
  [`2 ${days}`, 'CHF 22.50', 'CHF 35.00'],
  [`3 ${days}`, 'CHF 20.00', 'CHF 32.50'],
];

const EN = {
  nav: {
    home: 'Home',
    kids: 'Kids',
    adults: 'Adults',
    trips: 'Trips',
    tournaments: 'Tournaments',
    clothing: 'Clothing',
    contact: 'Contact',
    login: 'Login',
    hello: 'Hello',
    profile: 'My Profile',
    children: 'My Children',
    payments: 'My Payments',
    roster: 'Session roster',
    admin: 'Admin',
    signOut: 'Sign Out',
    language: 'Language',
  },
  footer: {
    country: 'Switzerland',
    kids: 'Kids Academy',
    adults: 'Adult Training',
    trips: 'Trips',
    tournaments: 'Tournaments',
    clothing: 'Clothing',
    contact: 'Contact',
    terms: 'Terms',
    login: 'Login',
    rights: 'All rights reserved.',
  },
  home: {
    kicker: 'About AGC',
    title: 'Padel in Villmergen, for the whole family',
    paragraphs: [
      'AGC Padel Academy opened in autumn 2024 in Villmergen, Aargau. We coach children from age 4 and adults of every level, from the first rally to match play.',
      'We train at Padel & Sports Villmergen: five indoor courts, so the weather never cancels a session. Lessons are given in English, German or Spanish.',
    ],
    points: [
      { title: 'Indoor, all year', text: 'Five covered courts at Padel & Sports, Durisolstrasse 3, Villmergen.' },
      { title: 'Small groups', text: 'Groups are built by level, so everyone plays at the right pace.' },
      { title: 'One academy for the family', text: 'Kids Academy, adult groups, private lessons, holiday camps and trips.' },
    ],
    coachKicker: 'Your coach',
    coachRole: 'Head Coach and Founder',
    coachText: '10+ years of coaching padel internationally and a best FIP world ranking of 719 (2023), as a player.',
    cta: 'Book a trial lesson',
  },
  kids: {
    title: 'Kids Academy',
    lead: 'Padel for children aged 4 to 16, and older juniors are welcome too. Kids learn the game, make friends and build confidence, from their first rally to their first competition. Lessons in English, German or Spanish.',
    sections: [
      {
        title: 'The school year',
        intro: 'The Junior Academy has two semesters:',
        table: {
          head: ['Semester', 'When'],
          rows: [
            ['Spring semester', 'January to July'],
            ['Autumn semester', 'August to December'],
            ['Summer holidays', 'No Junior Academy, only holiday camps'],
          ],
        },
        bullets: [
          'Your child joins a **fixed group, on fixed days**, for the whole semester. Training days cannot be changed during the semester.',
          'Choose **1, 2 or 3 days a week**, in sessions of **60 or 90 minutes**.',
          'You pay **once per semester**, by invoice.',
        ],
      },
      {
        title: 'School holidays are never charged',
        text: [
          'There is no Junior Academy training during the Villmergen school holidays (Sportferien, Frühlingsferien, Herbstferien and the others) or on public holidays. Those weeks are **never charged**: the semester price counts only the real training sessions.',
          'For example, the autumn semester 2026 has **17 sessions** for each weekly day and ends on **18 December 2026**.',
        ],
      },
      {
        title: 'Prices per session',
        table: {
          head: ['Days per week', '60 minutes', '90 minutes'],
          rows: PRICE_ROWS('day', 'days'),
        },
        text: ['Example: 1 day a week, 60 minutes, 17 sessions = CHF 425 for the semester.'],
      },
      {
        title: 'Levels and groups',
        intro: 'Groups go by the age your child turns this year:',
        table: {
          head: ['Turns this year', 'Group'],
          rows: [
            ['4, 5 or 6', 'Baby Padel (4–6)'],
            ['7 or 8', 'Group 6–8: padel school or pre-competition'],
            ['9 or 10', 'Group 8–10: padel school or pre-competition'],
            ['11 or older', 'Group 11+: padel school or competition'],
          ],
        },
        text: ['Coaches place each child in a group by age and level. If a child is ready to move up, the coach changes the group.'],
      },
      {
        title: 'Missed sessions',
        text: ["Training days are fixed, so missed sessions are **not made up**. Only in exceptional cases, such as illness with a doctor's certificate, can the academy offer a make-up session in the **same semester**, in a group of the same level. Missed sessions are not refunded and do not carry over to the next semester."],
      },
      {
        title: 'Want to try?',
        text: ["Your child's **first class is free**. Come and try one session with no commitment, and we lend a racket. Only the first class is free."],
        cta: 'Book a free first class',
      },
      {
        title: 'What to bring',
        text: ['Sports shoes and a water bottle. For the trial lesson we lend a racket. After that, bring your own or rent one at the club.'],
      },
    ],
    campsKicker: 'Holiday camps',
    campsTitle: 'Camps',
    campsText: 'In the summer, and in other school holidays, we run holiday camps instead of the weekly school.',
  },
  adults: {
    title: 'Adult Training',
    lead: 'Group training and private lessons for every level, from beginners to competitive players. Lessons in English, German or Spanish. Choose a lesson below; the academy places you in the right group.',
    membershipsKicker: 'Weekly group',
    membershipsTitle: 'Memberships',
    privateKicker: 'One to one',
    privateTitle: 'Private sessions',
    privateText: 'One-to-one coaching, booked by the session.',
    sections: [
      {
        title: 'How a membership works',
        bullets: [
          'A membership gives you a **fixed place in a weekly group**.',
          'You receive an **invoice on the 1st of every month**. Pay it by bank transfer using the QR code on the invoice.',
          'Pay it **by the end of that month**. On the 20th you get a free reminder. If it is still unpaid on the 1st of the next month, a **reminder fee of CHF 20** is added. The membership continues and the next month is invoiced as usual until it is cancelled.',
          '**Leaving:** cancelling needs **one full month’s notice**. The month after you cancel is still charged and your place lasts until it ends. For example, if you cancel in December, January is still charged and February is not.',
          '**Holidays:** Aargau public holidays and academy holidays are **not charged**. They are taken off that month’s invoice.',
          '**Memberships for 1, 2 or 3 people:** one fixed monthly price for **4 sessions a month**. The price is the same whether the month has 4 or 5 weeks. A holiday is only taken off the invoice if fewer than 4 sessions are left that month.',
        ],
      },
      {
        title: 'Missing a session',
        text: ['Cancel at least **48 hours** before the session and you can make it up within **2 months**, in a group of your level, or use it for a **private lesson** by paying only the difference. Later cancellations and no-shows are made up only with a **medical certificate**. Cancelling one session never cancels your membership.'],
      },
      {
        title: 'Your level',
        text: ['Coaches assign your academy level after your first session. Your Playtomic level helps us, but the academy level decides your group.'],
      },
      {
        title: 'Trial lesson',
        text: ['New to AGC? A trial lesson **in a group** costs **CHF 70** (once per person), and we lend you a racket. A trial as a **private lesson**, alone or with friends, costs the normal price of that lesson. After that, bring your own or rent one at the club.'],
        cta: 'Ask for a trial',
      },
    ],
  },
  trips: {
    title: 'Trips',
    lead: 'Padel training weeks in La Ràpita, in the Ebro Delta (Spain), from Tuesday to Saturday. You book your own travel and hotel; we take care of the padel.',
    facts: [
      { label: 'Mornings', value: '2 hours of training' },
      { label: 'Afternoons', value: '1.5 hours of match play' },
      { label: 'Days', value: 'Wednesday, Thursday and Friday' },
      { label: 'Included', value: 'Training only' },
    ],
    includedTitle: 'What is included',
    included: 'The price covers **all training sessions and match play** with our coaches, and the balls. **Flight, hotel, car, meals and insurance are not included**: you book and pay them yourself. The price is the same for children and adults.',
    waitTitle: 'Wait for the confirmation',
    wait: 'Each trip needs a minimum number of participants. **Please do not buy your flight or hotel until we confirm the trip.** Until then there is nothing to pay and you can withdraw free of charge.',
    journeyTitle: 'How to get there',
    journey: [
      'Wait until we confirm the trip.',
      'Fly from Zurich or Basel to **Barcelona**. Arrive on Tuesday and fly back on Saturday.',
      'Rent a car at Barcelona airport. You need one: one car per group is enough, or your own if you travel alone.',
      'Drive to La Ràpita. It takes about 2 hours.',
      'Stay in one of the suggested hotels or anywhere else you like.',
      'We recommend travel and cancellation insurance.',
    ],
    journeyNotice: 'These are only suggestions. You book and pay directly with each company, under its own conditions. The academy is not part of those bookings and earns nothing from them.',
    faqTitle: 'Good to know',
    faq: [
      { question: 'When does it start and end?', answer: 'You arrive on Tuesday. The first training is on Wednesday morning and the last match is on Friday. You leave on Saturday. Each trip shows its exact times.' },
      { question: 'How are the groups made?', answer: 'By level. You tell us your Playtomic level when you register, or whether you are a beginner, intermediate or advanced player.' },
      { question: 'What should I bring?', answer: 'Your racket, padel shoes, sportswear, sun cream and a water bottle. We bring the balls.' },
      { question: 'What happens in bad weather?', answer: 'We train on covered courts at another club nearby, or at another time. You drive there yourself. If a session cannot be given at all, we refund that part of the price.' },
      { question: 'Can I come alone?', answer: 'Yes. You train with people of your level, and you can meet the others in the WhatsApp group if you like.' },
      { question: 'Can someone come who does not play?', answer: 'Yes. Add them as a companion: they do not take a place and pay nothing to us. They arrange their own travel.' },
      { question: 'Can children come?', answer: 'Yes, with a responsible adult who stays for the whole trip.' },
    ],
    requestTitle: 'Other dates for your group',
    requestLead: 'Do you have a group and want to come on other dates? Tell us when. This is a request, not a booking: we will answer you by email.',
    none: 'There are no trips open for registration at the moment.',
  },
  contact: {
    title: 'Contact',
    lead: 'Send a message to the academy. Name, email, phone, subject, and message are required.',
    whereTitle: 'Where we train',
    address: CLUB_ADDRESS,
    amenities: 'Five indoor courts · free parking · changing rooms · restaurant and café on site',
    hoursTitle: 'Academy hours',
    hours: ['Monday to Friday: 09:00–22:00', 'Saturday: 09:00–14:00'],
    coachesTitle: 'Coaches',
    coaches: [`${COACH_NAME} — Head Coach and Founder`, `${ASSISTANT_NAME} — Assistant Coach`],
    languages: 'Lessons in English, German or Spanish.',
  },
};

const ES = {
  nav: {
    home: 'Inicio',
    kids: 'Niños',
    adults: 'Adultos',
    trips: 'Viajes',
    tournaments: 'Torneos',
    clothing: 'Ropa',
    contact: 'Contacto',
    login: 'Entrar',
    hello: 'Hola',
    profile: 'Mi perfil',
    children: 'Mis hijos',
    payments: 'Mis pagos',
    roster: 'Lista de la sesión',
    admin: 'Admin',
    signOut: 'Salir',
    language: 'Idioma',
  },
  footer: {
    country: 'Suiza',
    kids: 'Kids Academy',
    adults: 'Entrenamiento de adultos',
    trips: 'Viajes',
    tournaments: 'Torneos',
    clothing: 'Ropa',
    contact: 'Contacto',
    terms: 'Condiciones',
    login: 'Entrar',
    rights: 'Todos los derechos reservados.',
  },
  home: {
    kicker: 'Sobre AGC',
    title: 'Pádel en Villmergen, para toda la familia',
    paragraphs: [
      'AGC Padel Academy abrió en otoño de 2024 en Villmergen (Argovia). Entrenamos a niños desde los 4 años y a adultos de todos los niveles, desde el primer peloteo hasta el partido de competición.',
      'Entrenamos en Padel & Sports Villmergen: cinco pistas cubiertas, así que el tiempo nunca cancela una clase. Las clases se dan en inglés, alemán o español.',
    ],
    points: [
      { title: 'Cubierto, todo el año', text: 'Cinco pistas cubiertas en Padel & Sports, Durisolstrasse 3, Villmergen.' },
      { title: 'Grupos pequeños', text: 'Los grupos se forman por nivel, para que cada uno juegue a su ritmo.' },
      { title: 'Una academia para toda la familia', text: 'Kids Academy, grupos de adultos, clases privadas, campus de vacaciones y viajes.' },
    ],
    coachKicker: 'Tu entrenador',
    coachRole: 'Head Coach y fundador',
    coachText: 'Más de 10 años dando clases de pádel a nivel internacional y mejor posición en el ranking mundial FIP: 719 (2023), como jugador.',
    cta: 'Reserva una clase de prueba',
  },
  kids: {
    title: 'Kids Academy',
    lead: 'Pádel para niños de 4 a 16 años; los mayores también son bienvenidos. Aprenden el juego, hacen amigos y ganan confianza, desde su primer peloteo hasta su primera competición. Clases en inglés, alemán o español.',
    sections: [
      {
        title: 'El curso',
        intro: 'La Junior Academy tiene dos semestres:',
        table: {
          head: ['Semestre', 'Cuándo'],
          rows: [
            ['Semestre de primavera', 'De enero a julio'],
            ['Semestre de otoño', 'De agosto a diciembre'],
            ['Vacaciones de verano', 'No hay Junior Academy, solo campus de vacaciones'],
          ],
        },
        bullets: [
          'Tu hijo entra en un **grupo fijo, en días fijos**, durante todo el semestre. Los días de entreno no se pueden cambiar durante el semestre.',
          'Elige **1, 2 o 3 días por semana**, en sesiones de **60 o 90 minutos**.',
          'Se paga **una vez por semestre**, con factura.',
        ],
      },
      {
        title: 'Las vacaciones escolares nunca se cobran',
        text: [
          'No hay entreno de la Junior Academy durante las vacaciones escolares de Villmergen (Sportferien, Frühlingsferien, Herbstferien y las demás) ni en los festivos. Esas semanas **nunca se cobran**: el precio del semestre cuenta solo las sesiones reales.',
          'Por ejemplo, el semestre de otoño de 2026 tiene **17 sesiones** por cada día semanal y termina el **18 de diciembre de 2026**.',
        ],
      },
      {
        title: 'Precio por sesión',
        table: {
          head: ['Días por semana', '60 minutos', '90 minutos'],
          rows: PRICE_ROWS('día', 'días'),
        },
        text: ['Ejemplo: 1 día por semana, 60 minutos, 17 sesiones = CHF 425 el semestre.'],
      },
      {
        title: 'Niveles y grupos',
        intro: 'Los grupos van por la edad que el niño cumple este año:',
        table: {
          head: ['Cumple este año', 'Grupo'],
          rows: [
            ['4, 5 o 6', 'Baby Pádel (4–6)'],
            ['7 u 8', 'Grupo 6–8: escuela o precompetición'],
            ['9 o 10', 'Grupo 8–10: escuela o precompetición'],
            ['11 o más', 'Grupo +11: escuela de pádel o competición'],
          ],
        },
        text: ['Los entrenadores colocan a cada niño en un grupo según su edad y su nivel. Cuando un niño está listo para subir, el entrenador le cambia de grupo.'],
      },
      {
        title: 'Clases perdidas',
        text: ['Los días de entreno son fijos, así que las clases perdidas **no se recuperan**. Solo en casos excepcionales, como una enfermedad con certificado médico, la academia puede ofrecer una clase de recuperación en el **mismo semestre**, en un grupo del mismo nivel. Las clases perdidas no se devuelven ni pasan al semestre siguiente.'],
      },
      {
        title: '¿Quieres probar?',
        text: ['La **primera clase es gratis**. Ven a probar una sesión sin compromiso; te prestamos raqueta. Solo la primera clase es gratis.'],
        cta: 'Reserva la primera clase gratis',
      },
      {
        title: 'Qué llevar',
        text: ['Zapatillas de deporte y una botella de agua. En la clase de prueba prestamos raqueta. Después, trae la tuya o alquílala en el club.'],
      },
    ],
    campsKicker: 'Campus de vacaciones',
    campsTitle: 'Campus',
    campsText: 'En verano y en otras vacaciones escolares organizamos campus de vacaciones en lugar de la escuela semanal.',
  },
  adults: {
    title: 'Entrenamiento de adultos',
    lead: 'Entrenamiento en grupo y clases privadas para todos los niveles, desde principiantes hasta jugadores de competición. Clases en inglés, alemán o español. Elige una clase abajo; la academia te coloca en el grupo adecuado.',
    membershipsKicker: 'Grupo semanal',
    membershipsTitle: 'Membresías',
    privateKicker: 'Individual',
    privateTitle: 'Clases privadas',
    privateText: 'Entrenamiento individual, reservado por sesión.',
    sections: [
      {
        title: 'Cómo funciona una membresía',
        bullets: [
          'La membresía te da una **plaza fija en un grupo semanal**.',
          'Recibes una **factura el día 1 de cada mes**. Se paga por transferencia con el código QR de la factura.',
          'Págala **antes de que acabe ese mes**. El día 20 recibes un recordatorio gratuito. Si sigue sin pagar el día 1 del mes siguiente, se añade un **gasto de recordatorio de 20 CHF**. La membresía sigue y el mes siguiente se factura igual hasta que se cancele.',
          '**Darse de baja:** hay que avisar con **un mes completo de antelación**. El mes siguiente a la baja se cobra y tu plaza dura hasta que termine. Por ejemplo, si te das de baja en diciembre, enero se cobra y febrero ya no.',
          '**Festivos:** los festivos de Argovia y las vacaciones de la academia **no se cobran**. Se descuentan de la factura de ese mes.',
          '**Membresías de 1, 2 o 3 personas:** un precio fijo al mes por **4 entrenos al mes**. El precio es el mismo tenga el mes 4 o 5 semanas. Un festivo solo se descuenta de la factura si ese mes quedan menos de 4 entrenos.',
        ],
      },
      {
        title: 'Si faltas a una sesión',
        text: ['Cancela al menos **48 horas** antes y podrás recuperarla en los **2 meses** siguientes, en un grupo de tu nivel, o usarla para una **clase privada** pagando solo la diferencia. Las cancelaciones más tardías y las ausencias solo se recuperan con **certificado médico**. Cancelar una sesión nunca cancela tu membresía.'],
      },
      {
        title: 'Tu nivel',
        text: ['Los entrenadores te asignan tu nivel de la academia después de la primera sesión. Tu nivel de Playtomic nos ayuda, pero el nivel de la academia decide tu grupo.'],
      },
      {
        title: 'Clase de prueba',
        text: ['¿Nuevo en AGC? La clase de prueba **en grupo** cuesta **CHF 70** (una vez por persona) y te prestamos raqueta. Si la prueba es una **clase privada**, solo o con amigos, cuesta el precio normal de esa clase. Después, trae la tuya o alquílala en el club.'],
        cta: 'Pide una clase de prueba',
      },
    ],
  },
  trips: {
    title: 'Viajes',
    lead: 'Semanas de entreno de pádel en La Ràpita, en el Delta del Ebro (España), de martes a sábado. Tú reservas el viaje y el hotel; nosotros nos ocupamos del pádel.',
    facts: [
      { label: 'Mañanas', value: '2 horas de entreno' },
      { label: 'Tardes', value: '1 hora y media de partido' },
      { label: 'Días', value: 'Miércoles, jueves y viernes' },
      { label: 'Incluido', value: 'Solo los entrenos' },
    ],
    includedTitle: 'Qué está incluido',
    included: 'El precio incluye **todos los entrenos y los partidos** con nuestros entrenadores, y las pelotas. **El vuelo, el hotel, el coche, las comidas y el seguro no están incluidos**: los reservas y los pagas tú. El precio es el mismo para niños y adultos.',
    waitTitle: 'Espera a la confirmación',
    wait: 'Cada viaje necesita un mínimo de participantes. **No compres el vuelo ni el hotel hasta que confirmemos el viaje.** Hasta entonces no hay que pagar nada y puedes darte de baja gratis.',
    journeyTitle: 'Cómo llegar',
    journey: [
      'Espera a que confirmemos el viaje.',
      'Vuela de Zúrich o Basilea a **Barcelona**. Llega el martes y vuelve el sábado.',
      'Alquila un coche en el aeropuerto de Barcelona. Hace falta: basta con uno por grupo, o el tuyo si viajas solo.',
      'Conduce hasta La Ràpita. Se tarda unas 2 horas.',
      'Alójate en uno de los hoteles sugeridos o donde prefieras.',
      'Recomendamos un seguro de viaje y de cancelación.',
    ],
    journeyNotice: 'Son solo sugerencias. Reservas y pagas directamente a cada empresa, con sus condiciones. La academia no participa en esas reservas ni gana nada con ellas.',
    faqTitle: 'Preguntas prácticas',
    faq: [
      { question: '¿Cuándo empieza y cuándo acaba?', answer: 'Llegas el martes. El primer entreno es el miércoles por la mañana y el último partido, el viernes. Te vas el sábado. Cada viaje indica sus horarios exactos.' },
      { question: '¿Cómo se hacen los grupos?', answer: 'Por nivel. Al inscribirte nos dices tu nivel de Playtomic, o si tu nivel es principiante, intermedio o avanzado.' },
      { question: '¿Qué tengo que llevar?', answer: 'Tu pala, zapatillas de pádel, ropa deportiva, crema solar y una botella de agua. Las pelotas las ponemos nosotros.' },
      { question: '¿Y si hace mal tiempo?', answer: 'Entrenamos en pistas cubiertas de otro club cercano, o a otra hora. Cada uno va en su coche. Si una sesión no se puede hacer de ninguna manera, devolvemos esa parte del precio.' },
      { question: '¿Puedo venir solo?', answer: 'Sí. Entrenas con gente de tu nivel y, si quieres, conoces a los demás en el grupo de WhatsApp.' },
      { question: '¿Puede venir alguien que no juega?', answer: 'Sí. Añádelo como acompañante: no ocupa plaza y no nos paga nada. Organiza su propio viaje.' },
      { question: '¿Pueden venir niños?', answer: 'Sí, con un adulto responsable que se quede todo el viaje.' },
    ],
    requestTitle: 'Otras fechas para tu grupo',
    requestLead: '¿Tenéis un grupo y queréis venir en otras fechas? Dinos cuándo. Es una solicitud, no una reserva: te responderemos por email.',
    none: 'Ahora mismo no hay viajes con la inscripción abierta.',
  },
  contact: {
    title: 'Contacto',
    lead: 'Envía un mensaje a la academia. Nombre, email, teléfono, asunto y mensaje son obligatorios.',
    whereTitle: 'Dónde entrenamos',
    address: CLUB_ADDRESS,
    amenities: 'Cinco pistas cubiertas · aparcamiento gratis · vestuarios · restaurante y cafetería',
    hoursTitle: 'Horario de la academia',
    hours: ['De lunes a viernes: 09:00–22:00', 'Sábado: 09:00–14:00'],
    coachesTitle: 'Entrenadores',
    coaches: [`${COACH_NAME} — Head Coach y fundador`, `${ASSISTANT_NAME} — entrenador auxiliar`],
    languages: 'Clases en inglés, alemán o español.',
  },
};

const DE = {
  nav: {
    home: 'Start',
    kids: 'Kids',
    adults: 'Erwachsene',
    trips: 'Reisen',
    tournaments: 'Turniere',
    clothing: 'Kleidung',
    contact: 'Kontakt',
    login: 'Anmelden',
    hello: 'Hallo',
    profile: 'Mein Profil',
    children: 'Meine Kinder',
    payments: 'Meine Zahlungen',
    roster: 'Teilnehmerliste',
    admin: 'Admin',
    signOut: 'Abmelden',
    language: 'Sprache',
  },
  footer: {
    country: 'Schweiz',
    kids: 'Kids Academy',
    adults: 'Training für Erwachsene',
    trips: 'Reisen',
    tournaments: 'Turniere',
    clothing: 'Kleidung',
    contact: 'Kontakt',
    terms: 'AGB',
    login: 'Anmelden',
    rights: 'Alle Rechte vorbehalten.',
  },
  home: {
    kicker: 'Über AGC',
    title: 'Padel in Villmergen, für die ganze Familie',
    paragraphs: [
      'Die AGC Padel Academy wurde im Herbst 2024 in Villmergen (Aargau) gegründet. Wir trainieren Kinder ab 4 Jahren und Erwachsene aller Stufen, vom ersten Ballwechsel bis zum Matchspiel.',
      'Wir trainieren bei Padel & Sports Villmergen: fünf Indoor-Plätze, das Wetter sagt also nie ein Training ab. Unterricht auf Englisch, Deutsch oder Spanisch.',
    ],
    points: [
      { title: 'Indoor, das ganze Jahr', text: 'Fünf gedeckte Plätze bei Padel & Sports, Durisolstrasse 3, Villmergen.' },
      { title: 'Kleine Gruppen', text: 'Die Gruppen werden nach Niveau gebildet, damit alle im richtigen Tempo spielen.' },
      { title: 'Eine Academy für die ganze Familie', text: 'Kids Academy, Erwachsenengruppen, Privatlektionen, Ferien-Camps und Reisen.' },
    ],
    coachKicker: 'Dein Coach',
    coachRole: 'Head Coach und Gründer',
    coachText: 'Über 10 Jahre internationale Erfahrung als Padel-Trainer und beste FIP-Weltranglistenposition 719 (2023) als Spieler.',
    cta: 'Probelektion buchen',
  },
  kids: {
    title: 'Kids Academy',
    lead: 'Padel für Kinder von 4 bis 16 Jahren; ältere Jugendliche sind ebenfalls willkommen. Die Kinder lernen das Spiel, finden Freunde und gewinnen Selbstvertrauen, vom ersten Ballwechsel bis zum ersten Turnier. Unterricht auf Englisch, Deutsch oder Spanisch.',
    sections: [
      {
        title: 'Das Schuljahr',
        intro: 'Die Junior Academy hat zwei Semester:',
        table: {
          head: ['Semester', 'Wann'],
          rows: [
            ['Frühlingssemester', 'Januar bis Juli'],
            ['Herbstsemester', 'August bis Dezember'],
            ['Sommerferien', 'Keine Junior Academy, nur Ferien-Camps'],
          ],
        },
        bullets: [
          'Ihr Kind trainiert das ganze Semester in einer **festen Gruppe an festen Tagen**. Die Trainingstage können während des Semesters nicht geändert werden.',
          'Wählen Sie **1, 2 oder 3 Tage pro Woche**, mit Lektionen von **60 oder 90 Minuten**.',
          'Sie bezahlen **einmal pro Semester** auf Rechnung.',
        ],
      },
      {
        title: 'Schulferien werden nie verrechnet',
        text: [
          'Während der Schulferien von Villmergen (Sportferien, Frühlingsferien, Herbstferien und die übrigen) und an Feiertagen findet kein Junior-Academy-Training statt. Diese Wochen werden **nie verrechnet**: Der Semesterpreis zählt nur die tatsächlichen Trainings.',
          'Zum Beispiel hat das Herbstsemester 2026 **17 Lektionen** pro Wochentag und endet am **18. Dezember 2026**.',
        ],
      },
      {
        title: 'Preise pro Lektion',
        table: {
          head: ['Tage pro Woche', '60 Minuten', '90 Minuten'],
          rows: PRICE_ROWS('Tag', 'Tage'),
        },
        text: ['Beispiel: 1 Tag pro Woche, 60 Minuten, 17 Lektionen = CHF 425 pro Semester.'],
      },
      {
        title: 'Niveaus und Gruppen',
        intro: 'Die Gruppen richten sich nach dem Alter, das Ihr Kind in diesem Jahr erreicht:',
        table: {
          head: ['Alter in diesem Jahr', 'Gruppe'],
          rows: [
            ['4, 5 oder 6', 'Baby Padel (4–6)'],
            ['7 oder 8', 'Gruppe 6–8: Padelschule oder Vorwettkampf'],
            ['9 oder 10', 'Gruppe 8–10: Padelschule oder Vorwettkampf'],
            ['11 oder älter', 'Gruppe 11+: Padelschule oder Wettkampf'],
          ],
        },
        text: ['Die Coaches teilen jedes Kind nach Alter und Niveau einer Gruppe zu. Ist ein Kind bereit für den nächsten Schritt, wechselt der Coach die Gruppe.'],
      },
      {
        title: 'Verpasste Lektionen',
        text: ['Die Trainingstage sind fest, deshalb werden verpasste Lektionen **nicht nachgeholt**. Nur in Ausnahmefällen, zum Beispiel bei Krankheit mit Arztzeugnis, kann die Academy eine Ersatzlektion im **gleichen Semester** in einer Gruppe desselben Niveaus anbieten. Verpasste Lektionen werden nicht rückerstattet und nicht ins nächste Semester übertragen.'],
      },
      {
        title: 'Möchten Sie es ausprobieren?',
        text: ['Die **erste Lektion ist gratis**. Ihr Kind kann eine Lektion unverbindlich ausprobieren; wir leihen einen Schläger aus. Nur die erste Lektion ist gratis.'],
        cta: 'Gratis-Probelektion buchen',
      },
      {
        title: 'Was mitbringen',
        text: ['Sportschuhe und eine Trinkflasche. Für die Probelektion leihen wir einen Schläger aus. Danach bringen Sie Ihren eigenen mit oder mieten einen im Club.'],
      },
    ],
    campsKicker: 'Ferien-Camps',
    campsTitle: 'Camps',
    campsText: 'Im Sommer und in anderen Schulferien bieten wir statt der wöchentlichen Schule Ferien-Camps an.',
  },
  adults: {
    title: 'Training für Erwachsene',
    lead: 'Gruppentraining und Privatlektionen für alle Niveaus, von Einsteigern bis zu Wettkampfspielern. Unterricht auf Englisch, Deutsch oder Spanisch. Wählen Sie unten eine Lektion; die Academy teilt Sie der passenden Gruppe zu.',
    membershipsKicker: 'Wöchentliche Gruppe',
    membershipsTitle: 'Mitgliedschaften',
    privateKicker: 'Einzeltraining',
    privateTitle: 'Privatlektionen',
    privateText: 'Einzeltraining, pro Lektion gebucht.',
    sections: [
      {
        title: 'So funktioniert eine Mitgliedschaft',
        bullets: [
          'Eine Mitgliedschaft gibt Ihnen einen **festen Platz in einer wöchentlichen Gruppe**.',
          'Sie erhalten **am 1. jedes Monats eine Rechnung**. Bezahlen Sie sie per Banküberweisung mit dem QR-Code auf der Rechnung.',
          'Bezahlen Sie sie **bis Ende des Monats**. Am 20. erhalten Sie eine kostenlose Erinnerung. Ist sie am 1. des Folgemonats noch offen, wird eine **Mahngebühr von CHF 20** verrechnet. Die Mitgliedschaft läuft weiter, und der nächste Monat wird wie gewohnt verrechnet, bis sie gekündigt wird.',
          '**Kündigung:** Es gilt eine Kündigungsfrist von **einem ganzen Monat**. Der Monat nach der Kündigung wird noch verrechnet, und Ihr Platz bleibt bis zu dessen Ende. Beispiel: Kündigen Sie im Dezember, wird der Januar noch verrechnet, der Februar nicht mehr.',
          '**Feiertage:** Aargauer Feiertage und Ferientage der Academy werden **nicht verrechnet**. Sie werden von der Rechnung des Monats abgezogen.',
          '**Mitgliedschaften für 1, 2 oder 3 Personen:** ein fixer Monatspreis für **4 Trainings pro Monat**. Der Preis ist gleich, ob der Monat 4 oder 5 Wochen hat. Ein Feiertag wird nur abgezogen, wenn in diesem Monat weniger als 4 Trainings übrig bleiben.',
        ],
      },
      {
        title: 'Wenn Sie eine Lektion verpassen',
        text: ['Sagen Sie mindestens **48 Stunden** vorher ab, und Sie können die Lektion innerhalb von **2 Monaten** in einer Gruppe Ihres Niveaus nachholen oder für eine **Privatlektion** nutzen und nur die Differenz bezahlen. Spätere Absagen und Nichterscheinen werden nur mit **Arztzeugnis** nachgeholt. Eine abgesagte Lektion kündigt nie Ihre Mitgliedschaft.'],
      },
      {
        title: 'Ihr Niveau',
        text: ['Die Coaches legen Ihr Academy-Niveau nach der ersten Lektion fest. Ihr Playtomic-Niveau hilft uns, aber das Academy-Niveau bestimmt Ihre Gruppe.'],
      },
      {
        title: 'Probelektion',
        text: ['Neu bei AGC? Eine Probelektion **in der Gruppe** kostet **CHF 70** (einmal pro Person), und wir leihen Ihnen einen Schläger. Eine Probelektion als **Privatlektion**, allein oder mit Freunden, kostet den normalen Preis dieser Lektion. Danach bringen Sie Ihren eigenen mit oder mieten einen im Club.'],
        cta: 'Probelektion anfragen',
      },
    ],
  },
  trips: {
    title: 'Reisen',
    lead: 'Padel-Trainingswochen in La Ràpita im Ebrodelta (Spanien), von Dienstag bis Samstag. Reise und Hotel buchst du selbst; wir kümmern uns um das Padel.',
    facts: [
      { label: 'Morgens', value: '2 Stunden Training' },
      { label: 'Nachmittags', value: '1,5 Stunden Matchspiel' },
      { label: 'Tage', value: 'Mittwoch, Donnerstag und Freitag' },
      { label: 'Inbegriffen', value: 'Nur das Training' },
    ],
    includedTitle: 'Was ist inbegriffen?',
    included: 'Der Preis umfasst **alle Trainings und das Matchspiel** mit unseren Coaches sowie die Bälle. **Flug, Hotel, Auto, Essen und Versicherung sind nicht inbegriffen**: Du buchst und bezahlst sie selbst. Der Preis ist für Kinder und Erwachsene gleich.',
    waitTitle: 'Warte auf die Bestätigung',
    wait: 'Jede Reise braucht eine Mindestzahl an Teilnehmenden. **Bitte kaufe Flug und Hotel erst, wenn wir die Reise bestätigt haben.** Bis dahin musst du nichts bezahlen und kannst dich kostenlos abmelden.',
    journeyTitle: 'So kommst du hin',
    journey: [
      'Warte, bis wir die Reise bestätigen.',
      'Fliege von Zürich oder Basel nach **Barcelona**. Ankunft am Dienstag, Rückflug am Samstag.',
      'Miete am Flughafen Barcelona ein Auto. Du brauchst eines: Eines pro Gruppe genügt, oder ein eigenes, wenn du allein reist.',
      'Fahre nach La Ràpita. Die Fahrt dauert etwa 2 Stunden.',
      'Übernachte in einem der vorgeschlagenen Hotels oder wo du möchtest.',
      'Wir empfehlen eine Reise- und Annullierungsversicherung.',
    ],
    journeyNotice: 'Das sind nur Vorschläge. Du buchst und bezahlst direkt bei den Anbietern, zu deren Bedingungen. Die Academy ist an diesen Buchungen nicht beteiligt und verdient nichts daran.',
    faqTitle: 'Gut zu wissen',
    faq: [
      { question: 'Wann beginnt und endet die Reise?', answer: 'Du kommst am Dienstag an. Das erste Training ist am Mittwochmorgen, das letzte Match am Freitag. Am Samstag reist du ab. Die genauen Zeiten stehen bei jeder Reise.' },
      { question: 'Wie werden die Gruppen gebildet?', answer: 'Nach Niveau. Bei der Anmeldung gibst du dein Playtomic-Level an oder ob dein Niveau Anfänger, Mittelstufe oder Fortgeschritten ist.' },
      { question: 'Was soll ich mitbringen?', answer: 'Dein Racket, Padelschuhe, Sportkleidung, Sonnencreme und eine Trinkflasche. Die Bälle bringen wir mit.' },
      { question: 'Was passiert bei schlechtem Wetter?', answer: 'Wir trainieren auf gedeckten Plätzen in einem anderen Club in der Nähe oder zu einer anderen Zeit. Die Fahrt dorthin machst du selbst. Kann eine Einheit gar nicht stattfinden, erstatten wir diesen Teil des Preises zurück.' },
      { question: 'Kann ich allein kommen?', answer: 'Ja. Du trainierst mit Leuten auf deinem Niveau und kannst die anderen, wenn du möchtest, in der WhatsApp-Gruppe kennenlernen.' },
      { question: 'Kann jemand mitkommen, der nicht spielt?', answer: 'Ja. Melde die Person als Begleitperson an: Sie braucht keinen Platz und bezahlt uns nichts. Ihre Reise organisiert sie selbst.' },
      { question: 'Können Kinder mitkommen?', answer: 'Ja, mit einer verantwortlichen erwachsenen Person, die während der ganzen Reise dabei ist.' },
    ],
    requestTitle: 'Andere Daten für deine Gruppe',
    requestLead: 'Habt ihr eine Gruppe und möchtet an anderen Daten kommen? Sag uns, wann. Das ist eine Anfrage, keine Buchung: Wir antworten dir per E-Mail.',
    none: 'Im Moment ist keine Reise zur Anmeldung offen.',
  },
  contact: {
    title: 'Kontakt',
    lead: 'Senden Sie der Academy eine Nachricht. Name, E-Mail, Telefon, Betreff und Nachricht sind Pflichtfelder.',
    whereTitle: 'Wo wir trainieren',
    address: CLUB_ADDRESS,
    amenities: 'Fünf Indoor-Plätze · Gratisparkplätze · Garderoben · Restaurant und Café vor Ort',
    hoursTitle: 'Öffnungszeiten der Academy',
    hours: ['Montag bis Freitag: 09:00–22:00', 'Samstag: 09:00–14:00'],
    coachesTitle: 'Coaches',
    coaches: [`${COACH_NAME} — Head Coach und Gründer`, `${ASSISTANT_NAME} — Assistenz-Coach`],
    languages: 'Unterricht auf Englisch, Deutsch oder Spanisch.',
  },
};

const FR = {
  nav: {
    home: 'Accueil',
    kids: 'Enfants',
    adults: 'Adultes',
    trips: 'Voyages',
    tournaments: 'Tournois',
    clothing: 'Vêtements',
    contact: 'Contact',
    login: 'Connexion',
    hello: 'Bonjour',
    profile: 'Mon profil',
    children: 'Mes enfants',
    payments: 'Mes paiements',
    roster: 'Liste de la séance',
    admin: 'Admin',
    signOut: 'Déconnexion',
    language: 'Langue',
  },
  footer: {
    country: 'Suisse',
    kids: 'Kids Academy',
    adults: 'Entraînement adultes',
    trips: 'Voyages',
    tournaments: 'Tournois',
    clothing: 'Vêtements',
    contact: 'Contact',
    terms: 'Conditions',
    login: 'Connexion',
    rights: 'Tous droits réservés.',
  },
  home: {
    kicker: 'À propos d’AGC',
    title: 'Le padel à Villmergen, pour toute la famille',
    paragraphs: [
      'AGC Padel Academy a ouvert à l’automne 2024 à Villmergen (Argovie). Nous entraînons les enfants dès 4 ans et les adultes de tous niveaux, du premier échange jusqu’au match.',
      'Nous nous entraînons chez Padel & Sports Villmergen : cinq terrains couverts, la météo n’annule donc jamais une séance. Cours en anglais, en allemand ou en espagnol.',
    ],
    points: [
      { title: 'En salle, toute l’année', text: 'Cinq terrains couverts chez Padel & Sports, Durisolstrasse 3, Villmergen.' },
      { title: 'Petits groupes', text: 'Les groupes sont formés par niveau, pour que chacun joue à son rythme.' },
      { title: 'Une académie pour toute la famille', text: 'Kids Academy, groupes adultes, cours privés, camps de vacances et voyages.' },
    ],
    coachKicker: 'Votre coach',
    coachRole: 'Head Coach et fondateur',
    coachText: 'Plus de 10 ans d’enseignement du padel à l’international et meilleur classement mondial FIP : 719 (2023), en tant que joueur.',
    cta: 'Réserver un cours d’essai',
  },
  kids: {
    title: 'Kids Academy',
    lead: 'Du padel pour les enfants de 4 à 16 ans ; les plus grands sont aussi les bienvenus. Ils apprennent le jeu, se font des amis et prennent confiance, de leur premier échange à leur première compétition. Cours en anglais, en allemand ou en espagnol.',
    sections: [
      {
        title: 'L’année scolaire',
        intro: 'La Junior Academy compte deux semestres :',
        table: {
          head: ['Semestre', 'Quand'],
          rows: [
            ['Semestre de printemps', 'De janvier à juillet'],
            ['Semestre d’automne', 'D’août à décembre'],
            ['Vacances d’été', 'Pas de Junior Academy, seulement des camps de vacances'],
          ],
        },
        bullets: [
          'Votre enfant rejoint un **groupe fixe, à jours fixes**, pour tout le semestre. Les jours d’entraînement ne peuvent pas être modifiés pendant le semestre.',
          'Choisissez **1, 2 ou 3 jours par semaine**, en séances de **60 ou 90 minutes**.',
          'Vous payez **une fois par semestre**, sur facture.',
        ],
      },
      {
        title: 'Les vacances scolaires ne sont jamais facturées',
        text: [
          'Il n’y a pas d’entraînement Junior Academy pendant les vacances scolaires de Villmergen (Sportferien, Frühlingsferien, Herbstferien et les autres) ni les jours fériés. Ces semaines ne sont **jamais facturées** : le prix du semestre ne compte que les séances réelles.',
          'Par exemple, le semestre d’automne 2026 compte **17 séances** par jour hebdomadaire et se termine le **18 décembre 2026**.',
        ],
      },
      {
        title: 'Prix par séance',
        table: {
          head: ['Jours par semaine', '60 minutes', '90 minutes'],
          rows: PRICE_ROWS('jour', 'jours'),
        },
        text: ['Exemple : 1 jour par semaine, 60 minutes, 17 séances = CHF 425 le semestre.'],
      },
      {
        title: 'Niveaux et groupes',
        intro: 'Les groupes dépendent de l’âge que votre enfant atteint cette année :',
        table: {
          head: ['Âge atteint cette année', 'Groupe'],
          rows: [
            ['4, 5 ou 6 ans', 'Baby Padel (4–6)'],
            ['7 ou 8 ans', 'Groupe 6–8 : école ou pré-compétition'],
            ['9 ou 10 ans', 'Groupe 8–10 : école ou pré-compétition'],
            ['11 ans ou plus', 'Groupe 11+ : école de padel ou compétition'],
          ],
        },
        text: ['Les coachs placent chaque enfant dans un groupe selon son âge et son niveau. Quand un enfant est prêt à progresser, le coach le change de groupe.'],
      },
      {
        title: 'Séances manquées',
        text: ['Les jours d’entraînement sont fixes : les séances manquées **ne sont pas rattrapées**. Seulement dans des cas exceptionnels, par exemple une maladie avec certificat médical, l’académie peut proposer une séance de rattrapage dans le **même semestre**, dans un groupe du même niveau. Les séances manquées ne sont pas remboursées et ne sont pas reportées au semestre suivant.'],
      },
      {
        title: 'Envie d’essayer ?',
        text: ['Le **premier cours est gratuit**. Votre enfant peut essayer une séance sans engagement ; nous prêtons une raquette. Seul le premier cours est gratuit.'],
        cta: 'Réserver le premier cours gratuit',
      },
      {
        title: 'Que prendre',
        text: ['Des chaussures de sport et une gourde. Pour le cours d’essai, nous prêtons une raquette. Ensuite, apportez la vôtre ou louez-en une au club.'],
      },
    ],
    campsKicker: 'Camps de vacances',
    campsTitle: 'Camps',
    campsText: 'En été et pendant les autres vacances scolaires, nous organisons des camps de vacances à la place de l’école hebdomadaire.',
  },
  adults: {
    title: 'Entraînement adultes',
    lead: 'Entraînement en groupe et cours privés pour tous les niveaux, des débutants aux joueurs de compétition. Cours en anglais, en allemand ou en espagnol. Choisissez un cours ci-dessous ; l’académie vous place dans le bon groupe.',
    membershipsKicker: 'Groupe hebdomadaire',
    membershipsTitle: 'Abonnements',
    privateKicker: 'Individuel',
    privateTitle: 'Cours privés',
    privateText: 'Coaching individuel, réservé à la séance.',
    sections: [
      {
        title: 'Comment fonctionne un abonnement',
        bullets: [
          'L’abonnement vous donne une **place fixe dans un groupe hebdomadaire**.',
          'Vous recevez une **facture le 1er de chaque mois**. Payez-la par virement bancaire avec le code QR de la facture.',
          'Payez-la **avant la fin du mois**. Le 20, vous recevez un rappel gratuit. Si elle n’est toujours pas payée le 1er du mois suivant, des **frais de rappel de CHF 20** s’ajoutent. L’abonnement continue et le mois suivant est facturé normalement jusqu’à sa résiliation.',
          '**Résiliation :** le préavis est d’**un mois complet**. Le mois qui suit la résiliation est encore facturé et votre place dure jusqu’à sa fin. Par exemple, si vous résiliez en décembre, janvier est encore facturé et février ne l’est plus.',
          '**Jours fériés :** les jours fériés d’Argovie et les vacances de l’académie **ne sont pas facturés**. Ils sont déduits de la facture du mois.',
          '**Abonnements pour 1, 2 ou 3 personnes :** un prix mensuel fixe pour **4 entraînements par mois**. Le prix est le même que le mois compte 4 ou 5 semaines. Un jour férié n’est déduit que s’il reste moins de 4 entraînements ce mois-là.',
        ],
      },
      {
        title: 'Si vous manquez une séance',
        text: ['Annulez au moins **48 heures** à l’avance et vous pourrez la rattraper dans les **2 mois**, dans un groupe de votre niveau, ou l’utiliser pour un **cours privé** en payant seulement la différence. Les annulations plus tardives et les absences ne sont rattrapées qu’avec un **certificat médical**. Annuler une séance ne résilie jamais votre abonnement.'],
      },
      {
        title: 'Votre niveau',
        text: ['Les coachs fixent votre niveau académie après votre première séance. Votre niveau Playtomic nous aide, mais c’est le niveau académie qui décide de votre groupe.'],
      },
      {
        title: 'Cours d’essai',
        text: ['Nouveau chez AGC ? Un cours d’essai **en groupe** coûte **CHF 70** (une fois par personne), et nous vous prêtons une raquette. Un essai en **cours privé**, seul ou entre amis, coûte le prix normal de ce cours. Ensuite, apportez la vôtre ou louez-en une au club.'],
        cta: 'Demander un cours d’essai',
      },
    ],
  },
  trips: {
    title: 'Voyages',
    lead: 'Des semaines d’entraînement de padel à La Ràpita, dans le delta de l’Èbre (Espagne), du mardi au samedi. Tu réserves ton voyage et ton hôtel ; nous nous occupons du padel.',
    facts: [
      { label: 'Le matin', value: '2 heures d’entraînement' },
      { label: 'L’après-midi', value: '1 h 30 de match' },
      { label: 'Jours', value: 'Mercredi, jeudi et vendredi' },
      { label: 'Inclus', value: 'Uniquement les entraînements' },
    ],
    includedTitle: 'Ce qui est inclus',
    included: 'Le prix comprend **tous les entraînements et les matchs** avec nos coachs, ainsi que les balles. **Le vol, l’hôtel, la voiture, les repas et l’assurance ne sont pas inclus** : tu les réserves et les paies toi-même. Le prix est le même pour les enfants et les adultes.',
    waitTitle: 'Attends la confirmation',
    wait: 'Chaque voyage a besoin d’un nombre minimum de participants. **N’achète pas ton vol ni ton hôtel avant que nous ayons confirmé le voyage.** Jusque-là, il n’y a rien à payer et tu peux te désinscrire gratuitement.',
    journeyTitle: 'Comment venir',
    journey: [
      'Attends que nous confirmions le voyage.',
      'Prends l’avion de Zurich ou de Bâle à **Barcelone**. Arrivée le mardi, retour le samedi.',
      'Loue une voiture à l’aéroport de Barcelone. Il en faut une : une par groupe suffit, ou la tienne si tu voyages seul.',
      'Roule jusqu’à La Ràpita. Le trajet dure environ 2 heures.',
      'Loge dans l’un des hôtels suggérés ou ailleurs, comme tu préfères.',
      'Nous recommandons une assurance voyage et annulation.',
    ],
    journeyNotice: 'Ce ne sont que des suggestions. Tu réserves et tu paies directement auprès de chaque entreprise, selon ses conditions. L’académie ne participe pas à ces réservations et n’en tire aucun revenu.',
    faqTitle: 'Bon à savoir',
    faq: [
      { question: 'Quand le voyage commence-t-il et finit-il ?', answer: 'Tu arrives le mardi. Le premier entraînement a lieu le mercredi matin et le dernier match le vendredi. Tu repars le samedi. Chaque voyage indique ses horaires exacts.' },
      { question: 'Comment les groupes sont-ils formés ?', answer: 'Par niveau. À l’inscription, tu indiques ton niveau Playtomic, ou si ton niveau est débutant, intermédiaire ou avancé.' },
      { question: 'Que dois-je apporter ?', answer: 'Ta raquette, des chaussures de padel, des vêtements de sport, de la crème solaire et une gourde. Nous apportons les balles.' },
      { question: 'Que se passe-t-il en cas de mauvais temps ?', answer: 'Nous nous entraînons sur des terrains couverts dans un autre club proche, ou à un autre moment. Chacun s’y rend en voiture. Si une séance ne peut pas du tout avoir lieu, nous remboursons cette partie du prix.' },
      { question: 'Puis-je venir seul ?', answer: 'Oui. Tu t’entraînes avec des personnes de ton niveau et tu peux, si tu veux, rencontrer les autres dans le groupe WhatsApp.' },
      { question: 'Une personne qui ne joue pas peut-elle venir ?', answer: 'Oui. Ajoute-la comme accompagnant : elle ne prend pas de place et ne nous paie rien. Elle organise elle-même son voyage.' },
      { question: 'Les enfants peuvent-ils venir ?', answer: 'Oui, avec un adulte responsable qui reste pendant tout le voyage.' },
    ],
    requestTitle: 'D’autres dates pour ton groupe',
    requestLead: 'Vous êtes un groupe et vous voulez venir à d’autres dates ? Dis-nous quand. C’est une demande, pas une réservation : nous te répondrons par e-mail.',
    none: 'Aucun voyage n’est ouvert aux inscriptions pour le moment.',
  },
  contact: {
    title: 'Contact',
    lead: 'Envoyez un message à l’académie. Nom, e-mail, téléphone, objet et message sont obligatoires.',
    whereTitle: 'Où nous nous entraînons',
    address: CLUB_ADDRESS,
    amenities: 'Cinq terrains couverts · parking gratuit · vestiaires · restaurant et café sur place',
    hoursTitle: 'Horaires de l’académie',
    hours: ['Du lundi au vendredi : 09:00–22:00', 'Samedi : 09:00–14:00'],
    coachesTitle: 'Coachs',
    coaches: [`${COACH_NAME} — Head Coach et fondateur`, `${ASSISTANT_NAME} — coach assistant`],
    languages: 'Cours en anglais, en allemand ou en espagnol.',
  },
};

const IT = {
  nav: {
    home: 'Home',
    kids: 'Bambini',
    adults: 'Adulti',
    trips: 'Viaggi',
    tournaments: 'Tornei',
    clothing: 'Abbigliamento',
    contact: 'Contatti',
    login: 'Accedi',
    hello: 'Ciao',
    profile: 'Il mio profilo',
    children: 'I miei figli',
    payments: 'I miei pagamenti',
    roster: 'Elenco della lezione',
    admin: 'Admin',
    signOut: 'Esci',
    language: 'Lingua',
  },
  footer: {
    country: 'Svizzera',
    kids: 'Kids Academy',
    adults: 'Allenamento adulti',
    trips: 'Viaggi',
    tournaments: 'Tornei',
    clothing: 'Abbigliamento',
    contact: 'Contatti',
    terms: 'Condizioni',
    login: 'Accedi',
    rights: 'Tutti i diritti riservati.',
  },
  home: {
    kicker: 'Chi siamo',
    title: 'Padel a Villmergen, per tutta la famiglia',
    paragraphs: [
      'AGC Padel Academy ha aperto nell’autunno 2024 a Villmergen (Argovia). Alleniamo bambini dai 4 anni e adulti di ogni livello, dal primo scambio alla partita.',
      'Ci alleniamo al Padel & Sports Villmergen: cinque campi coperti, quindi il meteo non annulla mai una lezione. Lezioni in inglese, tedesco o spagnolo.',
    ],
    points: [
      { title: 'Al coperto, tutto l’anno', text: 'Cinque campi coperti al Padel & Sports, Durisolstrasse 3, Villmergen.' },
      { title: 'Gruppi piccoli', text: 'I gruppi sono formati per livello, così ognuno gioca al ritmo giusto.' },
      { title: 'Un’accademia per tutta la famiglia', text: 'Kids Academy, gruppi adulti, lezioni private, camp di vacanza e viaggi.' },
    ],
    coachKicker: 'Il tuo coach',
    coachRole: 'Head Coach e fondatore',
    coachText: 'Oltre 10 anni di insegnamento del padel a livello internazionale e miglior posizione nel ranking mondiale FIP: 719 (2023), come giocatore.',
    cta: 'Prenota una lezione di prova',
  },
  kids: {
    title: 'Kids Academy',
    lead: 'Padel per bambini dai 4 ai 16 anni; anche i ragazzi più grandi sono i benvenuti. Imparano il gioco, si fanno amici e acquistano fiducia, dal primo scambio alla prima competizione. Lezioni in inglese, tedesco o spagnolo.',
    sections: [
      {
        title: 'L’anno scolastico',
        intro: 'La Junior Academy ha due semestri:',
        table: {
          head: ['Semestre', 'Quando'],
          rows: [
            ['Semestre primaverile', 'Da gennaio a luglio'],
            ['Semestre autunnale', 'Da agosto a dicembre'],
            ['Vacanze estive', 'Niente Junior Academy, solo camp di vacanza'],
          ],
        },
        bullets: [
          'Tuo figlio entra in un **gruppo fisso, in giorni fissi**, per tutto il semestre. I giorni di allenamento non si possono cambiare durante il semestre.',
          'Scegli **1, 2 o 3 giorni a settimana**, con lezioni da **60 o 90 minuti**.',
          'Si paga **una volta per semestre**, con fattura.',
        ],
      },
      {
        title: 'Le vacanze scolastiche non si pagano mai',
        text: [
          'Durante le vacanze scolastiche di Villmergen (Sportferien, Frühlingsferien, Herbstferien e le altre) e nei giorni festivi non c’è allenamento della Junior Academy. Quelle settimane **non si pagano mai**: il prezzo del semestre conta solo le lezioni reali.',
          'Per esempio, il semestre autunnale 2026 ha **17 lezioni** per ogni giorno settimanale e finisce il **18 dicembre 2026**.',
        ],
      },
      {
        title: 'Prezzi per lezione',
        table: {
          head: ['Giorni a settimana', '60 minuti', '90 minuti'],
          rows: PRICE_ROWS('giorno', 'giorni'),
        },
        text: ['Esempio: 1 giorno a settimana, 60 minuti, 17 lezioni = CHF 425 a semestre.'],
      },
      {
        title: 'Livelli e gruppi',
        intro: 'I gruppi dipendono dall’età che tuo figlio compie quest’anno:',
        table: {
          head: ['Età compiuta quest’anno', 'Gruppo'],
          rows: [
            ['4, 5 o 6 anni', 'Baby Padel (4–6)'],
            ['7 o 8 anni', 'Gruppo 6–8: scuola o pre-agonistica'],
            ['9 o 10 anni', 'Gruppo 8–10: scuola o pre-agonistica'],
            ['11 anni o più', 'Gruppo 11+: scuola di padel o agonistica'],
          ],
        },
        text: ['I coach assegnano ogni bambino a un gruppo in base all’età e al livello. Quando un bambino è pronto a salire, il coach cambia il suo gruppo.'],
      },
      {
        title: 'Lezioni perse',
        text: ['I giorni di allenamento sono fissi, quindi le lezioni perse **non si recuperano**. Solo in casi eccezionali, per esempio una malattia con certificato medico, l’accademia può offrire una lezione di recupero nello **stesso semestre**, in un gruppo dello stesso livello. Le lezioni perse non vengono rimborsate e non passano al semestre successivo.'],
      },
      {
        title: 'Vuoi provare?',
        text: ['La **prima lezione è gratuita**. Tuo figlio può provare una lezione senza impegno; prestiamo una racchetta. Solo la prima lezione è gratuita.'],
        cta: 'Prenota la prima lezione gratuita',
      },
      {
        title: 'Cosa portare',
        text: ['Scarpe da ginnastica e una borraccia. Per la lezione di prova prestiamo una racchetta. Dopo, porta la tua o noleggiala al club.'],
      },
    ],
    campsKicker: 'Camp di vacanza',
    campsTitle: 'Camp',
    campsText: 'In estate e nelle altre vacanze scolastiche organizziamo camp di vacanza al posto della scuola settimanale.',
  },
  adults: {
    title: 'Allenamento adulti',
    lead: 'Allenamenti di gruppo e lezioni private per tutti i livelli, dai principianti ai giocatori agonisti. Lezioni in inglese, tedesco o spagnolo. Scegli una lezione qui sotto; l’accademia ti inserisce nel gruppo giusto.',
    membershipsKicker: 'Gruppo settimanale',
    membershipsTitle: 'Abbonamenti',
    privateKicker: 'Individuale',
    privateTitle: 'Lezioni private',
    privateText: 'Allenamento individuale, prenotato a lezione.',
    sections: [
      {
        title: 'Come funziona un abbonamento',
        bullets: [
          'L’abbonamento ti dà un **posto fisso in un gruppo settimanale**.',
          'Ricevi una **fattura il 1° di ogni mese**. Pagala con bonifico bancario usando il codice QR della fattura.',
          'Pagala **entro la fine del mese**. Il 20 ricevi un promemoria gratuito. Se non è ancora pagata il 1° del mese successivo, si aggiungono **spese di sollecito di CHF 20**. L’abbonamento continua e il mese successivo viene fatturato normalmente fino alla disdetta.',
          '**Disdetta:** il preavviso è di **un mese intero**. Il mese successivo alla disdetta viene comunque fatturato e il tuo posto dura fino alla sua fine. Per esempio, se disdici a dicembre, gennaio viene fatturato e febbraio no.',
          '**Festivi:** i giorni festivi dell’Argovia e le vacanze dell’accademia **non si pagano**. Vengono tolti dalla fattura del mese.',
          '**Abbonamenti per 1, 2 o 3 persone:** un prezzo mensile fisso per **4 allenamenti al mese**. Il prezzo è lo stesso se il mese ha 4 o 5 settimane. Un giorno festivo viene tolto dalla fattura solo se quel mese restano meno di 4 allenamenti.',
        ],
      },
      {
        title: 'Se perdi una lezione',
        text: ['Annulla almeno **48 ore** prima e potrai recuperarla entro **2 mesi**, in un gruppo del tuo livello, oppure usarla per una **lezione privata** pagando solo la differenza. Le cancellazioni più tardive e le assenze si recuperano solo con un **certificato medico**. Annullare una lezione non disdice mai il tuo abbonamento.'],
      },
      {
        title: 'Il tuo livello',
        text: ['I coach assegnano il tuo livello dell’accademia dopo la prima lezione. Il tuo livello Playtomic ci aiuta, ma è il livello dell’accademia a decidere il tuo gruppo.'],
      },
      {
        title: 'Lezione di prova',
        text: ['Nuovo in AGC? Una lezione di prova **in gruppo** costa **CHF 70** (una volta per persona) e ti prestiamo una racchetta. Una prova come **lezione privata**, da solo o con amici, costa il prezzo normale di quella lezione. Dopo, porta la tua o noleggiala al club.'],
        cta: 'Chiedi una lezione di prova',
      },
    ],
  },
  trips: {
    title: 'Viaggi',
    lead: 'Settimane di allenamento di padel a La Ràpita, nel delta dell’Ebro (Spagna), dal martedì al sabato. Tu prenoti il viaggio e l’hotel; al padel pensiamo noi.',
    facts: [
      { label: 'Al mattino', value: '2 ore di allenamento' },
      { label: 'Al pomeriggio', value: '1 ora e mezza di partita' },
      { label: 'Giorni', value: 'Mercoledì, giovedì e venerdì' },
      { label: 'Incluso', value: 'Solo gli allenamenti' },
    ],
    includedTitle: 'Cosa è incluso',
    included: 'Il prezzo comprende **tutti gli allenamenti e le partite** con i nostri coach, e le palline. **Volo, hotel, auto, pasti e assicurazione non sono inclusi**: li prenoti e li paghi tu. Il prezzo è lo stesso per bambini e adulti.',
    waitTitle: 'Aspetta la conferma',
    wait: 'Ogni viaggio ha bisogno di un numero minimo di partecipanti. **Non comprare il volo né l’hotel finché non confermiamo il viaggio.** Fino ad allora non c’è nulla da pagare e puoi ritirarti gratuitamente.',
    journeyTitle: 'Come arrivare',
    journey: [
      'Aspetta che confermiamo il viaggio.',
      'Vola da Zurigo o Basilea a **Barcellona**. Arrivo il martedì, ritorno il sabato.',
      'Noleggia un’auto all’aeroporto di Barcellona. Serve: ne basta una per gruppo, o la tua se viaggi da solo.',
      'Guida fino a La Ràpita. Ci vogliono circa 2 ore.',
      'Alloggia in uno degli hotel suggeriti o dove preferisci.',
      'Consigliamo un’assicurazione di viaggio e annullamento.',
    ],
    journeyNotice: 'Sono solo suggerimenti. Prenoti e paghi direttamente a ogni azienda, alle sue condizioni. L’accademia non partecipa a queste prenotazioni e non ci guadagna nulla.',
    faqTitle: 'Buono a sapersi',
    faq: [
      { question: 'Quando inizia e quando finisce?', answer: 'Arrivi il martedì. Il primo allenamento è il mercoledì mattina e l’ultima partita il venerdì. Riparti il sabato. Ogni viaggio indica gli orari esatti.' },
      { question: 'Come si formano i gruppi?', answer: 'In base al livello. All’iscrizione ci dici il tuo livello Playtomic, o se il tuo livello è principiante, intermedio o avanzato.' },
      { question: 'Cosa devo portare?', answer: 'La tua racchetta, scarpe da padel, abbigliamento sportivo, crema solare e una borraccia. Le palline le portiamo noi.' },
      { question: 'Cosa succede in caso di maltempo?', answer: 'Ci alleniamo su campi coperti in un altro club vicino, o in un altro orario. Ognuno ci va con la propria auto. Se una sessione non si può proprio fare, rimborsiamo quella parte del prezzo.' },
      { question: 'Posso venire da solo?', answer: 'Sì. Ti alleni con persone del tuo livello e, se vuoi, conosci gli altri nel gruppo WhatsApp.' },
      { question: 'Può venire qualcuno che non gioca?', answer: 'Sì. Aggiungilo come accompagnatore: non occupa un posto e non ci paga nulla. Organizza da sé il proprio viaggio.' },
      { question: 'Possono venire i bambini?', answer: 'Sì, con un adulto responsabile che resta per tutto il viaggio.' },
    ],
    requestTitle: 'Altre date per il tuo gruppo',
    requestLead: 'Avete un gruppo e volete venire in altre date? Dicci quando. È una richiesta, non una prenotazione: ti risponderemo via email.',
    none: 'Al momento non ci sono viaggi aperti alle iscrizioni.',
  },
  contact: {
    title: 'Contatti',
    lead: 'Invia un messaggio all’accademia. Nome, email, telefono, oggetto e messaggio sono obbligatori.',
    whereTitle: 'Dove ci alleniamo',
    address: CLUB_ADDRESS,
    amenities: 'Cinque campi coperti · parcheggio gratuito · spogliatoi · ristorante e caffetteria sul posto',
    hoursTitle: 'Orari dell’accademia',
    hours: ['Dal lunedì al venerdì: 09:00–22:00', 'Sabato: 09:00–14:00'],
    coachesTitle: 'Coach',
    coaches: [`${COACH_NAME} — Head Coach e fondatore`, `${ASSISTANT_NAME} — coach assistente`],
    languages: 'Lezioni in inglese, tedesco o spagnolo.',
  },
};

export const CONTENT = { EN, ES, DE, FR, IT };

export const COACH = COACH_NAME;

// Browser tab title and search-engine description of the site, per language.
export const META = {
  EN: {
    title: 'AGC Padel Academy — Padel in Villmergen',
    description: 'Padel academy in Villmergen for kids and adults: Junior Academy, groups, private lessons, camps and trips.',
  },
  ES: {
    title: 'AGC Padel Academy — Pádel en Villmergen',
    description: 'Academia de pádel en Villmergen para niños y adultos: Junior Academy, grupos, clases privadas, campus y viajes.',
  },
  DE: {
    title: 'AGC Padel Academy — Padel in Villmergen',
    description: 'Padel-Academy in Villmergen für Kinder und Erwachsene: Junior Academy, Gruppen, Privatlektionen, Camps und Reisen.',
  },
  FR: {
    title: 'AGC Padel Academy — Padel à Villmergen',
    description: 'Académie de padel à Villmergen pour enfants et adultes : Junior Academy, groupes, cours privés, camps et voyages.',
  },
  IT: {
    title: 'AGC Padel Academy — Padel a Villmergen',
    description: 'Accademia di padel a Villmergen per bambini e adulti: Junior Academy, gruppi, lezioni private, campi e viaggi.',
  },
};

export const metaFor = (code) => META[code] || META[DEFAULT_LANGUAGE];


export function contentFor(code) {
  return CONTENT[code] || CONTENT[DEFAULT_LANGUAGE];
}

/** Splits "a **b** c" into [{ text: 'a ', bold: false }, { text: 'b', bold: true }, …]. */
export function boldParts(text) {
  return String(text)
    .split('**')
    .map((part, index) => ({ text: part, bold: index % 2 === 1 }))
    .filter((part) => part.text !== '');
}
