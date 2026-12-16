import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import ClothingOrderBuilder from '@/components/clothing/ClothingOrderBuilder';
import ClothingOrderCard from '@/components/clothing/ClothingOrderCard';
import { listChildren } from '@/lib/children';
import { listClients } from '@/lib/clientManagement';
import {
  STATE_LABELS,
  cancelClothingOrder,
  closeClothingRound,
  clothingErrorMessage,
  fetchClothingAdminOrders,
  fetchClothingBills,
  fetchClothingCatalog,
  fetchClothingRounds,
  clothingNoticePreview,
  notifyClothingRound,
  fetchClothingSummary,
  formatChf,
  fromSavedLine,
  markClothingArrived,
  markClothingPickedUp,
  openClothingRound,
  setClothingPrice,
  supplierSummaryText,
} from '@/lib/clothing';
import NewDialog from '@/pages/new-frontend/NewDialog';
import { useTx } from '@/pages/new-frontend/newLanguage';

const PRICE_ITEMS = ['pack', 'top', 'hoodie', 'bottom_long', 'bottom_short'];
const PRICE_LABELS = {
  pack: 'Pack',
  top: 'T-shirt or tank top',
  hoodie: 'Hoodie',
  bottom_long: 'Long trousers or leggings',
  bottom_short: 'Padel shorts or padel skirt',
};

