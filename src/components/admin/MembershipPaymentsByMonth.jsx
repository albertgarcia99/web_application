import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useNewLanguage, useTx } from '@/pages/new-frontend/newLanguage';
import {
  defaultMonth,
  listMembershipPayments,
  paymentMonths,
  paymentRows,
  paymentTotals,
} from '@/lib/membershipPayments';

const LOCALES = { EN: 'en-GB', ES: 'es-ES', DE: 'de-CH', FR: 'fr-CH', IT: 'it-CH' };

const STATE_LABEL = {
  paid: 'Paid',
  unpaid: 'Not paid',
  not_invoiced: 'Invoice not sent yet',
  reversed: 'Payment returned',
};

const STATE_CLASS = {
  paid: 'bg-green-900 text-green-200',
  unpaid: 'bg-red-900 text-red-200',
  not_invoiced: 'bg-gray-700 text-gray-200',
  reversed: 'bg-amber-900 text-amber-200',
};

const chf = (n) => `CHF ${Number(n).toFixed(2)}`;

/** Admin → Collections: paid and unpaid membership invoices of one month. */
const MembershipPaymentsByMonth = () => {
  const tx = useTx();
  const { code } = useNewLanguage();
  const [subjects, setSubjects] = useState([]);
  const [month, setMonth] = useState('');
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const rows = await listMembershipPayments();
      setSubjects(rows);
      setMonth((current) => current || defaultMonth(paymentMonths(rows)));
      setError('');
    } catch (loadError) {
      setError(loadError.message || tx('Could not load collections.'));
    }
  }, [tx]);

  useEffect(() => { load(); }, [load]);

  const months = useMemo(() => paymentMonths(subjects), [subjects]);
  const rows = useMemo(() => paymentRows(subjects, month), [subjects, month]);
  const totals = useMemo(() => paymentTotals(rows), [rows]);
  const visible = rows.filter((r) => {
    if (filter === 'paid') return r.state === 'paid';
    if (filter === 'unpaid') return r.state === 'unpaid' || r.state === 'not_invoiced';
    return true;
  });

  const monthName = (m) => {
    const [y, mo] = m.split('-').map(Number);
    return new Intl.DateTimeFormat(LOCALES[code] || 'de-CH', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(Date.UTC(y, mo - 1, 1)));
  };

  return (
    <Card className="bg-gray-900 border-gray-800 text-white mb-4">
      <CardHeader>
        <CardTitle>{tx('Membership payments by month')}</CardTitle>
        <CardDescription className="text-gray-400">
          {tx('Payments are marked automatically when the bank transfer reaches Bexio (checked every few hours).')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? <p className="text-red-400">{error}</p> : null}
        {months.length === 0 && !error ? <p className="text-gray-400">{tx('No membership invoices yet.')}</p> : null}
        {months.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="payments-month" className="text-sm text-gray-300">{tx('Month')}</label>
              <select
                id="payments-month"
                className="rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-white"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              >
                {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              </select>
              <label htmlFor="payments-filter" className="text-sm text-gray-300">{tx('Show')}</label>
              <select
                id="payments-filter"
                className="rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-white"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">{tx('All')}</option>
                <option value="unpaid">{tx('Not paid')}</option>
                <option value="paid">{tx('Paid')}</option>
              </select>
              <button type="button" className="text-sm text-gray-300 underline" onClick={load}>{tx('Refresh')}</button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-green-800 p-3">
                <p className="text-sm text-gray-300">{tx('Paid')}</p>
                <p className="text-xl font-semibold text-green-300">{chf(totals.paid)}</p>
                <p className="text-sm text-gray-400">{tx('{n} invoices', { n: totals.paidCount })}</p>
              </div>
              <div className="rounded-lg border border-red-800 p-3">
                <p className="text-sm text-gray-300">{tx('Not paid')}</p>
                <p className="text-xl font-semibold text-red-300">{chf(totals.unpaid)}</p>
                <p className="text-sm text-gray-400">{tx('{n} invoices', { n: totals.unpaidCount })}</p>
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="text-gray-400">{tx('Nothing to show for this month.')}</p>
            ) : (
              <ul className="divide-y divide-gray-800">
                {visible.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {r.label}
                      {r.kind === 'fee' ? <span className="ml-2 text-xs text-gray-400">{tx('10% late surcharge')}</span> : null}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="text-gray-300">{chf(r.amount)}</span>
                      <span className={`rounded px-2 py-0.5 text-xs ${STATE_CLASS[r.state]}`}>
                        {tx(STATE_LABEL[r.state])}
                        {r.state === 'paid' && r.paidAt ? ` · ${new Date(r.paidAt).toLocaleDateString('de-CH')}` : ''}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default MembershipPaymentsByMonth;
