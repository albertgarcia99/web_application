import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { requestInvoice, cancelBooking } from '@/lib/bookings';
import { cancelCampRegistration, listParentCampRegistrations } from '@/lib/camps';
import { fetchProfile } from '@/lib/profileService';
import {
  campPaymentTitle,
  documentOf,
  mergePaymentItems,
  paymentCardDate,
  paymentInvoiceState,
} from '@/lib/payments';
import { STATE_LABELS, fetchMyClothingOrders, formatChf } from '@/lib/clothing';
import MyTrips from '@/components/trips/MyTrips';
import MembershipCollectionSection from '@/components/payments/MembershipCollectionSection.jsx';
import NewMasthead from './NewMasthead';
import NewDialog from './NewDialog';
import NewInvoiceDialog from './NewInvoiceDialog';
import { useTx } from './newLanguage';
import { calendarEventForBooking, calendarEventForCamp, downloadIcs, googleCalendarUrl } from '@/lib/calendar';

const badgeLabel = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  cancelled: 'Cancelled',
};

const NewPaymentsPage = () => {
  const tx = useTx();
  const { user } = useAuth();
  const { toast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [campRegistrations, setCampRegistrations] = useState([]);
  const [clothingBills, setClothingBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [invoiceLoadingId, setInvoiceLoadingId] = useState(null);
  const [cancelLoadingId, setCancelLoadingId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [bookingToCancel, setBookingToCancel] = useState(null);
  const [campToCancel, setCampToCancel] = useState(null);
  const items = mergePaymentItems(bookings, campRegistrations);

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data: bookingsData, error: bookingsError } = await supabase
        .from('bookings')
        .select('*, billing_documents(status, document_nr)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (bookingsError) {
        const fallback = await supabase
          .from('bookings')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });
        if (fallback.error) throw fallback.error;
        setBookings(fallback.data || []);
      } else {
        setBookings(bookingsData || []);
      }
      try {
        // One clothing invoice per ordering round, shown once it has been issued.
        const orders = await fetchMyClothingOrders();
        const bills = new Map();
        for (const order of Array.isArray(orders) ? orders : []) {
          if (order.bill?.invoiced_at && !bills.has(order.bill.id)) {
            bills.set(order.bill.id, { ...order.bill, round_name: order.round_name, state: order.state });
          }
        }
        setClothingBills([...bills.values()]);
      } catch (clothingError) {
        console.error('Clothing payments fetch error:', clothingError);
        setClothingBills([]);
      }
      try {
        setCampRegistrations(await listParentCampRegistrations(user.id));
      } catch (campError) {
        console.error('Camp payments fetch error:', campError);
        setCampRegistrations([]);
      }
    } catch (error) {
      console.error('Fetch error:', error);
      toast({ title: tx('Error'), description: tx('Failed to load payments data.'), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user]);

  const handleGetInvoice = async (booking) => {
    if (booking.receipt_url) {
      setPreview({ bookingId: booking.id, invoiceUrl: booking.receipt_url });
      return;
    }
    setInvoiceLoadingId(booking.id);
    try {
      const profile = await fetchProfile(user.id);
      const amount = parseFloat(String(booking.price).replace(/[^\d.]/g, ''));
      const data = await requestInvoice({
        booking,
        lesson: { price_amount: amount },
        profile,
        userId: user.id,
      });
      setPreview({ bookingId: booking.id, invoiceUrl: data?.url || null });
      fetchData();
    } catch (error) {
      toast({ title: tx('Error'), description: error.message || tx('Could not generate the invoice.'), variant: 'destructive' });
    } finally {
      setInvoiceLoadingId(null);
    }
  };

  const confirmCancel = async () => {
    if (campToCancel) {
      setCancelLoadingId(campToCancel.id);
      try {
        await cancelCampRegistration(campToCancel.id);
        toast({ title: tx('Registration cancelled'), description: tx('The unpaid camp invoice was cancelled.') });
        setCampToCancel(null);
        await fetchData();
      } catch (error) {
        toast({ title: tx('Could not cancel'), description: error.message, variant: 'destructive' });
      } finally {
        setCancelLoadingId(null);
      }
      return;
    }
    if (!bookingToCancel) return;
    setCancelLoadingId(bookingToCancel.id);
    try {
      await cancelBooking(bookingToCancel.id);
      toast({ title: tx('Booking cancelled'), description: tx('The unpaid invoice was cancelled.') });
      setBookingToCancel(null);
      await fetchData();
    } catch (error) {
      if (/queued for retry/i.test(error.message || '')) {
        toast({ title: tx('Booking cancelled'), description: tx('The invoice cancel will retry automatically.') });
        setBookingToCancel(null);
        await fetchData();
        return;
      }
      toast({ title: tx('Could not cancel'), description: error.message, variant: 'destructive' });
    } finally {
      setCancelLoadingId(null);
    }
  };

  const cancelTarget = bookingToCancel || campToCancel;

  return (
    <>
      <Helmet>
        <title>{tx('My Payments | AGC Padel Academy')}</title>
      </Helmet>
      <NewMasthead title={tx('My Payments')} lead={tx('Invoices for lessons and camp registrations. Pay with the QR slip.')} />
      <section className="nf-page nf-skin">
        <MembershipCollectionSection />
        <MyTrips onInvoice={(documentId) => setPreview({ tripDocumentId: documentId })} />
        {loading && <p className="nf-lead">{tx('Loading payments…')}</p>}
        {!loading && items.length === 0 && clothingBills.length === 0 && <p className="nf-lead">{tx('You have not made any bookings or camp registrations yet.')}</p>}
        <div className="nf-stack">
          {clothingBills.map((bill) => (
            <article key={`clothing-${bill.id}`} className="nf-card">
              <h3>{tx('AGC clothing')} · {bill.round_name}</h3>
              <p>{formatChf(bill.total)}{bill.document_nr ? ` · ${bill.document_nr}` : ''}</p>
              <span className={`nf-badge ${bill.paid_at ? 'is-paid' : 'is-pending'}`}>{tx(STATE_LABELS[bill.state] || bill.state)}</span>
              <div className="nf-row">
                <button type="button" className="nf-pill border-0" onClick={() => setPreview({ clothingBillId: bill.id })}>{tx('Invoice (PDF)')}</button>
              </div>
              {!bill.paid_at && <p>{tx('Pay with the QR slip on the invoice. You can pick the clothing up at the academy once it is paid.')}</p>}
            </article>
          ))}
          {items.map((item) => (
            item.kind === 'camp' ? (
              <CampCard
                key={`camp-${item.registration.id}`}
                registration={item.registration}
                invoiceLoadingId={invoiceLoadingId}
                cancelLoadingId={cancelLoadingId}
                onInvoice={() => setPreview({ campRegistrationId: item.registration.id })}
                onCancel={() => setCampToCancel(item.registration)}
              />
            ) : (
              <LessonCard
                key={`lesson-${item.booking.id}`}
                booking={item.booking}
                invoiceLoadingId={invoiceLoadingId}
                cancelLoadingId={cancelLoadingId}
                onInvoice={() => handleGetInvoice(item.booking)}
                onCancel={() => setBookingToCancel(item.booking)}
              />
            )
          ))}
        </div>
      </section>
      <NewInvoiceDialog
        open={Boolean(preview)}
        bookingId={preview?.bookingId}
        campRegistrationId={preview?.campRegistrationId}
        clothingBillId={preview?.clothingBillId}
        tripDocumentId={preview?.tripDocumentId}
        invoiceUrl={preview?.invoiceUrl}
        onClose={() => setPreview(null)}
      />
      <NewDialog
        open={Boolean(cancelTarget)}
        title={campToCancel ? tx('Cancel registration?') : tx('Cancel booking?')}
        onClose={() => {
          if (cancelLoadingId) return;
          setBookingToCancel(null);
          setCampToCancel(null);
        }}
      >
        <p>
          {campToCancel
            ? campPaymentTitle(campToCancel)
            : tx(bookingToCancel?.lesson_name || '')}
        </p>
        <p>{tx('This cancels the unpaid invoice. Paid invoices cannot be cancelled here.')}</p>
        <div className="nf-row">
          <button type="button" className="nf-pill is-quiet" disabled={Boolean(cancelLoadingId)} onClick={() => { setBookingToCancel(null); setCampToCancel(null); }}>{tx('Keep it')}</button>
          <button type="button" className="nf-pill border-0" disabled={Boolean(cancelLoadingId)} onClick={confirmCancel}>
            {cancelLoadingId ? tx('Cancelling…') : tx('Confirm cancel')}
          </button>
        </div>
      </NewDialog>
    </>
  );
};