/** Admin → Clothing (spec 017): rounds, orders, supplier list, arrival, pick-up, prices. */
const ClothingAdminPanel = () => {
  const tx = useTx();
  const { toast } = useToast();
  const [catalog, setCatalog] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [roundId, setRoundId] = useState('');
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState([]);
  const [bills, setBills] = useState([]);
  const [stateFilter, setStateFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [newRoundName, setNewRoundName] = useState('');
  const [confirm, setConfirm] = useState(null); // { kind, ... }
  const [arrivalResult, setArrivalResult] = useState(null);
  const [editor, setEditor] = useState(null); // { client, children, orderId, lines }
  const [clientSearch, setClientSearch] = useState('');
  const [clientResults, setClientResults] = useState([]);
  const [priceDraft, setPriceDraft] = useState({});
  const [notice, setNotice] = useState(null); // { recipients, notified_at } of the open round

  const round = rounds.find((r) => r.id === roundId) || null;
  const openRound = rounds.find((r) => !r.closed_at) || null;

  const fail = useCallback((error) => {
    toast({ title: tx('Clothing'), description: tx(clothingErrorMessage(error)), variant: 'destructive' });
  }, [toast, tx]);

  const loadRounds = useCallback(async () => {
    const [nextCatalog, nextRounds] = await Promise.all([fetchClothingCatalog(), fetchClothingRounds()]);
    setCatalog(nextCatalog);
    setRounds(Array.isArray(nextRounds) ? nextRounds : []);
    setRoundId((current) => current || nextRounds?.[0]?.id || '');
  }, []);

  const loadRound = useCallback(async (id) => {
    if (!id) {
      setOrders([]);
      setSummary([]);
      setBills([]);
      return;
    }
    const [nextOrders, nextSummary, nextBills] = await Promise.all([
      fetchClothingAdminOrders(id),
      fetchClothingSummary(id),
      fetchClothingBills(id),
    ]);
    setOrders(nextOrders || []);
    setSummary(nextSummary || []);
    setBills(nextBills || []);
  }, []);

  const refresh = useCallback(async () => {
    await loadRounds();
    await loadRound(roundId);
  }, [loadRounds, loadRound, roundId]);

  useEffect(() => { loadRounds().catch(fail); }, [loadRounds, fail]);
  useEffect(() => { loadRound(roundId).catch(fail); }, [roundId, loadRound, fail]);

  // "New round open" email (feature 018). If the function is not available, the button stays hidden.
  const openRoundId = openRound?.id || '';
  const loadNotice = useCallback(async () => {
    if (!openRoundId) {
      setNotice(null);
      return;
    }
    try {
      setNotice(await clothingNoticePreview(openRoundId));
    } catch {
      setNotice(null);
    }
  }, [openRoundId]);
  useEffect(() => { loadNotice(); }, [loadNotice]);

  const visibleOrders = useMemo(
    () => (stateFilter === 'all' ? orders : orders.filter((o) => o.state === stateFilter)),
    [orders, stateFilter],
  );

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const doOpen = () => run(async () => {
    const created = await openClothingRound(newRoundName);
    setNewRoundName('');
    setConfirm(null);
    setRoundId(created.id);
    await loadRounds();
    toast({ title: tx('Ordering round opened') });
  });

  const doClose = () => run(async () => {
    await closeClothingRound(confirm.round.id);
    setConfirm(null);
    await refresh();
    toast({ title: tx('Ordering round closed') });
  });

  const doNotify = () => run(async () => {
    const result = await notifyClothingRound(confirm.round.id);
    setConfirm(null);
    await loadNotice();
    if (result?.failed) {
      toast({
        title: tx('Some emails could not be sent'),
        description: tx('Sent to {sent} clients; {failed} could not be sent. Try again in a few minutes.', { sent: result.sent, failed: result.failed }),
        variant: 'destructive',
      });
    } else {
      toast({ title: tx('Email sent to {n} clients', { n: result?.sent ?? 0 }) });
    }
  });

  const doArrived = () => run(async () => {
    const result = await markClothingArrived(confirm.round.id);
    setConfirm(null);
    setArrivalResult(result?.bills || []);
    await refresh();
  });

  const doPickedUp = (bill, confirmUnpaid = false) => run(async () => {
    try {
      await markClothingPickedUp(bill.id, confirmUnpaid);
      setConfirm(null);
      await loadRound(roundId);
    } catch (error) {
      if (String(error?.message).includes('not_paid')) {
        setConfirm({ kind: 'unpaid', bill });
        return;
      }
      throw error;
    }
  });

  const doCancelOrder = () => run(async () => {
    await cancelClothingOrder(confirm.order.id);
    setConfirm(null);
    await loadRound(roundId);
  });

  const copySummary = async () => {
    const text = supplierSummaryText(summary, round?.name || '');
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: tx('Copied. Paste it into the email to the supplier.') });
    } catch {
      window.prompt(tx('Copy this list'), text);
    }
  };

  const searchClients = () => run(async () => {
    const { clients } = await listClients({ search: clientSearch, status: 'active', pageSize: 20 });
    setClientResults(clients);
  });

  const startOrderFor = (client) => run(async () => {
    const kids = await listChildren({ parentId: client.id });
    setEditor({ client, children: kids, orderId: null, lines: null });
    setClientResults([]);
  });

  const editOrder = (order) => run(async () => {
    const kids = await listChildren({ parentId: order.client.id });
    setEditor({ client: order.client, children: kids, orderId: order.id, lines: order.lines.map(fromSavedLine) });
  });

  const savePrice = (ageGroup, item) => run(async () => {
    const key = `${ageGroup}.${item}`;
    const amount = Number(priceDraft[key]);
    await setClothingPrice(ageGroup, item, amount);
    setPriceDraft((d) => { const next = { ...d }; delete next[key]; return next; });
    setCatalog(await fetchClothingCatalog());
    toast({ title: tx('Price saved (new orders only)') });
  });

  return (
    <div className="nf-stack nf-clothing-admin">
      <article className="nf-card">
        <h3>{tx('Ordering rounds')}</h3>
        {openRound && (
          <p>
            {tx('Open now: {name}', { name: openRound.name })}{' '}
            <button type="button" className="nf-pill is-quiet" disabled={busy} onClick={() => setConfirm({ kind: 'close', round: openRound })}>
              {tx('Close round')}
            </button>
          </p>
        )}
        {openRound && notice && !notice.notified_at && (
          <p>
            <button type="button" className="nf-pill border-0" disabled={busy || notice.recipients === 0} onClick={() => setConfirm({ kind: 'notify', round: openRound, recipients: notice.recipients })}>
              {tx('Notify clients by email')}
            </button>
          </p>
        )}
        {openRound && notice?.notified_at && (
          <p>
            {tx('Clients notified on {date}', { date: new Date(notice.notified_at).toLocaleDateString('de-CH') })}
            {notice.recipients > 0 && (
              <>
                {' '}
                <button type="button" className="nf-text-btn" disabled={busy} onClick={() => setConfirm({ kind: 'notify', round: openRound, recipients: notice.recipients })}>
                  {tx('Notify the {n} clients who have not received it', { n: notice.recipients })}
                </button>
              </>
            )}
          </p>
        )}
        {!openRound && (
          <div className="nf-form nf-clothing-inline">
            <label htmlFor="clothing-round-name">{tx('No round is open. Name of the new round')}</label>
            <input id="clothing-round-name" value={newRoundName} placeholder={tx('e.g. December 2026')} onChange={(e) => setNewRoundName(e.target.value)} />
            <button type="button" className="nf-pill border-0" disabled={busy} onClick={() => setConfirm({ kind: 'open' })}>{tx('Open round')}</button>
          </div>
        )}
        {rounds.length > 0 && (
          <div className="nf-form nf-clothing-inline">
            <label htmlFor="clothing-round">{tx('Round')}</label>
            <select id="clothing-round" value={roundId} onChange={(e) => setRoundId(e.target.value)}>
              {rounds.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.closed_at ? (r.arrived_at ? tx('arrived') : tx('closed')) : tx('open')} · {tx('{n} orders', { n: r.orders })}
                </option>
              ))}
            </select>
          </div>
        )}
      </article>

      {round && (
        <>
          <article className="nf-card">
            <h3>{tx('Quantities for the supplier')}</h3>
            {summary.length === 0 ? <p className="nf-lead">{tx('No orders yet.')}</p> : (
              <>
                <pre className="nf-clothing-summary">{supplierSummaryText(summary, round.name)}</pre>
                <button type="button" className="nf-pill is-quiet" onClick={copySummary}>{tx('Copy for supplier')}</button>
              </>
            )}
            {round.closed_at && !round.arrived_at && (
              <div className="nf-row" style={{ marginTop: 16 }}>
                <button type="button" className="nf-pill border-0" disabled={busy || round.clients === 0} onClick={() => setConfirm({ kind: 'arrived', round })}>
                  {tx('Clothing arrived — send invoices')}
                </button>
              </div>
            )}
            {round.arrived_at && (
              <div className="nf-row" style={{ marginTop: 16 }}>
                <span className="nf-badge is-paid">{tx('Arrived on {date}', { date: new Date(round.arrived_at).toLocaleDateString('de-CH') })}</span>
                <button type="button" className="nf-pill is-quiet" disabled={busy} onClick={() => setConfirm({ kind: 'arrived', round })}>
                  {tx('Send missing invoices again')}
                </button>
              </div>
            )}
          </article>

          {bills.length > 0 && (
            <article className="nf-card">
              <h3>{tx('Invoices and pick-up')}</h3>
              <div className="nf-table-wrap">
                <table className="nf-table">
                  <thead>
                    <tr><th>{tx('Client')}</th><th>{tx('Total')}</th><th>{tx('Invoice')}</th><th>{tx('Paid')}</th><th>{tx('Picked up')}</th></tr>
                  </thead>
                  <tbody>
                    {bills.map((bill) => (
                      <tr key={bill.id}>
                        <td>{bill.client_name}</td>
                        <td>{formatChf(bill.total)}</td>
                        <td>{bill.document_nr || (bill.invoiced_at ? '✓' : tx('pending'))}</td>
                        <td>{bill.paid_at ? new Date(bill.paid_at).toLocaleDateString('de-CH') : tx('not yet')}</td>
                        <td>
                          {bill.picked_up_at
                            ? `${new Date(bill.picked_up_at).toLocaleDateString('de-CH')}${bill.picked_up_unpaid ? ` (${tx('unpaid')})` : ''}`
                            : (
                              <button type="button" className="nf-text-btn" disabled={busy} onClick={() => doPickedUp(bill)}>
                                {tx('Mark picked up')}
                              </button>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          )}

          <article className="nf-card">
            <div className="nf-row nf-clothing-line-head">
              <h3>{tx('Orders')}</h3>
              <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} aria-label={tx('Filter by state')}>
                <option value="all">{tx('All')}</option>
                {Object.keys(STATE_LABELS).map((state) => (
                  <option key={state} value={state}>{tx(STATE_LABELS[state])}</option>
                ))}
              </select>
            </div>
            {!round.arrived_at && (
              <div className="nf-form nf-clothing-inline">
                <label htmlFor="clothing-client-search">{tx('New order for a client')}</label>
                <input id="clothing-client-search" value={clientSearch} placeholder={tx('Name or email')} onChange={(e) => setClientSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && searchClients()} />
                <button type="button" className="nf-pill is-quiet" disabled={busy} onClick={searchClients}>{tx('Search')}</button>
              </div>
            )}
            {clientResults.length > 0 && (
              <ul className="nf-clothing-clients">
                {clientResults.map((client) => (
                  <li key={client.id}>
                    <button type="button" className="nf-text-btn" onClick={() => startOrderFor(client)}>
                      {client.full_name || client.email} · {client.email}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {visibleOrders.length === 0 && <p className="nf-lead">{tx('No orders.')}</p>}
            <div className="nf-stack">
              {visibleOrders.map((order) => {
                const adminEditable = order.state === 'ordered' && !round.arrived_at;
                return (
                  <ClothingOrderCard
                    key={order.id}
                    order={{ ...order, editable: adminEditable }}
                    onEdit={() => editOrder(order)}
                    onCancel={() => setConfirm({ kind: 'cancelOrder', order })}
                  >
                    <p><strong>{order.client?.name}</strong> · {order.client?.email}</p>
                  </ClothingOrderCard>
                );
              })}
            </div>
          </article>
        </>
      )}

      <article className="nf-card">
        <h3>{tx('Prices')}</h3>
        <p className="nf-lead">{tx('Changes apply to new orders only. Single pieces should cost more than their share of a pack.')}</p>
        <div className="nf-table-wrap">
          <table className="nf-table">
            <thead><tr><th>{tx('Item')}</th><th>{tx('Adults')}</th><th>{tx('Children')}</th></tr></thead>
            <tbody>
              {PRICE_ITEMS.map((item) => (
                <tr key={item}>
                  <td>{tx(PRICE_LABELS[item])}</td>
                  {['adult', 'child'].map((group) => {
                    const key = `${group}.${item}`;
                    const current = catalog?.prices?.[group]?.[item];
                    return (
                      <td key={group}>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          className="nf-clothing-price-input"
                          value={priceDraft[key] ?? current ?? ''}
                          onChange={(e) => setPriceDraft((d) => ({ ...d, [key]: e.target.value }))}
                          aria-label={`${tx(PRICE_LABELS[item])} ${group}`}
                        />
                        {priceDraft[key] !== undefined && Number(priceDraft[key]) !== Number(current) && (
                          <button type="button" className="nf-text-btn" disabled={busy} onClick={() => savePrice(group, item)}>{tx('Save')}</button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      <NewDialog open={Boolean(editor)} title={editor ? tx('Order for {name}', { name: editor.client.full_name || editor.client.name || editor.client.email }) : ''} onClose={() => !busy && setEditor(null)}>
        {editor && catalog && (
          <ClothingOrderBuilder
            catalog={catalog}
            childrenList={editor.children}
            clientName={editor.client.full_name || editor.client.name || ''}
            clientId={editor.client.id}
            orderId={editor.orderId}
            initialLines={editor.lines}
            onCancel={() => setEditor(null)}
            onSaved={async () => {
              setEditor(null);
              toast({ title: tx('Order saved') });
              await refresh();
            }}
          />
        )}
      </NewDialog>

      <NewDialog open={Boolean(confirm)} title={tx('Please confirm')} onClose={() => !busy && setConfirm(null)}>
        {confirm?.kind === 'open' && (
          <p>{tx('Open the round "{name}"? From now on clients can order clothing on the website until you close it.', { name: newRoundName || tx('today') })}</p>
        )}
        {confirm?.kind === 'close' && (
          <p>{tx('Close the round "{name}"? Clients can no longer order, change or cancel. You can still add or change orders for clients here until the clothing arrives.', { name: confirm.round.name })}</p>
        )}
        {confirm?.kind === 'notify' && (
          <p>{tx('Email {n} clients that the round "{name}" is open? Each client receives it only once.', { n: confirm.recipients, name: confirm.round.name })}</p>
        )}
        {confirm?.kind === 'arrived' && (
          <p>{tx('Send the invoices for "{name}"? Each of the {n} clients receives one invoice by email for everything they ordered in this round.', { name: confirm.round.name, n: confirm.round.clients })}</p>
        )}
        {confirm?.kind === 'unpaid' && (
          <p>{tx('{name} has not paid yet ({total}). Mark as picked up anyway?', { name: confirm.bill.client_name, total: formatChf(confirm.bill.total) })}</p>
        )}
        {confirm?.kind === 'cancelOrder' && (
          <p>{tx('Cancel the order of {name}?', { name: confirm.order.client?.name || '' })}</p>
        )}
        <div className="nf-row">
          <button type="button" className="nf-pill is-quiet" disabled={busy} onClick={() => setConfirm(null)}>{tx('Back')}</button>
          <button
            type="button"
            className="nf-pill border-0"
            disabled={busy}
            onClick={() => {
              if (confirm?.kind === 'open') doOpen();
              if (confirm?.kind === 'close') doClose();
              if (confirm?.kind === 'arrived') doArrived();
              if (confirm?.kind === 'notify') doNotify();
              if (confirm?.kind === 'unpaid') doPickedUp(confirm.bill, true);
              if (confirm?.kind === 'cancelOrder') doCancelOrder();
            }}
          >
            {busy ? tx('Working…') : tx('Confirm')}
          </button>
        </div>
      </NewDialog>

      <NewDialog open={Boolean(arrivalResult)} title={tx('Invoices')} onClose={() => setArrivalResult(null)}>
        {arrivalResult?.length === 0 && <p>{tx('All invoices of this round were already sent.')}</p>}
        <ul className="nf-clothing-lines">
          {(arrivalResult || []).map((row) => (
            <li key={row.bill_id}>
              <span>{row.client_name} · {formatChf(row.total)}</span>
              <span>
                {row.pending
                  ? tx('Bexio not reachable — retried automatically')
                  : `${row.document_nr || ''} · ${row.emailed ? tx('email sent') : tx('email not sent')}`}
              </span>
            </li>
          ))}
        </ul>
      </NewDialog>
    </div>
  );
};

export default ClothingAdminPanel;
