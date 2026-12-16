/**
 * Client emails of feature 018: reminder before a lesson or a camp, welcome
 * email, and the clothing round notice. Five website languages, German fallback.
 */

import type { RenderedEmail } from '../billing/mailer.ts';

export type Lang = 'EN' | 'ES' | 'DE' | 'FR' | 'IT';

const SITE = 'https://agcpadelacademy.com/new';

const LOCALES: Record<Lang, string> = { EN: 'en-GB', ES: 'es-ES', DE: 'de-CH', FR: 'fr-CH', IT: 'it-CH' };

export function lang(language: string | null | undefined): Lang {
  const code = String(language ?? '').toUpperCase();
  return (code in LOCALES ? code : 'DE') as Lang;
}

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const button = (href: string, label: string) =>
  `<p><a href="${esc(href)}" style="display:inline-block;background:#1f3d2b;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none">${esc(label)}</a></p>`;

const wrap = (body: string, footer?: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111">${body}` +
  (footer ? `<p style="color:#666;font-size:12px">${esc(footer)}</p>` : '') +
  `<p style="color:#666;font-size:12px">AGC Padel Academy · CAG Padel Academy GmbH</p></div>`;

/** "Monday, 21 December 2026" in the client's language, Swiss time. */
export function formatDay(iso: string, language: Lang): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: 'Europe/Zurich', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date(iso));
}

/** "09:00" in Swiss time. */
export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/** A YYYY-MM-DD date as "21 December 2026" (no time zone shift). */
export function formatDate(ymd: string, language: Lang): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat(LOCALES[language], { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(Date.UTC(y, m - 1, d)));
}

const hello: Record<Lang, (n: string) => string> = {
  EN: (n) => (n ? `Hello ${n},` : 'Hello,'),
  ES: (n) => (n ? `Hola ${n}:` : 'Hola:'),
  DE: (n) => (n ? `Hallo ${n}` : 'Hallo'),
  FR: (n) => (n ? `Bonjour ${n},` : 'Bonjour,'),
  IT: (n) => (n ? `Ciao ${n},` : 'Ciao,'),
};

// ---------------------------------------------------------------------------
// 1. Reminder before a lesson or a camp
// ---------------------------------------------------------------------------

export interface ReminderItem {
  kind: 'lesson' | 'camp';
  subject_id: string;
  first_name: string | null;
  language: string | null;
  title: string;
  child_name: string | null;
  starts_at: string;
  ends_at: string;
  start_date: string;
  end_date: string;
  schedule_text: string | null;
  practical_info: string | null;
}

