import { useCallback, useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import ClothingOrderBuilder from '@/components/clothing/ClothingOrderBuilder';
import ClothingOrderCard from '@/components/clothing/ClothingOrderCard';
import { listChildren } from '@/lib/children';
import {
  GARMENT_LABELS,
  cancelClothingOrder,
  clothingErrorMessage,
  fetchClothingCatalog,
  fetchMyClothingOrders,
  formatChf,
  fromSavedLine,
} from '@/lib/clothing';
import NewMasthead from './NewMasthead';
import NewDialog from './NewDialog';
import NewInvoiceDialog from './NewInvoiceDialog';
import { useTx } from './newLanguage';

const PACK_CONTENTS = [
  { who: 'Men', items: ['T-shirt', 'Hoodie', 'Long trousers', 'Padel shorts'] },
  { who: 'Women', items: ['T-shirt or tank top', 'Hoodie', 'Long trousers or leggings', 'Padel skirt'] },
  { who: 'Boys', items: ['T-shirt', 'Hoodie', 'Long trousers', 'Padel shorts'] },
  { who: 'Girls', items: ['T-shirt', 'Hoodie', 'Long trousers', 'Padel shorts or padel skirt'] },
];

const SINGLE_ROWS = [
  { item: 'top', label: 'T-shirt or tank top' },
  { item: 'hoodie', label: GARMENT_LABELS.hoodie },
  { item: 'bottom_long', label: 'Long trousers or leggings' },
  { item: 'bottom_short', label: 'Padel shorts or padel skirt' },
];

const NewClothingPage = () => {
  const tx = useTx();
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [catalog, setCatalog] = useState(null);
  const [orders, setOrders] = useState([]);
  const [childrenList, setChildrenList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [builder, setBuilder] = useState(null); // { orderId, lines } while ordering
  const [sent, setSent] = useState(false);
  const [toCancel, setToCancel] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [invoiceBillId, setInvoiceBillId] = useState(null);
  const [chartOpen, setChartOpen] = useState(false);

  const load = useCallback(async () => {
    const nextCatalog = await fetchClothingCatalog();
    setCatalog(nextCatalog);
    if (user) {
      const [nextOrders, kids] = await Promise.all([
        fetchMyClothingOrders(),
        listChildren({ parentId: user.id }),
      ]);
      setOrders(Array.isArray(nextOrders) ? nextOrders : []);
      setChildrenList(kids);
    }
  }, [user]);

  useEffect(() => {
    setLoading(true);
    load()
      .catch((error) => toast({ title: tx('Could not load the clothing page'), description: error.message, variant: 'destructive' }))
      .finally(() => setLoading(false));
  }, [load, toast]);

  const open = Boolean(catalog?.open_round);
  const prices = catalog?.prices || {};
  const clientName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || profile?.full_name || '';

  const onSaved = async () => {
    setBuilder(null);
    setSent(true);
    await load().catch(() => {});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmCancel = async () => {
    if (!toCancel) return;
    setCancelBusy(true);
    try {
      await cancelClothingOrder(toCancel.id);
      toast({ title: tx('Order cancelled') });
      setToCancel(null);
      await load();
    } catch (error) {
      toast({ title: tx('Could not cancel the order'), description: tx(clothingErrorMessage(error)), variant: 'destructive' });
    } finally {
      setCancelBusy(false);
    }
  };

  const activeOrders = orders.filter((o) => o.state !== 'cancelled');

  return (
    <>
      <Helmet>
        <title>{tx('Clothing - AGC Padel Academy')}</title>
      </Helmet>
      <NewMasthead
        title={tx('AGC Clothing')}
        lead={tx('The official AGC Padel Academy collection: black, with our green logo, for men, women and children.')}
      />
      <section className="nf-page nf-skin nf-clothing">
        {sent && (
          <div className="nf-note" role="status">
            <p><strong>{tx('Order received. Thank you!')}</strong></p>
            <p>{tx('Nothing to pay now. When the clothing arrives you receive the invoice; please pay it before picking the clothing up at the academy.')}</p>
          </div>
        )}

        <figure className="nf-clothing-hero">
          <img src="/clothing/collection.png" alt={tx('AGC Padel Academy clothing collection')} loading="lazy" />
        </figure>

        <div className="nf-grid nf-grid-2 nf-clothing-prices">
          <article className="nf-card">
            <h3>{tx('Pack')}</h3>
            <p className="nf-lead">{tx('Four pieces: top, hoodie, long trousers and shorts or skirt.')}</p>
            <p><strong>{tx('Adults')}</strong> <span className="nf-price">{formatChf(prices.adult?.pack)}</span></p>
            <p><strong>{tx('Children')}</strong> <span className="nf-price">{formatChf(prices.child?.pack)}</span></p>
          </article>
          <article className="nf-card">
            <h3>{tx('Single pieces')}</h3>
            <p className="nf-lead">{tx('On top of a pack or on their own, for example a second hoodie.')}</p>
            <div className="nf-table-wrap">
              <table className="nf-table">
                <thead>
                  <tr><th>{tx('Piece')}</th><th>{tx('Adults')}</th><th>{tx('Children')}</th></tr>
                </thead>
                <tbody>
                  {SINGLE_ROWS.map((row) => (
                    <tr key={row.item}>
                      <td>{tx(row.label)}</td>
                      <td>{formatChf(prices.adult?.[row.item])}</td>
                      <td>{formatChf(prices.child?.[row.item])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </div>

        <article className="nf-card nf-clothing-packs">
          <h3>{tx('What is in a pack')}</h3>
          <div className="nf-grid nf-grid-2">
            {PACK_CONTENTS.map((group) => (
              <div key={group.who}>
                <strong>{tx(group.who)}</strong>
                <ul>{group.items.map((item) => <li key={item}>{tx(item)}</li>)}</ul>
              </div>
            ))}
          </div>
          <p className="nf-clothing-hint">{tx('Children from about 12 can choose adult sizes XS or S for the hoodie and adult S for the shorts, at the children price.')}</p>
          <button type="button" className="nf-pill is-quiet" onClick={() => setChartOpen(true)}>{tx('Size chart')}</button>
        </article>

        <div className="nf-note nf-clothing-pay">
          <p><strong>{tx('Nothing to pay now.')}</strong></p>
          <p>{tx('When the clothing arrives you receive the invoice by email and under My Payments. Please pay it by bank transfer before picking the clothing up at the academy.')}</p>
        </div>

        <article className="nf-card nf-clothing-order-box" id="order">
          <h2>{tx('Order')}</h2>
          {loading && <p>{tx('Loading…')}</p>}
          {!loading && !open && (
            <p className="nf-lead">{tx('Ordering is closed at the moment. We will announce the next round.')}</p>
          )}
          {!loading && open && !user && (
            <>
              <p className="nf-lead">{tx('Ordering is open. Sign in or create an account to order.')}</p>
              <Link to="/new/login?return_to=/new/clothing" className="nf-pill border-0">{tx('Sign in to order')}</Link>
            </>
          )}
          {!loading && open && user && !builder && (
            <>
              <p className="nf-lead">{tx('Ordering is open: {name}.', { name: catalog.open_round.name })}</p>
              <button type="button" className="nf-pill border-0" onClick={() => { setSent(false); setBuilder({ orderId: null, lines: null }); }}>
                {activeOrders.length ? tx('Place another order') : tx('Place an order')}
              </button>
            </>
          )}
          {!loading && open && user && builder && (
            <ClothingOrderBuilder
              key={builder.orderId || 'new'}
              catalog={catalog}
              childrenList={childrenList}
              clientName={clientName}
              orderId={builder.orderId}
              initialLines={builder.lines}
              onSaved={onSaved}
              onCancel={() => setBuilder(null)}
            />
          )}
        </article>

        {user && orders.length > 0 && (
          <section className="nf-clothing-my">
            <h2>{tx('My clothing orders')}</h2>
            <div className="nf-stack">
              {orders.map((order) => (
                <ClothingOrderCard
                  key={order.id}
                  order={order}
                  onEdit={(o) => { setSent(false); setBuilder({ orderId: o.id, lines: o.lines.map(fromSavedLine) }); document.getElementById('order')?.scrollIntoView({ behavior: 'smooth' }); }}
                  onCancel={(o) => setToCancel(o)}
                  onInvoice={(o) => setInvoiceBillId(o.bill?.id || null)}
                />
              ))}
            </div>
          </section>
        )}
      </section>

      <NewDialog open={Boolean(toCancel)} title={tx('Cancel this order?')} onClose={() => !cancelBusy && setToCancel(null)}>
        <p>{tx('The order is removed from this round. You can place a new one while ordering is open.')}</p>
        <div className="nf-row">
          <button type="button" className="nf-pill is-quiet" disabled={cancelBusy} onClick={() => setToCancel(null)}>{tx('Keep order')}</button>
          <button type="button" className="nf-pill border-0" disabled={cancelBusy} onClick={confirmCancel}>{cancelBusy ? tx('Cancelling…') : tx('Cancel order')}</button>
        </div>
      </NewDialog>

      <NewDialog open={chartOpen} title={tx('Size chart')} onClose={() => setChartOpen(false)}>
        <img src="/clothing/size-chart.png" alt={tx('Size chart')} className="nf-clothing-chart" />
      </NewDialog>

      <NewInvoiceDialog open={Boolean(invoiceBillId)} onClose={() => setInvoiceBillId(null)} clothingBillId={invoiceBillId} />
    </>
  );
};

export default NewClothingPage;
