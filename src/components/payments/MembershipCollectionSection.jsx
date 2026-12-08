import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { fetchMembershipInvoicePdf } from '@/lib/billing';
import { useTx } from '@/pages/new-frontend/newLanguage';
import { COLLECTION_COPY, formatDiscountLine, listCollectionSubjects, requestNewMandate, setCollectionMethod } from '@/lib/membershipCollection';

// Membership collection block of the new Payments page. Same data and
// actions as the "Membership collection" block of src/pages/PaymentsPage.jsx.

function latestMandate(subject) {
  const rows = subject.direct_debit_mandates ?? [];
  return [...rows].sort((left, right) => right.attempt_no - left.attempt_no)[0] ?? null;
}

function subjectStatusCopy(subject) {
  const mandate = latestMandate(subject);
  if (mandate?.status === 'proposal_sent') return COLLECTION_COPY.waiting;
  if (mandate?.status === 'unsupported_bank') return COLLECTION_COPY.unsupported;
  return COLLECTION_COPY.invoice;
}

function intentRequests(intent) {
  const requests = intent.collection_requests ?? [];
  return Array.isArray(requests) ? requests : [requests];
}

const TITLE = 'Membership collection';

const MembershipCollectionSection = () => {
  const tx = useTx();
  const { toast } = useToast();
  const [subjects, setSubjects] = useState([]);

  const load = useCallback(async () => {
    try {
      setSubjects(await listCollectionSubjects());
    } catch (error) {
      console.error('Membership collection fetch error:', error);
      setSubjects([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fail = (error) => {
    const message = error.message || '';
    toast({
      title: tx(TITLE),
      description: message.includes('collection_channel_not_configured') ? tx(COLLECTION_COPY.unavailable) : message,
      variant: 'destructive',
    });
  };

  const chooseMethod = async (subjectId, method) => {
    try {
      await setCollectionMethod(subjectId, method);
      toast({ title: tx(TITLE), description: tx(method === 'qr_invoice' ? COLLECTION_COPY.invoice : COLLECTION_COPY.waiting) });
      await load();
    } catch (error) {
      fail(error);
    }
  };

  const chooseNewMandate = async (subjectId) => {
    try {
      await requestNewMandate(subjectId);
      toast({ title: tx(TITLE), description: tx(COLLECTION_COPY.waiting) });
      await load();
    } catch (error) {
      fail(error);
    }
  };

  const openInvoice = async (intentId) => {
    try {
      const result = await fetchMembershipInvoicePdf(intentId);
      if (result.qrPayHidden) {
        toast({ title: tx(TITLE), description: tx(COLLECTION_COPY.submitted) });
        return;
      }
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      toast({ title: tx(TITLE), description: error.message || tx('Could not open the invoice.'), variant: 'destructive' });
    }
  };

  if (subjects.length === 0) return null;

  return (
    <section className="nf-card" aria-labelledby="membership-collection">
      <h2 id="membership-collection">{tx(TITLE)}</h2>
      <p>{tx(COLLECTION_COPY.unavailable)}</p>
      {subjects.map((subject) => {
        const mandate = latestMandate(subject);
        return (
          <div key={subject.id}>
            <b>{subject.display_label}</b>
            <p>{tx(subjectStatusCopy(subject))}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="nf-pill is-quiet" onClick={() => chooseMethod(subject.id, 'qr_invoice')}>{tx('Pay by invoice')}</button>
              <button type="button" className="nf-pill is-quiet" onClick={() => chooseMethod(subject.id, 'automatic_collection')}>{tx('Automatic collection')}</button>
              {mandate?.status === 'rejected' || mandate?.status === 'revoked' ? (
                <button type="button" className="nf-pill is-quiet" onClick={() => chooseNewMandate(subject.id)}>{tx('Request a new mandate')}</button>
              ) : null}
            </div>
            {(subject.membership_period_intents ?? []).map((intent) => {
              const hidden = intentRequests(intent).some((row) => row.status === 'submitted');
              return (
                <div key={intent.id}>
                  <p>{intent.period_key} · CHF {intent.amount} · {intent.status}</p>
                  {formatDiscountLine(intent, tx) ? <p className="text-xs">{formatDiscountLine(intent, tx)}</p> : null}
                  {hidden ? <p>{tx(COLLECTION_COPY.submitted)}</p> : null}
                  {!hidden && intent.status !== 'paid' && intent.status !== 'reversed' ? (
                    <button type="button" className="nf-pill is-quiet" onClick={() => openInvoice(intent.id)}>{tx('Pay by invoice')}</button>
                  ) : null}
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
};

export default MembershipCollectionSection;