const R: Record<Lang, {
  lessonSubject: (title: string, when: string) => string;
  campSubject: (title: string, child: string, day: string) => string;
  lessonIntro: string;
  campIntro: (child: string) => string;
  when: string;
  dates: string;
  schedule: string;
  practical: string;
  calendar: string;
  google: string;
  cantCome: string;
  contact: string;
  payments: string;
}> = {
  EN: {
    lessonSubject: (t, w) => `Reminder: ${t}, ${w}`,
    campSubject: (t, c, d) => `Reminder: ${t}${c ? ` (${c})` : ''}, ${d}`,
    lessonIntro: 'A quick reminder of your lesson at AGC Padel Academy:',
    campIntro: (c) => `A quick reminder: the camp${c ? ` for ${c}` : ''} starts soon.`,
    when: 'When', dates: 'Dates', schedule: 'Schedule', practical: 'Practical information',
    calendar: 'The event is attached, so you can add it to your calendar.',
    google: 'Add to Google Calendar',
    cantCome: 'If you cannot come, please let us know as soon as possible.',
    contact: 'Contact the academy',
    payments: 'Your bookings and invoices are in My Payments.',
  },
  ES: {
    lessonSubject: (t, w) => `Recordatorio: ${t}, ${w}`,
    campSubject: (t, c, d) => `Recordatorio: ${t}${c ? ` (${c})` : ''}, ${d}`,
    lessonIntro: 'Te recordamos tu clase en AGC Padel Academy:',
    campIntro: (c) => `Te recordamos que el campus${c ? ` de ${c}` : ''} empieza pronto.`,
    when: 'Cuándo', dates: 'Fechas', schedule: 'Horario', practical: 'Información práctica',
    calendar: 'Te adjuntamos el evento para que lo añadas a tu calendario.',
    google: 'Añadir a Google Calendar',
    cantCome: 'Si no puedes venir, avísanos lo antes posible.',
    contact: 'Contactar con la academia',
    payments: 'Tus reservas y facturas están en Mis pagos.',
  },
  DE: {
    lessonSubject: (t, w) => `Erinnerung: ${t}, ${w}`,
    campSubject: (t, c, d) => `Erinnerung: ${t}${c ? ` (${c})` : ''}, ${d}`,
    lessonIntro: 'Eine kurze Erinnerung an deine Lektion bei der AGC Padel Academy:',
    campIntro: (c) => `Eine kurze Erinnerung: Das Camp${c ? ` von ${c}` : ''} beginnt bald.`,
    when: 'Wann', dates: 'Daten', schedule: 'Zeiten', practical: 'Praktische Informationen',
    calendar: 'Der Termin ist angehängt, damit du ihn in deinen Kalender übernehmen kannst.',
    google: 'Zu Google Kalender hinzufügen',
    cantCome: 'Falls du nicht kommen kannst, gib uns bitte so früh wie möglich Bescheid.',
    contact: 'Academy kontaktieren',
    payments: 'Deine Buchungen und Rechnungen findest du unter «Meine Zahlungen».',
  },
  FR: {
    lessonSubject: (t, w) => `Rappel : ${t}, ${w}`,
    campSubject: (t, c, d) => `Rappel : ${t}${c ? ` (${c})` : ''}, ${d}`,
    lessonIntro: 'Petit rappel de ton cours à l’AGC Padel Academy :',
    campIntro: (c) => `Petit rappel : le camp${c ? ` de ${c}` : ''} commence bientôt.`,
    when: 'Quand', dates: 'Dates', schedule: 'Horaires', practical: 'Informations pratiques',
    calendar: 'L’événement est en pièce jointe pour l’ajouter à ton calendrier.',
    google: 'Ajouter à Google Agenda',
    cantCome: 'Si tu ne peux pas venir, préviens-nous le plus tôt possible.',
    contact: 'Contacter l’académie',
    payments: 'Tes réservations et factures sont dans « Mes paiements ».',
  },
  IT: {
    lessonSubject: (t, w) => `Promemoria: ${t}, ${w}`,
    campSubject: (t, c, d) => `Promemoria: ${t}${c ? ` (${c})` : ''}, ${d}`,
    lessonIntro: 'Un breve promemoria della tua lezione all’AGC Padel Academy:',
    campIntro: (c) => `Un breve promemoria: il camp${c ? ` di ${c}` : ''} inizia presto.`,
    when: 'Quando', dates: 'Date', schedule: 'Orari', practical: 'Informazioni pratiche',
    calendar: 'In allegato trovi l’evento da aggiungere al tuo calendario.',
    google: 'Aggiungi a Google Calendar',
    cantCome: 'Se non puoi venire, avvisaci il prima possibile.',
    contact: 'Contatta l’accademia',
    payments: 'Le tue prenotazioni e fatture sono in «I miei pagamenti».',
  },
};

export function reminderEmail(item: ReminderItem, googleUrl: string): RenderedEmail {
  const code = lang(item.language);
  const t = R[code];
  const name = (item.first_name ?? '').trim();
  const parts = [`<p>${esc(hello[code](name))}</p>`];
  let subject: string;
  if (item.kind === 'lesson') {
    const when = `${formatDay(item.starts_at, code)}, ${formatTime(item.starts_at)}–${formatTime(item.ends_at)}`;
    subject = t.lessonSubject(item.title, `${formatDay(item.starts_at, code)} ${formatTime(item.starts_at)}`);
    parts.push(`<p>${esc(t.lessonIntro)}</p>`);
    parts.push(`<p><strong>${esc(item.title)}</strong><br>${esc(t.when)}: ${esc(when)}</p>`);
  } else {
    const child = (item.child_name ?? '').trim();
    const dates = item.start_date === item.end_date
      ? formatDate(item.start_date, code)
      : `${formatDate(item.start_date, code)} – ${formatDate(item.end_date, code)}`;
    subject = t.campSubject(item.title, child, formatDate(item.start_date, code));
    parts.push(`<p>${esc(t.campIntro(child))}</p>`);
    const rows = [`<strong>${esc(item.title)}</strong>`, `${esc(t.dates)}: ${esc(dates)}`];
    if (item.schedule_text?.trim()) rows.push(`${esc(t.schedule)}: ${esc(item.schedule_text.trim())}`);
    parts.push(`<p>${rows.join('<br>')}</p>`);
    if (item.practical_info?.trim()) {
      parts.push(`<p><strong>${esc(t.practical)}</strong><br>${esc(item.practical_info.trim()).replace(/\r?\n/g, '<br>')}</p>`);
    }
  }
  parts.push(`<p>${esc(t.calendar)} <a href="${esc(googleUrl)}">${esc(t.google)}</a></p>`);
  parts.push(`<p>${esc(t.cantCome)} <a href="${SITE}/contact">${esc(t.contact)}</a></p>`);
  parts.push(`<p><a href="${SITE}/payments">${esc(t.payments)}</a></p>`);
  return { subject, html: wrap(parts.join('')) };
}

