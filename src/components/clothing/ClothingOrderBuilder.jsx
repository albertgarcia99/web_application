import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CHILD_CUTS,
  ADULT_CUTS,
  CUT_LABELS,
  GARMENT_LABELS,
  SLOTS,
  SLOT_LABELS,
  changeLineCut,
  clothingErrorMessage,
  emptyPackLine,
  emptySingleLine,
  formatChf,
  lineComplete,
  linePrice,
  optionsByCut,
  orderComplete,
  orderTotal,
  saveClothingOrder,
  sizeLabel,
} from '@/lib/clothing';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';

/**
 * Order form for one client: packs and single pieces for the client and their
 * children. Used on the Clothing page and, with clientId, by Admin.
 * The total shown is a preview; the database computes the saved prices.
 */
const ClothingOrderBuilder = ({
  catalog,
  childrenList = [],
  clientName = '',
  clientId = null,
  orderId = null,
  initialLines = null,
  onSaved,
  onCancel,
  childrenLink = '/new/children?return_to=/new/clothing',
}) => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const options = catalog?.options || [];
  const prices = catalog?.prices || {};
  const [lines, setLines] = useState(() => initialLines || [emptyPackLine(options, 'men')]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const total = useMemo(() => orderTotal(lines, prices), [lines, prices]);
  const complete = orderComplete(lines, options);
  const years = tx('y.');

  const update = (index, next) => setLines((current) => current.map((line, i) => (i === index ? next : line)));
  const remove = (index) => setLines((current) => current.filter((_, i) => i !== index));

  const setRecipient = (index, value) => {
    const line = lines[index];
    const childId = value === 'me' ? null : value;
    let next = { ...line, child_id: childId };
    if (childId && ADULT_CUTS.includes(line.cut)) next = changeLineCut(next, options, 'boys');
    if (!childId && CHILD_CUTS.includes(line.cut)) next = changeLineCut(next, options, 'men');
    update(index, next);
  };

  const setSinglePiece = (index, slot) => {
    const line = lines[index];
    update(index, emptySingleLine(options, line.cut, line.child_id, slot));
  };

  const setItem = (index, itemIndex, patch) => {
    const line = lines[index];
    const items = line.items.map((item, i) => {
      if (i !== itemIndex) return item;
      const merged = { ...item, ...patch };
      if (patch.garment && patch.garment !== item.garment) merged.size = '';
      return merged;
    });
    update(index, { ...line, items });
  };

  const save = async () => {
    setError('');
    if (!complete) {
      setError(tx('Please choose a size for every garment.'));
      return;
    }
    setSaving(true);
    try {
      const saved = await saveClothingOrder({ orderId, lines, clientId, language: code });
      onSaved?.(saved);
    } catch (err) {
      setError(tx(clothingErrorMessage(err)));
    } finally {
      setSaving(false);
    }
  };

  const cutChoices = (line) => (line.child_id ? [...CHILD_CUTS, ...ADULT_CUTS] : [...ADULT_CUTS, ...CHILD_CUTS]);

  return (
    <div className="nf-form nf-clothing-builder">
      {lines.map((line, index) => {
        const byCut = optionsByCut(options, line.cut);
        const price = linePrice(line, prices);
        return (
          <article key={index} className="nf-card nf-clothing-line">
            <div className="nf-row nf-clothing-line-head">
              <strong>{line.kind === 'pack' ? tx('Pack') : tx('Single piece')}</strong>
              <span className="nf-clothing-price">{formatChf(price)}</span>
              {lines.length > 1 && (
                <button type="button" className="nf-text-btn" onClick={() => remove(index)}>{tx('Remove')}</button>
              )}
            </div>
            <div className="nf-clothing-fields">
              <label>
                {tx('For whom')}
                <select value={line.child_id || 'me'} onChange={(e) => setRecipient(index, e.target.value)}>
                  <option value="me">{clientName ? `${clientName} (${tx('me')})` : tx('Me')}</option>
                  {childrenList.map((child) => (
                    <option key={child.id} value={child.id}>{child.first_name} {child.last_name}</option>
                  ))}
                </select>
              </label>
              <label>
                {tx('Cut')}
                <select value={line.cut} onChange={(e) => update(index, changeLineCut(line, options, e.target.value))}>
                  {cutChoices(line).map((cut) => (
                    <option key={cut} value={cut}>{tx(CUT_LABELS[cut])}</option>
                  ))}
                </select>
              </label>
              {line.kind === 'single' && (
                <label>
                  {tx('Piece')}
                  <select value={line.items[0]?.slot} onChange={(e) => setSinglePiece(index, e.target.value)}>
                    {SLOTS.filter((slot) => byCut[slot].length > 0).map((slot) => (
                      <option key={slot} value={slot}>{tx(SLOT_LABELS[slot])}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="nf-clothing-items">
              {line.items.map((item, itemIndex) => {
                const choices = byCut[item.slot] || [];
                const chosen = choices.find((c) => c.garment === item.garment) || choices[0];
                return (
                  <div key={item.slot} className="nf-clothing-item">
                    {choices.length > 1 ? (
                      <label>
                        {tx(SLOT_LABELS[item.slot])}
                        <select value={item.garment} onChange={(e) => setItem(index, itemIndex, { garment: e.target.value })}>
                          {choices.map((c) => (
                            <option key={c.garment} value={c.garment}>{tx(GARMENT_LABELS[c.garment])}</option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <span className="nf-clothing-garment">{tx(GARMENT_LABELS[item.garment] || item.garment)}</span>
                    )}
                    <label>
                      {tx('Size')}
                      <select
                        value={item.size}
                        onChange={(e) => setItem(index, itemIndex, { size: e.target.value })}
                        aria-invalid={!item.size}
                      >
                        <option value="">{tx('Choose…')}</option>
                        {(chosen?.sizes || []).map((size) => (
                          <option key={size} value={size}>{sizeLabel(size, line.cut, years).replace('(adult)', `(${tx('adult size')})`)}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                );
              })}
            </div>
            {!lineComplete(line, options) && <p className="nf-clothing-hint">{tx('Choose a size for every garment.')}</p>}
          </article>
        );
      })}

      <div className="nf-row">
        <button type="button" className="nf-pill is-quiet" onClick={() => setLines((c) => [...c, emptyPackLine(options, 'men')])}>
          + {tx('Add pack')}
        </button>
        <button type="button" className="nf-pill is-quiet" onClick={() => setLines((c) => [...c, emptySingleLine(options, 'men')])}>
          + {tx('Add single piece')}
        </button>
        {!clientId && (
          <Link to={childrenLink} className="nf-text-btn">{tx('Add a child')}</Link>
        )}
      </div>

      <div className="nf-note">
        <p><strong>{tx('Total')}: {formatChf(total)}</strong></p>
        <p>{tx('Nothing to pay now. When the clothing arrives you receive the invoice; please pay it before picking the clothing up at the academy.')}</p>
      </div>
      {error && <p className="nf-error">{error}</p>}
      <div className="nf-row">
        {onCancel && (
          <button type="button" className="nf-pill is-quiet" onClick={onCancel} disabled={saving}>{tx('Cancel')}</button>
        )}
        <button type="button" className="nf-pill border-0" onClick={save} disabled={saving || lines.length === 0}>
          {saving ? tx('Saving…') : orderId ? tx('Save changes') : tx('Send order')}
        </button>
      </div>
    </div>
  );
};

export default ClothingOrderBuilder;
