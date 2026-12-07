import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  CLOSURE_REASONS,
  deleteClosure,
  getSemesterCalendar,
  listClosures,
  listSemesters,
  saveClosure,
  saveSemester,
  summarizeCalendar,
} from '@/lib/kids';
import { CLOSURE_LABELS, WEEKDAY_SHORT, errorText, selectClass, swissDate } from './kidsAdminShared';

const EMPTY_SEMESTER = { id: null, name: '', starts_on: '', ends_on: '', status: 'draft' };
const EMPTY_CLOSURE = { starts_on: '', ends_on: '', reason_type: 'school_holiday', note: '' };

const KidsSemestersTab = () => {
  const { toast } = useToast();
  const [semesters, setSemesters] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState(EMPTY_SEMESTER);
  const [closures, setClosures] = useState([]);
  const [calendar, setCalendar] = useState([]);
  const [closure, setClosure] = useState(EMPTY_CLOSURE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSemesters = useCallback(async (keepId) => {
    setLoading(true);
    try {
      const rows = await listSemesters();
      setSemesters(rows);
      const id = keepId || rows.find((s) => s.status !== 'closed')?.id || rows[0]?.id || '';
      setSelectedId(id);
    } catch (err) {
      toast({ title: 'Could not load semesters', description: errorText(err), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadDetail = useCallback(async (id) => {
    if (!id) { setClosures([]); setCalendar([]); return; }
    try {
      const [c, cal] = await Promise.all([listClosures(id), getSemesterCalendar(id)]);
      setClosures(c);
      setCalendar(cal ?? []);
    } catch (err) {
      toast({ title: 'Could not load the calendar', description: errorText(err), variant: 'destructive' });
    }
  }, [toast]);

  useEffect(() => { loadSemesters(); }, [loadSemesters]);
  useEffect(() => {
    const s = semesters.find((x) => x.id === selectedId);
    setForm(s ? { ...s } : EMPTY_SEMESTER);
    loadDetail(selectedId);
  }, [selectedId, semesters, loadDetail]);

  const summary = useMemo(() => summarizeCalendar(calendar), [calendar]);

  const onSaveSemester = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { semester } = await saveSemester({
        id: form.id || undefined, name: form.name, starts_on: form.starts_on, ends_on: form.ends_on, status: form.status,
      });
      toast({ title: 'Semester saved' });
      await loadSemesters(semester?.id);
    } catch (err) {
      toast({ title: 'Could not save', description: errorText(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const onAddClosure = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveClosure({ ...closure, ends_on: closure.ends_on || closure.starts_on, semester_id: selectedId });
      setClosure(EMPTY_CLOSURE);
      await loadDetail(selectedId);
    } catch (err) {
      toast({ title: 'Could not add the dates', description: errorText(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const onDeleteClosure = async (id) => {
    setSaving(true);
    try {
      await deleteClosure(id);
      await loadDetail(selectedId);
    } catch (err) {
      toast({ title: 'Could not delete', description: errorText(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader2 className="h-6 w-6 animate-spin text-green-500" />;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="bg-gray-900 border-gray-800 text-white">
        <CardHeader>
          <CardTitle>Semesters</CardTitle>
          <CardDescription>Dates without training are not charged. Open a semester to sell it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <select className={selectClass} value={selectedId} onChange={(e) => setSelectedId(e.target.value)} aria-label="Semester">
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>{s.name} · {s.status}</option>
              ))}
            </select>
            <Button type="button" variant="outline" onClick={() => { setSelectedId(''); setForm(EMPTY_SEMESTER); }}>New</Button>
          </div>
          <form className="space-y-3" onSubmit={onSaveSemester}>
            <div>
              <Label htmlFor="kids-sem-name">Name</Label>
              <Input id="kids-sem-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Spring 2027" required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="kids-sem-start">First day</Label>
                <Input id="kids-sem-start" type="date" value={form.starts_on} onChange={(e) => setForm({ ...form, starts_on: e.target.value })} required />
              </div>
              <div>
                <Label htmlFor="kids-sem-end">Last day</Label>
                <Input id="kids-sem-end" type="date" value={form.ends_on} onChange={(e) => setForm({ ...form, ends_on: e.target.value })} required />
              </div>
            </div>
            <div>
              <Label htmlFor="kids-sem-status">Status</Label>
              <select id="kids-sem-status" className={selectClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="draft">Draft (not visible to parents)</option>
                <option value="open">Open (parents can buy)</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <Button type="submit" disabled={saving} className="bg-green-500 text-black hover:bg-green-400">Save semester</Button>
          </form>
        </CardContent>
      </Card>

      {selectedId && (
        <Card className="bg-gray-900 border-gray-800 text-white">
          <CardHeader>
            <CardTitle>Sessions and dates without training</CardTitle>
            <CardDescription>Changes only affect future prices; invoices already issued stay as they are.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-5 gap-2 text-center">
              {[1, 2, 3, 4, 5].map((d) => (
                <div key={d} className="rounded-lg border border-gray-800 p-2">
                  <div className="text-xs text-gray-400">{WEEKDAY_SHORT[d]}</div>
                  <div className="text-xl font-bold">{summary.sessions[d]}</div>
                </div>
              ))}
            </div>
            <ul className="space-y-1 text-sm">
              {closures.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded border border-gray-800 px-2 py-1">
                  <span>
                    {swissDate(c.starts_on)}{c.ends_on !== c.starts_on ? ` – ${swissDate(c.ends_on)}` : ''} · {CLOSURE_LABELS[c.reason_type]}
                    {c.note ? <span className="text-gray-400"> · {c.note}</span> : null}
                  </span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => onDeleteClosure(c.id)} disabled={saving} aria-label="Delete dates">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
              {closures.length === 0 && <li className="text-gray-400">No dates without training yet.</li>}
            </ul>
            <form className="grid grid-cols-2 gap-3" onSubmit={onAddClosure}>
              <div>
                <Label htmlFor="kids-cl-start">From</Label>
                <Input id="kids-cl-start" type="date" value={closure.starts_on} onChange={(e) => setClosure({ ...closure, starts_on: e.target.value })} required />
              </div>
              <div>
                <Label htmlFor="kids-cl-end">To (empty = one day)</Label>
                <Input id="kids-cl-end" type="date" value={closure.ends_on} onChange={(e) => setClosure({ ...closure, ends_on: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="kids-cl-reason">Reason</Label>
                <select id="kids-cl-reason" className={selectClass} value={closure.reason_type} onChange={(e) => setClosure({ ...closure, reason_type: e.target.value })}>
                  {CLOSURE_REASONS.map((r) => <option key={r} value={r}>{CLOSURE_LABELS[r]}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="kids-cl-note">Note</Label>
                <Input id="kids-cl-note" value={closure.note} onChange={(e) => setClosure({ ...closure, note: e.target.value })} placeholder="Sportferien" />
              </div>
              <Button type="submit" disabled={saving} variant="outline" className="col-span-2">Add dates without training</Button>
            </form>
            {summary.excluded.length > 0 && (
              <details className="text-xs text-gray-400">
                <summary>{summary.excluded.length} weekdays without training</summary>
                <p className="mt-1">{summary.excluded.map((x) => swissDate(x.day)).join(', ')}</p>
              </details>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default KidsSemestersTab;