// ---------------------------------------------------------------------------
// 2. Welcome email
// ---------------------------------------------------------------------------

const W: Record<Lang, { subject: string; intro: string; steps: string[]; cta: string; contact: string }> = {
  EN: {
    subject: 'Welcome to AGC Padel Academy',
    intro: 'Thank you for creating your account. Here is how the website works:',
    steps: [
      'Book: private lessons, adult and kids groups, and camps are on the website.',
      'Complete your profile (address and phone): we need it for your invoices.',
      'Pay: you receive an invoice by email with a QR slip. Pay it by bank transfer; it is confirmed automatically.',
      'Your bookings and invoices are always in My Payments.',
    ],
    cta: 'Go to the website',
    contact: 'Questions? Write to us through the contact page or on WhatsApp.',
  },
  ES: {
    subject: 'Bienvenido/a a AGC Padel Academy',
    intro: 'Gracias por crear tu cuenta. Así funciona la web:',
    steps: [
      'Reservar: clases privadas, grupos de adultos y de niños, y campus, todo en la web.',
      'Completa tu perfil (dirección y teléfono): lo necesitamos para tus facturas.',
      'Pagar: recibes la factura por correo con un código QR. Págala por transferencia; se confirma sola.',
      'Tus reservas y facturas están siempre en Mis pagos.',
    ],
    cta: 'Ir a la web',
    contact: '¿Dudas? Escríbenos desde la página de contacto o por WhatsApp.',
  },
  DE: {
    subject: 'Willkommen bei der AGC Padel Academy',
    intro: 'Danke, dass du ein Konto erstellt hast. So funktioniert die Website:',
    steps: [
      'Buchen: Privatlektionen, Gruppen für Erwachsene und Kinder sowie Camps findest du auf der Website.',
      'Vervollständige dein Profil (Adresse und Telefon): Wir brauchen es für deine Rechnungen.',
      'Bezahlen: Du erhältst die Rechnung per E-Mail mit QR-Einzahlungsschein. Bezahle sie per Banküberweisung; sie wird automatisch bestätigt.',
      'Deine Buchungen und Rechnungen findest du immer unter «Meine Zahlungen».',
    ],
    cta: 'Zur Website',
    contact: 'Fragen? Schreib uns über die Kontaktseite oder per WhatsApp.',
  },
  FR: {
    subject: 'Bienvenue à l’AGC Padel Academy',
    intro: 'Merci d’avoir créé ton compte. Voici comment fonctionne le site :',
    steps: [
      'Réserver : cours privés, groupes adultes et enfants, et camps, tout est sur le site.',
      'Complète ton profil (adresse et téléphone) : nous en avons besoin pour tes factures.',
      'Payer : tu reçois la facture par e-mail avec un bulletin QR. Paie-la par virement ; elle est confirmée automatiquement.',
      'Tes réservations et factures sont toujours dans « Mes paiements ».',
    ],
    cta: 'Aller sur le site',
    contact: 'Des questions ? Écris-nous via la page de contact ou sur WhatsApp.',
  },
  IT: {
    subject: 'Benvenuto/a all’AGC Padel Academy',
    intro: 'Grazie per aver creato il tuo account. Ecco come funziona il sito:',
    steps: [
      'Prenotare: lezioni private, gruppi per adulti e bambini e camp sono sul sito.',
      'Completa il tuo profilo (indirizzo e telefono): ci serve per le fatture.',
      'Pagare: ricevi la fattura via email con la polizza QR. Pagala con bonifico; viene confermata automaticamente.',
      'Le tue prenotazioni e fatture sono sempre in «I miei pagamenti».',
    ],
    cta: 'Vai al sito',
    contact: 'Domande? Scrivici dalla pagina contatti o su WhatsApp.',
  },
};

