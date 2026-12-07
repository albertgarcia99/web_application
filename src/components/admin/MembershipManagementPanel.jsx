import { useTx } from '@/pages/new-frontend/newLanguage';
import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { listClients } from '@/lib/clientManagement';
import {
  MEMBERSHIP_STATUS_LABELS,
  NEEDS_ATTENTION_LABELS,
  activateMembership,
  assignMembershipGroup,
  cancelMembership,
  canExpireMembership,
  createMembership,
  createMembershipFromBooking,
  expireMembership,
  listGroups,
  listMemberships,
  listNeedsAttention,
  membershipGroupLabel,
  pauseMembership,
  resumeMembership,
} from '@/lib/memberships';

const selectClass = 'h-10 w-full rounded-md border border-gray-700 bg-gray-950 px-3 text-sm text-white';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function groupLabel(group) {
  return membershipGroupLabel(group, WEEKDAYS);
}

function groupOptionLabel(group) {
  const places = group.capacity == null ? '' : ` (${group.places_taken ?? 0} / ${group.capacity})`;
  return `${group.name}${places}${group.is_full ? ' · full' : ''}`;
}

function attentionKey(item) {
  return `${item.kind}:${item.booking_id || ''}:${item.membership_id || ''}`;
}

function actionsFor(membership) {
  const { status } = membership;
  if (status === 'pending_payment') return ['activate', 'cancel', 'expire'];
  if (status === 'active') return ['pause', 'cancel'];
  if (status === 'paused') return ['resume', 'cancel'];
  // The database refuses Expire before the last day (F1.09), so the button waits for it.
  if (status === 'cancelled') return canExpireMembership(membership) ? ['expire'] : [];
  return [];
}

const ACTION_LABELS = {
  activate: 'Activate',
  pause: 'Pause',
  resume: 'Resume',
  cancel: 'Cancel',
  expire: 'Expire',
};

