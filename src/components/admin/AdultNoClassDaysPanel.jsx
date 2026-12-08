import { useCallback, useEffect, useState } from 'react';
import { Loader2, Lock, Pencil, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { useTx } from '@/pages/new-frontend/newLanguage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  NO_CLASS_REASONS,
  NO_CLASS_REASON_LABELS,
  deleteNoClassDay,
  formatRange,
  friendlyError,
  isMonthLocked,
  listNoClassDays,
  saveNoClassDay,
  validateNoClassDay,
} from '@/lib/adultNoClassDays';

// Feature 015: adult no-class days. Shared by the current and the new Admin.

const selectClass = 'h-10 w-full rounded-md border border-gray-700 bg-gray-950 px-3 text-sm text-white';
const inputClass = 'bg-gray-950 border-gray-700';

const EMPTY_FORM = { id: null, starts_on: '', ends_on: '', reason: 'public_holiday', note: '' };

const AdultNoClassDaysPanel = () => {
  const { toast } = useToast();
  const tx = useTx();
  const range = (row) => formatRange(row, tx);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listNoClassDays());
      setLoadError('');
    } catch (error) {
      setLoadError(tx(friendlyError(error)));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const problem = validateNoClassDay(form)
      || (isMonthLocked(form.starts_on) ? 'That month is already invoiced. Correct it by hand in Bexio.' : '');
    if (problem) {
      setFormError(tx(problem));
      return;
    }
    setSaving(true);
    try {
      await saveNoClassDay(form);
      toast({ title: tx(form.id ? 'No-class day updated' : 'No-class day added') });
      resetForm();
      await load();
    } catch (error) {
      setFormError(tx(error.message));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (row) => {
    setForm({
      id: row.id,
      starts_on: row.starts_on,
      ends_on: row.ends_on || row.starts_on,
      reason: row.reason,
      note: row.note || '',
    });
    setFormError('');
  };

  const handleDelete = async (row) => {
    if (!window.confirm(tx('Delete the no-class day {range}?', { range: range(row) }))) return;
    try {
      await deleteNoClassDay(row.id);
      toast({ title: tx('No-class day deleted') });
      if (form.id === row.id) resetForm();
      await load();
    } catch (error) {
      toast({ title: tx('Could not delete'), description: tx(error.message), variant: 'destructive' });
    }
  };

  return (
    <Card className="bg-gray-900 border-gray-800 text-white">
      <CardHeader>
        <CardTitle>{tx('Adult no-class days')}</CardTitle>
        <CardDescription className="text-gray-400">
          {tx('Members whose Group has class on these days pay less that month. Days in a month that has already been invoiced are locked; correct those invoices by hand in Bexio.')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-gray-800 p-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="no-class-start">{tx('Date (or first day)')}</Label>
            <Input id="no-class-start" type="date" className={inputClass} value={form.starts_on} onChange={setField('starts_on')} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="no-class-end">{tx('Last day (optional)')}</Label>
            <Input id="no-class-end" type="date" className={inputClass} value={form.ends_on} min={form.starts_on || undefined} onChange={setField('ends_on')} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="no-class-reason">{tx('Reason')}</Label>
            <select id="no-class-reason" className={selectClass} value={form.reason} onChange={setField('reason')}>
              {NO_CLASS_REASONS.map((reason) => (
                <option key={reason} value={reason}>{tx(NO_CLASS_REASON_LABELS[reason])}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="no-class-note">{tx('Note (optional)')}</Label>
            <Input id="no-class-note" className={inputClass} maxLength={200} value={form.note} onChange={setField('note')} placeholder={tx('e.g. Neujahr')} />
          </div>
          {formError ? <p className="text-sm text-red-400 md:col-span-2">{formError}</p> : null}
          <div className="flex gap-2 md:col-span-2">
            <Button type="submit" disabled={saving} className="bg-green-500 text-black hover:bg-green-400">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {tx(form.id ? 'Save changes' : 'Add no-class day')}
            </Button>
            {form.id ? (
              <Button type="button" variant="outline" onClick={resetForm}>{tx('Cancel')}</Button>
            ) : null}
          </div>
        </form>

        {loadError ? <p className="text-red-400">{loadError}</p> : null}
        {loading ? (
          <p className="flex items-center text-gray-400"><Loader2 className="mr-2 h-4 w-4 animate-spin" />{tx('Loading…')}</p>
        ) : null}
        {!loading && !loadError && rows.length === 0 ? <p className="text-gray-400">{tx('No no-class days yet.')}</p> : null}

        <ul className="divide-y divide-gray-800">
          {rows.map((row) => {
            const locked = isMonthLocked(row.starts_on);
            return (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{range(row)}</p>
                  <p className="text-sm text-gray-400">
                    {tx(NO_CLASS_REASON_LABELS[row.reason] || row.reason)}
                    {row.note ? ` · ${row.note}` : ''}
                  </p>
                </div>
                {locked ? (
                  <span className="flex items-center text-xs text-gray-400"><Lock className="mr-1 h-3 w-3" />{tx('Locked (invoiced)')}</span>
                ) : (
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => handleEdit(row)} aria-label={tx('Edit {range}', { range: range(row) })}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => handleDelete(row)} aria-label={tx('Delete {range}', { range: range(row) })}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
};

export default AdultNoClassDaysPanel;
