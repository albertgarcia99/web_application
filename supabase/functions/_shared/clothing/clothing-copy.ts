/**
 * Texts for AGC clothing invoices and the "your clothing has arrived" email
 * (feature 017), in the five website languages. Unknown languages fall back to German.
 */

export interface ClothingCopy {
  cuts: Record<string, string>;
  garments: Record<string, string>;
  pack: string;
  invoiceTitle: (round: string) => string;
  arrivedSubject: (documentNr: string) => string;
  arrivedHtml: (p: { name: string; round: string; total: string; documentNr: string }) => string;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const wrap = (body: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">${body}<p style="color:#666;font-size:12px">AGC Padel Academy · CAG Padel Academy GmbH</p></div>`;

const DE: ClothingCopy = {
  cuts: { men: 'Herren', women: 'Damen', boys: 'Jungen', girls: 'Mädchen' },
  garments: { tshirt: 'T-Shirt', tanktop: 'Tanktop', hoodie: 'Hoodie', trousers: 'Lange Hose', leggings: 'Leggings', shorts: 'Padel-Shorts', skirt: 'Padel-Rock' },
  pack: 'Pack',
  invoiceTitle: (r) => `AGC Kleidung – ${r}`,
  arrivedSubject: (nr) => `Deine AGC Kleidung ist da – Rechnung ${nr}`,
  arrivedHtml: (p) => wrap(`<p>Hallo ${esc(p.name)},</p><p>deine Bestellung der AGC Kollektion (${esc(p.round)}) ist angekommen.</p><p>Im Anhang findest du die Rechnung ${esc(p.documentNr)} über CHF ${esc(p.total)}. Bitte bezahle sie mit dem QR-Einzahlungsschein. Nach der Zahlung kannst du die Kleidung in der Akademie abholen.</p><p>Die Rechnung findest du auch auf der Website unter „Meine Zahlungen“.</p>`),
};

const EN: ClothingCopy = {
  cuts: { men: 'Men', women: 'Women', boys: 'Boys', girls: 'Girls' },
  garments: { tshirt: 'T-shirt', tanktop: 'Tank top', hoodie: 'Hoodie', trousers: 'Long trousers', leggings: 'Leggings', shorts: 'Padel shorts', skirt: 'Padel skirt' },
  pack: 'Pack',
  invoiceTitle: (r) => `AGC clothing – ${r}`,
  arrivedSubject: (nr) => `Your AGC clothing has arrived – invoice ${nr}`,
  arrivedHtml: (p) => wrap(`<p>Hello ${esc(p.name)},</p><p>your AGC clothing order (${esc(p.round)}) has arrived.</p><p>Attached is invoice ${esc(p.documentNr)} for CHF ${esc(p.total)}. Please pay it with the QR slip. Once it is paid you can pick the clothing up at the academy.</p><p>You also find the invoice on the website under "My Payments".</p>`),
};

const ES: ClothingCopy = {
  cuts: { men: 'Hombre', women: 'Mujer', boys: 'Niño', girls: 'Niña' },
  garments: { tshirt: 'Camiseta', tanktop: 'Camiseta de tirantes', hoodie: 'Sudadera', trousers: 'Pantalón largo', leggings: 'Mallas', shorts: 'Short de pádel', skirt: 'Falda de pádel' },
  pack: 'Pack',
  invoiceTitle: (r) => `Ropa AGC – ${r}`,
  arrivedSubject: (nr) => `Tu ropa AGC ha llegado – factura ${nr}`,
  arrivedHtml: (p) => wrap(`<p>Hola ${esc(p.name)}:</p><p>tu pedido de ropa AGC (${esc(p.round)}) ha llegado.</p><p>Te adjuntamos la factura ${esc(p.documentNr)} de CHF ${esc(p.total)}. Págala con el código QR. Cuando esté pagada, puedes recoger la ropa en la academia.</p><p>También encontrarás la factura en la web, en «Mis pagos».</p>`),
};

const FR: ClothingCopy = {
  cuts: { men: 'Hommes', women: 'Femmes', boys: 'Garçons', girls: 'Filles' },
  garments: { tshirt: 'T-shirt', tanktop: 'Débardeur', hoodie: 'Sweat à capuche', trousers: 'Pantalon long', leggings: 'Leggings', shorts: 'Short de padel', skirt: 'Jupe de padel' },
  pack: 'Pack',
  invoiceTitle: (r) => `Vêtements AGC – ${r}`,
  arrivedSubject: (nr) => `Tes vêtements AGC sont arrivés – facture ${nr}`,
  arrivedHtml: (p) => wrap(`<p>Bonjour ${esc(p.name)},</p><p>ta commande de vêtements AGC (${esc(p.round)}) est arrivée.</p><p>Tu trouveras ci-joint la facture ${esc(p.documentNr)} de CHF ${esc(p.total)}. Merci de la payer avec le bulletin QR. Une fois payée, tu peux récupérer les vêtements à l'académie.</p><p>La facture est aussi disponible sur le site, sous « Mes paiements ».</p>`),
};

const IT: ClothingCopy = {
  cuts: { men: 'Uomo', women: 'Donna', boys: 'Bambino', girls: 'Bambina' },
  garments: { tshirt: 'T-shirt', tanktop: 'Canotta', hoodie: 'Felpa con cappuccio', trousers: 'Pantaloni lunghi', leggings: 'Leggings', shorts: 'Pantaloncini da padel', skirt: 'Gonna da padel' },
  pack: 'Pack',
  invoiceTitle: (r) => `Abbigliamento AGC – ${r}`,
  arrivedSubject: (nr) => `Il tuo abbigliamento AGC è arrivato – fattura ${nr}`,
  arrivedHtml: (p) => wrap(`<p>Ciao ${esc(p.name)},</p><p>il tuo ordine di abbigliamento AGC (${esc(p.round)}) è arrivato.</p><p>In allegato trovi la fattura ${esc(p.documentNr)} di CHF ${esc(p.total)}. Pagala con la polizza QR. Dopo il pagamento puoi ritirare l'abbigliamento in accademia.</p><p>Trovi la fattura anche sul sito, in «I miei pagamenti».</p>`),
};

const COPY: Record<string, ClothingCopy> = { DE, EN, ES, FR, IT };

export function clothingCopy(language: string | null | undefined): ClothingCopy {
  return COPY[String(language ?? '').toUpperCase()] ?? DE;
}
