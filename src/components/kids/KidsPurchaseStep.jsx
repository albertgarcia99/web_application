import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { listCountingWeeks, listSemesters, purchase, quotePreview } from '@/lib/kids';
import { kidsUi } from '@/components/kids/kidsCopy';

const selectClass = 'h-10 w-full rounded-md border border-gray-700 bg-gray-950 px-3 text-sm text-white';
const chf = (v) => `CHF ${Number(v ?? 0).toFixed(2)}`;
const swiss = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');

/**
 * Step 2 of the Kids flow (contracts/ui.md): semester and start week per child, estimate, confirm.
 * Props: language, registrationId (may be null to use each child's latest answers),
 * kids [{ child_id, first_name, last_name, programme, duration_minutes, days_per_week }], onDone(result).
 */
const KidsPurchaseStep = ({ language = 'EN', registrationId = null, kids: children = [], onDone }) => {
  const t = useMemo(() => kidsUi(language), [language]);
  const [semesters, setSemesters] = useState([]);
  const [semesterId, setSemesterId] = useState('');
  const [weeks, setWeeks] = useState([]);
  const [startWeeks, setStartWeeks] = useState({});
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    listSemesters({ openOnly: true })
      .then((rows) => { if (alive) { setSemesters(rows); setSemesterId(rows[0]?.id || ''); } })
      .catch(() => alive && setError(t.tryAgain))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [t]);

  useEffect(() => {
    if (!semesterId) return undefined;
    let alive = true;
    setQuote(null);
    listCountingWeeks(semesterId).then((rows) => {
      if (!alive) return;
      const available = (rows ?? []).filter((w) => w.available);
      setWeeks(available);
      const first = available[0]?.week_start || '';
      setStartWeeks(Object.fromEntries(children.map((c) => [c.child_id, first])));
    }).catch(() => alive && setError(t.tryAgain));
    return () => { alive = false; };
  }, [semesterId, children, t]);

  const items = useMemo(
    () => children.map((c) => ({ child_id: c.child_id, start_week: startWeeks[c.child_id] })).filter((i) => i.start_week),
    [children, startWeeks],
  );

  useEffect(() => {
    if (!semesterId || items.length !== children.length || items.length === 0) return undefined;
    let alive = true;
    setError('');
    quotePreview(semesterId, items)
      .then((q) => alive && setQuote(q))
      .catch((err) => alive && setError(err?.code === 'child_already_enrolled' ? t.alreadyEnrolled : t.tryAgain));
    return () => { alive = false; };
  }, [semesterId, items, children.length, t]);

  const onConfirm = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await purchase(registrationId, semesterId, items);
      setDone(true);
      onDone?.(result);
    } catch (err) {
      setError(err?.code === 'child_already_enrolled' ? t.alreadyEnrolled : t.tryAgain);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loader2 className="h-6 w-6 animate-spin text-green-500" />;
  if (done) return <p className="rounded-xl border border-green-700 p-4 text-green-400" role="status">{t.done}</p>;
  if (!semesters.length) return <p className="text-gray-400">{t.noOpenSemester}</p>;

  const quoteFor = (childId) => quote?.items?.find((i) => i.child_id === childId);

  return (
    <div className="space-y-6">
      <div>
        <Label htmlFor="kp-semester">{t.semester}</Label>
        <select id="kp-semester" className={selectClass} value={semesterId} onChange={(e) => setSemesterId(e.target.value)}>
          {semesters.map((s) => <option key={s.id} value={s.id}>{s.name} ({swiss(s.starts_on)} – {swiss(s.ends_on)})</option>)}
        </select>
      </div>

      {children.map((c) => {
        const q = quoteFor(c.child_id);
        return (
          <div key={c.child_id} className="space-y-3 rounded-xl border border-gray-800 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-semibold">{c.first_name} {c.last_name}</h3>
              <span className="text-sm text-gray-400">
                {t.programmes[c.programme]} · {c.duration_minutes} {t.minutes} · {c.days_per_week} × / {t.daysPerWeek.toLowerCase()}
              </span>
            </div>
            <div>
              <Label htmlFor={`kp-week-${c.child_id}`}>{t.startWeek}</Label>
              <select id={`kp-week-${c.child_id}`} className={selectClass} value={startWeeks[c.child_id] || ''}
                onChange={(e) => setStartWeeks((s) => ({ ...s, [c.child_id]: e.target.value }))}>
                {weeks.map((w) => <option key={w.week_start} value={w.week_start}>{t.weekOf} {swiss(w.week_start)}</option>)}
              </select>
            </div>
            {q && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-gray-400">{t.estimatedSessions}</dt><dd>{q.estimated_sessions}</dd>
                <dt className="text-gray-400">{t.pricePerSession}</dt><dd>{chf(q.price_per_session)}</dd>
                {Number(q.sibling_pct) > 0 && (<><dt className="text-gray-400">{t.siblingDiscount} {Number(q.sibling_pct)} %</dt><dd>− {chf(q.sibling_amount)}</dd></>)}
                <dt className="font-semibold">{t.estimatedTotal}</dt><dd className="font-semibold">{chf(q.estimated_total)}</dd>
              </dl>
            )}
          </div>
        );
      })}

      {quote && (
        <div className="rounded-xl border border-gray-800 p-4 text-sm">
          <p className="text-base font-semibold">{t.purchaseTotal}: {chf(quote.purchase_total)}</p>
          <p className="mt-1 text-gray-400">{t.estimateNote}</p>
          <p className="mt-1 text-gray-400">{t.siblingNote}</p>
        </div>
      )}

      <details className="rounded-xl border border-gray-800 p-4 text-sm">
        <summary className="cursor-pointer font-medium">{t.rules}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-300">
          {t.conditionsList.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </details>

      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      <Button type="button" onClick={onConfirm} disabled={busy || !quote} className="bg-green-500 text-black hover:bg-green-400">
        {busy ? t.confirming : t.confirm}
      </Button>
    </div>
  );
};

export default KidsPurchaseStep;
