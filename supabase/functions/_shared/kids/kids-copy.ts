/**
 * Kids semester texts for PDFs, emails and invoice lines (spec 013, research R12).
 * Five languages: EN, ES, DE, FR, IT. The parent's website language is stored on
 * the registration and used for everything the parent receives.
 */

export type KidsLanguage = 'EN' | 'ES' | 'DE' | 'FR' | 'IT';
export const KIDS_LANGUAGES: KidsLanguage[] = ['EN', 'ES', 'DE', 'FR', 'IT'];

export function pickLanguage(code: unknown): KidsLanguage {
  const upper = String(code ?? '').toUpperCase();
  return (KIDS_LANGUAGES as string[]).includes(upper) ? (upper as KidsLanguage) : 'EN';
}

export interface KidsCopy {
  programmes: Record<string, string>;
  experience: Record<string, string>;
  relationship: Record<string, string>;
  weekdays: Record<number, string>;
  yes: string;
  no: string;
  pdf: {
    title: string;
    subtitle: string;
    guardian: string;
    name: string;
    relationship: string;
    address: string;
    postalCodeCity: string;
    phone: string;
    email: string;
    billingAddress: string;
    emergency: string;
    child: string;
    dateOfBirth: string;
    age: string;
    school: string;
    experience: string;
    otherSports: string;
    programme: string;
    preferredDays: string;
    noPreference: string;
    product: string;
    medical: string;
    photoVideo: string;
    conditions: string;
    accepted: string[];
    signature: string;
    place: string;
    signedAt: string;
    footer: string;
  };
  conditions: string[];
  product: (minutes: number, days: number) => string;
  email: {
    registrationSubject: (children: string) => string;
    registrationParentHtml: (name: string, children: string) => string;
    registrationAcademyHtml: (guardian: string, children: string, language: string) => string;
    assignedSubject: (child: string, semester: string) => string;
    assignedHtml: (p: AssignedEmail) => string;
    reminderSubject: (documentNr: string) => string;
    reminderHtml: (p: ReminderEmail) => string;
    lateFeeSubject: (documentNr: string) => string;
    lateFeeHtml: (p: LateFeeEmail) => string;
  };
  invoice: {
    title: (semester: string, child: string) => string;
    sessions: (n: number, rate: string, minutes: number, days: number, startWeek: string) => string;
    sibling: (pct: string) => string;
    adjustment: (reason: string) => string;
    lateFeeTitle: (semester: string, child: string) => string;
    lateFee: (pct: string, documentNr: string) => string;
  };
}

export interface AssignedEmail {
  name: string;
  child: string;
  semester: string;
  schedule: string[];
  startWeek: string;
  sessions: number;
  total: string;
  documentNr: string;
}

export interface ReminderEmail {
  name: string;
  child: string;
  semester: string;
  documentNr: string;
  total: string;
  lateFeePct: string;
}

