/**
 * "We received your clothing order" emails (feature 017, owner decision 2026-12-16):
 * placed, updated and cancelled, in the five website languages (German fallback).
 */

import { clothingCopy } from './clothing-copy.ts';
import type { RenderedEmail } from '../billing/mailer.ts';

export type OrderEmailKind = 'placed' | 'updated' | 'cancelled';

export interface OrderEmailItem {
  slot: string;
  garment: string;
  size: string;
}

export interface OrderEmailLine {
  kind: 'pack' | 'single';
  cut: string;
  recipient_name: string;
  unit_price: number | string;
  items: OrderEmailItem[];
}

/** Shape returned by the SQL function clothing_order_for_email. */
export interface OrderForEmail {
  id: string;
  round_name: string;
  client_id: string;
  status: 'ordered' | 'cancelled';
  state: string;
  total: number | string;
  lines: OrderEmailLine[];
  language: string | null;
  client_email: string | null;
  client_first_name: string | null;
  client_name: string | null;
}

const PAGE_URL = 'https://agcpadelacademy.com/new/clothing';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const wrap = (body: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">${body}<p style="color:#666;font-size:12px">AGC Padel Academy · CAG Padel Academy GmbH</p></div>`;

interface Texts {
  years: string;
  single: string;
  subject: Record<OrderEmailKind, (round: string) => string>;
  hello: (name: string) => string;
  intro: Record<OrderEmailKind, (round: string) => string>;
  total: string;
  nothingToPay: string;
  changeUntilClosed: string;
  link: string;
}

const T: Record<string, Texts> = {
  DE: {
    years: 'J.',
    single: 'Einzelteil',
    subject: {
      placed: (r) => `Deine AGC Kleiderbestellung ist eingegangen – ${r}`,
      updated: (r) => `Deine AGC Kleiderbestellung wurde geändert – ${r}`,
      cancelled: (r) => `Deine AGC Kleiderbestellung wurde storniert – ${r}`,
    },
    hello: (n) => `Hallo ${n},`,
    intro: {
      placed: (r) => `vielen Dank! Wir haben deine Bestellung der AGC Kollektion (${r}) erhalten:`,
      updated: (r) => `deine Bestellung der AGC Kollektion (${r}) wurde geändert. So sieht sie jetzt aus:`,
      cancelled: (r) => `deine Bestellung der AGC Kollektion (${r}) wurde storniert. Du musst nichts bezahlen.`,
    },
    total: 'Total',
    nothingToPay: 'Jetzt ist nichts zu bezahlen. Wenn die Kleidung da ist, erhältst du die Rechnung per E-Mail (auch unter „Meine Zahlungen“). Bitte bezahle sie, bevor du die Kleidung in der Akademie abholst.',
    changeUntilClosed: 'Solange die Bestellrunde offen ist, kannst du die Bestellung auf der Website ändern oder stornieren:',
    link: 'AGC Kleidung',
  },
  EN: {
    years: 'y.',
    single: 'Single piece',
    subject: {
      placed: (r) => `We received your AGC clothing order – ${r}`,
      updated: (r) => `Your AGC clothing order was changed – ${r}`,
      cancelled: (r) => `Your AGC clothing order was cancelled – ${r}`,
    },
    hello: (n) => `Hello ${n},`,
    intro: {
      placed: (r) => `thank you! We received your AGC clothing order (${r}):`,
      updated: (r) => `your AGC clothing order (${r}) was changed. This is how it looks now:`,
      cancelled: (r) => `your AGC clothing order (${r}) was cancelled. You do not need to pay anything.`,
    },
    total: 'Total',
    nothingToPay: 'Nothing to pay now. When the clothing arrives you receive the invoice by email (also under "My Payments"). Please pay it before picking the clothing up at the academy.',
    changeUntilClosed: 'While the ordering round is open you can change or cancel your order on the website:',
    link: 'AGC clothing',
  },
  ES: {
    years: 'a.',
    single: 'Pieza suelta',
    subject: {
      placed: (r) => `Hemos recibido tu pedido de ropa AGC – ${r}`,
      updated: (r) => `Tu pedido de ropa AGC ha cambiado – ${r}`,
      cancelled: (r) => `Tu pedido de ropa AGC ha sido cancelado – ${r}`,
    },
    hello: (n) => `Hola ${n}:`,
    intro: {
      placed: (r) => `¡gracias! Hemos recibido tu pedido de ropa AGC (${r}):`,
      updated: (r) => `tu pedido de ropa AGC (${r}) ha cambiado. Así queda ahora:`,
      cancelled: (r) => `tu pedido de ropa AGC (${r}) ha sido cancelado. No tienes que pagar nada.`,
    },
    total: 'Total',
    nothingToPay: 'Ahora no tienes que pagar nada. Cuando llegue la ropa recibirás la factura por correo (también en «Mis pagos»). Págala antes de recoger la ropa en la academia.',
    changeUntilClosed: 'Mientras la tanda de pedidos esté abierta, puedes cambiar o cancelar tu pedido en la web:',
    link: 'Ropa AGC',
  },
  FR: {
    years: 'ans',
    single: 'Pièce à l’unité',
    subject: {
      placed: (r) => `Nous avons reçu ta commande de vêtements AGC – ${r}`,
      updated: (r) => `Ta commande de vêtements AGC a été modifiée – ${r}`,
      cancelled: (r) => `Ta commande de vêtements AGC a été annulée – ${r}`,
    },
    hello: (n) => `Bonjour ${n},`,
    intro: {
      placed: (r) => `merci ! Nous avons reçu ta commande de vêtements AGC (${r}) :`,
      updated: (r) => `ta commande de vêtements AGC (${r}) a été modifiée. Voici la nouvelle version :`,
      cancelled: (r) => `ta commande de vêtements AGC (${r}) a été annulée. Tu n’as rien à payer.`,
    },
    total: 'Total',
    nothingToPay: 'Rien à payer maintenant. À l’arrivée des vêtements, tu reçois la facture par e-mail (aussi dans « Mes paiements »). Merci de la payer avant de récupérer les vêtements à l’académie.',
    changeUntilClosed: 'Tant que la série de commandes est ouverte, tu peux modifier ou annuler ta commande sur le site :',
    link: 'Vêtements AGC',
  },
  IT: {
    years: 'a.',
    single: 'Capo singolo',
    subject: {
      placed: (r) => `Abbiamo ricevuto il tuo ordine di abbigliamento AGC – ${r}`,
      updated: (r) => `Il tuo ordine di abbigliamento AGC è stato modificato – ${r}`,
      cancelled: (r) => `Il tuo ordine di abbigliamento AGC è stato annullato – ${r}`,
    },
    hello: (n) => `Ciao ${n},`,
    intro: {
      placed: (r) => `grazie! Abbiamo ricevuto il tuo ordine di abbigliamento AGC (${r}):`,
      updated: (r) => `il tuo ordine di abbigliamento AGC (${r}) è stato modificato. Ecco come è ora:`,
      cancelled: (r) => `il tuo ordine di abbigliamento AGC (${r}) è stato annullato. Non devi pagare nulla.`,
    },
    total: 'Totale',
    nothingToPay: 'Ora non devi pagare nulla. Quando arriva l’abbigliamento ricevi la fattura via email (anche in «I miei pagamenti»). Pagala prima di ritirarlo in accademia.',
    changeUntilClosed: 'Finché il turno di ordini è aperto, puoi modificare o annullare l’ordine sul sito:',
    link: 'Abbigliamento AGC',
  },
};

const lang = (language: string | null | undefined) => {
  const code = String(language ?? '').toUpperCase();
  return T[code] ? code : 'DE';
};

const chf = (v: number | string) => `CHF ${Number(v ?? 0).toFixed(2)}`;

/** Children's cuts use age sizes ("10" → "10 J."); letters stay as they are (adult XS/S on a child). */
function sizeText(size: string, cut: string, years: string): string {
  return (cut === 'boys' || cut === 'girls') && /^\d+$/.test(size) ? `${size} ${years}` : size;
}

export function lineText(line: OrderEmailLine, language: string | null): string {
  const code = lang(language);
  const t = T[code];
  const c = clothingCopy(code);
  const cut = c.cuts[line.cut] ?? line.cut;
  const items = line.items
    .map((i) => `${c.garments[i.garment] ?? i.garment} ${sizeText(i.size, line.cut, t.years)}`)
    .join(', ');
  const head = line.kind === 'pack' ? `${c.pack} ${cut}` : `${t.single} ${cut}`;
  return `${head} – ${line.recipient_name}: ${items}`;
}

export function orderEmailSubject(order: OrderForEmail, kind: OrderEmailKind): string {
  return T[lang(order.language)].subject[kind](order.round_name);
}

export function orderEmail(order: OrderForEmail, kind: OrderEmailKind): RenderedEmail {
  const t = T[lang(order.language)];
  const name = (order.client_first_name || order.client_name || '').trim();
  const parts = [`<p>${esc(t.hello(name))}</p>`, `<p>${esc(t.intro[kind](order.round_name))}</p>`];
  if (kind !== 'cancelled') {
    const rows = order.lines
      .map((l) => `<li>${esc(lineText(l, order.language))} – ${esc(chf(l.unit_price))}</li>`)
      .join('');
    parts.push(`<ul>${rows}</ul>`);
    parts.push(`<p><strong>${esc(t.total)}: ${esc(chf(order.total))}</strong></p>`);
    parts.push(`<p>${esc(t.nothingToPay)}</p>`);
    parts.push(`<p>${esc(t.changeUntilClosed)} <a href="${PAGE_URL}">${esc(t.link)}</a></p>`);
  }
  return { subject: orderEmailSubject(order, kind), html: wrap(parts.join('')) };
}
