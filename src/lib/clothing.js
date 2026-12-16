import { supabase } from '@/lib/customSupabaseClient';

// AGC clothing orders (spec 017). Every amount that is saved or invoiced is
// computed in the database (clothing_save_order); the helpers here only show a
// preview with the same rules.

export const CUTS = ['men', 'women', 'boys', 'girls'];
export const ADULT_CUTS = ['men', 'women'];
export const CHILD_CUTS = ['boys', 'girls'];
export const SLOTS = ['top', 'hoodie', 'bottom_long', 'bottom_short'];
export const ORDER_STATES = ['ordered', 'invoiced', 'paid', 'picked_up', 'cancelled'];

/** English labels; pages translate them with tx(). */
export const CUT_LABELS = { men: 'Men', women: 'Women', boys: 'Boys', girls: 'Girls' };
export const SLOT_LABELS = { top: 'Top', hoodie: 'Hoodie', bottom_long: 'Long bottoms', bottom_short: 'Shorts / skirt' };
export const GARMENT_LABELS = {
  tshirt: 'T-shirt',
  tanktop: 'Tank top',
  hoodie: 'Hoodie',
  trousers: 'Long trousers',
  leggings: 'Leggings',
  shorts: 'Padel shorts',
  skirt: 'Padel skirt',
};
export const STATE_LABELS = {
  ordered: 'Ordered — nothing to pay yet',
  invoiced: 'Invoice sent — please pay before pick-up',
  paid: 'Paid — ready for pick-up',
  picked_up: 'Picked up',
  cancelled: 'Cancelled',
};

/** Children's sizes are ages ("8" → "8 J."); adult sizes stay as they are. */
export function sizeLabel(size, cut, yearsLabel = 'y') {
  if (!CHILD_CUTS.includes(cut)) return size;
  if (/^\d+(-\d+)?$/.test(String(size))) return `${size} ${yearsLabel}`;
  if (/^\d+\/\d+$/.test(String(size))) return `${size} ${yearsLabel}`;
  return `${size} (adult)`;
}

export function ageGroupOf(cut) {
  return ADULT_CUTS.includes(cut) ? 'adult' : 'child';
}

/** Options of one cut grouped by slot: { top: [{garment, sizes}], … }. */
export function optionsByCut(options, cut) {
  const out = Object.fromEntries(SLOTS.map((slot) => [slot, []]));
  for (const option of options || []) {
    if (option.cut === cut && out[option.slot]) out[option.slot].push({ garment: option.garment, sizes: option.sizes });
  }
  return out;
}

/** A new pack line with the first garment of every slot and no size chosen yet. */
export function emptyPackLine(options, cut = 'men', childId = null) {
  const byCut = optionsByCut(options, cut);
  return {
    kind: 'pack',
    cut,
    child_id: childId,
    items: SLOTS.map((slot) => ({ slot, garment: byCut[slot][0]?.garment || '', size: '' })),
  };
}

export function emptySingleLine(options, cut = 'men', childId = null, slot = 'hoodie') {
  const byCut = optionsByCut(options, cut);
  return {
    kind: 'single',
    cut,
    child_id: childId,
    items: [{ slot, garment: byCut[slot][0]?.garment || '', size: '' }],
  };
}

/** Keeps a line valid after its cut changes (garments that do not exist are replaced, sizes reset). */
export function changeLineCut(line, options, cut) {
  const byCut = optionsByCut(options, cut);
  return {
    ...line,
    cut,
    items: line.items.map((item) => {
      const choices = byCut[item.slot] || [];
      const keep = choices.find((c) => c.garment === item.garment);
      const garment = keep ? item.garment : choices[0]?.garment || '';
      const sizes = (keep || choices[0])?.sizes || [];
      return { ...item, garment, size: sizes.includes(item.size) ? item.size : '' };
    }),
  };
}

export function linePrice(line, prices) {
  const group = prices?.[ageGroupOf(line.cut)];
  if (!group) return 0;
  const key = line.kind === 'pack' ? 'pack' : line.items[0]?.slot;
  return Number(group[key] || 0);
}

export function orderTotal(lines, prices) {
  return (lines || []).reduce((sum, line) => sum + linePrice(line, prices), 0);
}

/** True when every garment of every line has a size from the catalogue. */
export function lineComplete(line, options) {
  const byCut = optionsByCut(options, line.cut);
  if (line.kind === 'pack' && line.items.length !== SLOTS.length) return false;
  if (line.kind === 'single' && line.items.length !== 1) return false;
  return line.items.every((item) => {
    const option = (byCut[item.slot] || []).find((c) => c.garment === item.garment);
    return Boolean(option && option.sizes.includes(item.size));
  });
}

export function orderComplete(lines, options) {
  return Array.isArray(lines) && lines.length > 0 && lines.every((line) => lineComplete(line, options));
}

/** What the database receives (prices are never sent). */
export function toSaveLines(lines) {
  return (lines || []).map((line) => ({
    kind: line.kind,
    cut: line.cut,
    child_id: line.child_id || null,
    items: line.items.map(({ slot, garment, size }) => ({ slot, garment, size })),
  }));
}

/** Turns a saved order line back into an editable line. */
export function fromSavedLine(line) {
  return {
    kind: line.kind,
    cut: line.cut,
    child_id: line.child_id || null,
    items: (line.items || []).map(({ slot, garment, size }) => ({ slot, garment, size })),
  };
}

export function formatChf(amount) {
  const value = Number(amount || 0);
  return `CHF ${value.toFixed(2)}`;
}

