import { CUT_LABELS, GARMENT_LABELS, STATE_LABELS, formatChf, sizeLabel } from '@/lib/clothing';
import { useTx } from '@/pages/new-frontend/newLanguage';

const BADGE = {
  ordered: 'is-pending',
  invoiced: 'is-pending',
  paid: 'is-paid',
  picked_up: 'is-paid',
  cancelled: 'is-cancelled',
};

/** One clothing order: lines, total, state and the actions the state allows. */
const ClothingOrderCard = ({ order, onEdit, onCancel, onInvoice, children = null }) => {
  const tx = useTx();
  const years = tx('y.');
  const date = order.created_at ? new Date(order.created_at).toLocaleDateString('de-CH') : '';
  return (
    <article className="nf-card nf-clothing-order">
      <div className="nf-row nf-clothing-line-head">
        <strong>{tx('Clothing order')} · {order.round_name}</strong>
        <span className={`nf-badge ${BADGE[order.state] || ''}`}>{tx(STATE_LABELS[order.state] || order.state)}</span>
      </div>
      {date && <p className="nf-clothing-hint">{tx('Ordered on {date}', { date })}</p>}
      {children}
      <ul className="nf-clothing-lines">
        {(order.lines || []).map((line) => (
          <li key={line.id}>
            <span>
              <strong>{line.kind === 'pack' ? tx('Pack') : tx('Single piece')}</strong>
              {' · '}{tx(CUT_LABELS[line.cut] || line.cut)}{' · '}{line.recipient_name}
              <br />
              <small>
                {(line.items || [])
                  .map((item) => `${tx(GARMENT_LABELS[item.garment] || item.garment)} ${sizeLabel(item.size, line.cut, years).replace('(adult)', `(${tx('adult size')})`)}`)
                  .join(' · ')}
              </small>
            </span>
            <span>{formatChf(line.unit_price)}</span>
          </li>
        ))}
      </ul>
      <p><strong>{tx('Total')}: {formatChf(order.total)}</strong></p>
      {order.state === 'ordered' && (
        <p className="nf-clothing-hint">{tx('Nothing to pay now. You will receive the invoice when the clothing arrives.')}</p>
      )}
      <div className="nf-row">
        {order.editable && onEdit && (
          <button type="button" className="nf-pill is-quiet" onClick={() => onEdit(order)}>{tx('Change')}</button>
        )}
        {order.editable && onCancel && (
          <button type="button" className="nf-text-btn" onClick={() => onCancel(order)}>{tx('Cancel order')}</button>
        )}
        {order.bill?.invoiced_at && onInvoice && (
          <button type="button" className="nf-pill border-0" onClick={() => onInvoice(order)}>{tx('View invoice')}</button>
        )}
      </div>
    </article>
  );
};

export default ClothingOrderCard;
