import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import KidsRegistrationForm from '@/components/kids/KidsRegistrationForm';
import KidsPurchaseStep from '@/components/kids/KidsPurchaseStep';
import { kidsUi } from '@/components/kids/kidsCopy';
import { listChildren } from '@/lib/children';
import { useAuth } from '@/contexts/SupabaseAuthContext';

/**
 * Kids flow (spec 013 US1): step 1 registration form → success with PDF link → Next → step 2.
 * Resumable from the profile: pass `resume` = { registrationId, children } to open step 2 directly.
 * Mounted on /new/kids/register in Track B.
 */
const KidsRegisterFlow = ({ language = 'EN', profile = {}, resume = null, onFinished }) => {
  const t = useMemo(() => kidsUi(language), [language]);
  const { user } = useAuth();
  const userId = user?.id;
  const [step, setStep] = useState(resume ? 'purchase' : 'form');
  const [savedChildren, setSavedChildren] = useState([]);
  const [submitted, setSubmitted] = useState(resume ? { registration_id: resume.registrationId, pdf_url: null } : null);
  const [children, setChildren] = useState(resume?.children ?? []);

  useEffect(() => {
    if (resume || !userId) return undefined;
    let alive = true;
    // Only the signed-in parent's children: an Admin can read all, but the server accepts only their own.
    listChildren({ parentId: userId }).then((rows) => alive && setSavedChildren((rows ?? []).filter((c) => !c.archived_at))).catch(() => {});
    return () => { alive = false; };
  }, [resume, userId]);

  const onSubmitted = (response, form) => {
    setSubmitted(response);
    setChildren(form.children.map((c, i) => ({
      child_id: response.children?.[i]?.child_id,
      first_name: c.first_name,
      last_name: c.last_name,
      programme: c.programme,
      duration_minutes: Number(c.duration_minutes),
      days_per_week: Number(c.days_per_week),
    })));
    setStep('sent');
  };

  return (
    <div className="space-y-6">
      <ol className="flex gap-4 text-sm">
        <li className={step === 'form' || step === 'sent' ? 'font-semibold text-green-400' : 'text-gray-400'}>{t.stepForm}</li>
        <li className={step === 'purchase' ? 'font-semibold text-green-400' : 'text-gray-400'}>{t.stepPurchase}</li>
      </ol>

      {step === 'form' && (
        <KidsRegistrationForm language={language} profile={profile} savedChildren={savedChildren} onSubmitted={onSubmitted} />
      )}

      {step === 'sent' && (
        <div className="space-y-4 rounded-xl border border-green-700 p-4" role="status">
          <p className="text-green-400">{t.sent}</p>
          {submitted?.pdf_url && (
            <a href={submitted.pdf_url} target="_blank" rel="noreferrer" className="text-sm underline">{t.openPdf}</a>
          )}
          <div>
            <Button type="button" onClick={() => setStep('purchase')} className="bg-green-500 text-black hover:bg-green-400">{t.next}</Button>
          </div>
        </div>
      )}

      {step === 'purchase' && (
        <KidsPurchaseStep
          language={language}
          registrationId={submitted?.registration_id ?? null}
          kids={children}
          onDone={onFinished}
        />
      )}
    </div>
  );
};

export default KidsRegisterFlow;
