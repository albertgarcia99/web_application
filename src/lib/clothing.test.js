import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/customSupabaseClient', () => ({
  supabase: {
    rpc: vi.fn(),
    auth: { getSession: vi.fn() },
    functions: { invoke: vi.fn() },
  },
}));

const { supabase } = await import('@/lib/customSupabaseClient');

const {
  cancelClothingOrder,
  saveClothingOrder,
  changeLineCut,
  clothingErrorMessage,
  emptyPackLine,
  emptySingleLine,
  lineComplete,
  orderComplete,
  orderTotal,
  sizeLabel,
  supplierSummaryText,
  toSaveLines,
} = await import('./clothing');

const options = [
  { cut: 'men', slot: 'top', garment: 'tshirt', sizes: ['S', 'M'] },
  { cut: 'men', slot: 'hoodie', garment: 'hoodie', sizes: ['M', 'L'] },
  { cut: 'men', slot: 'bottom_long', garment: 'trousers', sizes: ['M'] },
  { cut: 'men', slot: 'bottom_short', garment: 'shorts', sizes: ['M'] },
  { cut: 'women', slot: 'top', garment: 'tshirt', sizes: ['S', 'M'] },
  { cut: 'women', slot: 'top', garment: 'tanktop', sizes: ['S', 'M'] },
  { cut: 'women', slot: 'hoodie', garment: 'hoodie', sizes: ['S'] },
  { cut: 'women', slot: 'bottom_long', garment: 'leggings', sizes: ['S'] },
  { cut: 'women', slot: 'bottom_short', garment: 'skirt', sizes: ['S'] },
  { cut: 'girls', slot: 'bottom_short', garment: 'shorts', sizes: ['7-8'] },
  { cut: 'girls', slot: 'bottom_short', garment: 'skirt', sizes: ['8/10'] },
];
const prices = {
  adult: { pack: 129, top: 19, hoodie: 42, bottom_long: 42, bottom_short: 42 },
  child: { pack: 109, top: 17, hoodie: 39, bottom_long: 39, bottom_short: 29 },
};

describe('order total preview', () => {
  it('adds packs and single pieces with adult or child prices', () => {
    const lines = [
      emptyPackLine(options, 'women'),
      emptyPackLine(options, 'girls', 'child-1'),
      emptySingleLine(options, 'men', null, 'hoodie'),
    ];
    expect(orderTotal(lines, prices)).toBe(129 + 109 + 42);
  });

  it('charges more for the four pieces bought singly than for a pack', () => {
    const adult = ['top', 'hoodie', 'bottom_long', 'bottom_short'].reduce((s, k) => s + prices.adult[k], 0);
    const child = ['top', 'hoodie', 'bottom_long', 'bottom_short'].reduce((s, k) => s + prices.child[k], 0);
    expect(adult).toBeGreaterThan(prices.adult.pack);
    expect(child).toBeGreaterThan(prices.child.pack);
  });
});

describe('lines', () => {
  it('a pack is complete only when every garment has a catalogue size', () => {
    const line = emptyPackLine(options, 'men');
    expect(lineComplete(line, options)).toBe(false);
    line.items = line.items.map((item) => ({ ...item, size: 'M' }));
    expect(lineComplete(line, options)).toBe(true);
    expect(orderComplete([line], options)).toBe(true);
    expect(orderComplete([], options)).toBe(false);
  });

  it('changing the cut keeps garments that exist and resets sizes that do not', () => {
    const line = { kind: 'single', cut: 'women', child_id: 'c', items: [{ slot: 'bottom_short', garment: 'skirt', size: 'S' }] };
    const girls = changeLineCut(line, options, 'girls');
    expect(girls.items[0]).toEqual({ slot: 'bottom_short', garment: 'skirt', size: '' });
    const men = changeLineCut(line, options, 'men');
    expect(men.items[0].garment).toBe('shorts');
  });

  it('never sends prices to the database', () => {
    const saved = toSaveLines([{ kind: 'pack', cut: 'men', child_id: '', unit_price: 1, items: [{ slot: 'top', garment: 'tshirt', size: 'M', price: 2 }] }]);
    expect(saved).toEqual([{ kind: 'pack', cut: 'men', child_id: null, items: [{ slot: 'top', garment: 'tshirt', size: 'M' }] }]);
  });
});

describe('labels and summary', () => {
  it('shows children sizes as ages and adult sizes as they are', () => {
    expect(sizeLabel('8', 'boys', 'J.')).toBe('8 J.');
    expect(sizeLabel('8/10', 'girls', 'J.')).toBe('8/10 J.');
    expect(sizeLabel('XS', 'boys', 'J.')).toBe('XS (adult)');
    expect(sizeLabel('M', 'men', 'J.')).toBe('M');
  });

  it('builds the supplier list grouped by cut and garment', () => {
    const text = supplierSummaryText([
      { cut: 'men', garment: 'hoodie', size: 'M', quantity: 2 },
      { cut: 'men', garment: 'hoodie', size: 'L', quantity: 1 },
      { cut: 'girls', garment: 'skirt', size: '8/10', quantity: 1 },
    ], 'December 2026');
    expect(text).toContain('December 2026');
    expect(text).toContain('Men\n  Hoodie\n    M: 2\n    L: 1');
    expect(text).toContain('Girls\n  Padel skirt\n    8/10: 1');
    expect(text).toContain('Total pieces: 4');
  });

  it('maps database error codes to readable messages', () => {
    expect(clothingErrorMessage(new Error('round_closed'))).toBe('Ordering is closed at the moment.');
    expect(clothingErrorMessage(new Error('weird'))).toBe('Something went wrong. Please try again.');
  });
});

describe('order confirmation email', () => {
  it('asks the server to email the client after a save and after a cancel', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
    supabase.functions.invoke.mockResolvedValue({ data: { sent: true }, error: null });
    supabase.rpc.mockResolvedValueOnce({ data: { id: 'order-1' }, error: null });
    const saved = await saveClothingOrder({ lines: [], language: 'ES' });
    expect(saved.id).toBe('order-1');
    supabase.rpc.mockResolvedValueOnce({ data: { id: 'order-1', status: 'cancelled' }, error: null });
    await cancelClothingOrder('order-1');
    await vi.waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalledTimes(2));
    expect(supabase.functions.invoke).toHaveBeenCalledWith('clothing-order-email', {
      headers: { Authorization: 'Bearer tok' },
      body: { order_id: 'order-1' },
    });
  });

  it('a failed email never fails the save', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
    supabase.functions.invoke.mockRejectedValue(new Error('offline'));
    supabase.rpc.mockResolvedValueOnce({ data: { id: 'order-2' }, error: null });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(saveClothingOrder({ lines: [] })).resolves.toEqual({ id: 'order-2' });
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    warn.mockRestore();
  });
});
