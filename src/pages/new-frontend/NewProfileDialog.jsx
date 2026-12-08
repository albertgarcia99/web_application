import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { useProfile } from '@/hooks/useProfile';
import { profileToFormData } from '@/lib/profileService';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import NewDialog from './NewDialog';
import NewProfileFields from './NewProfileFields';
import { useTx } from './newLanguage';

const NewProfileDialog = ({ open, onClose, onSaved }) => {
  const tx = useTx();
  const { user } = useAuth();
  const { profile, loading, saveProfile } = useProfile();
  const { toast } = useToast();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) setForm(profileToFormData(profile, user));
  }, [profile, user]);

  const onChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await saveProfile(form);
      toast({ title: tx('Profile updated'), description: tx('Your billing details are saved.') });
      onSaved(updated);
    } catch (error) {
      toast({ title: tx('Update failed'), description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <NewDialog open={open} title={tx('Complete your profile')} onClose={onClose}>
      <p className="nf-lead">{tx('Billing details are required before a booking or a camp registration.')}</p>
      {loading || !form ? <p>{tx('Loading profile…')}</p> : (
        <form className="nf-form" onSubmit={save}>
          <NewProfileFields form={form} onChange={onChange} />
          <div className="nf-row">
            <button type="button" className="nf-pill is-quiet" onClick={onClose}>{tx('Cancel')}</button>
            <button type="submit" className="nf-pill border-0" disabled={saving}>{saving ? tx('Saving…') : tx('Save profile')}</button>
          </div>
        </form>
      )}
    </NewDialog>
  );
};

export default NewProfileDialog;
