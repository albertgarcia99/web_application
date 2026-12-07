import { useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { Label } from '@/components/ui/label';
import KidsRegisterFlow from '@/components/kids/KidsRegisterFlow';
import { kidsUi } from '@/components/kids/kidsCopy';
import { KIDS_LANGUAGES } from '@/lib/kids';

const LANGUAGE_NAMES = { EN: 'English', ES: 'Español', DE: 'Deutsch', FR: 'Français', IT: 'Italiano' };

// Spec 013 on the current website: the same Kids flow as /new/kids/register
// (form, then semester and start week). The old site has no language switch,
// so the parent picks the language of the form, PDF and emails here.
const KidsRegisterPage = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [language, setLanguage] = useState('EN');
  const copy = useMemo(() => kidsUi(language), [language]);

  return (
    <>
      <Helmet>
        <title>{`${copy.profile.title} — ${copy.profile.register} - AGC Padel Academy`}</title>
      </Helmet>
      <div className="px-6 py-12 md:py-24 max-w-4xl mx-auto w-full space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl md:text-5xl font-bold font-serif mb-3">{copy.profile.title}</h1>
            <p className="text-gray-400">{copy.profile.register}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="kids-language">Language</Label>
            <select
              id="kids-language"
              className="h-10 w-full rounded-md border border-gray-700 bg-gray-950 px-3 text-sm text-white md:w-48"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              {KIDS_LANGUAGES.map((code) => <option key={code} value={code}>{LANGUAGE_NAMES[code] || code}</option>)}
            </select>
          </div>
        </div>
        <KidsRegisterFlow key={language} language={language} profile={profile || {}} onFinished={() => navigate('/profile')} />
      </div>
    </>
  );
};

export default KidsRegisterPage;