export interface LateFeeEmail {
  name: string;
  child: string;
  semester: string;
  documentNr: string;
  feeDocumentNr: string;
  fee: string;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const wrap = (body: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">${body}<p style="color:#666;font-size:12px">AGC Padel Academy · CAG Padel Academy GmbH</p></div>`;

const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;

const EN: KidsCopy = {
  programmes: {
    baby_padel: 'Baby Padel (4–6 years)',
    mini_padel: 'School group 6–8 years',
    padel_school: 'School group 8–10 years',
    junior_pre_competition: 'Pre-competition 6–10 years',
    junior_development: 'Padel school 11+ years',
    competition_team: 'Competition 11+ years',
    level_assessment: 'Level assessment needed',
  },
  experience: {
    none: 'No experience',
    under_1_year: 'Less than one year',
    '1_to_2_years': 'One to two years',
    over_2_years: 'More than two years',
    competitions: 'Plays or played competitions',
  },
  relationship: { father: 'Father', mother: 'Mother', legal_guardian: 'Legal guardian' },
  weekdays: { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday' },
  yes: 'Yes',
  no: 'No',
  pdf: {
    title: 'Kids Academy registration',
    subtitle: 'AGC Padel Academy',
    guardian: 'Parent or legal guardian',
    name: 'Full name',
    relationship: 'Relationship',
    address: 'Address',
    postalCodeCity: 'Postcode and city',
    phone: 'Phone',
    email: 'Email',
    billingAddress: 'Billing address (if different)',
    emergency: 'Emergency contact',
    child: 'Child',
    dateOfBirth: 'Date of birth',
    age: 'Age',
    school: 'School',
    experience: 'Padel experience',
    otherSports: 'Other sports or remarks',
    programme: 'Training programme',
    preferredDays: 'Preferred days (the academy decides)',
    noPreference: 'No preference',
    product: 'Duration and frequency',
    medical: 'Medical or important information',
    photoVideo: 'Photos and videos allowed',
    conditions: 'Conditions',
    accepted: [
      'The information is correct and I am authorised to register the child(ren).',
      'I accept the registration, payment and attendance conditions.',
      'I have stated the photo/video choice for each child.',
    ],
    signature: 'Signature (typed name)',
    place: 'Place',
    signedAt: 'Date and time',
    footer: 'CAG Padel Academy GmbH · this document was created from the online registration form.',
  },
  conditions: [
    'The registration is for the whole semester. The semester is paid in full with one invoice.',
    'Once the semester is bought it cannot be cancelled and is not refunded.',
    'School holidays and school-free days are never charged.',
    'There is no 48-hour cancellation rule for Kids. A missed session can only be made up with a doctor\'s certificate, within the same semester.',
    'The academy decides the group, days and times. Preferred days are a wish, not a promise.',
    'The data is used only to organise the training and the invoices.',
  ],
  product: (m, d) => `${m} min, ${d} ${d === 1 ? 'day' : 'days'} a week`,
  email: {
    registrationSubject: (c) => `Kids Academy registration — ${c}`,
    registrationParentHtml: (n, c) =>
      wrap(`<p>Hello ${esc(n)},</p><p>Thank you for registering ${esc(c)}. The registration is attached as a PDF.</p><p>Next, choose the semester and the start week. We will send you the days, the times and the invoice once the academy has placed your child(ren) in a group.</p>`),
    registrationAcademyHtml: (g, c, l) =>
      wrap(`<p>New Kids registration from ${esc(g)} for ${esc(c)} (language ${esc(l)}). The PDF is attached.</p>`),
    assignedSubject: (c, s) => `${c}: days and invoice for ${s}`,
    assignedHtml: (p) =>
      wrap(`<p>Hello ${esc(p.name)},</p><p>${esc(p.child)} has been placed for ${esc(p.semester)}:</p>${list(p.schedule)}<p>First week: ${esc(p.startWeek)} · ${p.sessions} sessions · total CHF ${esc(p.total)}.</p><p>The invoice ${esc(p.documentNr)} is attached. School holidays and school-free days on these days are not charged.</p>`),
    reminderSubject: (nr) => `Reminder: invoice ${nr}`,
    reminderHtml: (p) =>
      wrap(`<p>Hello ${esc(p.name)},</p><p>We have not yet received the payment of invoice ${esc(p.documentNr)} (CHF ${esc(p.total)}) for ${esc(p.child)}, ${esc(p.semester)}.</p><p>If it is still unpaid one month after the invoice date, a reminder fee of CHF 20.00 will be charged, as set out in our Terms and Conditions. If you have already paid, please ignore this message.</p>`),
    lateFeeSubject: (nr) => `Reminder fee for invoice ${nr}`,
    lateFeeHtml: (p) =>
      wrap(`<p>Hello ${esc(p.name)},</p><p>Invoice ${esc(p.documentNr)} for ${esc(p.child)}, ${esc(p.semester)}, is still unpaid one month after the invoice date. As set out in our Terms and Conditions, we charge a reminder fee of CHF ${esc(p.fee)} (invoice ${esc(p.feeDocumentNr)}, attached).</p>`),
  },
  invoice: {
    title: (s, c) => `Kids Academy ${s} — ${c}`,
    sessions: (n, r, m, d, w) => `${n} sessions × CHF ${r} (${m} min, ${d} ${d === 1 ? 'day' : 'days'}/week, from ${w})`,
    sibling: (pct) => `Sibling discount ${pct} %`,
    adjustment: (r) => `Adjustment: ${r}`,
    lateFeeTitle: (s, c) => `Reminder fee Kids Academy ${s} — ${c}`,
    lateFee: (_pct, nr) => `Reminder fee — invoice ${nr}`,
  },
};

const ES: KidsCopy = {
  programmes: {
    baby_padel: 'Baby Pádel (4–6 años)',
    mini_padel: 'Grupo escuela 6–8 años',
    padel_school: 'Grupo escuela 8–10 años',
    junior_pre_competition: 'Precompetición 6–10 años',
    junior_development: 'Escuela de pádel +11 años',
    competition_team: 'Competición +11 años',
    level_assessment: 'Necesita prueba de nivel',
  },
  experience: {
    none: 'Sin experiencia',
    under_1_year: 'Menos de un año',
    '1_to_2_years': 'De uno a dos años',
    over_2_years: 'Más de dos años',
    competitions: 'Juega o ha jugado competiciones',
  },
  relationship: { father: 'Padre', mother: 'Madre', legal_guardian: 'Tutor legal' },
  weekdays: { 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes' },
  yes: 'Sí',
  no: 'No',
  pdf: {
    title: 'Inscripción Kids Academy',
    subtitle: 'AGC Padel Academy',
    guardian: 'Padre, madre o tutor legal',
    name: 'Nombre completo',
    relationship: 'Relación',
    address: 'Dirección',
    postalCodeCity: 'Código postal y localidad',
    phone: 'Teléfono',
    email: 'Correo electrónico',
    billingAddress: 'Dirección de facturación (si es otra)',
    emergency: 'Contacto de emergencia',
    child: 'Niño/a',
    dateOfBirth: 'Fecha de nacimiento',
    age: 'Edad',
    school: 'Colegio',
    experience: 'Experiencia en pádel',
    otherSports: 'Otros deportes u observaciones',
    programme: 'Programa de entrenamiento',
    preferredDays: 'Días preferidos (decide la academia)',
    noPreference: 'Sin preferencia',
    product: 'Duración y frecuencia',
    medical: 'Información médica o importante',
    photoVideo: 'Fotos y vídeos permitidos',
    conditions: 'Condiciones',
    accepted: [
      'La información es correcta y estoy autorizado/a a inscribir al niño/a o a los niños.',
      'Acepto las condiciones de inscripción, pago y asistencia.',
      'He indicado la opción de fotos/vídeos para cada niño/a.',
    ],
    signature: 'Firma (nombre escrito)',
    place: 'Lugar',
    signedAt: 'Fecha y hora',
    footer: 'CAG Padel Academy GmbH · documento creado desde el formulario de inscripción en línea.',
  },
  conditions: [
    'La inscripción es para todo el semestre. El semestre se paga entero con una sola factura.',
    'Una vez comprado, el semestre no se puede anular y no se devuelve.',
    'Las vacaciones escolares y los días sin colegio nunca se cobran.',
    'Para Kids no existe la regla de anulación con 48 horas. Una clase perdida solo se puede recuperar con certificado médico, dentro del mismo semestre.',
    'La academia decide el grupo, los días y el horario. Los días preferidos son un deseo, no un compromiso.',
    'Los datos se usan solo para organizar los entrenamientos y las facturas.',
  ],
  product: (m, d) => `${m} min, ${d} ${d === 1 ? 'día' : 'días'} a la semana`,
  email: {
    registrationSubject: (c) => `Inscripción Kids Academy — ${c}`,
    registrationParentHtml: (n, c) =>
      wrap(`<p>Hola ${esc(n)}:</p><p>Gracias por inscribir a ${esc(c)}. Adjuntamos la inscripción en PDF.</p><p>Ahora elige el semestre y la semana de inicio. Te enviaremos los días, el horario y la factura cuando la academia haya asignado el grupo.</p>`),
    registrationAcademyHtml: (g, c, l) =>
      wrap(`<p>Nueva inscripción Kids de ${esc(g)} para ${esc(c)} (idioma ${esc(l)}). El PDF va adjunto.</p>`),
    assignedSubject: (c, s) => `${c}: días y factura de ${s}`,
    assignedHtml: (p) =>
      wrap(`<p>Hola ${esc(p.name)}:</p><p>${esc(p.child)} ya tiene grupo para ${esc(p.semester)}:</p>${list(p.schedule)}<p>Primera semana: ${esc(p.startWeek)} · ${p.sessions} clases · total CHF ${esc(p.total)}.</p><p>Adjuntamos la factura ${esc(p.documentNr)}. Las vacaciones y los días sin colegio que caen en estos días no se cobran.</p>`),
    reminderSubject: (nr) => `Recordatorio: factura ${nr}`,
    reminderHtml: (p) =>
      wrap(`<p>Hola ${esc(p.name)}:</p><p>Todavía no hemos recibido el pago de la factura ${esc(p.documentNr)} (CHF ${esc(p.total)}) de ${esc(p.child)}, ${esc(p.semester)}.</p><p>Si sigue sin pagar un mes después de la fecha de la factura, se cobrará un gasto de recordatorio de CHF 20.00, según nuestras condiciones. Si ya has pagado, ignora este mensaje.</p>`),
    lateFeeSubject: (nr) => `Gasto de recordatorio de la factura ${nr}`,
    lateFeeHtml: (p) =>
      wrap(`<p>Hola ${esc(p.name)}:</p><p>La factura ${esc(p.documentNr)} de ${esc(p.child)}, ${esc(p.semester)}, sigue sin pagar un mes después de su fecha. Según nuestras condiciones, cobramos un gasto de recordatorio de CHF ${esc(p.fee)} (factura ${esc(p.feeDocumentNr)}, adjunta).</p>`),
  },
  invoice: {
    title: (s, c) => `Kids Academy ${s} — ${c}`,
    sessions: (n, r, m, d, w) => `${n} clases × CHF ${r} (${m} min, ${d} ${d === 1 ? 'día' : 'días'}/semana, desde ${w})`,
    sibling: (pct) => `Descuento hermanos ${pct} %`,
    adjustment: (r) => `Ajuste: ${r}`,
    lateFeeTitle: (s, c) => `Gasto de recordatorio Kids Academy ${s} — ${c}`,
    lateFee: (_pct, nr) => `Gasto de recordatorio — factura ${nr}`,
  },
};

const DE: KidsCopy = {
  programmes: {
    baby_padel: 'Baby Padel (4–6 Jahre)',
    mini_padel: 'Schulgruppe 6–8 Jahre',
    padel_school: 'Schulgruppe 8–10 Jahre',
    junior_pre_competition: 'Vorwettkampf 6–10 Jahre',
    junior_development: 'Padelschule 11+ Jahre',
    competition_team: 'Wettkampf 11+ Jahre',
    level_assessment: 'Niveau-Einstufung nötig',
  },
  experience: {
    none: 'Keine Erfahrung',
    under_1_year: 'Weniger als ein Jahr',
    '1_to_2_years': 'Ein bis zwei Jahre',
    over_2_years: 'Mehr als zwei Jahre',
    competitions: 'Spielt oder spielte Turniere',
  },
  relationship: { father: 'Vater', mother: 'Mutter', legal_guardian: 'Erziehungsberechtigte Person' },
  weekdays: { 1: 'Montag', 2: 'Dienstag', 3: 'Mittwoch', 4: 'Donnerstag', 5: 'Freitag' },
  yes: 'Ja',
  no: 'Nein',
  pdf: {
    title: 'Anmeldung Kids Academy',
    subtitle: 'AGC Padel Academy',
    guardian: 'Erziehungsberechtigte Person',
    name: 'Vor- und Nachname',
    relationship: 'Beziehung',
    address: 'Adresse',
    postalCodeCity: 'PLZ und Ort',
    phone: 'Telefon',
    email: 'E-Mail',
    billingAddress: 'Rechnungsadresse (falls abweichend)',
    emergency: 'Notfallkontakt',
    child: 'Kind',
    dateOfBirth: 'Geburtsdatum',
    age: 'Alter',
    school: 'Schule',
    experience: 'Padel-Erfahrung',
    otherSports: 'Andere Sportarten oder Bemerkungen',
    programme: 'Trainingsprogramm',
    preferredDays: 'Bevorzugte Tage (die Academy entscheidet)',
    noPreference: 'Keine Präferenz',
    product: 'Dauer und Häufigkeit',
    medical: 'Medizinische oder wichtige Angaben',
    photoVideo: 'Fotos und Videos erlaubt',
    conditions: 'Bedingungen',
    accepted: [
      'Die Angaben sind korrekt und ich bin berechtigt, das Kind / die Kinder anzumelden.',
      'Ich akzeptiere die Anmelde-, Zahlungs- und Teilnahmebedingungen.',
      'Ich habe die Foto-/Video-Wahl für jedes Kind angegeben.',
    ],
    signature: 'Unterschrift (getippter Name)',
    place: 'Ort',
    signedAt: 'Datum und Zeit',
    footer: 'CAG Padel Academy GmbH · dieses Dokument wurde aus dem Online-Anmeldeformular erstellt.',
  },
  conditions: [
    'Die Anmeldung gilt für das ganze Semester. Das Semester wird mit einer Rechnung vollständig bezahlt.',
    'Ein gekauftes Semester kann nicht storniert werden und wird nicht zurückerstattet.',
    'Schulferien und schulfreie Tage werden nie verrechnet.',
    'Für Kids gibt es keine 48-Stunden-Abmelderegel. Eine verpasste Lektion kann nur mit Arztzeugnis im gleichen Semester nachgeholt werden.',
    'Die Academy bestimmt Gruppe, Tage und Zeiten. Bevorzugte Tage sind ein Wunsch, keine Zusage.',
    'Die Daten werden nur für die Organisation des Trainings und der Rechnungen verwendet.',
  ],
  product: (m, d) => `${m} Min., ${d} ${d === 1 ? 'Tag' : 'Tage'} pro Woche`,
  email: {
    registrationSubject: (c) => `Anmeldung Kids Academy — ${c}`,
    registrationParentHtml: (n, c) =>
      wrap(`<p>Guten Tag ${esc(n)}</p><p>Vielen Dank für die Anmeldung von ${esc(c)}. Die Anmeldung finden Sie als PDF im Anhang.</p><p>Wählen Sie jetzt das Semester und die Startwoche. Tage, Zeiten und Rechnung erhalten Sie, sobald die Academy die Gruppe eingeteilt hat.</p>`),
    registrationAcademyHtml: (g, c, l) =>
      wrap(`<p>Neue Kids-Anmeldung von ${esc(g)} für ${esc(c)} (Sprache ${esc(l)}). Das PDF ist angehängt.</p>`),
    assignedSubject: (c, s) => `${c}: Tage und Rechnung für ${s}`,
    assignedHtml: (p) =>
      wrap(`<p>Guten Tag ${esc(p.name)}</p><p>${esc(p.child)} ist für ${esc(p.semester)} eingeteilt:</p>${list(p.schedule)}<p>Erste Woche: ${esc(p.startWeek)} · ${p.sessions} Lektionen · Total CHF ${esc(p.total)}.</p><p>Die Rechnung ${esc(p.documentNr)} ist angehängt. Schulferien und schulfreie Tage an diesen Tagen werden nicht verrechnet.</p>`),
    reminderSubject: (nr) => `Erinnerung: Rechnung ${nr}`,
    reminderHtml: (p) =>
      wrap(`<p>Guten Tag ${esc(p.name)}</p><p>Die Zahlung der Rechnung ${esc(p.documentNr)} (CHF ${esc(p.total)}) für ${esc(p.child)}, ${esc(p.semester)}, ist noch nicht eingegangen.</p><p>Ist sie einen Monat nach dem Rechnungsdatum noch offen, wird gemäss unseren AGB eine Mahngebühr von CHF 20.00 verrechnet. Falls Sie bereits bezahlt haben, betrachten Sie diese Nachricht als gegenstandslos.</p>`),
    lateFeeSubject: (nr) => `Mahngebühr zur Rechnung ${nr}`,
    lateFeeHtml: (p) =>
      wrap(`<p>Guten Tag ${esc(p.name)}</p><p>Die Rechnung ${esc(p.documentNr)} für ${esc(p.child)}, ${esc(p.semester)}, ist einen Monat nach dem Rechnungsdatum noch offen. Gemäss unseren AGB verrechnen wir eine Mahngebühr von CHF ${esc(p.fee)} (Rechnung ${esc(p.feeDocumentNr)}, im Anhang).</p>`),
  },
  invoice: {
    title: (s, c) => `Kids Academy ${s} — ${c}`,
    sessions: (n, r, m, d, w) => `${n} Lektionen × CHF ${r} (${m} Min., ${d} ${d === 1 ? 'Tag' : 'Tage'}/Woche, ab ${w})`,
    sibling: (pct) => `Geschwisterrabatt ${pct} %`,
    adjustment: (r) => `Anpassung: ${r}`,
    lateFeeTitle: (s, c) => `Mahngebühr Kids Academy ${s} — ${c}`,
    lateFee: (_pct, nr) => `Mahngebühr — Rechnung ${nr}`,
  },
};

const FR: KidsCopy = {
  programmes: {
    baby_padel: 'Baby Padel (4–6 ans)',
    mini_padel: 'Groupe école 6–8 ans',
    padel_school: 'Groupe école 8–10 ans',
    junior_pre_competition: 'Pré-compétition 6–10 ans',
    junior_development: 'École de padel 11 ans et +',
    competition_team: 'Compétition 11 ans et +',
    level_assessment: 'Évaluation du niveau nécessaire',
  },
  experience: {
    none: 'Aucune expérience',
    under_1_year: "Moins d'un an",
    '1_to_2_years': 'Un à deux ans',
    over_2_years: 'Plus de deux ans',
    competitions: 'Joue ou a joué des compétitions',
  },
  relationship: { father: 'Père', mother: 'Mère', legal_guardian: 'Représentant légal' },
  weekdays: { 1: 'Lundi', 2: 'Mardi', 3: 'Mercredi', 4: 'Jeudi', 5: 'Vendredi' },
  yes: 'Oui',
  no: 'Non',
  pdf: {
    title: 'Inscription Kids Academy',
    subtitle: 'AGC Padel Academy',
    guardian: 'Parent ou représentant légal',
    name: 'Nom complet',
    relationship: 'Lien',
    address: 'Adresse',
    postalCodeCity: 'NPA et localité',
    phone: 'Téléphone',
    email: 'E-mail',
    billingAddress: 'Adresse de facturation (si différente)',
    emergency: "Contact d'urgence",
    child: 'Enfant',
    dateOfBirth: 'Date de naissance',
    age: 'Âge',
    school: 'École',
    experience: 'Expérience du padel',
    otherSports: 'Autres sports ou remarques',
    programme: "Programme d'entraînement",
    preferredDays: "Jours préférés (l'académie décide)",
    noPreference: 'Pas de préférence',
    product: 'Durée et fréquence',
    medical: 'Informations médicales ou importantes',
    photoVideo: 'Photos et vidéos autorisées',
    conditions: 'Conditions',
    accepted: [
      "Les informations sont exactes et je suis autorisé(e) à inscrire l'enfant / les enfants.",
      "J'accepte les conditions d'inscription, de paiement et de présence.",
      "J'ai indiqué le choix photo/vidéo pour chaque enfant.",
    ],
    signature: 'Signature (nom saisi)',
    place: 'Lieu',
    signedAt: 'Date et heure',
    footer: "CAG Padel Academy GmbH · document créé à partir du formulaire d'inscription en ligne.",
  },
  conditions: [
    "L'inscription vaut pour tout le semestre. Le semestre est payé en entier avec une seule facture.",
    "Un semestre acheté ne peut pas être annulé et n'est pas remboursé.",
    'Les vacances scolaires et les jours sans école ne sont jamais facturés.',
    "Pour les Kids, il n'y a pas de règle d'annulation de 48 heures. Une séance manquée ne peut être rattrapée qu'avec un certificat médical, dans le même semestre.",
    "L'académie décide du groupe, des jours et des horaires. Les jours préférés sont un souhait, pas une promesse.",
    "Les données servent uniquement à organiser l'entraînement et les factures.",
  ],
  product: (m, d) => `${m} min, ${d} ${d === 1 ? 'jour' : 'jours'} par semaine`,
  email: {
    registrationSubject: (c) => `Inscription Kids Academy — ${c}`,
    registrationParentHtml: (n, c) =>
      wrap(`<p>Bonjour ${esc(n)},</p><p>Merci d'avoir inscrit ${esc(c)}. Vous trouverez l'inscription en PDF en pièce jointe.</p><p>Choisissez maintenant le semestre et la semaine de début. Nous vous enverrons les jours, les horaires et la facture dès que l'académie aura attribué le groupe.</p>`),
    registrationAcademyHtml: (g, c, l) =>
      wrap(`<p>Nouvelle inscription Kids de ${esc(g)} pour ${esc(c)} (langue ${esc(l)}). Le PDF est joint.</p>`),
    assignedSubject: (c, s) => `${c} : jours et facture pour ${s}`,
    assignedHtml: (p) =>
      wrap(`<p>Bonjour ${esc(p.name)},</p><p>${esc(p.child)} a un groupe pour ${esc(p.semester)} :</p>${list(p.schedule)}<p>Première semaine : ${esc(p.startWeek)} · ${p.sessions} séances · total CHF ${esc(p.total)}.</p><p>La facture ${esc(p.documentNr)} est jointe. Les vacances et les jours sans école tombant ces jours-là ne sont pas facturés.</p>`),
    reminderSubject: (nr) => `Rappel : facture ${nr}`,
    reminderHtml: (p) =>
      wrap(`<p>Bonjour ${esc(p.name)},</p><p>Nous n'avons pas encore reçu le paiement de la facture ${esc(p.documentNr)} (CHF ${esc(p.total)}) pour ${esc(p.child)}, ${esc(p.semester)}.</p><p>Si elle est encore impayée un mois après la date de facture, des frais de rappel de CHF 20.00 seront facturés, conformément à nos conditions. Si vous avez déjà payé, merci d'ignorer ce message.</p>`),
    lateFeeSubject: (nr) => `Frais de rappel pour la facture ${nr}`,
    lateFeeHtml: (p) =>
      wrap(`<p>Bonjour ${esc(p.name)},</p><p>La facture ${esc(p.documentNr)} pour ${esc(p.child)}, ${esc(p.semester)}, est toujours impayée un mois après sa date. Conformément à nos conditions, nous facturons des frais de rappel de CHF ${esc(p.fee)} (facture ${esc(p.feeDocumentNr)}, jointe).</p>`),
  },
  invoice: {
    title: (s, c) => `Kids Academy ${s} — ${c}`,
    sessions: (n, r, m, d, w) => `${n} séances × CHF ${r} (${m} min, ${d} ${d === 1 ? 'jour' : 'jours'}/semaine, dès le ${w})`,
    sibling: (pct) => `Rabais fratrie ${pct} %`,
    adjustment: (r) => `Ajustement : ${r}`,
    lateFeeTitle: (s, c) => `Frais de rappel Kids Academy ${s} — ${c}`,
    lateFee: (_pct, nr) => `Frais de rappel — facture ${nr}`,
  },
};

const IT: KidsCopy = {
  programmes: {
    baby_padel: 'Baby Padel (4–6 anni)',
    mini_padel: 'Gruppo scuola 6–8 anni',
    padel_school: 'Gruppo scuola 8–10 anni',
    junior_pre_competition: 'Pre-agonistica 6–10 anni',
    junior_development: 'Scuola di padel 11+ anni',
    competition_team: 'Agonistica 11+ anni',
    level_assessment: 'Serve una valutazione del livello',
  },
  experience: {
    none: 'Nessuna esperienza',
    under_1_year: 'Meno di un anno',
    '1_to_2_years': 'Da uno a due anni',
    over_2_years: 'Più di due anni',
    competitions: 'Gioca o ha giocato competizioni',
  },
  relationship: { father: 'Padre', mother: 'Madre', legal_guardian: 'Tutore legale' },
  weekdays: { 1: 'Lunedì', 2: 'Martedì', 3: 'Mercoledì', 4: 'Giovedì', 5: 'Venerdì' },
  yes: 'Sì',
  no: 'No',
  pdf: {
    title: 'Iscrizione Kids Academy',
    subtitle: 'AGC Padel Academy',
    guardian: 'Genitore o tutore legale',
    name: 'Nome e cognome',
    relationship: 'Rapporto',
    address: 'Indirizzo',
    postalCodeCity: 'NPA e località',
    phone: 'Telefono',
    email: 'E-mail',
    billingAddress: 'Indirizzo di fatturazione (se diverso)',
    emergency: 'Contatto di emergenza',
    child: 'Bambino/a',
    dateOfBirth: 'Data di nascita',
    age: 'Età',
    school: 'Scuola',
    experience: 'Esperienza di padel',
    otherSports: 'Altri sport o osservazioni',
    programme: 'Programma di allenamento',
    preferredDays: "Giorni preferiti (decide l'accademia)",
    noPreference: 'Nessuna preferenza',
    product: 'Durata e frequenza',
    medical: 'Informazioni mediche o importanti',
    photoVideo: 'Foto e video consentiti',
    conditions: 'Condizioni',
    accepted: [
      'Le informazioni sono corrette e sono autorizzato/a a iscrivere il bambino / i bambini.',
      'Accetto le condizioni di iscrizione, pagamento e frequenza.',
      'Ho indicato la scelta foto/video per ogni bambino.',
    ],
    signature: 'Firma (nome digitato)',
    place: 'Luogo',
    signedAt: 'Data e ora',
    footer: "CAG Padel Academy GmbH · documento creato dal modulo d'iscrizione online.",
  },
  conditions: [
    "L'iscrizione vale per tutto il semestre. Il semestre si paga per intero con una sola fattura.",
    'Un semestre acquistato non si può annullare e non viene rimborsato.',
    'Le vacanze scolastiche e i giorni senza scuola non vengono mai fatturati.',
    'Per i Kids non esiste la regola di disdetta di 48 ore. Una lezione persa si può recuperare solo con certificato medico, nello stesso semestre.',
    "L'accademia decide gruppo, giorni e orari. I giorni preferiti sono un desiderio, non una promessa.",
    'I dati servono solo per organizzare gli allenamenti e le fatture.',
  ],
  product: (m, d) => `${m} min, ${d} ${d === 1 ? 'giorno' : 'giorni'} a settimana`,
  email: {
    registrationSubject: (c) => `Iscrizione Kids Academy — ${c}`,
    registrationParentHtml: (n, c) =>
      wrap(`<p>Buongiorno ${esc(n)},</p><p>grazie per aver iscritto ${esc(c)}. In allegato trova l'iscrizione in PDF.</p><p>Ora scelga il semestre e la settimana di inizio. Le invieremo giorni, orari e fattura quando l'accademia avrà assegnato il gruppo.</p>`),
    registrationAcademyHtml: (g, c, l) =>
      wrap(`<p>Nuova iscrizione Kids di ${esc(g)} per ${esc(c)} (lingua ${esc(l)}). Il PDF è allegato.</p>`),
    assignedSubject: (c, s) => `${c}: giorni e fattura per ${s}`,
    assignedHtml: (p) =>
      wrap(`<p>Buongiorno ${esc(p.name)},</p><p>${esc(p.child)} ha un gruppo per ${esc(p.semester)}:</p>${list(p.schedule)}<p>Prima settimana: ${esc(p.startWeek)} · ${p.sessions} lezioni · totale CHF ${esc(p.total)}.</p><p>In allegato la fattura ${esc(p.documentNr)}. Le vacanze e i giorni senza scuola in questi giorni non vengono fatturati.</p>`),
    reminderSubject: (nr) => `Promemoria: fattura ${nr}`,
    reminderHtml: (p) =>
      wrap(`<p>Buongiorno ${esc(p.name)},</p><p>non abbiamo ancora ricevuto il pagamento della fattura ${esc(p.documentNr)} (CHF ${esc(p.total)}) per ${esc(p.child)}, ${esc(p.semester)}.</p><p>Se un mese dopo la data della fattura risulta ancora non pagata, verranno addebitate spese di sollecito di CHF 20.00, come previsto dalle nostre condizioni. Se ha già pagato, ignori questo messaggio.</p>`),
    lateFeeSubject: (nr) => `Spese di sollecito per la fattura ${nr}`,
    lateFeeHtml: (p) =>
      wrap(`<p>Buongiorno ${esc(p.name)},</p><p>la fattura ${esc(p.documentNr)} per ${esc(p.child)}, ${esc(p.semester)}, risulta ancora non pagata un mese dopo la sua data. Come previsto dalle nostre condizioni, addebitiamo spese di sollecito di CHF ${esc(p.fee)} (fattura ${esc(p.feeDocumentNr)}, allegata).</p>`),
  },
  invoice: {
    title: (s, c) => `Kids Academy ${s} — ${c}`,
    sessions: (n, r, m, d, w) => `${n} lezioni × CHF ${r} (${m} min, ${d} ${d === 1 ? 'giorno' : 'giorni'}/settimana, dal ${w})`,
    sibling: (pct) => `Sconto fratelli ${pct} %`,
    adjustment: (r) => `Rettifica: ${r}`,
    lateFeeTitle: (s, c) => `Spese di sollecito Kids Academy ${s} — ${c}`,
    lateFee: (_pct, nr) => `Spese di sollecito — fattura ${nr}`,
  },
};

export const KIDS_COPY: Record<KidsLanguage, KidsCopy> = { EN, ES, DE, FR, IT };

export function kidsCopy(language: unknown): KidsCopy {
  return KIDS_COPY[pickLanguage(language)];
}

/** "DD.MM.YYYY" from an ISO date (Swiss format, all languages). */
export function swissDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

/** "1'234.50" style is avoided on invoices; plain two decimals. */
export function chf(amount: number | string | null | undefined): string {
  return Number(amount ?? 0).toFixed(2);
}