const MembershipManagementPanel = () => {
  const tx = useTx();
  const { toast } = useToast();
  const [memberships, setMemberships] = useState([]);
  const [clients, setClients] = useState([]);
  const [groups, setGroups] = useState([]);
  const [attention, setAttention] = useState([]);
  const [groupChoice, setGroupChoice] = useState({});
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [clientId, setClientId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [price, setPrice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [membershipResult, clientResult, groupResult, attentionResult] = await Promise.all([
        listMemberships({ status }),
        listClients({ status: 'active', pageSize: 100 }),
        listGroups(),
        listNeedsAttention(),
      ]);
      setMemberships(membershipResult.memberships);
      setClients(clientResult.clients);
      setGroups(groupResult);
      setAttention(attentionResult);
    } catch (loadError) {
      setError(loadError.message || tx('Could not load memberships.'));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const onCreate = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createMembership({ clientId, groupId, monthlyPriceAmount: price });
      setPrice('');
      toast({ title: tx('Membership created') });
      await load();
    } catch (createError) {
      toast({ title: tx('Create failed'), description: createError.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (membership, action) => {
    const label = ACTION_LABELS[action];
    if (!window.confirm(`${tx(label)}?`)) return;
    const runners = {
      activate: activateMembership,
      pause: pauseMembership,
      resume: resumeMembership,
      cancel: cancelMembership,
      expire: expireMembership,
    };
    setSaving(true);
    try {
      await runners[action](membership.id);
      toast({ title: tx('Membership updated') });
      await load();
    } catch (actionError) {
      toast({ title: tx('Change failed'), description: actionError.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const onAssignGroup = async (membershipId) => {
    const chosen = groupChoice[membershipId];
    if (!chosen) return;
    setSaving(true);
    try {
      await assignMembershipGroup(membershipId, chosen);
      toast({ title: tx('Group assigned') });
      await load();
    } catch (assignError) {
      toast({ title: tx('Assign failed'), description: assignError.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const onCreateFromBooking = async (bookingId) => {
    if (!window.confirm(tx('Create a membership from this purchase?'))) return;
    setSaving(true);
    try {
      const result = await createMembershipFromBooking(bookingId);
      const activated = result?.activation?.activated;
      toast({ title: activated ? tx('Membership created and activated (already paid)') : tx('Membership created') });
      await load();
    } catch (createError) {
      toast({ title: tx('Create failed'), description: createError.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const groupSelect = (membershipId) => (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={tx('Choose a group')}
        className={`${selectClass} md:w-64`}
        value={groupChoice[membershipId] || ''}
        onChange={(event) => setGroupChoice((prev) => ({ ...prev, [membershipId]: event.target.value }))}
      >
        <option value="">{tx('Select a group')}</option>
        {groups.map((group) => (
          <option key={group.id} value={group.id} disabled={group.is_full}>{groupOptionLabel(group)}</option>
        ))}
      </select>
      <Button type="button" variant="outline" disabled={saving || !groupChoice[membershipId]} onClick={() => onAssignGroup(membershipId)}>
        {tx('Assign group')}
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      {attention.length > 0 ? (
        <Card className="bg-gray-900 border-yellow-700 text-white">
          <CardHeader>
            <CardTitle>{tx('Needs attention')}</CardTitle>
            <CardDescription className="text-gray-400">
              {tx('Membership purchases that still need an Admin step. A membership without a group is not invoiced.')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {attention.map((item) => (
                <li key={attentionKey(item)} className="rounded-lg border border-gray-800 p-4">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="font-medium">{item.client_name || tx('Client')}</p>
                      <p className="text-sm text-yellow-300">{tx(NEEDS_ATTENTION_LABELS[item.kind] || item.kind)}</p>
                      <p className="text-sm text-gray-400">
                        {item.lesson_code || ''}
                        {item.created_at ? ` · ${String(item.created_at).slice(0, 10)}` : ''}
                        {item.invoice_status ? ` · invoice ${item.invoice_status}` : ''}
                      </p>
                    </div>
                    {item.kind === 'past_purchase' && item.booking_id ? (
                      <Button type="button" variant="outline" disabled={saving} onClick={() => onCreateFromBooking(item.booking_id)}>
                        {tx('Create membership')}
                      </Button>
                    ) : null}
                    {item.kind === 'no_group' && item.membership_id ? groupSelect(item.membership_id) : null}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card className="bg-gray-900 border-gray-800 text-white">
        <CardHeader>
          <CardTitle>{tx('New membership')}</CardTitle>
          <CardDescription className="text-gray-400">
            {tx('Creates a Pending Payment membership. Activation stays manual.')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 md:grid-cols-4" onSubmit={onCreate}>
            <div className="space-y-2">
              <Label htmlFor="membership-client">{tx('Client')}</Label>
              <select id="membership-client" className={selectClass} value={clientId} onChange={(event) => setClientId(event.target.value)} required>
                <option value="">{tx('Select a client')}</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.full_name || client.email}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="membership-group">{tx('Group')}</Label>
              <select id="membership-group" className={selectClass} value={groupId} onChange={(event) => setGroupId(event.target.value)} required>
                <option value="">{tx('Select a group')}</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id} disabled={group.is_full}>{groupOptionLabel(group)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="membership-price">{tx('Monthly price (CHF)')}</Label>
              <Input id="membership-price" type="number" min="0.01" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required className="bg-gray-950 border-gray-700" />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={saving} className="bg-green-500 text-black hover:bg-green-400">
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {tx('Create')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-gray-900 border-gray-800 text-white">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{tx('Memberships')}</CardTitle>
          <select aria-label={tx('Filter by status')} className={selectClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">{tx('All statuses')}</option>
            {Object.entries(MEMBERSHIP_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{tx(label)}</option>
            ))}
          </select>
        </CardHeader>
        <CardContent>
          {loading ? <p className="text-gray-400">{tx('Loading memberships…')}</p> : null}
          {error ? <p className="text-red-400">{error}</p> : null}
          {!loading && memberships.length === 0 ? <p className="text-gray-400">{tx('No memberships yet.')}</p> : null}
          <ul className="space-y-3">
            {memberships.map((membership) => (
              <li key={membership.id} className="rounded-lg border border-gray-800 p-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-medium">
                      {membership.profiles?.full_name || tx('Client')}
                      {membership.origin === 'purchase' ? (
                        <span className="ml-2 rounded bg-blue-900 px-2 py-0.5 text-xs text-blue-200">{tx('From purchase')}</span>
                      ) : null}
                    </p>
                    <p className="text-sm text-gray-400">{groupLabel(membership.groups)}</p>
                    <p className="text-sm text-gray-300">
                      {tx(MEMBERSHIP_STATUS_LABELS[membership.status] || membership.status)}
                      {' · CHF '}
                      {membership.monthly_price_amount}
                      {membership.cancellation_effective_on ? ` · through ${membership.cancellation_effective_on}` : ''}
                      {membership.status === 'cancelled' ? ' · no place taken' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!membership.group_id && ['pending_payment', 'active', 'paused'].includes(membership.status)
                      ? groupSelect(membership.id)
                      : null}
                    {actionsFor(membership).map((action) => (
                      <Button key={action} type="button" variant="outline" disabled={saving} onClick={() => runAction(membership, action)}>
                        {tx(ACTION_LABELS[action])}
                      </Button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
};

export default MembershipManagementPanel;