/** "Add to my calendar" (feature 018): calendar file, plus a Google Calendar link. */
const AddToCalendar = ({ event }) => {
  const tx = useTx();
  if (!event) return null;
  return (
    <>
      <button type="button" className="nf-pill is-quiet" onClick={() => downloadIcs(event)}>{tx('Add to my calendar')}</button>
      <a className="nf-text-btn" href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer">{tx('Google Calendar')}</a>
    </>
  );
};

const LessonCard = ({ booking, invoiceLoadingId, cancelLoadingId, onInvoice, onCancel }) => {
  const tx = useTx();
  const state = paymentInvoiceState(booking);
  const doc = documentOf(booking);
  const canViewInvoice = Boolean(booking.receipt_url || doc || state === 'pending');
  return (
    <article className="nf-card">
      <h3>{tx(booking.lesson_name || '')}</h3>
      <p>{paymentCardDate(booking)} · {booking.price}{doc?.document_nr ? ` · ${doc.document_nr}` : ''}</p>
      <span className={`nf-badge is-${state}`}>{tx(badgeLabel[state] || state)}</span>
      <div className="nf-row">
        {canViewInvoice && state !== 'cancelled' && (
          <button type="button" className="nf-pill border-0" disabled={invoiceLoadingId === booking.id} onClick={onInvoice}>
            {invoiceLoadingId === booking.id ? tx('Opening…') : (booking.receipt_url || doc ? tx('Invoice (PDF)') : tx('Get invoice'))}
          </button>
        )}
        {state === 'pending' && (
          <button type="button" className="nf-text-btn" disabled={cancelLoadingId === booking.id} onClick={onCancel}>{tx('Cancel booking')}</button>
        )}
        <AddToCalendar event={calendarEventForBooking(booking)} />
      </div>
      {state === 'pending' && <p>{tx('Pay with the QR slip on the invoice. This booking is confirmed automatically after the bank transfer is recorded in Bexio. You can cancel it while it is still unpaid.')}</p>}
      {state === 'paid' && <p>{tx('This invoice is paid. Cancellation after payment is not available here yet.')}</p>}
    </article>
  );
};

