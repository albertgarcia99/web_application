/**
 * Emails and invoice texts of the trips to La Ràpita (feature 019).
 * Clients: the language of their registration, German fallback.
 * Academy: Spanish. Everything typed by people is escaped.
 */

import type { RenderedEmail } from '../billing/mailer.ts';
import { esc, formatDate, lang, type Lang } from '../notifications/client-copy.ts';

const SITE = 'https://agcpadelacademy.com/new';

export interface TripInfo {
  key: string;
  name: string;
  arrival_date: string;
  departure_date: string;
  training_dates: string[];
  training_start: string;
  training_end: string;
  match_start: string;
  match_end: string;
  small_club: string | null;
  large_club: string | null;
  covered_club: string | null;
  small_club_max: number;
  final_club: 'small' | 'large' | null;
  practical_info: string | null;
  emergency_contact: string | null;
  decision_date: string;
  max_places: number;
  min_places: number;
  missing: number;
  taken: number;
  proposed_club: 'small' | 'large';
}

export interface TripMessage {
  id: string;
  kind: string;
  audience: 'client' | 'academy' | 'requester';
  payload: Record<string, unknown> | null;
  language: string;
  to: string | null;
  first_name: string | null;
  client_name: string | null;
  trip: TripInfo | null;
  participants: string[] | null;
  total_amount: number | string | null;
  due_date: string | null;
  invoice: { external_id: string; document_nr: string | null; status: string } | null;
  fee: { external_id: string; document_nr: string | null; total: number | string } | null;
  numbers: { name: string; phone: string }[] | null;
  request: Record<string, unknown> | null;
}

const chf = (v: unknown) => `CHF ${Number(v ?? 0).toFixed(2)}`;
const p = (text: string) => `<p>${text}</p>`;
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
/** Typed text with its line breaks. */
const typed = (text: unknown) => esc(text).replace(/\r?\n/g, '<br>');
const button = (href: string, label: string) =>
  `<p><a href="${esc(href)}" style="display:inline-block;background:#1f3d2b;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none">${esc(label)}</a></p>`;
