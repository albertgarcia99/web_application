import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import KidsPurchaseStep from '@/components/kids/KidsPurchaseStep';
import { kidsUi } from '@/components/kids/kidsCopy';
import {
  displayStatus,
  fetchKidsInvoicePdf,
  listMyKidsEnrolments,
  listMyRegisteredChildren,
  listSemesters,
  myRegistrationPdf,
  nextSemesterFor,
  setContinuation,
} from '@/lib/kids';

const chf = (v) => `CHF ${Number(v ?? 0).toFixed(2)}`;
const swiss = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');
const hhmm = (t) => String(t ?? '').slice(0, 5);
const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;

const STATUS_CLASS = {
  waiting_group: 'text-yellow-300',
  waiting_payment: 'text-yellow-300',
  active: 'text-green-400',
  ended: 'text-gray-400',
  cancelled: 'text-red-400',
};

/**
 * Kids enrolments on the parent's profile (spec 013 US4/US5, contracts/ui.md).
 * One card per child. Props: language, onRegister() for "Register a child" / "Fill in a new form".
 */
const KidsEnrolmentsSection = ({ language = 'EN', onRegister }) => {
  const t = useMemo(() => kidsUi(language), [language]);
  const p = t.profile;
  const [enrolments, setEnrolments] = useState([]);
  const [registered, setRegistered] = useState([]);
  const [openSemesters, setOpenSemesters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [purchase, setPurchase] = useState(null); // { registrationId, kids, confirmFirst }

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rows, regs, sems] = await Promise.all([
        listMyKidsEnrolments(),
        listMyRegisteredChildren(),
        listSemesters({ openOnly: true }),
      ]);
      setEnrolments(rows);
      setRegistered(regs);
      setOpenSemesters(sems);
    } catch {
      setError(p.loadError);
    } finally {
      setLoading(false);
    }
  }, [p.loadError]);

  useEffect(() => { load(); }, [load]);

  const children = useMemo(() => {
    const byChild = new Map();
    for (const reg of registered) {
      byChild.set(reg.child_id, { child_id: reg.child_id, first_name: reg.first_name, last_name: reg.last_name, latest: reg, enrolments: [] });
    }
    for (const e of enrolments) {
      const child = one(e.child);
      if (!byChild.has(e.child_id)) {
        byChild.set(e.child_id, { child_id: e.child_id, first_name: child?.first_name, last_name: child?.last_name, latest: null, enrolments: [] });
      }
      byChild.get(e.child_id).enrolments.push(e);
    }
    return [...byChild.values()];
  }, [enrolments, registered]);

  const purchaseKid = (c) => ({
    child_id: c.child_id,
    first_name: c.first_name,
    last_name: c.last_name,
    programme: c.latest?.programme,
    duration_minutes: c.latest?.duration_minutes,
    days_per_week: c.latest?.days_per_week,
  });

  const withBusy = async (key, fn) => {
    setBusy(key);
    setError('');
    try {
      await fn();
    } catch {
      setError(t.tryAgain);
    } finally {
      setBusy('');
    }
  };

  const openInvoice = (documentId) => withBusy(documentId, async () => {
    const url = await fetchKidsInvoicePdf(documentId);
    window.open(url, '_blank', 'noopener');
  });

  const openRegistration = (path) => withBusy(path, async () => {
    const url = await myRegistrationPdf(path);
    window.open(url, '_blank', 'noopener');
  });

  const toggleContinuation = (e, value) => withBusy(`c-${e.id}`, async () => {
    await setContinuation(e.id, value);
    setEnrolments((rows) => rows.map((r) => (r.id === e.id ? { ...r, continues_next_semester: value } : r)));
  });

  if (loading) return <Loader2 className="h-6 w-6 animate-spin text-green-500" />;

  if (purchase) {
    return (
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">{t.stepPurchase}</h2>
          <Button type="button" variant="outline" onClick={() => setPurchase(null)}>{p.close}</Button>
        </div>
        {purchase.confirmFirst && !purchase.confirmed ? (
          <div className="space-y-3 rounded-xl border border-gray-800 p-4">
            <p>{p.confirmAnswers}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" className="bg-green-500 text-black hover:bg-green-400"
                onClick={() => setPurchase({ ...purchase, confirmed: true })}>{t.yes}</Button>
              {onRegister && <Button type="button" variant="outline" onClick={onRegister}>{p.newForm}</Button>}
            </div>
          </div>
        ) : (
          <KidsPurchaseStep language={language} registrationId={purchase.registrationId} kids={purchase.kids}
            onDone={() => { setPurchase(null); load(); }} />
        )}
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{p.title}</h2>
        {onRegister && <Button type="button" variant="outline" onClick={onRegister}>{p.register}</Button>}
      </div>
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      {!children.length && <p className="text-gray-400">{p.empty}</p>}

      {children.map((c) => {
        const next = nextSemesterFor(c.child_id, c.enrolments, openSemesters);
        const neverEnrolled = c.enrolments.length === 0;
        return (
          <article key={c.child_id} className="space-y-4 rounded-xl border border-gray-800 p-4">
            <h3 className="text-lg font-semibold">{c.first_name} {c.last_name}</h3>

            {c.enrolments.map((e) => {
              const status = displayStatus(e);
              const semester = one(e.semester);
              const invoice = one(e.invoice);
              const lateFee = one(e.late_fee);
              const registration = one(e.registration);
              const groups = [...(e.groups ?? [])].sort((a, b) => a.weekday - b.weekday);
              const assigned = e.sessions != null;
              return (
                <div key={e.id} className="space-y-3 border-t border-gray-800 pt-3 first:border-t-0 first:pt-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">{semester?.name}</p>
                    <span className={`text-sm font-semibold ${STATUS_CLASS[status] ?? ''}`}>{t.statuses[status]}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    <dt className="text-gray-400">{t.programme}</dt><dd>{t.programmes[e.programme]}</dd>
                    <dt className="text-gray-400">{t.product}</dt>
                    <dd>{e.duration_minutes} {t.minutes} · {e.days_per_week} × / {t.daysPerWeek.toLowerCase()}</dd>
                    <dt className="text-gray-400">{t.startWeek}</dt><dd>{t.weekOf} {swiss(e.start_week)}</dd>
                    <dt className="text-gray-400">{p.groups}</dt>
                    <dd>
                      {groups.length
                        ? groups.map((g) => {
                          const group = one(g.group);
                          return <span key={g.weekday} className="block">{t.weekdays[g.weekday]} {hhmm(group?.start_time)}–{hhmm(group?.end_time)}</span>;
                        })
                        : <span className="text-gray-400">{p.notAssigned}</span>}
                    </dd>
                    <dt className="text-gray-400">{p.sessions}</dt>
                    <dd>{assigned ? e.sessions : `${e.estimated_sessions} (${p.estimated})`}</dd>
                    <dt className="text-gray-400">{p.total}</dt>
                    <dd>{assigned ? chf(e.total_amount) : `${chf(e.estimated_total)} (${p.estimated})`}</dd>
                    {e.reminder_sent_at && (<><dt className="text-gray-400">{p.reminderSent}</dt><dd>{swiss(e.reminder_sent_at)}</dd></>)}
                    {e.late_fee_document_id && (<><dt className="text-yellow-300">{p.lateFee}</dt><dd className="text-yellow-300">{chf(e.late_fee_amount)}</dd></>)}
                  </dl>

                  <div className="flex flex-wrap gap-2">
                    {invoice?.id && (
                      <Button type="button" variant="outline" size="sm" disabled={busy === invoice.id} onClick={() => openInvoice(invoice.id)}>
                        <FileText className="mr-1 h-4 w-4" />{p.invoice} {invoice.document_nr ?? ''}
                      </Button>
                    )}
                    {lateFee?.id && (
                      <Button type="button" variant="outline" size="sm" disabled={busy === lateFee.id} onClick={() => openInvoice(lateFee.id)}>
                        <FileText className="mr-1 h-4 w-4" />{p.lateFeeInvoice} {lateFee.document_nr ?? ''}
                      </Button>
                    )}
                    {registration?.pdf_path && (
                      <Button type="button" variant="outline" size="sm" disabled={busy === registration.pdf_path}
                        onClick={() => openRegistration(registration.pdf_path)}>
                        <FileText className="mr-1 h-4 w-4" />{p.registrationPdf}
                      </Button>
                    )}
                  </div>

                  {status !== 'cancelled' && status !== 'ended' && (
                    <div className="space-y-1">
                      <label className="flex items-center gap-2 text-sm" htmlFor={`kc-${e.id}`}>
                        <Checkbox id={`kc-${e.id}`} checked={e.continues_next_semester !== false} disabled={busy === `c-${e.id}`}
                          onCheckedChange={(v) => toggleContinuation(e, v === true)} />
                        {p.continues}
                      </label>
                      <p className="text-xs text-gray-400">{p.cannotCancel}</p>
                    </div>
                  )}
                </div>
              );
            })}

            {c.latest && next && (
              neverEnrolled ? (
                <Button type="button" className="bg-green-500 text-black hover:bg-green-400"
                  onClick={() => setPurchase({ registrationId: c.latest.registration_id, kids: [purchaseKid(c)], confirmFirst: false })}>
                  {p.chooseStartWeek}
                </Button>
              ) : (
                <Button type="button" variant="outline"
                  onClick={() => setPurchase({ registrationId: null, kids: [purchaseKid(c)], confirmFirst: true })}>
                  {p.enrolFor.replace('{semester}', next.name)}
                </Button>
              )
            )}
          </article>
        );
      })}
    </section>
  );
};

export default KidsEnrolmentsSection;