const CampCard = ({ registration, invoiceLoadingId, cancelLoadingId, onInvoice, onCancel }) => {
  const tx = useTx();
  const state = paymentInvoiceState(registration);
  const doc = documentOf(registration);
  const unpaid = registration.status === 'pending_payment' && registration.payment_status !== 'confirmed';
  const amount = registration.total_amount != null ? `${registration.total_amount} ${registration.currency || 'CHF'}` : null;
  return (
    <article className="nf-card">
      <h3>{campPaymentTitle(registration)}</h3>
      <p>{paymentCardDate(registration)}{amount ? ` · ${amount}` : ''}{doc?.document_nr ? ` · ${doc.document_nr}` : ''}</p>
      <span className={`nf-badge is-${state}`}>{tx(badgeLabel[state] || state)}</span>
      <div className="nf-row">
        {state !== 'cancelled' && (
          <button type="button" className="nf-pill border-0" disabled={invoiceLoadingId === registration.id} onClick={onInvoice}>{tx('Invoice (PDF)')}</button>
        )}
        {unpaid && (
          <button type="button" className="nf-text-btn" disabled={cancelLoadingId === registration.id} onClick={onCancel}>{tx('Cancel registration')}</button>
        )}
        <AddToCalendar event={calendarEventForCamp(registration)} />
      </div>
      {state === 'pending' && <p>{tx('Pay with the QR slip on the invoice. This camp registration is confirmed automatically after the bank transfer is recorded in Bexio. You can cancel it while it is still unpaid.')}</p>}
      {state === 'paid' && <p>{tx('This invoice is paid. Cancellation after payment is not available here yet.')}</p>}
    </article>
  );
};

export default NewPaymentsPage;