/** Plain-text list for the supplier email: cut → garment → size × quantity. */
export function supplierSummaryText(summary, roundName = '') {
  const rows = Array.isArray(summary) ? summary : [];
  const lines = [];
  if (roundName) lines.push(`AGC Padel Academy – ${roundName}`, '');
  let currentCut = null;
  let currentGarment = null;
  let total = 0;
  for (const row of rows) {
    if (row.cut !== currentCut) {
      if (currentCut !== null) lines.push('');
      lines.push(`${CUT_LABELS[row.cut] || row.cut}`);
      currentCut = row.cut;
      currentGarment = null;
    }
    if (row.garment !== currentGarment) {
      lines.push(`  ${GARMENT_LABELS[row.garment] || row.garment}`);
      currentGarment = row.garment;
    }
    lines.push(`    ${row.size}: ${row.quantity}`);
    total += Number(row.quantity || 0);
  }
  if (rows.length) lines.push('', `Total pieces: ${total}`);
  return lines.join('\n');
}

/** Short description of a saved line for cards and tables. */
export function describeItems(line) {
  return (line.items || [])
    .map((item) => `${GARMENT_LABELS[item.garment] || item.garment} ${item.size}`)
    .join(', ');
}

const ERROR_MESSAGES = {
  not_signed_in: 'Please sign in to order.',
  round_closed: 'Ordering is closed at the moment.',
  not_allowed: 'You are not allowed to do this.',
  order_not_editable: 'This order can no longer be changed.',
  invalid_line: 'Please complete every item of the order.',
  invalid_size: 'Please choose a size for every garment.',
  child_not_yours: 'Please choose one of your children.',
  no_email: 'Please add your email address in your profile first.',
  empty_order: 'Add at least one pack or piece.',
  round_already_open: 'A round is already open.',
  round_open: 'Close the round before marking it as arrived.',
  not_paid: 'This invoice is not paid yet.',
  invalid_price: 'Please enter a valid price.',
};

/** English message for a database error code (pages translate it with tx()). */
export function clothingErrorMessage(error) {
  const text = String(error?.message || error || '');
  const code = Object.keys(ERROR_MESSAGES).find((key) => text.includes(key));
  return code ? ERROR_MESSAGES[code] : 'Something went wrong. Please try again.';
}

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new Error(error.message || name);
  return data;
}

export const fetchClothingCatalog = () => rpc('clothing_catalog');
export const fetchMyClothingOrders = () => rpc('clothing_my_orders');
/**
 * Asks the server to email the client a summary of the order (placed, changed or
 * cancelled). The order is already saved: a failed email never blocks the page.
 */
export async function sendClothingOrderEmail(orderId) {
  if (!orderId) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    const { error } = await supabase.functions.invoke('clothing-order-email', {
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: { order_id: orderId },
    });
    if (error) console.warn('Clothing order email not sent:', error.message);
  } catch (error) {
    console.warn('Clothing order email not sent:', error?.message);
  }
}

export async function saveClothingOrder({ orderId = null, lines, clientId = null, language = 'DE' }) {
  const order = await rpc('clothing_save_order', {
    p_order_id: orderId,
    p_lines: toSaveLines(lines),
    p_client_id: clientId,
    p_language: language,
  });
  void sendClothingOrderEmail(order?.id);
  return order;
}

export async function cancelClothingOrder(orderId) {
  const order = await rpc('clothing_cancel_order', { p_order_id: orderId });
  void sendClothingOrderEmail(order?.id ?? orderId);
  return order;
}

export const fetchClothingRounds = () => rpc('clothing_admin_rounds');
export const openClothingRound = (name) => rpc('clothing_admin_open_round', { p_name: name });
export const closeClothingRound = (roundId) => rpc('clothing_admin_close_round', { p_round_id: roundId });
export const fetchClothingAdminOrders = (roundId) => rpc('clothing_admin_orders', { p_round_id: roundId });
export const fetchClothingSummary = (roundId) => rpc('clothing_admin_summary', { p_round_id: roundId });
export const fetchClothingBills = (roundId) => rpc('clothing_admin_bills', { p_round_id: roundId });
export const setClothingPrice = (ageGroup, item, amount) =>
  rpc('clothing_admin_set_price', { p_age_group: ageGroup, p_item: item, p_amount: amount });
export const markClothingPickedUp = (billId, confirmUnpaid = false) =>
  rpc('clothing_admin_mark_picked_up', { p_bill_id: billId, p_confirm_unpaid: confirmUnpaid });

async function invokeClothingAdmin(body) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('not_signed_in');
  const { data, error } = await supabase.functions.invoke('clothing-admin', {
    headers: { Authorization: `Bearer ${session.access_token}` },
    body,
  });
  if (error) {
    let detail = error.message;
    const response = error.context;
    if (response && typeof response.json === 'function') {
      try {
        const parsed = await response.json();
        detail = parsed?.error || parsed?.message || detail;
      } catch { /* not JSON */ }
    }
    throw new Error(detail || 'clothing-admin failed');
  }
  return data;
}

/** Admin: the round's clothing has arrived → one invoice per client (Edge Function). */
export const markClothingArrived = (roundId) => invokeClothingAdmin({ action: 'mark_arrived', round_id: roundId });

/** Admin (feature 018): how many clients would get the "new round open" email, and when it was sent. */
export const clothingNoticePreview = (roundId) => invokeClothingAdmin({ action: 'notice_preview', round_id: roundId });

/** Admin (feature 018): emails every active client (once per round) that the round is open. */
export const notifyClothingRound = (roundId) => invokeClothingAdmin({ action: 'notify_round', round_id: roundId });
