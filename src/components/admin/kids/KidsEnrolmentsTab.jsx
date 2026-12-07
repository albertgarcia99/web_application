import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ENROLMENT_STATUSES,
  PROGRAMME_CODES,
  adjustEnrolment,
  ageOn,
  allowedProducts,
  assignGroups,
  cancelEnrolment,
  changeProduct,
  displayStatus,
  getRegistrationChild,
  groupDuration,
  listEnrolments,
  listKidsGroups,
  listSemesters,
  reassignGroups,
  retryInvoice,
} from '@/lib/kids';
import {
  EXPERIENCE_LABELS,
  PROGRAMME_LABELS,
  STATUS_LABELS,
  WEEKDAY_LABELS,
  WEEKDAY_SHORT,
  chf,
  errorText,
  selectClass,
  swissDate,
  timeShort,
} from './kidsAdminShared';

const groupText = (g) => `${g.name} · ${WEEKDAY_LABELS[g.weekday]} ${timeShort(g.start_time)}–${timeShort(g.end_time)}`;

function EnrolmentDetail({ enrolment, groups, onChanged, onClose }) {
  const { toast } = useToast();
  const [answers, setAnswers] = useState(null);
  const [picked, setPicked] = useState([]);
  const [reason, setReason] = useState('');
  const [product, setProduct] = useState({
    programme: enrolment.programme, duration_minutes: enrolment.duration_minutes, days_per_week: enrolment.days_per_week,
  });
  const [amount, setAmount] = useState(String(enrolment.manual_adjustment ?? 0));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getRegistrationChild(enrolment.registration_id, enrolment.child_id).then((a) => alive && setAnswers(a)).catch(() => {});
    setPicked((enrolment.groups ?? []).map((g) => g.group?.id).filter(Boolean));
    return () => { alive = false; };
  }, [enrolment]);

  const fitting = groups.filter((g) => g.is_active && groupDuration(g) === enrolment.duration_minutes);
  const invoiced = Boolean(enrolment.invoice_document_id);
  const allowed = allowedProducts(product.programme);

  const run = async (fn, okText) => {
    setBusy(true);
    try {
      const result = await fn();
      toast({ title: okText, description: result?.invoice && !result.invoice.issued ? 'Days assigned. The invoice could not be issued yet: use "Retry invoice".' : undefined });
      await onChanged();
    } catch (err) {
      toast({ title: 'Not saved', description: errorText(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pickedDays = new Set(groups.filter((g) => picked.includes(g.id)).map((g) => g.weekday));
  const pickOk = picked.length === enrolment.days_per_week && pickedDays.size === picked.length;

  return (
    <Card className="bg-gray-900 border-gray-700 text-white">
      <CardHeader>
        <CardTitle>{enrolment.child?.first_name} {enrolment.child?.last_name}</CardTitle>
        <CardDescription>
          {enrolment.semester?.name} · {PROGRAMME_LABELS[enrolment.programme]} · {enrolment.duration_minutes} min × {enrolment.days_per_week} day(s) · from {swissDate(enrolment.start_week)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {answers && (
          <div className="grid gap-1 md:grid-cols-2">
            <p>Experience: {EXPERIENCE_LABELS[answers.experience]}</p>
            <p>Preferred days: {(answers.preferred_weekdays ?? []).map((d) => WEEKDAY_SHORT[d]).join(', ') || '—'}</p>
            <p>School: {answers.school || '—'}</p>
            <p>Other sports: {answers.other_sports || '—'}</p>
            <p className={answers.has_medical_info ? 'text-yellow-300' : ''}>
              Medical: {answers.has_medical_info ? answers.medical_details : 'No'}
            </p>
            <p>Photo/video: {answers.photo_video_consent ? 'Yes' : 'No'}</p>
          </div>
        )}

        <div className="space-y-2">
          <p className="font-semibold">{enrolment.status === 'waiting_group' ? 'Assign groups' : 'Groups'}</p>
          <p className="text-xs text-gray-400">Choose {enrolment.days_per_week} active Kids group(s) of {enrolment.duration_minutes} min on different weekdays. The final price uses the real days.</p>
          <div className="grid gap-1 md:grid-cols-2">
            {fitting.map((g) => (
              <label key={g.id} className="flex items-center gap-2">
                <input type="checkbox" checked={picked.includes(g.id)} onChange={() => toggle(g.id)} disabled={enrolment.status === 'cancelled'} />
                {groupText(g)}
              </label>
            ))}
            {fitting.length === 0 && <p className="text-gray-400">No active Kids group of {enrolment.duration_minutes} min.</p>}
          </div>
          {enrolment.status === 'waiting_group' && (
            <Button type="button" disabled={busy || !pickOk} className="bg-green-500 text-black hover:bg-green-400"
              onClick={() => run(() => assignGroups(enrolment.id, picked), 'Days assigned and invoice sent')}>
              Assign and send invoice
            </Button>
          )}
          {['waiting_payment', 'active'].includes(enrolment.status) && (
            <div className="flex flex-wrap items-end gap-2">
              <Input className="max-w-xs" placeholder="Reason for the change" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button type="button" variant="outline" disabled={busy || !pickOk || !reason.trim()}
                onClick={() => run(() => reassignGroups(enrolment.id, picked, reason), 'Groups changed (price unchanged)')}>
                Reassign
              </Button>
            </div>
          )}
        </div>

        {enrolment.status !== 'cancelled' && (
          <div className="space-y-2">
            <p className="font-semibold">Change programme or product</p>
            <div className="grid gap-2 md:grid-cols-3">
              <select className={selectClass} value={product.programme} onChange={(e) => setProduct({ ...product, programme: e.target.value })} aria-label="Programme">
                {PROGRAMME_CODES.map((p) => <option key={p} value={p}>{PROGRAMME_LABELS[p]}</option>)}
              </select>
              <select className={selectClass} value={product.duration_minutes} disabled={invoiced} onChange={(e) => setProduct({ ...product, duration_minutes: Number(e.target.value) })} aria-label="Duration">
                {allowed.durations.map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
              <select className={selectClass} value={product.days_per_week} disabled={invoiced} onChange={(e) => setProduct({ ...product, days_per_week: Number(e.target.value) })} aria-label="Days per week">
                {allowed.days.map((d) => <option key={d} value={d}>{d} day(s)</option>)}
              </select>
            </div>
            <p className="text-xs text-gray-400">
              {invoiced ? 'The invoice is issued: only the programme is recorded. Use Bexio for money changes.' : 'Before the invoice the estimate is recomputed; new days or duration need a new assignment.'}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <Input className="max-w-xs" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button type="button" variant="outline" disabled={busy || !reason.trim()}
                onClick={() => run(() => changeProduct(enrolment.id, product, reason), 'Product changed')}>
                Change product
              </Button>
            </div>
          </div>
        )}

        {!invoiced && enrolment.status !== 'cancelled' && (
          <div className="space-y-2">
            <p className="font-semibold">Manual adjustment (before the invoice)</p>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label htmlFor="kids-adj">Amount CHF (negative = discount)</Label>
                <Input id="kids-adj" type="number" step="0.05" value={amount} onChange={(e) => setAmount(e.target.value)} className="max-w-[10rem]" />
              </div>
              <Input className="max-w-xs" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button type="button" variant="outline" disabled={busy || (Number(amount) !== 0 && !reason.trim())}
                onClick={() => run(() => adjustEnrolment(enrolment.id, Number(amount), reason), 'Adjustment saved')}>
                Save adjustment
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-gray-800 pt-3">
          {enrolment.status === 'waiting_payment' && !invoiced && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => run(() => retryInvoice(enrolment.id), 'Invoice issued')}>Retry invoice</Button>
          )}
          {['waiting_group', 'waiting_payment'].includes(enrolment.status) && (
            <Button type="button" variant="destructive" disabled={busy || !reason.trim()}
              onClick={() => run(() => cancelEnrolment(enrolment.id, reason), 'Enrolment cancelled')}>
              Cancel enrolment
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
        </div>
        {enrolment.status === 'waiting_payment' && invoiced && (
          <p className="text-xs text-gray-400">To cancel after the invoice, cancel the invoice in Bexio first, then cancel here (reason required).</p>
        )}
      </CardContent>
    </Card>
  );
}

const KidsEnrolmentsTab = () => {
  const { toast } = useToast();
  const [semesters, setSemesters] = useState([]);
  const [semesterId, setSemesterId] = useState('');
  const [status, setStatus] = useState('all');
  const [rows, setRows] = useState([]);
  const [groups, setGroups] = useState([]);
  const [openId, setOpenId] = useState('');
  const [loading, setLoading] = useState(true);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    listSemesters().then((s) => {
      setSemesters(s);
      setSemesterId(s.find((x) => x.status === 'open')?.id || s[s.length - 1]?.id || '');
    }).catch(() => {});
    listKidsGroups().then(setGroups).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listEnrolments({ semesterId: semesterId || undefined, status }));
    } catch (err) {
      toast({ title: 'Could not load enrolments', description: errorText(err), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [semesterId, status, toast]);

  useEffect(() => { load(); }, [load]);

  const open = useMemo(() => rows.find((r) => r.id === openId), [rows, openId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <select className={`${selectClass} max-w-xs`} value={semesterId} onChange={(e) => setSemesterId(e.target.value)} aria-label="Semester">
          <option value="">All semesters</option>
          {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className={`${selectClass} max-w-xs`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="all">All statuses</option>
          {ENROLMENT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      {open && <EnrolmentDetail enrolment={open} groups={groups} onChanged={load} onClose={() => setOpenId('')} />}

      {loading ? <Loader2 className="h-6 w-6 animate-spin text-green-500" /> : (
        <div className="overflow-x-auto rounded-xl border border-gray-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-900 text-xs uppercase text-gray-400">
              <tr>
                <th className="p-2">Child</th><th className="p-2">Age</th><th className="p-2">Programme</th>
                <th className="p-2">Product</th><th className="p-2">Start</th><th className="p-2">Days</th>
                <th className="p-2">Total</th><th className="p-2">Status</th><th className="p-2">Invoice</th>
                <th className="p-2">Follow-up</th><th className="p-2">Next sem.</th><th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const shown = displayStatus(r, today);
                return (
                  <tr key={r.id} className="border-t border-gray-800">
                    <td className="p-2">{r.child?.first_name} {r.child?.last_name}</td>
                    <td className="p-2">{ageOn(r.child?.date_of_birth, today) ?? '—'}</td>
                    <td className="p-2">{PROGRAMME_LABELS[r.programme]}</td>
                    <td className="p-2">{r.duration_minutes}′ × {r.days_per_week}</td>
                    <td className="p-2">{swissDate(r.start_week)}</td>
                    <td className="p-2">{(r.groups ?? []).map((g) => WEEKDAY_SHORT[g.weekday]).join(' ') || '—'}</td>
                    <td className="p-2">
                      {r.total_amount != null ? chf(r.total_amount) : <span className="text-gray-400">≈ {chf(r.estimated_total)}</span>}
                      {Number(r.sibling_pct) > 0 && <span className="block text-xs text-gray-400">−{Number(r.sibling_pct)} % sibling</span>}
                    </td>
                    <td className="p-2">{STATUS_LABELS[shown]}</td>
                    <td className="p-2">{r.invoice ? `${r.invoice.document_nr ?? '…'} · ${r.invoice.status}` : '—'}</td>
                    <td className="p-2 text-xs">
                      {r.reminder_sent_at && <span className="block">Reminder {swissDate(r.reminder_sent_at)}</span>}
                      {r.late_fee_document_id && <span className="block text-yellow-300">Late fee {chf(r.late_fee_amount)}{r.late_fee?.document_nr ? ` · ${r.late_fee.document_nr}` : ''}</span>}
                    </td>
                    <td className="p-2">{r.continues_next_semester ? 'Yes' : <span className="text-yellow-300">Not continuing</span>}</td>
                    <td className="p-2"><Button type="button" size="sm" variant="outline" onClick={() => setOpenId(r.id)}>Open</Button></td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td className="p-4 text-gray-400" colSpan={12}>No enrolments.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default KidsEnrolmentsTab;