export function welcomeEmail(firstName: string | null, language: string | null): RenderedEmail {
  const code = lang(language);
  const t = W[code];
  const body = [
    `<p>${esc(hello[code]((firstName ?? '').trim()))}</p>`,
    `<p>${esc(t.intro)}</p>`,
    `<ol>${t.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`,
    button(SITE, t.cta),
    `<p>${esc(t.contact)} <a href="${SITE}/contact">${SITE.replace('https://', '')}/contact</a></p>`,
  ].join('');
  return { subject: t.subject, html: wrap(body) };
}

// ---------------------------------------------------------------------------
// 3. Clothing round notice
// ---------------------------------------------------------------------------

const C: Record<Lang, { subject: (r: string) => string; intro: (r: string) => string; how: string; pay: string; cta: string; why: string }> = {
  EN: {
    subject: (r) => `AGC clothing: new ordering round open (${r})`,
    intro: (r) => `You can now order the AGC clothing collection on the website (round “${r}”).`,
    how: 'Choose a pack or single pieces, for adults and children, with your sizes. You can change or cancel your order while the round is open.',
    pay: 'Nothing to pay now: the invoice arrives by email when the clothing arrives.',
    cta: 'Order AGC clothing',
    why: 'You receive this email because you are a client of AGC Padel Academy.',
  },
  ES: {
    subject: (r) => `Ropa AGC: nueva tanda de pedidos abierta (${r})`,
    intro: (r) => `Ya puedes pedir la colección de ropa AGC en la web (tanda «${r}»).`,
    how: 'Elige un pack o piezas sueltas, para adultos y niños, con tus tallas. Puedes cambiar o cancelar el pedido mientras la tanda esté abierta.',
    pay: 'No pagas nada ahora: la factura te llega por correo cuando llegue la ropa.',
    cta: 'Pedir ropa AGC',
    why: 'Recibes este correo porque eres cliente de AGC Padel Academy.',
  },
  DE: {
    subject: (r) => `AGC-Bekleidung: neue Bestellrunde offen (${r})`,
    intro: (r) => `Du kannst jetzt die AGC-Kollektion auf der Website bestellen (Runde «${r}»).`,
    how: 'Wähle ein Pack oder einzelne Teile, für Erwachsene und Kinder, in deinen Grössen. Solange die Runde offen ist, kannst du die Bestellung ändern oder stornieren.',
    pay: 'Jetzt bezahlst du nichts: Die Rechnung kommt per E-Mail, sobald die Kleidung eingetroffen ist.',
    cta: 'AGC-Bekleidung bestellen',
    why: 'Du erhältst diese E-Mail, weil du Kundin oder Kunde der AGC Padel Academy bist.',
  },
  FR: {
    subject: (r) => `Vêtements AGC : nouvelle série de commandes ouverte (${r})`,
    intro: (r) => `Tu peux maintenant commander la collection de vêtements AGC sur le site (série « ${r} »).`,
    how: 'Choisis un pack ou des pièces à l’unité, pour adultes et enfants, dans tes tailles. Tu peux modifier ou annuler ta commande tant que la série est ouverte.',
    pay: 'Rien à payer maintenant : la facture arrive par e-mail à l’arrivée des vêtements.',
    cta: 'Commander les vêtements AGC',
    why: 'Tu reçois cet e-mail parce que tu es client de l’AGC Padel Academy.',
  },
  IT: {
    subject: (r) => `Abbigliamento AGC: nuovo turno di ordini aperto (${r})`,
    intro: (r) => `Ora puoi ordinare la collezione di abbigliamento AGC sul sito (turno «${r}»).`,
    how: 'Scegli un pack o capi singoli, per adulti e bambini, nelle tue taglie. Puoi modificare o annullare l’ordine finché il turno è aperto.',
    pay: 'Ora non paghi nulla: la fattura arriva via email quando arriva l’abbigliamento.',
    cta: 'Ordina abbigliamento AGC',
    why: 'Ricevi questa email perché sei cliente dell’AGC Padel Academy.',
  },
};

export function clothingNoticeEmail(firstName: string | null, language: string | null, roundName: string): RenderedEmail {
  const code = lang(language);
  const t = C[code];
  const body = [
    `<p>${esc(hello[code]((firstName ?? '').trim()))}</p>`,
    `<p>${esc(t.intro(roundName))}</p>`,
    `<p>${esc(t.how)}</p>`,
    `<p>${esc(t.pay)}</p>`,
    button(`${SITE}/clothing`, t.cta),
  ].join('');
  return { subject: t.subject(roundName), html: wrap(body, t.why) };
}
