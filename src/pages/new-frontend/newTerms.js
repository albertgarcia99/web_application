// Terms & Conditions of CAG Padel Academy GmbH, in the five site languages.
// Approved by the academy on 7 December 2026 (draft v2).
// Trips (sections 3, 4, 10 and 11) rewritten on 31 December 2026, feature 019;
// the adviser must confirm them before the first trip payment.
// Each section holds blocks: { lines } (one address-style paragraph),
// { p } (a paragraph), { ul } or { ol } (lists; an item may be { text, items }).
// Text between ** is shown in bold.

const ADDRESS = 'Durisolstrasse 3, 5612 Villmergen';
const PHONE = '+41 76 611 40 61';
const EMAIL = 'agcpadelacademy@gmail.com';
const UID = 'CHE-418.847.972';

export const TERMS = {
  EN: {
    metaTitle: 'Terms & Conditions - AGC Padel Academy',
    metaDescription: 'Terms and conditions, cancellations, refunds and privacy policy of CAG Padel Academy GmbH.',
    title: 'Terms & Conditions',
    lead: 'Legal notice, general terms, cancellations, refunds and privacy policy of CAG Padel Academy GmbH.',
    backHome: 'Back to Home',
    backRegistration: 'Back to registration',
    updated: 'Last updated: December 2026',
    print: 'Print / Download as PDF',
    sections: [
      {
        title: '1. Legal notice (Impressum)',
        blocks: [
          {
            lines: [
              'CAG Padel Academy GmbH',
              `${ADDRESS}, Switzerland`,
              `Phone: ${PHONE} · Email: ${EMAIL}`,
              'Legal representative: Albert García Costa',
              `Company number (UID): ${UID}`,
              'Registered in the Commercial Register of the Canton of Aargau.',
              'The academy trades as “AGC Padel Academy”.',
            ],
          },
        ],
      },
      {
        title: '2. Scope',
        blocks: [
          { p: 'These terms govern the relationship between CAG Padel Academy GmbH (“the Academy”) and anyone who books or buys lessons, memberships, kids programmes, camps, trips or any other service of the Academy, online or in person. For minors, the parent or legal guardian makes the contract and accepts these terms.' },
        ],
      },
      {
        title: '3. Services',
        blocks: [
          {
            ul: [
              '**Adult memberships:** a fixed place in a weekly group, paid monthly.',
              '**Private lessons and single lessons:** paid per session.',
              '**Junior Academy (kids):** a semester programme, paid once per semester.',
              '**Holiday camps** and **trips** (training only).',
            ],
          },
          { p: 'Lessons are given in English, German or Spanish at Padel & Sports Villmergen (Durisolstrasse 3, Villmergen). Every booking depends on available places and on confirmation by the Academy. The Academy places each player in a group by level and, for kids, also by age.' },
        ],
      },
      {
        title: '4. Prices, invoices and payment',
        blocks: [
          {
            ul: [
              'All prices are in Swiss francs (CHF).',
              'Everything is paid **by invoice from CAG Padel Academy GmbH**, by **bank transfer** using the QR code on the invoice. The Academy does not take card payments or use online payment platforms.',
              'The invoice is sent by email when the booking or registration is confirmed.',
              'Invoices other than memberships (single lessons, kids semesters, camps, trips and clothing) must be paid **within 30 days** of the invoice date. **Trip** invoices are due within 30 days or **7 days before arrival, whichever comes first**. Payment reminders before that date are free. If an invoice is still unpaid after its due date, you are in default and a **reminder fee of CHF 20** is added (once per unpaid invoice). From that date the Academy may also charge the statutory **default interest of 5% a year** (art. 104 of the Swiss Code of Obligations) and may recover unpaid amounts through debt collection proceedings.',
            ],
          },
        ],
      },
      {
        title: '5. Adult memberships',
        blocks: [
          {
            ol: [
              'A membership gives a fixed place in a weekly group and renews automatically every month.',
              'The invoice for each month is issued **on the 1st of that month**.',
              '**Non-payment:** each monthly invoice must be paid **by the last day of that month**. On the 20th you receive a free reminder. If the invoice is still unpaid on the 1st of the following month, you are in default and a **reminder fee of CHF 20** is added (once per unpaid invoice). The Academy may also charge the statutory **default interest of 5% a year** (art. 104 of the Swiss Code of Obligations) from that date. The membership continues and the following months are invoiced as usual until it is cancelled. The Academy may suspend the membership until it is paid and may recover unpaid amounts through debt collection proceedings.',
              {
                text: '**Cancelling:** you can cancel from your profile or by telling the Academy.',
                items: [
                  'Notice is **one full month**: whatever day you cancel, the **following month is charged** and your place lasts until the end of that month.',
                  'Example: if you cancel on any day in December, January is charged and February is not. If you cancel on 1 January, February is still charged.',
                ],
              },
              'Cancelling a single session does **not** cancel the membership.',
              '**Public holidays and academy holidays:** public holidays of the Canton of Aargau and the Academy’s holiday days are **not charged**. They are taken off that month’s invoice.',
              '**Memberships for 1, 2 or 3 people:** one fixed monthly price for **4 sessions a month**. The price is the same whether the month has 4 or 5 weeks. A holiday is only taken off the invoice if fewer than 4 sessions are left that month.',
            ],
          },
        ],
      },
      {
        title: '6. Missed adult sessions (make-ups)',
        blocks: [
          {
            ol: [
              'If you cancel a session **at least 48 hours** in advance (exactly 48 hours also counts), you **always get a make-up**.',
              'If you cancel less than 48 hours in advance, you get a make-up only with a **medical certificate**. If you do not come and there is no medical certificate, there is no make-up.',
              'A make-up expires **2 months after the date of the missed session**. The one that expires first is used first.',
              'It can only be used for another session that suits your level and has a free place. It gives no priority over other players.',
              'It can also be used for a **private lesson**, paying only the price difference.',
              'It cannot be exchanged for money.',
            ],
          },
        ],
      },
      {
        title: '7. Junior Academy (kids)',
        blocks: [
          {
            ol: [
              '**Semesters:** January to July and August to December. There is no Junior Academy in the summer holidays, only camps.',
              'The child joins a **fixed group on fixed days** for the whole semester. The days cannot be changed during the semester.',
              'You choose **1, 2 or 3 days a week**, in sessions of **60 or 90 minutes**.',
              '**Price:** paid **once per semester**. The price is the price per session from the published rates, times the real sessions of the semester. The Villmergen school holidays (Sportferien, Frühlingsferien, Herbstferien and the others) and public holidays are **never charged**.',
              'A child who joins **in the middle of a semester** pays only for the sessions left until the end of the semester.',
              '**Missed lessons:** because the days are fixed, missed lessons are **not made up**. Only in exceptional cases, such as an illness with a medical certificate, the Academy may offer a make-up in the **same semester**, in a group of the same level. Nothing carries over to the next semester.',
              '**Free first lesson:** each child’s first trial lesson is free. Only the first one.',
            ],
          },
        ],
      },
      {
        title: '8. Adult trial lessons',
        blocks: [
          { p: 'A trial lesson in a group costs **CHF 70** and can be taken **only once per person**. A trial as a private lesson, alone or with friends, costs the normal price of that lesson. It does not give a fixed place in a group. The Academy lends a racket for the trial lesson.' },
        ],
      },
      {
        title: '9. Holiday camps',
        blocks: [
          {
            ol: [
              'Places are limited. When a camp is full, the child can join a **waiting list**, which does not reserve a place. If a place becomes free, the Academy contacts families in order of sign-up.',
              'Registration creates an invoice.',
              'While the invoice is unpaid, the parent can **cancel the registration** on the website and the place is released.',
              '**Once paid, a camp is not refunded.** Only in exceptional cases, such as an illness with a medical certificate, the Academy may refund the **full amount**. There are never partial refunds.',
            ],
          },
        ],
      },
      {
        title: '10. Trips',
        blocks: [
          {
            ol: [
              'The price of a trip covers **only the training sessions and match play**. **Hotel, flight, car, meals and insurance are not included**: each participant chooses, books and pays for them directly with the companies concerned. The links on the website are only suggestions; the Academy is not a party to those bookings.',
              'Each trip has a **minimum number of participants** and a **decision date**, shown at registration. Registering takes a place but **nothing is due yet**. If the minimum is not reached by the end of the decision date, the trip is cancelled and nobody pays. **Do not book your travel until the Academy has confirmed the trip.**',
              '**Before the confirmation** you can withdraw on the website free of charge. On confirmation the Academy sends the invoice for the full amount. It is due within 30 days or 7 days before arrival, whichever comes first.',
              '**From the confirmation, a registration cannot be cancelled and is not refunded.** Only in the case of an illness or injury with a **medical certificate** does the Academy refund the full price of that person.',
              'A participant who cannot travel may **give the place to another person** who meets the conditions, at no extra cost. The Academy must be told before the trip.',
              'If **the Academy cancels** a trip, it refunds **everything paid to the Academy**. If it changes the dates, or uses a club that was not announced, you may withdraw within the period it tells you and get a full refund.',
              'Depending on the number of participants, the training takes place at one of the two clubs announced for the trip. In **bad weather** the Academy moves the session to a covered club nearby or to another time; participants travel there themselves. If a session cannot be given at all, the part of the price for those hours is refunded.',
              '**Minors** may only take part with a named responsible adult who stays for the whole trip.',
            ],
          },
        ],
      },
      {
        title: '11. Refunds',
        blocks: [
          { p: 'Money is refunded only in the cases stated in these terms: exceptional cases with a medical certificate for camps and trips, trips cancelled or substantially changed by the Academy, and trip sessions that could not be given. In all other cases **no money is refunded**. Make-ups cannot be exchanged for money.' },
        ],
      },
      {
        title: '12. Schedules, groups and coaches',
        blocks: [
          { p: 'The Academy may change schedules, groups or coaches for organisational reasons and will give notice in advance whenever possible.' },
        ],
      },
      {
        title: '13. Behaviour and exclusion',
        blocks: [
          { p: 'The Academy may suspend or exclude a player for bad behaviour, non-payment or breach of these terms.' },
        ],
      },
      {
        title: '14. Liability and health',
        blocks: [
          { p: 'Players take part at their own risk. The Academy is liable only for damage caused by gross negligence or intent. Each player must have their own accident and liability insurance. Parents must tell the Academy about any health problem that affects sport.' },
        ],
      },
      {
        title: '15. Photos and videos',
        blocks: [
          { p: `By registering, adult players, and parents or guardians for children, agree that the Academy may take photos and videos at lessons, camps, tournaments and trips and publish them on its website and social media (for example Instagram). Anyone who does not want to appear, or does not want their child to appear, can ask at any time by email to ${EMAIL}: the Academy will publish no more images of them and will remove those already published on its own channels.` },
        ],
      },
      {
        title: '16. Privacy (Swiss nFADP)',
        blocks: [
          {
            ul: [
              `**Controller:** CAG Padel Academy GmbH, ${ADDRESS}. Email: ${EMAIL}.`,
              '**Data we process:** name, email, phone, billing address, level, bookings, invoices and payments. For **children**, the data given by the parent or guardian: name, date of birth, level, optional profile photo and registrations. Health data, such as a medical certificate, only if the customer provides it and only for their case.',
              '**Purpose:** managing bookings, groups, registrations, invoices and payments, and informing about changes.',
              '**Legal basis:** the contract, legal obligations (for example accounting) and consent where needed.',
              '**Service providers:** Supabase (database and accounts), Vercel (website hosting), Bexio (accounting and invoices) and an email delivery service. Some may process data outside Switzerland, with the safeguards the law requires.',
              '**Retention:** data is kept for as long as the relationship lasts and as the law requires (for example 10 years for accounting).',
              `**Your rights:** access, correction, restriction and deletion, by writing to ${EMAIL}.`,
            ],
          },
        ],
      },
      {
        title: '17. Acceptance',
        blocks: [
          { p: 'By confirming a booking, a membership or a registration on the website, the customer confirms that they have read and accept these terms, including the cancellation policy and the privacy policy.' },
        ],
      },
      {
        title: '18. Law and courts',
        blocks: [
          { p: 'Swiss law applies. Competent court: the court at the Academy’s registered office (Villmergen, Canton of Aargau).' },
        ],
      },
    ],
  },

  ES: {
    metaTitle: 'Condiciones - AGC Padel Academy',
    metaDescription: 'Condiciones generales, cancelaciones, devoluciones y protección de datos de CAG Padel Academy GmbH.',
    title: 'Condiciones',
    lead: 'Datos legales, condiciones generales, cancelaciones, devoluciones y protección de datos de CAG Padel Academy GmbH.',
    backHome: 'Volver al inicio',
    backRegistration: 'Volver a la inscripción',
    updated: 'Última actualización: diciembre de 2026',
    print: 'Imprimir / Descargar en PDF',
    sections: [
      {
        title: '1. Datos legales (Impressum)',
        blocks: [
          {
            lines: [
              'CAG Padel Academy GmbH',
              `${ADDRESS}, Suiza`,
              `Teléfono: ${PHONE} · Email: ${EMAIL}`,
              'Representante legal: Albert García Costa',
              `Número de empresa (UID): ${UID}`,
              'Inscrita en el Registro Mercantil del cantón de Argovia.',
              'La marca comercial de la academia es «AGC Padel Academy».',
            ],
          },
        ],
      },
      {
        title: '2. Ámbito',
        blocks: [
          { p: 'Estas condiciones regulan la relación entre CAG Padel Academy GmbH («la Academia») y toda persona que reserve o contrate clases, membresías, programas de niños, campus, viajes o cualquier otro servicio de la Academia, en la web o en persona. Para menores, contrata y acepta estas condiciones el padre, la madre o el tutor legal.' },
        ],
      },
      {
        title: '3. Servicios',
        blocks: [
          {
            ul: [
              '**Membresías de adultos:** plaza fija en un grupo semanal, con pago mensual.',
              '**Clases privadas y clases sueltas:** pago por sesión.',
              '**Junior Academy (niños):** programa por semestre, con pago único por semestre.',
              '**Campus de vacaciones** y **viajes** (solo los entrenos).',
            ],
          },
          { p: 'Las clases se dan en inglés, alemán o español, en Padel & Sports Villmergen (Durisolstrasse 3, Villmergen). Toda reserva depende de que haya plaza y de la confirmación de la Academia. La Academia asigna el grupo según el nivel y, en niños, también según la edad.' },
        ],
      },
      {
        title: '4. Precios, facturas y pagos',
        blocks: [
          {
            ul: [
              'Todos los precios están en francos suizos (CHF).',
              'Todo se paga **por factura de CAG Padel Academy GmbH**, por **transferencia bancaria** con el código QR de la factura. La Academia no cobra con tarjeta ni con plataformas de pago online.',
              'La factura se envía por email al confirmar la reserva o la inscripción.',
              'Las facturas que no son de membresía (clases sueltas, semestre de niños, campus, viajes y ropa) se pagan en un **plazo de 30 días** desde la fecha de la factura. Las facturas de **viajes** vencen a los 30 días o **7 días antes de la llegada, lo que ocurra primero**. Los recordatorios de pago antes de esa fecha son gratuitos. Si pasado el vencimiento sigue sin pagar, quedas en mora y se cobra un **gasto de recordatorio de 20 CHF** (una sola vez por factura impagada). Desde esa fecha, la Academia también puede cobrar el **interés de demora legal del 5 % anual** (art. 104 del Código de Obligaciones suizo) y reclamar lo impagado por la vía de cobro oficial (Betreibung).',
            ],
          },
        ],
      },
      {
        title: '5. Membresías de adultos',
        blocks: [
          {
            ol: [
              'La membresía da una plaza fija en un grupo semanal y se renueva sola cada mes.',
              '**El día 1 de cada mes** se emite la factura de ese mes.',
              '**Impago:** cada factura mensual se paga **hasta el último día de ese mes**. El día 20 recibes un recordatorio gratuito. Si la factura sigue sin pagar el día 1 del mes siguiente, quedas en mora y se cobra un **gasto de recordatorio de 20 CHF** (una sola vez por factura impagada). Desde esa fecha, la Academia también puede cobrar el **interés de demora legal del 5 % anual** (art. 104 del Código de Obligaciones suizo). La membresía sigue y los meses siguientes se facturan igual hasta que se cancele. La Academia puede suspender la membresía hasta que se pague y reclamar lo impagado por la vía de cobro oficial (Betreibung).',
              {
                text: '**Baja:** puedes darte de baja desde tu perfil o avisando a la Academia.',
                items: [
                  'El preaviso es de **un mes completo**: te des de baja el día que sea, **el mes siguiente se cobra** y la plaza dura hasta el final de ese mes.',
                  'Ejemplo: si te das de baja cualquier día de diciembre, enero se cobra y febrero no. Si te das de baja el 1 de enero, febrero todavía se cobra.',
                ],
              },
              'Cancelar una sesión suelta **no** da de baja la membresía.',
              '**Festivos y vacaciones:** los días festivos del cantón de Argovia y los días de vacaciones de la Academia **no se cobran**: se descuentan de la factura de ese mes.',
              '**Membresías de 1, 2 o 3 personas:** un precio fijo al mes por **4 entrenos al mes**. El precio es el mismo tenga el mes 4 o 5 semanas. Un festivo solo se descuenta de la factura si ese mes quedan menos de 4 entrenos.',
            ],
          },
        ],
      },
      {
        title: '6. Sesiones de adultos perdidas (recuperaciones)',
        blocks: [
          {
            ol: [
              'Si cancelas una sesión con **al menos 48 horas** de antelación (48 horas justas también valen), recibes **siempre una recuperación**.',
              'Si cancelas con menos de 48 horas, solo recibes una recuperación si presentas un **certificado médico**. Si no te presentas y no hay certificado médico, no hay recuperación.',
              'La recuperación caduca **2 meses después de la fecha de la sesión perdida**. Se usa primero la que caduca antes.',
              'Solo sirve para otra sesión compatible con tu nivel y con plaza libre. No da prioridad sobre otros alumnos.',
              'También se puede usar para una **clase privada**, pagando solo la diferencia de precio.',
              'No se puede cambiar por dinero.',
            ],
          },
        ],
      },
      {
        title: '7. Junior Academy (niños)',
        blocks: [
          {
            ol: [
              '**Semestres:** de enero a julio y de agosto a diciembre. En las vacaciones de verano no hay Junior Academy, solo campus.',
              'El niño entra en un **grupo fijo, en días fijos**, para todo el semestre. Los días no se pueden cambiar durante el semestre.',
              'Se elige **1, 2 o 3 días por semana**, en sesiones de **60 o 90 minutos**.',
              '**Precio:** se paga **una sola vez por semestre**. El precio es el precio por sesión según la tarifa publicada, multiplicado por las sesiones reales del semestre. Las vacaciones escolares de Villmergen (Sportferien, Frühlingsferien, Herbstferien y las demás) y los festivos **no se cobran nunca**.',
              'Si un niño entra **a mitad de semestre**, paga solo las sesiones que quedan hasta el final del semestre.',
              '**Clases perdidas:** como los días son fijos, las clases perdidas **no se recuperan**. Solo en casos excepcionales, como una enfermedad con certificado médico, la Academia puede ofrecer una recuperación dentro del **mismo semestre**, en un grupo del mismo nivel. Nada pasa al semestre siguiente.',
              '**Primera clase gratis:** la primera clase de prueba de cada niño es gratis. Solo la primera.',
            ],
          },
        ],
      },
      {
        title: '8. Clases de prueba de adultos',
        blocks: [
          { p: 'La clase de prueba en grupo cuesta **CHF 70** y se puede hacer **una sola vez por persona**. Si la prueba es una clase privada, solo o con amigos, cuesta el precio normal de esa clase. No da plaza fija en un grupo. La Academia presta la raqueta en la clase de prueba.' },
        ],
      },
      {
        title: '9. Campus de vacaciones',
        blocks: [
          {
            ol: [
              'Las plazas son limitadas. Cuando un campus está lleno, se puede apuntar al niño a una **lista de espera**, que no reserva plaza. Si se libera una plaza, la Academia avisa por orden de llegada.',
              'La inscripción genera una factura.',
              'Mientras la factura no está pagada, el padre o la madre puede **cancelar la inscripción** desde la web y la plaza se libera.',
              '**Una vez pagado, el campus no se devuelve.** Solo en casos excepcionales, como una enfermedad con certificado médico, la Academia puede devolver el **importe completo**. Nunca hay devoluciones parciales.',
            ],
          },
        ],
      },
      {
        title: '10. Viajes',
        blocks: [
          {
            ol: [
              'El precio de un viaje incluye **solo los entrenos y los partidos**. **El hotel, el vuelo, el coche, las comidas y el seguro no están incluidos**: cada participante los elige, los reserva y los paga directamente a las empresas correspondientes. Los enlaces de la web son solo sugerencias; la Academia no es parte de esas reservas.',
              'Cada viaje tiene un **mínimo de participantes** y una **fecha de decisión**, que se indican al inscribirse. La inscripción ocupa una plaza, pero **todavía no hay que pagar nada**. Si al terminar la fecha de decisión no se ha llegado al mínimo, el viaje se cancela y nadie paga. **No reserves tu viaje hasta que la Academia lo haya confirmado.**',
              '**Antes de la confirmación** puedes darte de baja en la web sin coste. Al confirmar el viaje, la Academia envía la factura por el importe completo. Vence a los 30 días o 7 días antes de la llegada, lo que ocurra primero.',
              '**Desde la confirmación, la inscripción no se puede cancelar y el dinero no se devuelve.** Solo en caso de enfermedad o lesión con **certificado médico**, la Academia devuelve el precio completo de esa persona.',
              'Un participante que no pueda viajar puede **ceder la plaza a otra persona** que cumpla las condiciones, sin coste adicional. Hay que avisar a la Academia antes del viaje.',
              'Si **la Academia cancela** un viaje, devuelve **todo lo pagado a la Academia**. Si cambia las fechas, o usa un club que no se había anunciado, puedes darte de baja en el plazo que te indique, con devolución completa.',
              'Según el número de participantes, los entrenos se hacen en uno de los dos clubes anunciados para el viaje. Con **mal tiempo**, la Academia traslada la sesión a un club cubierto cercano o a otra hora; cada participante va por su cuenta. Si una sesión no se puede hacer de ninguna manera, se devuelve la parte del precio de esas horas.',
              'Los **menores** solo pueden participar con un adulto responsable, indicado por su nombre, que se quede todo el viaje.',
            ],
          },
        ],
      },
      {
        title: '11. Devoluciones',
        blocks: [
          { p: 'Solo se devuelve dinero en los casos que indican estas condiciones: casos excepcionales con certificado médico en campus y viajes, viajes cancelados o cambiados de forma importante por la Academia, y sesiones de un viaje que no se hayan podido dar. En los demás casos **no se devuelve dinero**. Las recuperaciones no se pueden cambiar por dinero.' },
        ],
      },
      {
        title: '12. Horarios, grupos y entrenadores',
        blocks: [
          { p: 'La Academia puede cambiar horarios, grupos o entrenadores por motivos de organización y avisará con antelación siempre que pueda.' },
        ],
      },
      {
        title: '13. Comportamiento y exclusión',
        blocks: [
          { p: 'La Academia puede suspender o excluir a un alumno en caso de mal comportamiento, impago o incumplimiento de estas condiciones.' },
        ],
      },
      {
        title: '14. Responsabilidad y salud',
        blocks: [
          { p: 'La participación es bajo la propia responsabilidad del alumno. La Academia solo responde de los daños causados con negligencia grave o intención. Cada alumno debe tener su propio seguro de accidentes y de responsabilidad civil. Los padres deben avisar a la Academia de cualquier problema de salud que afecte a la práctica del deporte.' },
        ],
      },
      {
        title: '15. Fotos y vídeos',
        blocks: [
          { p: `Al inscribirse, los alumnos adultos, y los padres o tutores en el caso de los niños, aceptan que la Academia haga fotos y vídeos en clases, campus, torneos y viajes y los publique en su web y en sus redes sociales (por ejemplo, Instagram). Quien no quiera aparecer, o no quiera que aparezca su hijo o hija, puede pedirlo en cualquier momento por email a ${EMAIL}: la Academia no publicará más imágenes suyas y retirará las publicadas en sus propios canales.` },
        ],
      },
      {
        title: '16. Protección de datos (nLPD suiza)',
        blocks: [
          {
            ul: [
              `**Responsable:** CAG Padel Academy GmbH, ${ADDRESS}. Email: ${EMAIL}.`,
              '**Datos que tratamos:** nombre, email, teléfono, dirección de facturación, nivel, reservas, facturas y pagos. De los **niños**, los datos que da el padre, la madre o el tutor: nombre, fecha de nacimiento, nivel, foto de perfil opcional e inscripciones. Datos de salud, como un certificado médico, solo si los da el cliente y solo para su caso.',
              '**Para qué:** gestionar reservas, grupos, inscripciones, facturas y cobros, y avisar de cambios.',
              '**Base:** el contrato, las obligaciones legales (por ejemplo, contables) y el consentimiento cuando hace falta.',
              '**Proveedores:** Supabase (base de datos y cuentas), Vercel (alojamiento de la web), Bexio (contabilidad y facturas) y un servicio de envío de emails. Algunos pueden tratar datos fuera de Suiza, con las garantías que exige la ley.',
              '**Tiempo:** los datos se guardan mientras dura la relación y lo que exige la ley (por ejemplo, 10 años para la contabilidad).',
              `**Derechos:** acceso, corrección, limitación y borrado, escribiendo a ${EMAIL}.`,
            ],
          },
        ],
      },
      {
        title: '17. Aceptación',
        blocks: [
          { p: 'Al confirmar una reserva, una membresía o una inscripción en la web, el cliente confirma que ha leído y acepta estas condiciones, incluida la política de cancelación y de protección de datos.' },
        ],
      },
      {
        title: '18. Ley y tribunales',
        blocks: [
          { p: 'Se aplica el derecho suizo. Tribunal competente: el del domicilio de la Academia (Villmergen, cantón de Argovia).' },
        ],
      },
    ],
  },

  DE: {
    metaTitle: 'AGB - AGC Padel Academy',
    metaDescription: 'Allgemeine Geschäftsbedingungen, Absagen, Rückerstattungen und Datenschutz der CAG Padel Academy GmbH.',
    title: 'Allgemeine Geschäftsbedingungen',
    lead: 'Impressum, allgemeine Bedingungen, Absagen, Rückerstattungen und Datenschutz der CAG Padel Academy GmbH.',
    backHome: 'Zurück zur Startseite',
    backRegistration: 'Zurück zur Anmeldung',
    updated: 'Zuletzt aktualisiert: Dezember 2026',
    print: 'Drucken / Als PDF herunterladen',
    sections: [
      {
        title: '1. Impressum',
        blocks: [
          {
            lines: [
              'CAG Padel Academy GmbH',
              `${ADDRESS}, Schweiz`,
              `Telefon: ${PHONE} · E-Mail: ${EMAIL}`,
              'Vertretungsberechtigte Person: Albert García Costa',
              `Unternehmens-Identifikationsnummer (UID): ${UID}`,
              'Eingetragen im Handelsregister des Kantons Aargau.',
              'Die Academy tritt unter der Marke «AGC Padel Academy» auf.',
            ],
          },
        ],
      },
      {
        title: '2. Geltungsbereich',
        blocks: [
          { p: 'Diese Bedingungen regeln das Verhältnis zwischen der CAG Padel Academy GmbH («die Academy») und allen Personen, die Lektionen, Mitgliedschaften, Kinderprogramme, Camps, Reisen oder andere Leistungen der Academy online oder vor Ort buchen oder kaufen. Bei Minderjährigen schliessen die Eltern oder die gesetzliche Vertretung den Vertrag und akzeptieren diese Bedingungen.' },
        ],
      },
      {
        title: '3. Leistungen',
        blocks: [
          {
            ul: [
              '**Mitgliedschaften für Erwachsene:** fester Platz in einer wöchentlichen Gruppe, monatlich bezahlt.',
              '**Privatlektionen und Einzellektionen:** Bezahlung pro Lektion.',
              '**Junior Academy (Kinder):** Semesterprogramm, einmal pro Semester bezahlt.',
              '**Ferien-Camps** und **Reisen** (nur Training).',
            ],
          },
          { p: 'Der Unterricht findet auf Englisch, Deutsch oder Spanisch bei Padel & Sports Villmergen (Durisolstrasse 3, Villmergen) statt. Jede Buchung hängt von freien Plätzen und der Bestätigung durch die Academy ab. Die Academy teilt die Gruppen nach Niveau und bei Kindern auch nach Alter ein.' },
        ],
      },
      {
        title: '4. Preise, Rechnungen und Zahlung',
        blocks: [
          {
            ul: [
              'Alle Preise sind in Schweizer Franken (CHF).',
              'Alles wird **per Rechnung der CAG Padel Academy GmbH** bezahlt, per **Banküberweisung** mit dem QR-Code auf der Rechnung. Die Academy nimmt keine Kartenzahlungen an und nutzt keine Online-Zahlungsplattformen.',
              'Die Rechnung wird bei Bestätigung der Buchung oder Anmeldung per E-Mail verschickt.',
              'Rechnungen ausser Mitgliedschaften (Einzellektionen, Kindersemester, Camps, Reisen und Bekleidung) sind **innert 30 Tagen** ab Rechnungsdatum zu bezahlen. Rechnungen für **Reisen** sind innert 30 Tagen oder **7 Tage vor der Anreise fällig, je nachdem, was früher ist**. Zahlungserinnerungen vor Ablauf der Frist sind kostenlos. Ist eine Rechnung nach Ablauf der Frist noch offen, befinden Sie sich in Verzug, und es wird eine **Mahngebühr von CHF 20** verrechnet (einmal pro offene Rechnung). Ab diesem Datum kann die Academy zudem den gesetzlichen **Verzugszins von 5 % pro Jahr** (Art. 104 OR) verlangen und offene Beträge auf dem Betreibungsweg einfordern.',
            ],
          },
        ],
      },
      {
        title: '5. Mitgliedschaften für Erwachsene',
        blocks: [
          {
            ol: [
              'Die Mitgliedschaft gibt einen festen Platz in einer wöchentlichen Gruppe und verlängert sich jeden Monat automatisch.',
              'Die Rechnung für jeden Monat wird **am 1. des Monats** ausgestellt.',
              '**Nichtzahlung:** Jede Monatsrechnung ist **bis zum letzten Tag des betreffenden Monats** zu bezahlen. Am 20. erhalten Sie eine kostenlose Zahlungserinnerung. Ist die Rechnung am 1. des Folgemonats noch offen, befinden Sie sich in Verzug, und es wird eine **Mahngebühr von CHF 20** verrechnet (einmal pro offene Rechnung). Ab diesem Datum kann die Academy zudem den gesetzlichen **Verzugszins von 5 % pro Jahr** (Art. 104 OR) verlangen. Die Mitgliedschaft läuft weiter, und die folgenden Monate werden wie gewohnt verrechnet, bis sie gekündigt wird. Die Academy kann die Mitgliedschaft bis zur Zahlung sperren und offene Beträge auf dem Betreibungsweg einfordern.',
              {
                text: '**Kündigung:** Sie können im Profil oder bei der Academy kündigen.',
                items: [
                  'Die Kündigungsfrist beträgt **einen ganzen Monat**: An welchem Tag Sie auch kündigen, **der folgende Monat wird verrechnet**, und Ihr Platz bleibt bis zu dessen Ende.',
                  'Beispiel: Kündigen Sie an irgendeinem Tag im Dezember, wird der Januar verrechnet, der Februar nicht. Kündigen Sie am 1. Januar, wird der Februar noch verrechnet.',
                ],
              },
              'Die Absage einer einzelnen Lektion kündigt die Mitgliedschaft **nicht**.',
              '**Feiertage und Ferien:** Feiertage des Kantons Aargau und Ferientage der Academy werden **nicht verrechnet**. Sie werden von der Rechnung des Monats abgezogen.',
              '**Mitgliedschaften für 1, 2 oder 3 Personen:** ein fixer Monatspreis für **4 Trainings pro Monat**. Der Preis ist gleich, ob der Monat 4 oder 5 Wochen hat. Ein Feiertag wird nur abgezogen, wenn in diesem Monat weniger als 4 Trainings übrig bleiben.',
            ],
          },
        ],
      },
      {
        title: '6. Verpasste Lektionen für Erwachsene (Nachholen)',
        blocks: [
          {
            ol: [
              'Sagen Sie eine Lektion **mindestens 48 Stunden** vorher ab (genau 48 Stunden zählen auch), erhalten Sie **immer ein Nachholen**.',
              'Sagen Sie weniger als 48 Stunden vorher ab, erhalten Sie ein Nachholen nur mit **Arztzeugnis**. Wer nicht erscheint und kein Arztzeugnis hat, kann nicht nachholen.',
              'Ein Nachholen verfällt **2 Monate nach dem Datum der verpassten Lektion**. Das zuerst verfallende wird zuerst verwendet.',
              'Es gilt nur für eine andere Lektion, die zu Ihrem Niveau passt und einen freien Platz hat. Es gibt keinen Vorrang vor anderen Spielerinnen und Spielern.',
              'Es kann auch für eine **Privatlektion** genutzt werden; bezahlt wird nur die Preisdifferenz.',
              'Es kann nicht in Geld umgetauscht werden.',
            ],
          },
        ],
      },
      {
        title: '7. Junior Academy (Kinder)',
        blocks: [
          {
            ol: [
              '**Semester:** Januar bis Juli und August bis Dezember. In den Sommerferien gibt es keine Junior Academy, nur Camps.',
              'Das Kind kommt für das ganze Semester in eine **feste Gruppe an festen Tagen**. Die Tage können während des Semesters nicht geändert werden.',
              'Sie wählen **1, 2 oder 3 Tage pro Woche**, mit Lektionen von **60 oder 90 Minuten**.',
              '**Preis:** wird **einmal pro Semester** bezahlt. Der Preis ist der Preis pro Lektion gemäss veröffentlichtem Tarif, mal die tatsächlichen Lektionen des Semesters. Die Schulferien von Villmergen (Sportferien, Frühlingsferien, Herbstferien und die übrigen) und Feiertage werden **nie verrechnet**.',
              'Ein Kind, das **mitten im Semester** einsteigt, bezahlt nur die Lektionen bis zum Semesterende.',
              '**Verpasste Lektionen:** Da die Tage fest sind, werden verpasste Lektionen **nicht nachgeholt**. Nur in Ausnahmefällen, etwa bei Krankheit mit Arztzeugnis, kann die Academy ein Nachholen im **selben Semester** in einer Gruppe des gleichen Niveaus anbieten. Nichts wird ins nächste Semester übertragen.',
              '**Erste Lektion gratis:** Die erste Probelektion jedes Kindes ist gratis. Nur die erste.',
            ],
          },
        ],
      },
      {
        title: '8. Probelektionen für Erwachsene',
        blocks: [
          { p: 'Eine Probelektion in der Gruppe kostet **CHF 70** und ist **nur einmal pro Person** möglich. Eine Probelektion als Privatlektion, allein oder mit Freunden, kostet den normalen Preis dieser Lektion. Sie gibt keinen festen Platz in einer Gruppe. Die Academy leiht für die Probelektion ein Racket aus.' },
        ],
      },
      {
        title: '9. Ferien-Camps',
        blocks: [
          {
            ol: [
              'Die Plätze sind beschränkt. Ist ein Camp voll, kann das Kind auf eine **Warteliste** gesetzt werden; diese reserviert keinen Platz. Wird ein Platz frei, meldet sich die Academy in der Reihenfolge der Anmeldungen.',
              'Die Anmeldung erzeugt eine Rechnung.',
              'Solange die Rechnung offen ist, können die Eltern die **Anmeldung** auf der Website **stornieren**, und der Platz wird frei.',
              '**Nach der Zahlung wird ein Camp nicht zurückerstattet.** Nur in Ausnahmefällen, etwa bei Krankheit mit Arztzeugnis, kann die Academy den **ganzen Betrag** zurückerstatten. Teilrückerstattungen gibt es nie.',
            ],
          },
        ],
      },
      {
        title: '10. Reisen',
        blocks: [
          {
            ol: [
              'Der Preis einer Reise umfasst **nur die Trainings und das Matchspiel**. **Hotel, Flug, Auto, Essen und Versicherung sind nicht inbegriffen**: Alle wählen, buchen und bezahlen sie direkt bei den jeweiligen Anbietern. Die Links auf der Website sind nur Vorschläge; die Academy ist nicht Partei dieser Buchungen.',
              'Jede Reise hat eine **Mindestzahl an Teilnehmenden** und ein **Entscheidungsdatum**; beides wird bei der Anmeldung angegeben. Die Anmeldung belegt einen Platz, **es ist aber noch nichts zu bezahlen**. Wird die Mindestzahl bis zum Ende des Entscheidungsdatums nicht erreicht, wird die Reise abgesagt und niemand bezahlt. **Buchen Sie Ihre Anreise erst, wenn die Academy die Reise bestätigt hat.**',
              '**Vor der Bestätigung** können Sie sich auf der Website kostenlos abmelden. Mit der Bestätigung verschickt die Academy die Rechnung über den ganzen Betrag. Sie ist innert 30 Tagen oder 7 Tage vor der Anreise fällig, je nachdem, was früher ist.',
              '**Ab der Bestätigung kann eine Anmeldung nicht storniert werden und wird nicht zurückerstattet.** Nur bei Krankheit oder Verletzung mit **Arztzeugnis** erstattet die Academy den ganzen Preis dieser Person zurück.',
              'Wer nicht reisen kann, darf den **Platz an eine andere Person weitergeben**, welche die Bedingungen erfüllt, ohne Zusatzkosten. Die Academy muss vor der Reise informiert werden.',
              'Sagt **die Academy** eine Reise ab, erstattet sie **alles zurück, was der Academy bezahlt wurde**. Ändert sie die Daten oder nutzt sie einen nicht angekündigten Club, können Sie innerhalb der mitgeteilten Frist zurücktreten und erhalten den ganzen Betrag zurück.',
              'Je nach Zahl der Teilnehmenden findet das Training in einem der beiden für die Reise angekündigten Clubs statt. Bei **schlechtem Wetter** verlegt die Academy die Einheit in einen gedeckten Club in der Nähe oder auf eine andere Zeit; die Teilnehmenden reisen selbst dorthin. Kann eine Einheit gar nicht stattfinden, wird der Preisanteil für diese Stunden zurückerstattet.',
              '**Minderjährige** dürfen nur mit einer namentlich genannten verantwortlichen erwachsenen Person teilnehmen, die während der ganzen Reise dabei ist.',
            ],
          },
        ],
      },
      {
        title: '11. Rückerstattungen',
        blocks: [
          { p: 'Geld wird nur in den in diesen Bedingungen genannten Fällen zurückerstattet: Ausnahmefälle mit Arztzeugnis bei Camps und Reisen, von der Academy abgesagte oder wesentlich geänderte Reisen sowie Einheiten einer Reise, die nicht stattfinden konnten. In allen anderen Fällen wird **kein Geld zurückerstattet**. Nachholen kann nicht in Geld umgetauscht werden.' },
        ],
      },
      {
        title: '12. Zeiten, Gruppen und Coaches',
        blocks: [
          { p: 'Die Academy kann Zeiten, Gruppen oder Coaches aus organisatorischen Gründen ändern und informiert wenn möglich im Voraus.' },
        ],
      },
      {
        title: '13. Verhalten und Ausschluss',
        blocks: [
          { p: 'Die Academy kann Spielerinnen und Spieler bei schlechtem Verhalten, Nichtzahlung oder Verstoss gegen diese Bedingungen sperren oder ausschliessen.' },
        ],
      },
      {
        title: '14. Haftung und Gesundheit',
        blocks: [
          { p: 'Die Teilnahme erfolgt auf eigene Verantwortung. Die Academy haftet nur für Schäden aus grober Fahrlässigkeit oder Absicht. Alle Teilnehmenden müssen selbst gegen Unfall und Haftpflicht versichert sein. Eltern müssen die Academy über gesundheitliche Probleme informieren, die den Sport betreffen.' },
        ],
      },
      {
        title: '15. Fotos und Videos',
        blocks: [
          { p: `Mit der Anmeldung sind erwachsene Teilnehmende und bei Kindern die Eltern oder die gesetzliche Vertretung einverstanden, dass die Academy in Lektionen, Camps, Turnieren und auf Reisen Fotos und Videos macht und auf ihrer Website und in den sozialen Medien (zum Beispiel Instagram) veröffentlicht. Wer nicht erscheinen möchte oder nicht möchte, dass das eigene Kind erscheint, kann dies jederzeit per E-Mail an ${EMAIL} mitteilen: Die Academy veröffentlicht dann keine weiteren Bilder und entfernt die bereits auf ihren eigenen Kanälen veröffentlichten.` },
        ],
      },
      {
        title: '16. Datenschutz (Schweizer revDSG)',
        blocks: [
          {
            ul: [
              `**Verantwortlich:** CAG Padel Academy GmbH, ${ADDRESS}. E-Mail: ${EMAIL}.`,
              '**Welche Daten:** Name, E-Mail, Telefon, Rechnungsadresse, Niveau, Buchungen, Rechnungen und Zahlungen. Bei **Kindern** die Daten, die die Eltern oder die gesetzliche Vertretung angeben: Name, Geburtsdatum, Niveau, optionales Profilfoto und Anmeldungen. Gesundheitsdaten, etwa ein Arztzeugnis, nur wenn die Kundin oder der Kunde sie angibt und nur für den jeweiligen Fall.',
              '**Zweck:** Verwaltung von Buchungen, Gruppen, Anmeldungen, Rechnungen und Zahlungen sowie Information über Änderungen.',
              '**Rechtsgrundlage:** der Vertrag, gesetzliche Pflichten (zum Beispiel Buchhaltung) und, wo nötig, die Einwilligung.',
              '**Dienstleister:** Supabase (Datenbank und Konten), Vercel (Hosting der Website), Bexio (Buchhaltung und Rechnungen) und ein E-Mail-Versanddienst. Einige können Daten ausserhalb der Schweiz bearbeiten, mit den gesetzlich verlangten Garantien.',
              '**Aufbewahrung:** solange die Geschäftsbeziehung dauert und das Gesetz es verlangt (zum Beispiel 10 Jahre für die Buchhaltung).',
              `**Ihre Rechte:** Auskunft, Berichtigung, Einschränkung und Löschung, per E-Mail an ${EMAIL}.`,
            ],
          },
        ],
      },
      {
        title: '17. Annahme',
        blocks: [
          { p: 'Mit der Bestätigung einer Buchung, einer Mitgliedschaft oder einer Anmeldung auf der Website bestätigt die Kundin oder der Kunde, diese Bedingungen einschliesslich der Absage- und der Datenschutzregeln gelesen zu haben und zu akzeptieren.' },
        ],
      },
      {
        title: '18. Recht und Gerichtsstand',
        blocks: [
          { p: 'Es gilt Schweizer Recht. Gerichtsstand ist der Sitz der Academy (Villmergen, Kanton Aargau).' },
        ],
      },
    ],
  },

  FR: {
    metaTitle: 'Conditions générales - AGC Padel Academy',
    metaDescription: 'Conditions générales, annulations, remboursements et protection des données de CAG Padel Academy GmbH.',
    title: 'Conditions générales',
    lead: 'Mentions légales, conditions générales, annulations, remboursements et protection des données de CAG Padel Academy GmbH.',
    backHome: 'Retour à l’accueil',
    backRegistration: 'Retour à l’inscription',
    updated: 'Dernière mise à jour : décembre 2026',
    print: 'Imprimer / Télécharger en PDF',
    sections: [
      {
        title: '1. Mentions légales (Impressum)',
        blocks: [
          {
            lines: [
              'CAG Padel Academy GmbH',
              `${ADDRESS}, Suisse`,
              `Téléphone : ${PHONE} · E-mail : ${EMAIL}`,
              'Représentant légal : Albert García Costa',
              `Numéro d’entreprise (IDE) : ${UID}`,
              'Inscrite au registre du commerce du canton d’Argovie.',
              'L’académie utilise la marque « AGC Padel Academy ».',
            ],
          },
        ],
      },
      {
        title: '2. Champ d’application',
        blocks: [
          { p: 'Ces conditions régissent la relation entre CAG Padel Academy GmbH (« l’Académie ») et toute personne qui réserve ou achète des cours, des abonnements, des programmes enfants, des camps, des voyages ou tout autre service de l’Académie, en ligne ou sur place. Pour les mineurs, le parent ou le représentant légal conclut le contrat et accepte ces conditions.' },
        ],
      },
      {
        title: '3. Services',
        blocks: [
          {
            ul: [
              '**Abonnements adultes :** une place fixe dans un groupe hebdomadaire, payée chaque mois.',
              '**Cours privés et cours à l’unité :** paiement par séance.',
              '**Junior Academy (enfants) :** programme semestriel, payé une fois par semestre.',
              '**Camps de vacances** et **voyages** (entraînements uniquement).',
            ],
          },
          { p: 'Les cours sont donnés en anglais, en allemand ou en espagnol, à Padel & Sports Villmergen (Durisolstrasse 3, Villmergen). Chaque réservation dépend des places disponibles et de la confirmation de l’Académie. L’Académie attribue le groupe selon le niveau et, pour les enfants, aussi selon l’âge.' },
        ],
      },
      {
        title: '4. Prix, factures et paiement',
        blocks: [
          {
            ul: [
              'Tous les prix sont en francs suisses (CHF).',
              'Tout se paie **sur facture de CAG Padel Academy GmbH**, par **virement bancaire** avec le code QR de la facture. L’Académie n’accepte pas les cartes et n’utilise pas de plateforme de paiement en ligne.',
              'La facture est envoyée par e-mail à la confirmation de la réservation ou de l’inscription.',
              'Les factures autres que les abonnements (cours à l’unité, semestres enfants, camps, voyages et vêtements) se paient **dans les 30 jours** suivant la date de facture. Les factures de **voyages** sont payables dans les 30 jours ou **7 jours avant l’arrivée, selon la première de ces dates**. Les rappels de paiement avant l’échéance sont gratuits. Si une facture n’est toujours pas payée après l’échéance, vous êtes en demeure et des **frais de rappel de CHF 20** s’ajoutent (une seule fois par facture impayée). À partir de cette date, l’Académie peut aussi demander l’**intérêt moratoire légal de 5 % par an** (art. 104 du Code des obligations) et recouvrer les montants impayés par voie de poursuite.',
            ],
          },
        ],
      },
      {
        title: '5. Abonnements adultes',
        blocks: [
          {
            ol: [
              'L’abonnement donne une place fixe dans un groupe hebdomadaire et se renouvelle automatiquement chaque mois.',
              'La facture de chaque mois est émise **le 1er de ce mois**.',
              '**Non-paiement :** chaque facture mensuelle se paie **au plus tard le dernier jour de ce mois**. Le 20, vous recevez un rappel gratuit. Si la facture n’est toujours pas payée le 1er du mois suivant, vous êtes en demeure et des **frais de rappel de CHF 20** s’ajoutent (une seule fois par facture impayée). À partir de cette date, l’Académie peut aussi demander l’**intérêt moratoire légal de 5 % par an** (art. 104 du Code des obligations). L’abonnement continue et les mois suivants sont facturés normalement jusqu’à sa résiliation. L’Académie peut suspendre l’abonnement jusqu’au paiement et recouvrer les montants impayés par voie de poursuite.',
              {
                text: '**Résiliation :** vous pouvez résilier depuis votre profil ou en prévenant l’Académie.',
                items: [
                  'Le préavis est d’**un mois complet** : quel que soit le jour de la résiliation, **le mois suivant est facturé** et votre place dure jusqu’à la fin de ce mois.',
                  'Exemple : si vous résiliez n’importe quel jour de décembre, janvier est facturé et février ne l’est pas. Si vous résiliez le 1er janvier, février est encore facturé.',
                ],
              },
              'Annuler une séance **ne** résilie **pas** l’abonnement.',
              '**Jours fériés et vacances :** les jours fériés du canton d’Argovie et les jours de vacances de l’Académie **ne sont pas facturés**. Ils sont déduits de la facture du mois.',
              '**Abonnements pour 1, 2 ou 3 personnes :** un prix mensuel fixe pour **4 entraînements par mois**. Le prix est le même que le mois compte 4 ou 5 semaines. Un jour férié n’est déduit que s’il reste moins de 4 entraînements ce mois-là.',
            ],
          },
        ],
      },
      {
        title: '6. Séances adultes manquées (rattrapages)',
        blocks: [
          {
            ol: [
              'Si vous annulez une séance **au moins 48 heures** à l’avance (exactement 48 heures compte aussi), vous recevez **toujours un rattrapage**.',
              'Si vous annulez moins de 48 heures à l’avance, vous recevez un rattrapage seulement avec un **certificat médical**. Si vous ne venez pas et qu’il n’y a pas de certificat médical, il n’y a pas de rattrapage.',
              'Un rattrapage expire **2 mois après la date de la séance manquée**. Celui qui expire le premier est utilisé en premier.',
              'Il ne vaut que pour une autre séance adaptée à votre niveau et avec une place libre. Il ne donne aucune priorité sur les autres joueurs.',
              'Il peut aussi servir pour un **cours privé**, en payant seulement la différence de prix.',
              'Il ne peut pas être échangé contre de l’argent.',
            ],
          },
        ],
      },
      {
        title: '7. Junior Academy (enfants)',
        blocks: [
          {
            ol: [
              '**Semestres :** de janvier à juillet et d’août à décembre. Pendant les vacances d’été, il n’y a pas de Junior Academy, seulement des camps.',
              'L’enfant rejoint un **groupe fixe, à jours fixes**, pour tout le semestre. Les jours ne peuvent pas être changés pendant le semestre.',
              'Vous choisissez **1, 2 ou 3 jours par semaine**, avec des séances de **60 ou 90 minutes**.',
              '**Prix :** payé **une seule fois par semestre**. Le prix est le prix par séance selon le tarif publié, multiplié par les séances réelles du semestre. Les vacances scolaires de Villmergen (Sportferien, Frühlingsferien, Herbstferien et les autres) et les jours fériés **ne sont jamais facturés**.',
              'Un enfant qui commence **en milieu de semestre** paie seulement les séances restantes jusqu’à la fin du semestre.',
              '**Séances manquées :** comme les jours sont fixes, les séances manquées **ne sont pas rattrapées**. Seulement dans des cas exceptionnels, comme une maladie avec certificat médical, l’Académie peut proposer un rattrapage dans le **même semestre**, dans un groupe du même niveau. Rien n’est reporté au semestre suivant.',
              '**Premier cours gratuit :** le premier cours d’essai de chaque enfant est gratuit. Seulement le premier.',
            ],
          },
        ],
      },
      {
        title: '8. Cours d’essai adultes',
        blocks: [
          { p: 'Un cours d’essai en groupe coûte **CHF 70** et n’est possible **qu’une seule fois par personne**. Un essai en cours privé, seul ou entre amis, coûte le prix normal de ce cours. Il ne donne pas de place fixe dans un groupe. L’Académie prête une raquette pour le cours d’essai.' },
        ],
      },
      {
        title: '9. Camps de vacances',
        blocks: [
          {
            ol: [
              'Les places sont limitées. Quand un camp est complet, l’enfant peut être inscrit sur une **liste d’attente**, qui ne réserve pas de place. Si une place se libère, l’Académie prévient les familles dans l’ordre d’inscription.',
              'L’inscription crée une facture.',
              'Tant que la facture n’est pas payée, le parent peut **annuler l’inscription** sur le site et la place est libérée.',
              '**Une fois payé, un camp n’est pas remboursé.** Seulement dans des cas exceptionnels, comme une maladie avec certificat médical, l’Académie peut rembourser le **montant total**. Il n’y a jamais de remboursement partiel.',
            ],
          },
        ],
      },
      {
        title: '10. Voyages',
        blocks: [
          {
            ol: [
              'Le prix d’un voyage comprend **uniquement les entraînements et les matchs**. **L’hôtel, le vol, la voiture, les repas et l’assurance ne sont pas inclus** : chaque participant les choisit, les réserve et les paie directement auprès des entreprises concernées. Les liens du site ne sont que des suggestions ; l’Académie n’est pas partie à ces réservations.',
              'Chaque voyage a un **nombre minimum de participants** et une **date de décision**, indiqués à l’inscription. L’inscription occupe une place, mais **rien n’est encore à payer**. Si le minimum n’est pas atteint à la fin de la date de décision, le voyage est annulé et personne ne paie. **Ne réservez pas votre voyage avant que l’Académie l’ait confirmé.**',
              '**Avant la confirmation**, vous pouvez vous désinscrire sur le site sans frais. À la confirmation, l’Académie envoie la facture du montant total. Elle est payable dans les 30 jours ou 7 jours avant l’arrivée, selon la première de ces dates.',
              '**Dès la confirmation, l’inscription ne peut pas être annulée et n’est pas remboursée.** Seulement en cas de maladie ou de blessure avec **certificat médical**, l’Académie rembourse le prix total de cette personne.',
              'Un participant qui ne peut pas voyager peut **céder sa place à une autre personne** qui remplit les conditions, sans frais supplémentaires. L’Académie doit en être informée avant le voyage.',
              'Si **l’Académie annule** un voyage, elle rembourse **tout ce qui a été payé à l’Académie**. Si elle change les dates, ou utilise un club qui n’avait pas été annoncé, vous pouvez vous désinscrire dans le délai indiqué et être remboursé intégralement.',
              'Selon le nombre de participants, les entraînements ont lieu dans l’un des deux clubs annoncés pour le voyage. En cas de **mauvais temps**, l’Académie déplace la séance dans un club couvert proche ou à un autre moment ; les participants s’y rendent eux-mêmes. Si une séance ne peut pas du tout avoir lieu, la part du prix de ces heures est remboursée.',
              'Les **mineurs** ne peuvent participer qu’avec un adulte responsable, désigné par son nom, qui reste pendant tout le voyage.',
            ],
          },
        ],
      },
      {
        title: '11. Remboursements',
        blocks: [
          { p: 'L’argent n’est remboursé que dans les cas prévus par ces conditions : cas exceptionnels avec certificat médical pour les camps et les voyages, voyages annulés ou modifiés de façon importante par l’Académie, et séances d’un voyage qui n’ont pas pu avoir lieu. Dans tous les autres cas, **aucun argent n’est remboursé**. Les rattrapages ne peuvent pas être échangés contre de l’argent.' },
        ],
      },
      {
        title: '12. Horaires, groupes et entraîneurs',
        blocks: [
          { p: 'L’Académie peut changer les horaires, les groupes ou les entraîneurs pour des raisons d’organisation et prévient à l’avance chaque fois que possible.' },
        ],
      },
      {
        title: '13. Comportement et exclusion',
        blocks: [
          { p: 'L’Académie peut suspendre ou exclure un joueur en cas de mauvais comportement, de non-paiement ou de non-respect de ces conditions.' },
        ],
      },
      {
        title: '14. Responsabilité et santé',
        blocks: [
          { p: 'La participation se fait sous la propre responsabilité du joueur. L’Académie ne répond que des dommages causés par une négligence grave ou intentionnellement. Chaque joueur doit avoir sa propre assurance accidents et responsabilité civile. Les parents doivent informer l’Académie de tout problème de santé qui touche la pratique du sport.' },
        ],
      },
      {
        title: '15. Photos et vidéos',
        blocks: [
          { p: `En s’inscrivant, les joueurs adultes, et les parents ou représentants légaux pour les enfants, acceptent que l’Académie prenne des photos et des vidéos pendant les cours, camps, tournois et voyages et les publie sur son site et sur ses réseaux sociaux (par exemple Instagram). Toute personne qui ne veut pas apparaître, ou ne veut pas que son enfant apparaisse, peut le demander à tout moment par e-mail à ${EMAIL} : l’Académie ne publiera plus d’images d’elle et retirera celles déjà publiées sur ses propres canaux.` },
        ],
      },
      {
        title: '16. Protection des données (nLPD suisse)',
        blocks: [
          {
            ul: [
              `**Responsable :** CAG Padel Academy GmbH, ${ADDRESS}. E-mail : ${EMAIL}.`,
              '**Données traitées :** nom, e-mail, téléphone, adresse de facturation, niveau, réservations, factures et paiements. Pour les **enfants**, les données données par le parent ou le représentant légal : nom, date de naissance, niveau, photo de profil facultative et inscriptions. Des données de santé, comme un certificat médical, seulement si le client les donne et seulement pour son cas.',
              '**Finalité :** gérer les réservations, groupes, inscriptions, factures et paiements, et informer des changements.',
              '**Base légale :** le contrat, les obligations légales (par exemple comptables) et le consentement lorsque nécessaire.',
              '**Prestataires :** Supabase (base de données et comptes), Vercel (hébergement du site), Bexio (comptabilité et factures) et un service d’envoi d’e-mails. Certains peuvent traiter des données hors de Suisse, avec les garanties exigées par la loi.',
              '**Conservation :** les données sont gardées pendant la relation et aussi longtemps que la loi l’exige (par exemple 10 ans pour la comptabilité).',
              `**Vos droits :** accès, rectification, limitation et effacement, en écrivant à ${EMAIL}.`,
            ],
          },
        ],
      },
      {
        title: '17. Acceptation',
        blocks: [
          { p: 'En confirmant une réservation, un abonnement ou une inscription sur le site, le client confirme avoir lu et accepter ces conditions, y compris la politique d’annulation et la politique de protection des données.' },
        ],
      },
      {
        title: '18. Droit et for',
        blocks: [
          { p: 'Le droit suisse s’applique. For compétent : le siège de l’Académie (Villmergen, canton d’Argovie).' },
        ],
      },
    ],
  },

  IT: {
    metaTitle: 'Condizioni generali - AGC Padel Academy',
    metaDescription: 'Condizioni generali, cancellazioni, rimborsi e protezione dei dati di CAG Padel Academy GmbH.',
    title: 'Condizioni generali',
    lead: 'Note legali, condizioni generali, cancellazioni, rimborsi e protezione dei dati di CAG Padel Academy GmbH.',
    backHome: 'Torna alla home',
    backRegistration: 'Torna all’iscrizione',
    updated: 'Ultimo aggiornamento: dicembre 2026',
    print: 'Stampa / Scarica in PDF',
    sections: [
      {
        title: '1. Note legali (Impressum)',
        blocks: [
          {
            lines: [
              'CAG Padel Academy GmbH',
              `${ADDRESS}, Svizzera`,
              `Telefono: ${PHONE} · Email: ${EMAIL}`,
              'Rappresentante legale: Albert García Costa',
              `Numero d’impresa (IDI): ${UID}`,
              'Iscritta nel registro di commercio del Cantone di Argovia.',
              'L’accademia usa il marchio «AGC Padel Academy».',
            ],
          },
        ],
      },
      {
        title: '2. Ambito',
        blocks: [
          { p: 'Queste condizioni regolano il rapporto tra CAG Padel Academy GmbH («l’Accademia») e chiunque prenoti o acquisti lezioni, abbonamenti, programmi per bambini, campi, viaggi o qualsiasi altro servizio dell’Accademia, online o di persona. Per i minori, il contratto è concluso e queste condizioni sono accettate dal genitore o dal rappresentante legale.' },
        ],
      },
      {
        title: '3. Servizi',
        blocks: [
          {
            ul: [
              '**Abbonamenti adulti:** un posto fisso in un gruppo settimanale, pagato ogni mese.',
              '**Lezioni private e lezioni singole:** pagamento per lezione.',
              '**Junior Academy (bambini):** programma semestrale, pagato una volta per semestre.',
              '**Campi di vacanza** e **viaggi** (solo gli allenamenti).',
            ],
          },
          { p: 'Le lezioni si tengono in inglese, tedesco o spagnolo presso Padel & Sports Villmergen (Durisolstrasse 3, Villmergen). Ogni prenotazione dipende dai posti disponibili e dalla conferma dell’Accademia. L’Accademia assegna il gruppo in base al livello e, per i bambini, anche all’età.' },
        ],
      },
      {
        title: '4. Prezzi, fatture e pagamenti',
        blocks: [
          {
            ul: [
              'Tutti i prezzi sono in franchi svizzeri (CHF).',
              'Tutto si paga **con fattura di CAG Padel Academy GmbH**, tramite **bonifico bancario** con il codice QR della fattura. L’Accademia non accetta carte e non usa piattaforme di pagamento online.',
              'La fattura viene inviata per email alla conferma della prenotazione o dell’iscrizione.',
              'Le fatture diverse dagli abbonamenti (lezioni singole, semestri bambini, campi, viaggi e abbigliamento) si pagano **entro 30 giorni** dalla data della fattura. Le fatture dei **viaggi** scadono dopo 30 giorni o **7 giorni prima dell’arrivo, a seconda di quale data viene prima**. I promemoria di pagamento prima della scadenza sono gratuiti. Se dopo la scadenza una fattura non è ancora pagata, sei in mora e si aggiungono **spese di sollecito di CHF 20** (una sola volta per fattura non pagata). Da quella data l’Accademia può anche chiedere l’**interesse di mora legale del 5 % annuo** (art. 104 del Codice delle obbligazioni) e recuperare gli importi non pagati tramite esecuzione.',
            ],
          },
        ],
      },
      {
        title: '5. Abbonamenti adulti',
        blocks: [
          {
            ol: [
              'L’abbonamento dà un posto fisso in un gruppo settimanale e si rinnova automaticamente ogni mese.',
              'La fattura di ogni mese viene emessa **il 1° di quel mese**.',
              '**Mancato pagamento:** ogni fattura mensile si paga **entro l’ultimo giorno di quel mese**. Il 20 ricevi un promemoria gratuito. Se la fattura non è ancora pagata il 1° del mese successivo, sei in mora e si aggiungono **spese di sollecito di CHF 20** (una sola volta per fattura non pagata). Da quella data l’Accademia può anche chiedere l’**interesse di mora legale del 5 % annuo** (art. 104 del Codice delle obbligazioni). L’abbonamento continua e i mesi successivi vengono fatturati normalmente fino alla disdetta. L’Accademia può sospendere l’abbonamento fino al pagamento e recuperare gli importi non pagati tramite esecuzione.',
              {
                text: '**Disdetta:** puoi disdire dal tuo profilo o avvisando l’Accademia.',
                items: [
                  'Il preavviso è di **un mese intero**: in qualunque giorno disdici, **il mese successivo viene fatturato** e il tuo posto dura fino alla fine di quel mese.',
                  'Esempio: se disdici in qualsiasi giorno di dicembre, gennaio viene fatturato e febbraio no. Se disdici il 1° gennaio, febbraio viene ancora fatturato.',
                ],
              },
              'Annullare una singola lezione **non** disdice l’abbonamento.',
              '**Festivi e vacanze:** i giorni festivi del Cantone di Argovia e i giorni di vacanza dell’Accademia **non si pagano**. Vengono tolti dalla fattura del mese.',
              '**Abbonamenti per 1, 2 o 3 persone:** un prezzo mensile fisso per **4 allenamenti al mese**. Il prezzo è lo stesso se il mese ha 4 o 5 settimane. Un giorno festivo viene tolto dalla fattura solo se quel mese restano meno di 4 allenamenti.',
            ],
          },
        ],
      },
      {
        title: '6. Lezioni adulti perse (recuperi)',
        blocks: [
          {
            ol: [
              'Se annulli una lezione **almeno 48 ore** prima (esattamente 48 ore vale anche), ricevi **sempre un recupero**.',
              'Se annulli meno di 48 ore prima, ricevi un recupero solo con un **certificato medico**. Se non ti presenti e non c’è un certificato medico, non c’è recupero.',
              'Un recupero scade **2 mesi dopo la data della lezione persa**. Si usa prima quello che scade prima.',
              'Vale solo per un’altra lezione adatta al tuo livello e con un posto libero. Non dà priorità sugli altri giocatori.',
              'Si può usare anche per una **lezione privata**, pagando solo la differenza di prezzo.',
              'Non si può cambiare in denaro.',
            ],
          },
        ],
      },
      {
        title: '7. Junior Academy (bambini)',
        blocks: [
          {
            ol: [
              '**Semestri:** da gennaio a luglio e da agosto a dicembre. Durante le vacanze estive non c’è Junior Academy, solo campi.',
              'Il bambino entra in un **gruppo fisso, in giorni fissi**, per tutto il semestre. I giorni non si possono cambiare durante il semestre.',
              'Si scelgono **1, 2 o 3 giorni a settimana**, con lezioni di **60 o 90 minuti**.',
              '**Prezzo:** si paga **una sola volta per semestre**. Il prezzo è il prezzo per lezione secondo la tariffa pubblicata, moltiplicato per le lezioni reali del semestre. Le vacanze scolastiche di Villmergen (Sportferien, Frühlingsferien, Herbstferien e le altre) e i giorni festivi **non si pagano mai**.',
              'Un bambino che inizia **a metà semestre** paga solo le lezioni che restano fino alla fine del semestre.',
              '**Lezioni perse:** poiché i giorni sono fissi, le lezioni perse **non si recuperano**. Solo in casi eccezionali, come una malattia con certificato medico, l’Accademia può offrire un recupero nello **stesso semestre**, in un gruppo dello stesso livello. Niente passa al semestre successivo.',
              '**Prima lezione gratuita:** la prima lezione di prova di ogni bambino è gratuita. Solo la prima.',
            ],
          },
        ],
      },
      {
        title: '8. Lezioni di prova adulti',
        blocks: [
          { p: 'Una lezione di prova in gruppo costa **CHF 70** e si può fare **una sola volta per persona**. Una prova come lezione privata, da soli o con amici, costa il prezzo normale di quella lezione. Non dà un posto fisso in un gruppo. L’Accademia presta la racchetta per la lezione di prova.' },
        ],
      },
      {
        title: '9. Campi di vacanza',
        blocks: [
          {
            ol: [
              'I posti sono limitati. Quando un campo è pieno, il bambino può essere messo in una **lista d’attesa**, che non riserva un posto. Se si libera un posto, l’Accademia avvisa le famiglie in ordine di iscrizione.',
              'L’iscrizione genera una fattura.',
              'Finché la fattura non è pagata, il genitore può **annullare l’iscrizione** dal sito e il posto si libera.',
              '**Una volta pagato, il campo non viene rimborsato.** Solo in casi eccezionali, come una malattia con certificato medico, l’Accademia può rimborsare l’**importo totale**. Non ci sono mai rimborsi parziali.',
            ],
          },
        ],
      },
      {
        title: '10. Viaggi',
        blocks: [
          {
            ol: [
              'Il prezzo di un viaggio comprende **solo gli allenamenti e le partite**. **Hotel, volo, auto, pasti e assicurazione non sono inclusi**: ogni partecipante li sceglie, li prenota e li paga direttamente alle aziende interessate. I link sul sito sono solo suggerimenti; l’Accademia non è parte di queste prenotazioni.',
              'Ogni viaggio ha un **numero minimo di partecipanti** e una **data di decisione**, indicati all’iscrizione. L’iscrizione occupa un posto, ma **non c’è ancora nulla da pagare**. Se entro la fine della data di decisione il minimo non è raggiunto, il viaggio viene annullato e nessuno paga. **Non prenotare il tuo viaggio finché l’Accademia non lo ha confermato.**',
              '**Prima della conferma** puoi ritirarti sul sito senza costi. Alla conferma l’Accademia invia la fattura dell’importo totale. Scade dopo 30 giorni o 7 giorni prima dell’arrivo, a seconda di quale data viene prima.',
              '**Dalla conferma l’iscrizione non si può annullare e non viene rimborsata.** Solo in caso di malattia o infortunio con **certificato medico** l’Accademia rimborsa il prezzo intero di quella persona.',
              'Un partecipante che non può viaggiare può **cedere il posto a un’altra persona** che soddisfa le condizioni, senza costi aggiuntivi. L’Accademia va avvisata prima del viaggio.',
              'Se **l’Accademia annulla** un viaggio, rimborsa **tutto ciò che le è stato pagato**. Se cambia le date, o usa un club che non era stato annunciato, puoi ritirarti entro il termine indicato e ricevere il rimborso completo.',
              'A seconda del numero di partecipanti, gli allenamenti si svolgono in uno dei due club annunciati per il viaggio. In caso di **maltempo** l’Accademia sposta la sessione in un club coperto vicino o a un altro orario; i partecipanti ci vanno per conto proprio. Se una sessione non si può proprio fare, si rimborsa la parte del prezzo di quelle ore.',
              'I **minorenni** possono partecipare solo con un adulto responsabile, indicato per nome, che resta per tutto il viaggio.',
            ],
          },
        ],
      },
      {
        title: '11. Rimborsi',
        blocks: [
          { p: 'Il denaro si rimborsa solo nei casi previsti da queste condizioni: casi eccezionali con certificato medico per campi e viaggi, viaggi annullati o modificati in modo importante dall’Accademia, e sessioni di un viaggio che non si sono potute tenere. In tutti gli altri casi **non si rimborsa denaro**. I recuperi non si possono cambiare in denaro.' },
        ],
      },
      {
        title: '12. Orari, gruppi e allenatori',
        blocks: [
          { p: 'L’Accademia può cambiare orari, gruppi o allenatori per motivi organizzativi e avviserà in anticipo ogni volta che è possibile.' },
        ],
      },
      {
        title: '13. Comportamento ed esclusione',
        blocks: [
          { p: 'L’Accademia può sospendere o escludere un giocatore in caso di cattivo comportamento, mancato pagamento o violazione di queste condizioni.' },
        ],
      },
      {
        title: '14. Responsabilità e salute',
        blocks: [
          { p: 'La partecipazione avviene sotto la propria responsabilità. L’Accademia risponde solo dei danni causati con colpa grave o intenzionalmente. Ogni giocatore deve avere una propria assicurazione infortuni e di responsabilità civile. I genitori devono informare l’Accademia di qualsiasi problema di salute che riguardi la pratica dello sport.' },
        ],
      },
      {
        title: '15. Foto e video',
        blocks: [
          { p: `Con l’iscrizione, i giocatori adulti, e i genitori o rappresentanti legali per i bambini, accettano che l’Accademia faccia foto e video durante lezioni, campi, tornei e viaggi e li pubblichi sul suo sito e sui suoi social (per esempio Instagram). Chi non vuole comparire, o non vuole che compaia il proprio figlio o la propria figlia, può chiederlo in qualsiasi momento per email a ${EMAIL}: l’Accademia non pubblicherà più sue immagini e toglierà quelle già pubblicate sui propri canali.` },
        ],
      },
      {
        title: '16. Protezione dei dati (nLPD svizzera)',
        blocks: [
          {
            ul: [
              `**Titolare:** CAG Padel Academy GmbH, ${ADDRESS}. Email: ${EMAIL}.`,
              '**Dati trattati:** nome, email, telefono, indirizzo di fatturazione, livello, prenotazioni, fatture e pagamenti. Per i **bambini**, i dati forniti dal genitore o dal rappresentante legale: nome, data di nascita, livello, foto profilo facoltativa e iscrizioni. Dati sulla salute, come un certificato medico, solo se li fornisce il cliente e solo per il suo caso.',
              '**Scopo:** gestire prenotazioni, gruppi, iscrizioni, fatture e pagamenti, e informare sui cambiamenti.',
              '**Base giuridica:** il contratto, gli obblighi di legge (per esempio contabili) e il consenso quando serve.',
              '**Fornitori:** Supabase (banca dati e account), Vercel (hosting del sito), Bexio (contabilità e fatture) e un servizio di invio email. Alcuni possono trattare dati fuori dalla Svizzera, con le garanzie richieste dalla legge.',
              '**Conservazione:** i dati si conservano finché dura il rapporto e per quanto richiede la legge (per esempio 10 anni per la contabilità).',
              `**I tuoi diritti:** accesso, rettifica, limitazione e cancellazione, scrivendo a ${EMAIL}.`,
            ],
          },
        ],
      },
      {
        title: '17. Accettazione',
        blocks: [
          { p: 'Confermando una prenotazione, un abbonamento o un’iscrizione sul sito, il cliente conferma di aver letto e di accettare queste condizioni, compresa la politica di cancellazione e quella di protezione dei dati.' },
        ],
      },
      {
        title: '18. Diritto e foro',
        blocks: [
          { p: 'Si applica il diritto svizzero. Foro competente: la sede dell’Accademia (Villmergen, Cantone di Argovia).' },
        ],
      },
    ],
  },
};

export const termsFor = (code) => TERMS[code] || TERMS.EN;
