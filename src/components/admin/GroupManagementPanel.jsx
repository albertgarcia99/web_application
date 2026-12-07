import { useTx } from '@/pages/new-frontend/newLanguage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  PROGRAM_LABELS,
  WEEKDAY_ES,
  WEEKDAY_ORDER,
  ageText,
  groupDisplayName,
  listGroupOverview,
  listLocations,
  placesText,
  saveGroup,
  setGroupActive,
  splitAndSortGroups,
} from '@/lib/groups';

const selectClass = 'h-10 w-full rounded-md border border-gray-700 bg-gray-950 px-3 text-sm text-white';
const inputClass = 'bg-gray-950 border-gray-700';

const EMPTY_FORM = {
  id: null,
  program: 'adults',
  location_id: '',
  weekday: '1',
  start_time: '18:00',
  end_time: '19:30',
  capacity: '4',
  label: '',
  min_age: '',
  max_age: '',
};

function hhmm(time) {
  return String(time || '').slice(0, 5);
}

function formFromGroup(group) {
  return {
    id: group.id,
    program: group.program || 'adults',
    location_id: group.location_id || '',
    weekday: String(group.weekday),
    start_time: hhmm(group.start_time),
    end_time: hhmm(group.end_time),
    capacity: group.capacity == null ? '' : String(group.capacity),
    label: group.label || '',
    min_age: group.min_age == null ? '' : String(group.min_age),
    max_age: group.max_age == null ? '' : String(group.max_age),
  };
}

function GroupList({ title, groups, saving, onEdit, onToggle }) {
  const tx = useTx();
  return (
    <Card className="bg-gray-900 border-gray-800 text-white">
      <CardHeader>
        <CardTitle>{tx(title)}</CardTitle>
        <CardDescription className="text-gray-400">{tx('Places taken by live memberships / maximum.')}</CardDescription>
      </CardHeader>
      <CardContent>
        {groups.length === 0 ? <p className="text-gray-400">{tx('No groups yet.')}</p> : null}
        <ul className="space-y-3">
          {groups.map((group) => (
            <li key={group.id} className="rounded-lg border border-gray-800 p-4">
              <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="font-medium">
                    {group.name}
                    {group.is_active ? null : (
                      <span className="ml-2 rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-300">{tx('Inactive')}</span>
                    )}
                    {group.is_active && group.is_full ? (
                      <span className="ml-2 rounded bg-yellow-900 px-2 py-0.5 text-xs text-yellow-200">{tx('Full')}</span>
                    ) : null}
                  </p>
                  <p className="text-sm text-gray-400">
                    {placesText(group)}
                    {ageText(group) ? ` · ${ageText(group)}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" disabled={saving} onClick={() => onEdit(group)}>
                    {tx('Edit')}
                  </Button>
                  <Button type="button" variant="outline" disabled={saving} onClick={() => onToggle(group)}>
                    {group.is_active ? tx('Deactivate') : tx('Reactivate')}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

const GroupManagementPanel = () => {
  const tx = useTx();
  const { toast } = useToast();
  const [groups, setGroups] = useState([]);
  const [locations, setLocations] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [groupRows, locationRows] = await Promise.all([listGroupOverview(), listLocations()]);
      setGroups(groupRows);
      setLocations(locationRows);
      setForm((prev) => (prev.location_id || !locationRows[0] ? prev : { ...prev, location_id: locationRows[0].id }));
    } catch (loadError) {
      setError(loadError.message || tx('Could not load groups.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { adults, kids } = useMemo(() => splitAndSortGroups(groups), [groups]);
  const locationName = locations.find((location) => location.id === form.location_id)?.name || '';
  const preview = groupDisplayName({ ...form, location: locationName });
  const isKids = form.program === 'kids';

  const set = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const resetForm = () => setForm({ ...EMPTY_FORM, location_id: locations[0]?.id || '' });

  const onSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const saved = await saveGroup(form);
      toast({ title: form.id ? tx('Group updated') : tx('Group created'), description: saved?.name });
      resetForm();
      await load();
    } catch (saveError) {
      toast({ title: tx('Save failed'), description: saveError.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const onEdit = (group) => {
    setForm(formFromGroup(group));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onToggle = async (group) => {
    const activating = !group.is_active;
    if (!window.confirm(tx('{action} "{name}"?', { action: tx(activating ? tx('Reactivate') : tx('Deactivate')), name: group.name }))) return;
    setSaving(true);
    try {
      await setGroupActive(group.id, activating);
      toast({ title: activating ? tx('Group reactivated') : tx('Group deactivated') });
      await load();
    } catch (toggleError) {
      toast({ title: tx('Change failed'), description: toggleError.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="bg-gray-900 border-gray-800 text-white">
        <CardHeader>
          <CardTitle>{form.id ? tx('Edit group') : tx('New group')}</CardTitle>
          <CardDescription className="text-gray-400">
            {tx('The name is built from the day, the time, the place and the label:')} <span className="text-white">{preview}</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 md:grid-cols-4" onSubmit={onSubmit}>
            <div className="space-y-2">
              <Label htmlFor="group-program">{tx('Type')}</Label>
              <select id="group-program" className={selectClass} value={form.program} onChange={set('program')}>
                {Object.entries(PROGRAM_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{tx(label)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-location">{tx('Place')}</Label>
              <select id="group-location" className={selectClass} value={form.location_id} onChange={set('location_id')}>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-weekday">{tx('Day')}</Label>
              <select id="group-weekday" className={selectClass} value={form.weekday} onChange={set('weekday')}>
                {WEEKDAY_ORDER.map((day) => (
                  <option key={day} value={String(day)}>{WEEKDAY_ES[day]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-label">{tx('Label (optional)')}</Label>
              <Input id="group-label" maxLength={40} value={form.label} onChange={set('label')} placeholder="4–6 años, 11+ A…" className={inputClass} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-start">{tx('Start')}</Label>
              <Input id="group-start" type="time" value={form.start_time} onChange={set('start_time')} required className={inputClass} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-end">{tx('End')}</Label>
              <Input id="group-end" type="time" value={form.end_time} onChange={set('end_time')} required className={inputClass} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-capacity">{tx('Maximum places')}</Label>
              <Input id="group-capacity" type="number" min="1" step="1" value={form.capacity} onChange={set('capacity')} className={inputClass} />
            </div>
            {isKids ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                  <Label htmlFor="group-min-age">{tx('Min age')}</Label>
                  <Input id="group-min-age" type="number" min="2" max="99" value={form.min_age} onChange={set('min_age')} className={inputClass} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="group-max-age">{tx('Max age')}</Label>
                  <Input id="group-max-age" type="number" min="2" max="99" value={form.max_age} onChange={set('max_age')} className={inputClass} />
                </div>
              </div>
            ) : <div />}
            <div className="flex items-end gap-2 md:col-span-4">
              <Button type="submit" disabled={saving} className="bg-green-500 text-black hover:bg-green-400">
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {form.id ? tx('Save changes') : tx('Create group')}
              </Button>
              {form.id ? (
                <Button type="button" variant="outline" disabled={saving} onClick={resetForm}>
                  {tx('Cancel edit')}
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {loading ? <p className="text-gray-400">{tx('Loading groups…')}</p> : null}
      {error ? <p className="text-red-400">{error}</p> : null}
      {!loading && !error ? (
        <>
          <GroupList title="Adults" groups={adults} saving={saving} onEdit={onEdit} onToggle={onToggle} />
          <GroupList title="Kids" groups={kids} saving={saving} onEdit={onEdit} onToggle={onToggle} />
        </>
      ) : null}
    </div>
  );
};

export default GroupManagementPanel;
