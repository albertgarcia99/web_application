import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { groupDuration, listKidsGroups, saveKidsGroup } from '@/lib/kids';
import { WEEKDAY_LABELS, errorText, selectClass, timeShort } from './kidsAdminShared';

const EMPTY = { id: null, name: '', weekday: 1, start_time: '16:00', end_time: '17:00', capacity: '', is_active: true };

const KidsGroupsTab = () => {
  const { toast } = useToast();
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setGroups(await listKidsGroups());
    } catch (err) {
      toast({ title: 'Could not load Kids groups', description: errorText(err), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const save = async (group) => {
    setSaving(true);
    try {
      await saveKidsGroup({
        ...group,
        id: group.id || undefined,
        weekday: Number(group.weekday),
        capacity: group.capacity === '' || group.capacity == null ? null : Number(group.capacity),
        start_time: timeShort(group.start_time),
        end_time: timeShort(group.end_time),
      });
      toast({ title: 'Group saved' });
      setForm(EMPTY);
      await load();
    } catch (err) {
      toast({ title: 'Could not save the group', description: errorText(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const duration = groupDuration(form);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="bg-gray-900 border-gray-800 text-white">
        <CardHeader>
          <CardTitle>{form.id ? 'Edit Kids group' : 'New Kids group'}</CardTitle>
          <CardDescription>One weekday per group, 60 or 90 minutes. Kids groups never appear in adult memberships.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(form); }}>
            <div>
              <Label htmlFor="kids-g-name">Name</Label>
              <Input id="kids-g-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Padel School Monday" required />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="kids-g-day">Weekday</Label>
                <select id="kids-g-day" className={selectClass} value={form.weekday} onChange={(e) => setForm({ ...form, weekday: e.target.value })}>
                  {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{WEEKDAY_LABELS[d]}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="kids-g-from">From</Label>
                <Input id="kids-g-from" type="time" value={timeShort(form.start_time)} onChange={(e) => setForm({ ...form, start_time: e.target.value })} required />
              </div>
              <div>
                <Label htmlFor="kids-g-to">To</Label>
                <Input id="kids-g-to" type="time" value={timeShort(form.end_time)} onChange={(e) => setForm({ ...form, end_time: e.target.value })} required />
              </div>
            </div>
            <p className={`text-xs ${duration === 60 || duration === 90 ? 'text-gray-400' : 'text-red-400'}`}>
              Duration: {Number.isFinite(duration) ? duration : '—'} min {duration === 60 || duration === 90 ? '' : '(must be 60 or 90)'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="kids-g-cap">Places (optional)</Label>
                <Input id="kids-g-cap" type="number" min="1" value={form.capacity ?? ''} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                Active
              </label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving} className="bg-green-500 text-black hover:bg-green-400">Save group</Button>
              {form.id && <Button type="button" variant="outline" onClick={() => setForm(EMPTY)}>New group</Button>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-gray-900 border-gray-800 text-white">
        <CardHeader>
          <CardTitle>Kids groups</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? <Loader2 className="h-6 w-6 animate-spin text-green-500" /> : (
            <ul className="space-y-2 text-sm">
              {groups.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-2 rounded border border-gray-800 px-3 py-2">
                  <span className={g.is_active ? '' : 'text-gray-500 line-through'}>
                    {g.name} · {WEEKDAY_LABELS[g.weekday]} {timeShort(g.start_time)}–{timeShort(g.end_time)} ({groupDuration(g)} min)
                    {g.capacity ? ` · ${g.capacity} places` : ''}
                  </span>
                  <span className="flex gap-1">
                    <Button type="button" size="sm" variant="outline" onClick={() => setForm({ ...g, capacity: g.capacity ?? '' })}>Edit</Button>
                    <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => save({ ...g, is_active: !g.is_active })}>
                      {g.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </span>
                </li>
              ))}
              {groups.length === 0 && <li className="text-gray-400">No Kids groups yet.</li>}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default KidsGroupsTab;
