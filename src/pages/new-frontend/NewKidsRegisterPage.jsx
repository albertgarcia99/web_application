import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import KidsRegisterFlow from '@/components/kids/KidsRegisterFlow';
import { kidsUi } from '@/components/kids/kidsCopy';
import NewMasthead from './NewMasthead';
import { useNewLanguage } from './newLanguage';

// Spec 013, Track B: the Kids registration flow (form, then semester and start week) on /new/kids/register.
const NewKidsRegisterPage = () => {
  const { profile } = useAuth();
  const { code, t } = useNewLanguage();
  const navigate = useNavigate();
  const copy = kidsUi(code);

  return (
    <>
      <Helmet>
        <title>{`${t.kids.title} — ${copy.profile.register}`}</title>
      </Helmet>
      <NewMasthead title={t.kids.title} lead={copy.profile.register} />
      <section className="nf-page nf-skin">
        <KidsRegisterFlow language={code} profile={profile || {}} onFinished={() => navigate('/new/profile')} />
      </section>
    </>
  );
};

export default NewKidsRegisterPage;