const wrap = (body: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111">${body}<p style="color:#666;font-size:12px">AGC Padel Academy · CAG Padel Academy GmbH</p></div>`;

interface Copy {
  hello: (n: string) => string;
  dates: string;
  training: string;
  matches: string;
  club: string;
  covered: string;
  clubRule: (small: string, large: string, max: number) => string;
  emergency: string;
  people: string;
  total: string;
  myTrips: string;
  seeTrip: string;
  registeredSubject: (t: string) => string;
  registered: (min: number, decision: string) => string[];
  confirmedSubject: (t: string) => string;
  confirmed: string[];
  invoice: (nr: string, total: string, due: string) => string;
  noCancel: string;
  clubSubject: (t: string) => string;
  clubIntro: string;
  changedSubject: (t: string) => string;
  changed: string;
  changedRight: (until: string) => string;
  cancelledSubject: (t: string) => string;
  cancelledMinimum: string;
  cancelledAcademy: string;
  cancelledFree: string;
  cancelledRefund: string;
  withdrawnSubject: (t: string) => string;
  withdrawnFree: string;
  withdrawnRefund: string;
  medical: (name: string) => string;
  replacedSubject: (nr: string) => string;
  replaced: string;
  feeSubject: (nr: string) => string;
  fee: (invoiceNr: string, due: string, feeNr: string, fee: string) => string;
  requestSubject: string;
  requestYes: string;
  requestNo: string;
  invoiceTitle: (t: string) => string;
  invoiceLine: (person: string, dates: string) => string;
  feeTitle: (nr: string) => string;
}

const COPY: Record<Lang, Copy> = {
  EN: {
    hello: (n) => (n ? `Hello ${n},` : 'Hello,'),
    dates: 'Trip', training: 'Training', matches: 'Matches', club: 'Club', covered: 'Covered club for bad weather',
    clubRule: (s, l, m) => `up to ${m} participants: ${s}; from ${m + 1}: ${l}`,
    emergency: 'Emergency contact', people: 'Participants', total: 'Total', myTrips: 'See my trips', seeTrip: 'See the trip',
    registeredSubject: (t) => `Registration received: ${t}`,
    registered: (min, d) => [
      `We have received your registration. <strong>There is nothing to pay yet.</strong>`,
      `The trip takes place with at least ${min} participants. You will know by ${d} at the latest.`,
      `<strong>Please do not buy your flight or hotel until we confirm the trip.</strong> Until then you can withdraw free of charge on the website.`,
    ],
    confirmedSubject: (t) => `Confirmed: ${t}`,
    confirmed: ['<strong>The trip takes place!</strong> You can now book your flight, hotel, car and travel insurance. You arrange and pay them directly with each company; the price of the trip covers the training only.'],
    invoice: (nr, total, due) => `Attached is invoice ${nr} for ${total}. Please pay it with the QR slip by <strong>${due}</strong>.`,
    noCancel: 'From now on the registration can no longer be cancelled or refunded, except with a medical certificate. If you cannot come, contact us: another person may take your place.',
    clubSubject: (t) => `Your club: ${t}`, clubIntro: 'This is the club where we will train:',
    changedSubject: (t) => `Change to the trip: ${t}`, changed: 'Something has changed in the trip. These are the current details:',
    changedRight: (u) => `If the change does not suit you, you can withdraw on the website until ${u}. You will get back everything you have paid us.`,
    cancelledSubject: (t) => `Trip cancelled: ${t}`,
    cancelledMinimum: 'Unfortunately the trip did not reach the minimum number of participants and will not take place.',
    cancelledAcademy: 'Unfortunately we have to cancel this trip.',
    cancelledFree: 'You do not have to pay anything.',
    cancelledRefund: 'If you have an unpaid invoice, please do not pay it. If you have already paid, we will refund the full amount to you.',
    withdrawnSubject: (t) => `Registration cancelled: ${t}`,
    withdrawnFree: 'Your registration has been withdrawn. You do not have to pay anything.',
    withdrawnRefund: 'Your registration has been withdrawn because of the change to the trip. If you have an unpaid invoice, please do not pay it. If you have already paid, we will refund the full amount to you.',
    medical: (n) => `We have cancelled the place of ${n} for medical reasons. If it was already paid, we will refund this price. If not, please do not pay the old invoice; if other people are still registered, you will receive a new one.`,
    replacedSubject: (nr) => `Your new invoice ${nr}`, replaced: 'This invoice replaces the previous one, which is no longer valid.',
    feeSubject: (nr) => `Reminder: invoice ${nr}`,
    fee: (i, due, f, a) => `We have not received the payment of invoice ${i}, which was due on ${due}. As stated in our terms, we charge a reminder fee of ${a} (invoice ${f}, attached). Please pay both invoices. If you have just paid, contact us.`,
    requestSubject: 'Your request for a trip to La Ràpita',
    requestYes: 'Good news: we can offer your group these dates. With this link each person can see the trip and register:',
    requestNo: 'Thank you for your request. Unfortunately we cannot offer a trip on these dates. You will find our next trips on the website.',
    invoiceTitle: (t) => `Padel training: ${t}`, invoiceLine: (n, d) => `Padel training, ${d}: ${n}`, feeTitle: (nr) => `Reminder fee for invoice ${nr}`,
  },
  ES: {
    hello: (n) => (n ? `Hola, ${n}:` : 'Hola:'),
    dates: 'Viaje', training: 'Entrenos', matches: 'Partidos', club: 'Club', covered: 'Club cubierto para el mal tiempo',
    clubRule: (s, l, m) => `hasta ${m} participantes: ${s}; a partir de ${m + 1}: ${l}`,
    emergency: 'Contacto de emergencia', people: 'Participantes', total: 'Total', myTrips: 'Ver mis viajes', seeTrip: 'Ver el viaje',
    registeredSubject: (t) => `Inscripción recibida: ${t}`,
    registered: (min, d) => [
      `Hemos recibido tu inscripción. <strong>Todavía no hay que pagar nada.</strong>`,
      `El viaje se hace con un mínimo de ${min} participantes. Lo sabrás como muy tarde el ${d}.`,
      `<strong>No compres el vuelo ni el hotel hasta que confirmemos el viaje.</strong> Hasta entonces puedes darte de baja gratis en la web.`,
    ],
    confirmedSubject: (t) => `Confirmado: ${t}`,
    confirmed: ['<strong>¡El viaje se hace!</strong> Ya puedes reservar el vuelo, el hotel, el coche y el seguro de viaje. Los contratas y pagas directamente a cada empresa; el precio del viaje incluye solo los entrenos.'],
    invoice: (nr, total, due) => `Te adjuntamos la factura ${nr} de ${total}. Págala con el código QR antes del <strong>${due}</strong> (incluido).`,
    noCancel: 'Desde ahora la inscripción ya no se puede cancelar ni se devuelve el dinero, salvo con un certificado médico. Si no puedes venir, avísanos: otra persona puede ocupar tu plaza.',
    clubSubject: (t) => `Tu club: ${t}`, clubIntro: 'Este es el club donde entrenaremos:',
    changedSubject: (t) => `Cambio en el viaje: ${t}`, changed: 'Ha cambiado algo en el viaje. Estos son los datos actuales:',
    changedRight: (u) => `Si el cambio no te va bien, puedes darte de baja en la web hasta el ${u}. Te devolveremos todo lo que nos hayas pagado.`,
    cancelledSubject: (t) => `Viaje cancelado: ${t}`,
    cancelledMinimum: 'Lamentablemente el viaje no ha llegado al mínimo de participantes y no se hará.',
    cancelledAcademy: 'Lamentablemente tenemos que cancelar este viaje.',
    cancelledFree: 'No tienes que pagar nada.',
    cancelledRefund: 'Si tienes una factura sin pagar, no la pagues. Si ya has pagado, te devolveremos el importe completo.',
    withdrawnSubject: (t) => `Inscripción anulada: ${t}`,
    withdrawnFree: 'Tu inscripción se ha dado de baja. No tienes que pagar nada.',
    withdrawnRefund: 'Tu inscripción se ha dado de baja por el cambio en el viaje. Si tienes una factura sin pagar, no la pagues. Si ya has pagado, te devolveremos el importe completo.',
    medical: (n) => `Hemos anulado la plaza de ${n} por motivos médicos. Si ya estaba pagada, te devolveremos ese precio. Si no, no pagues la factura anterior; si quedan otras personas inscritas, recibirás una nueva.`,
    replacedSubject: (nr) => `Tu nueva factura ${nr}`, replaced: 'Esta factura sustituye a la anterior, que ya no es válida.',
    feeSubject: (nr) => `Recordatorio: factura ${nr}`,
    fee: (i, due, f, a) => `No hemos recibido el pago de la factura ${i}, que vencía el ${due}. Como indican nuestras condiciones, cobramos una tasa de recordatorio de ${a} (factura ${f}, adjunta). Paga las dos facturas, por favor. Si acabas de pagar, avísanos.`,
    requestSubject: 'Tu solicitud de viaje a La Ràpita',
    requestYes: 'Buenas noticias: podemos ofrecer estas fechas a tu grupo. Con este enlace cada persona puede ver el viaje e inscribirse:',
    requestNo: 'Gracias por tu solicitud. Lamentablemente no podemos ofrecer un viaje en esas fechas. En la web encontrarás los próximos viajes.',
    invoiceTitle: (t) => `Entrenos de pádel: ${t}`, invoiceLine: (n, d) => `Entrenos de pádel, ${d}: ${n}`, feeTitle: (nr) => `Tasa de recordatorio de la factura ${nr}`,
  },
  DE: {
    hello: (n) => (n ? `Hallo ${n}` : 'Hallo'),
    dates: 'Reise', training: 'Training', matches: 'Matches', club: 'Club', covered: 'Gedeckter Club bei schlechtem Wetter',
    clubRule: (s, l, m) => `bis ${m} Teilnehmende: ${s}; ab ${m + 1}: ${l}`,
    emergency: 'Notfallkontakt', people: 'Teilnehmende', total: 'Total', myTrips: 'Meine Reisen ansehen', seeTrip: 'Reise ansehen',
    registeredSubject: (t) => `Anmeldung erhalten: ${t}`,
    registered: (min, d) => [
      `Wir haben deine Anmeldung erhalten. <strong>Du musst noch nichts bezahlen.</strong>`,
      `Die Reise findet ab ${min} Teilnehmenden statt. Du erfährst es spätestens am ${d}.`,
      `<strong>Bitte kaufe Flug und Hotel erst, wenn wir die Reise bestätigt haben.</strong> Bis dahin kannst du dich auf der Website kostenlos abmelden.`,
    ],
    confirmedSubject: (t) => `Bestätigt: ${t}`,
    confirmed: ['<strong>Die Reise findet statt!</strong> Du kannst jetzt Flug, Hotel, Auto und Reiseversicherung buchen. Du buchst und bezahlst sie direkt bei den Anbietern; der Preis der Reise umfasst nur das Training.'],
    invoice: (nr, total, due) => `Im Anhang findest du die Rechnung ${nr} über ${total}. Bitte bezahle sie mit dem QR-Einzahlungsschein bis am <strong>${due}</strong>.`,
    noCancel: 'Ab jetzt ist keine Abmeldung und keine Rückerstattung mehr möglich, ausser mit Arztzeugnis. Falls du nicht kommen kannst, melde dich bei uns: Eine andere Person kann deinen Platz übernehmen.',
    clubSubject: (t) => `Dein Club: ${t}`, clubIntro: 'In diesem Club trainieren wir:',
    changedSubject: (t) => `Änderung der Reise: ${t}`, changed: 'Bei der Reise hat sich etwas geändert. Das sind die aktuellen Angaben:',
    changedRight: (u) => `Falls dir die Änderung nicht passt, kannst du dich bis am ${u} auf der Website abmelden. Du erhältst alles zurück, was du uns bezahlt hast.`,
    cancelledSubject: (t) => `Reise abgesagt: ${t}`,
    cancelledMinimum: 'Leider hat die Reise die Mindestzahl an Teilnehmenden nicht erreicht und findet nicht statt.',
    cancelledAcademy: 'Leider müssen wir diese Reise absagen.',
    cancelledFree: 'Du musst nichts bezahlen.',
    cancelledRefund: 'Falls du eine offene Rechnung hast, bezahle sie bitte nicht. Falls du schon bezahlt hast, erstatten wir dir den ganzen Betrag zurück.',
    withdrawnSubject: (t) => `Anmeldung storniert: ${t}`,
    withdrawnFree: 'Deine Anmeldung ist storniert. Du musst nichts bezahlen.',
    withdrawnRefund: 'Deine Anmeldung ist wegen der Änderung der Reise storniert. Falls du eine offene Rechnung hast, bezahle sie bitte nicht. Falls du schon bezahlt hast, erstatten wir dir den ganzen Betrag zurück.',
    medical: (n) => `Wir haben den Platz von ${n} aus medizinischen Gründen storniert. Falls er schon bezahlt war, erstatten wir dir diesen Preis zurück. Falls nicht, bezahle bitte die alte Rechnung nicht; sind noch andere Personen angemeldet, erhältst du eine neue.`,
    replacedSubject: (nr) => `Deine neue Rechnung ${nr}`, replaced: 'Diese Rechnung ersetzt die vorherige, die nicht mehr gültig ist.',
    feeSubject: (nr) => `Mahnung: Rechnung ${nr}`,
    fee: (i, due, f, a) => `Wir haben die Zahlung der Rechnung ${i} nicht erhalten. Sie war am ${due} fällig. Gemäss unseren AGB verrechnen wir eine Mahngebühr von ${a} (Rechnung ${f}, im Anhang). Bitte bezahle beide Rechnungen. Falls du soeben bezahlt hast, melde dich bei uns.`,
    requestSubject: 'Deine Anfrage für eine Reise nach La Ràpita',
    requestYes: 'Gute Nachricht: Wir können deiner Gruppe diese Daten anbieten. Über diesen Link kann jede Person die Reise ansehen und sich anmelden:',
    requestNo: 'Danke für deine Anfrage. Leider können wir an diesen Daten keine Reise anbieten. Unsere nächsten Reisen findest du auf der Website.',
    invoiceTitle: (t) => `Padel-Training: ${t}`, invoiceLine: (n, d) => `Padel-Training, ${d}: ${n}`, feeTitle: (nr) => `Mahngebühr zur Rechnung ${nr}`,
  },
  FR: {
    hello: (n) => (n ? `Bonjour ${n},` : 'Bonjour,'),
    dates: 'Voyage', training: 'Entraînements', matches: 'Matchs', club: 'Club', covered: 'Club couvert en cas de mauvais temps',
    clubRule: (s, l, m) => `jusqu'à ${m} participants : ${s} ; à partir de ${m + 1} : ${l}`,
    emergency: "Contact d'urgence", people: 'Participants', total: 'Total', myTrips: 'Voir mes voyages', seeTrip: 'Voir le voyage',
    registeredSubject: (t) => `Inscription reçue : ${t}`,
    registered: (min, d) => [
      `Nous avons reçu ton inscription. <strong>Il n'y a encore rien à payer.</strong>`,
      `Le voyage a lieu à partir de ${min} participants. Tu le sauras au plus tard le ${d}.`,
      `<strong>N'achète pas ton vol ni ton hôtel avant que nous ayons confirmé le voyage.</strong> Jusque-là, tu peux te désinscrire gratuitement sur le site.`,
    ],
    confirmedSubject: (t) => `Confirmé : ${t}`,
    confirmed: ["<strong>Le voyage a lieu !</strong> Tu peux maintenant réserver ton vol, ton hôtel, ta voiture et ton assurance voyage. Tu les réserves et les paies directement auprès de chaque entreprise ; le prix du voyage comprend uniquement les entraînements."],
    invoice: (nr, total, due) => `Tu trouveras ci-joint la facture ${nr} de ${total}. Merci de la payer avec le bulletin QR jusqu'au <strong>${due}</strong>.`,
    noCancel: "Dès maintenant, l'inscription ne peut plus être annulée ni remboursée, sauf avec un certificat médical. Si tu ne peux pas venir, contacte-nous : une autre personne peut prendre ta place.",
    clubSubject: (t) => `Ton club : ${t}`, clubIntro: 'Voici le club où nous nous entraînerons :',
    changedSubject: (t) => `Changement du voyage : ${t}`, changed: 'Quelque chose a changé dans le voyage. Voici les informations actuelles :',
    changedRight: (u) => `Si le changement ne te convient pas, tu peux te désinscrire sur le site jusqu'au ${u}. Nous te rembourserons tout ce que tu nous as payé.`,
    cancelledSubject: (t) => `Voyage annulé : ${t}`,
    cancelledMinimum: "Malheureusement, le voyage n'a pas atteint le nombre minimum de participants et n'aura pas lieu.",
    cancelledAcademy: 'Malheureusement, nous devons annuler ce voyage.',
    cancelledFree: "Tu n'as rien à payer.",
    cancelledRefund: "Si tu as une facture impayée, ne la paie pas. Si tu as déjà payé, nous te rembourserons la totalité.",
    withdrawnSubject: (t) => `Inscription annulée : ${t}`,
    withdrawnFree: "Ton inscription est annulée. Tu n'as rien à payer.",
    withdrawnRefund: "Ton inscription est annulée en raison du changement du voyage. Si tu as une facture impayée, ne la paie pas. Si tu as déjà payé, nous te rembourserons la totalité.",
    medical: (n) => `Nous avons annulé la place de ${n} pour raisons médicales. Si elle était déjà payée, nous te rembourserons ce prix. Sinon, ne paie pas l'ancienne facture ; si d'autres personnes restent inscrites, tu en recevras une nouvelle.`,
    replacedSubject: (nr) => `Ta nouvelle facture ${nr}`, replaced: "Cette facture remplace la précédente, qui n'est plus valable.",
    feeSubject: (nr) => `Rappel : facture ${nr}`,
    fee: (i, due, f, a) => `Nous n'avons pas reçu le paiement de la facture ${i}, échue le ${due}. Conformément à nos conditions, nous facturons des frais de rappel de ${a} (facture ${f}, ci-jointe). Merci de payer les deux factures. Si tu viens de payer, contacte-nous.`,
    requestSubject: 'Ta demande de voyage à La Ràpita',
    requestYes: 'Bonne nouvelle : nous pouvons proposer ces dates à ton groupe. Avec ce lien, chaque personne peut voir le voyage et s\'inscrire :',
    requestNo: "Merci pour ta demande. Malheureusement, nous ne pouvons pas proposer de voyage à ces dates. Tu trouveras nos prochains voyages sur le site.",
    invoiceTitle: (t) => `Entraînement de padel : ${t}`, invoiceLine: (n, d) => `Entraînement de padel, ${d} : ${n}`, feeTitle: (nr) => `Frais de rappel pour la facture ${nr}`,
  },
  IT: {
    hello: (n) => (n ? `Ciao ${n},` : 'Ciao,'),
    dates: 'Viaggio', training: 'Allenamenti', matches: 'Partite', club: 'Club', covered: 'Club coperto in caso di maltempo',
    clubRule: (s, l, m) => `fino a ${m} partecipanti: ${s}; da ${m + 1}: ${l}`,
    emergency: 'Contatto di emergenza', people: 'Partecipanti', total: 'Totale', myTrips: 'Vedi i miei viaggi', seeTrip: 'Vedi il viaggio',
    registeredSubject: (t) => `Iscrizione ricevuta: ${t}`,
    registered: (min, d) => [
      `Abbiamo ricevuto la tua iscrizione. <strong>Per ora non devi pagare nulla.</strong>`,
      `Il viaggio si fa con almeno ${min} partecipanti. Lo saprai al più tardi il ${d}.`,
      `<strong>Non comprare il volo né l'hotel finché non confermiamo il viaggio.</strong> Fino ad allora puoi ritirarti gratuitamente sul sito.`,
    ],
    confirmedSubject: (t) => `Confermato: ${t}`,
    confirmed: ["<strong>Il viaggio si fa!</strong> Ora puoi prenotare volo, hotel, auto e assicurazione di viaggio. Li prenoti e li paghi direttamente a ogni azienda; il prezzo del viaggio comprende solo gli allenamenti."],
    invoice: (nr, total, due) => `In allegato trovi la fattura ${nr} di ${total}. Pagala con la polizza QR entro il <strong>${due}</strong>.`,
    noCancel: "Da ora l'iscrizione non può più essere annullata né rimborsata, salvo con un certificato medico. Se non puoi venire, contattaci: un'altra persona può prendere il tuo posto.",
    clubSubject: (t) => `Il tuo club: ${t}`, clubIntro: 'Questo è il club dove ci alleneremo:',
    changedSubject: (t) => `Modifica del viaggio: ${t}`, changed: 'Qualcosa è cambiato nel viaggio. Questi sono i dati attuali:',
    changedRight: (u) => `Se la modifica non ti va bene, puoi ritirarti sul sito fino al ${u}. Ti rimborseremo tutto quello che ci hai pagato.`,
    cancelledSubject: (t) => `Viaggio annullato: ${t}`,
    cancelledMinimum: 'Purtroppo il viaggio non ha raggiunto il numero minimo di partecipanti e non si farà.',
    cancelledAcademy: 'Purtroppo dobbiamo annullare questo viaggio.',
    cancelledFree: 'Non devi pagare nulla.',
    cancelledRefund: "Se hai una fattura non pagata, non pagarla. Se hai già pagato, ti rimborseremo l'intero importo.",
    withdrawnSubject: (t) => `Iscrizione annullata: ${t}`,
    withdrawnFree: 'La tua iscrizione è stata ritirata. Non devi pagare nulla.',
    withdrawnRefund: "La tua iscrizione è stata ritirata a causa della modifica del viaggio. Se hai una fattura non pagata, non pagarla. Se hai già pagato, ti rimborseremo l'intero importo.",
    medical: (n) => `Abbiamo annullato il posto di ${n} per motivi medici. Se era già pagato, ti rimborseremo questo prezzo. Altrimenti non pagare la vecchia fattura; se restano iscritte altre persone, ne riceverai una nuova.`,
    replacedSubject: (nr) => `La tua nuova fattura ${nr}`, replaced: 'Questa fattura sostituisce la precedente, che non è più valida.',
    feeSubject: (nr) => `Sollecito: fattura ${nr}`,
    fee: (i, due, f, a) => `Non abbiamo ricevuto il pagamento della fattura ${i}, scaduta il ${due}. Come indicato nelle nostre condizioni, addebitiamo una tassa di sollecito di ${a} (fattura ${f}, in allegato). Ti preghiamo di pagare entrambe le fatture. Se hai appena pagato, contattaci.`,
    requestSubject: 'La tua richiesta di viaggio a La Ràpita',
    requestYes: 'Buone notizie: possiamo offrire queste date al tuo gruppo. Con questo link ogni persona può vedere il viaggio e iscriversi:',
    requestNo: 'Grazie per la tua richiesta. Purtroppo non possiamo offrire un viaggio in queste date. Sul sito trovi i nostri prossimi viaggi.',
    invoiceTitle: (t) => `Allenamento di padel: ${t}`, invoiceLine: (n, d) => `Allenamento di padel, ${d}: ${n}`, feeTitle: (nr) => `Tassa di sollecito per la fattura ${nr}`,
  },
};

export function tripCopy(language: string | null | undefined): Copy {
  return COPY[lang(language)];
}

export function tripDates(t: { arrival_date: string; departure_date: string }, language: Lang): string {
  return `${formatDate(t.arrival_date, language)} – ${formatDate(t.departure_date, language)}`;
}

function clubText(c: Copy, t: TripInfo): string {
  const small = t.small_club ?? '';
  const large = t.large_club ?? '';
  if (t.final_club) return t.final_club === 'small' ? small : large;
  return small === large ? small : c.clubRule(small, large, t.small_club_max);
}

function details(c: Copy, t: TripInfo, l: Lang): string {
  const items = [
    `${c.dates}: ${esc(tripDates(t, l))}`,
    `${c.training}: ${t.training_dates.map((d) => esc(formatDate(d, l))).join(', ')}, ${esc(t.training_start)}–${esc(t.training_end)}`,
    `${c.matches}: ${esc(t.match_start)}–${esc(t.match_end)}`,
    `${c.club}: ${esc(clubText(c, t))}`,
  ];
  if (t.covered_club) items.push(`${c.covered}: ${esc(t.covered_club)}`);
  if (t.emergency_contact) items.push(`${c.emergency}: ${esc(t.emergency_contact)}`);
  return list(items);
}

function clientEmail(m: TripMessage): RenderedEmail {
  const l = lang(m.language);
  const c = COPY[l];
  const t = m.trip;
  const hello = p(esc(c.hello((m.first_name ?? '').trim())));
  const mine = button(`${SITE}/payments`, c.myTrips);
  const payload = m.payload ?? {};
  const day = (d: unknown) => esc(formatDate(String(d), l));
  const make = (subject: string, body: string): RenderedEmail => ({ subject, html: wrap(hello + body) });

  if (m.kind === 'date_request_answer') {
    return payload.accepted === true && t
      ? make(c.requestSubject, p(c.requestYes) + details(c, { ...t, emergency_contact: null }, l) + button(`${SITE}/trips/${t.key}`, c.seeTrip))
      : make(c.requestSubject, p(c.requestNo) + button(`${SITE}/trips`, c.seeTrip));
  }
  if (!t) throw new Error('trip_message_without_trip');

  const invoice = () => {
    if (!m.invoice || !m.due_date) throw new Error('trip_message_without_invoice');
    return p(c.invoice(esc(m.invoice.document_nr), chf(m.total_amount), day(m.due_date)));
  };
  const people = m.participants?.length ? p(`${c.people}: ${m.participants.map(esc).join(', ')}<br>${c.total}: ${chf(m.total_amount)}`) : '';

  switch (m.kind) {
    case 'registered':
      return make(c.registeredSubject(t.name),
        c.registered(t.min_places, day(t.decision_date)).map(p).join('') + people + details(c, { ...t, emergency_contact: null }, l) + mine);
    case 'confirmed':
      return make(c.confirmedSubject(t.name),
        c.confirmed.map(p).join('') + invoice() + people + details(c, t, l) + (t.practical_info ? p(typed(t.practical_info)) : '') + p(c.noCancel) + mine);
    case 'club':
      return make(c.clubSubject(t.name), p(c.clubIntro) + p(`<strong>${esc(clubText(c, t))}</strong>`) + details(c, t, l));
    case 'changed':
      return make(c.changedSubject(t.name),
        p(c.changed) + details(c, t, l) + (payload.important === true && payload.withdraw_until ? p(c.changedRight(day(payload.withdraw_until))) : '') + mine);
    case 'cancelled':
      return make(c.cancelledSubject(t.name), payload.reason === 'minimum_not_reached'
        ? p(c.cancelledMinimum) + p(c.cancelledFree)
        : p(c.cancelledAcademy) + p(c.cancelledRefund));
    case 'withdrawn':
      return make(c.withdrawnSubject(t.name), payload.reason === 'medical'
        ? p(c.medical(esc(payload.participant)))
        : p(payload.reason === 'change_rejected' ? c.withdrawnRefund : c.withdrawnFree));
    case 'invoice_replaced':
      return make(c.replacedSubject(m.invoice?.document_nr ?? ''), p(c.replaced) + invoice() + people + mine);
    case 'reminder_fee':
      if (!m.fee || !m.invoice || !m.due_date) throw new Error('trip_message_without_invoice');
      return make(c.feeSubject(m.invoice.document_nr ?? ''),
        p(c.fee(esc(m.invoice.document_nr), day(m.due_date), esc(m.fee.document_nr), chf(m.fee.total))) + mine);
    default:
      throw new Error('unknown_trip_message');
  }
}

function numbersBlock(numbers: { name: string; phone: string }[]): string {
  return p(numbers.map((n) => esc(n.phone)).join(', ')) + list(numbers.map((n) => `${esc(n.name)}: ${esc(n.phone)}`));
}

function academyEmail(m: TripMessage): RenderedEmail {
  const t = m.trip;
  const admin = button(`${SITE}/admin`, 'Abrir Admin');
  if (m.kind === 'date_request') {
    const q = m.request ?? {};
    const rows: [string, unknown][] = [
      ['Nombre', q.name], ['Email', q.email], ['Teléfono', q.phone], ['Fechas', q.preferred_dates],
      ['Personas', q.group_size], ['Nivel', q.level], ['Mensaje', q.message], ['Idioma', q.language],
    ];
    return {
      subject: 'Viajes: un grupo pide otras fechas',
      html: wrap(p('Un grupo ha pedido otras fechas para La Ràpita. Es una solicitud, no una reserva.')
        + list(rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}: ${typed(v)}`))
        + p('Respóndela en Admin → Viajes → Solicitudes.') + admin),
    };
  }
  if (!t) throw new Error('trip_message_without_trip');
  const name = esc(t.name);
  switch (m.kind) {
    case 'minimum_warning':
      return {
        subject: `Viajes: faltan ${t.missing} personas – ${t.name}`,
        html: wrap(p(`${name} tiene ${t.taken} de ${t.min_places} participantes. Faltan <strong>${t.missing}</strong>.`)
          + p(`Si no se llega al mínimo, el viaje se cancela solo al terminar el ${esc(formatDate(t.decision_date, 'ES'))}. Puedes confirmarlo a mano en Admin.`) + admin),
      };
    case 'club_proposal': {
      const club = t.proposed_club === 'small' ? t.small_club : t.large_club;
      return {
        subject: `Viajes: confirma el club – ${t.name}`,
        html: wrap(p(`La inscripción de ${name} se ha cerrado con ${t.taken} participantes. Club propuesto: <strong>${esc(club)}</strong>.`)
          + p('Confírmalo en Admin → Viajes y avisaremos a todos los clientes.') + admin),
      };
    }
    case 'whatsapp_list':
      return {
        subject: `Viajes: teléfonos para el grupo de WhatsApp – ${t.name}`,
        html: wrap(p(`${name} está confirmado y las facturas han salido. Teléfonos de quienes aceptan entrar en el grupo:`)
          + (m.numbers?.length ? numbersBlock(m.numbers) : p('Nadie ha aceptado compartir su número.')) + admin),
      };
    case 'whatsapp_new':
      return {
        subject: `Viajes: nuevos teléfonos para el grupo – ${t.name}`,
        html: wrap(p(`Añade estos teléfonos al grupo de WhatsApp de ${name}:`) + numbersBlock(m.numbers ?? []) + admin),
      };
    default:
      throw new Error('unknown_trip_message');
  }
}

export function tripEmail(m: TripMessage): RenderedEmail {
  return m.audience === 'academy' ? academyEmail(m) : clientEmail(m);
}
