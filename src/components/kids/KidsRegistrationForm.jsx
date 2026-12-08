import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  GUARDIAN_RELATIONSHIPS,
  KIDS_MAX_CHILDREN,
  PROGRAMME_CODES,
  EXPERIENCES,
  SCHOOL_WEEKDAYS,
  ageThisYear,
  allowedProducts,
  buildRegistrationPayload,
  emptyChild,
  emptyRegistration,
  programmeAgeMismatch,
  submitRegistration,
  validateRegistration,
} from '@/lib/kids';
import { kidsUi } from '@/components/kids/kidsCopy';

const selectClass = 'h-10 w-full rounded-md border border-gray-700 bg-gray-950 px-3 text-sm text-white';
const sectionClass = 'space-y-3 rounded-xl border border-gray-800 p-4';

function FieldError({ errors, path, t }) {
  const code = errors[path];
  if (!code) return null;
  const text = code === 'product_not_allowed' ? t.productNotAllowed : code === 'required' ? t.required : t.invalid;
  return <p className="text-xs text-red-400">{text}</p>;
}

function YesNo({ name, value, onChange, t }) {
  return (
    <div className="flex gap-4 text-sm" role="radiogroup">
      {[true, false].map((v) => (
        <label key={String(v)} className="flex items-center gap-2">
          <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
          {v ? t.yes : t.no}
        </label>
      ))}
    </div>
  );
}

/**
 * Step 1 of the Kids flow (contracts/ui.md): the paper Junior form on the website.
 * Props: language (EN|ES|DE|FR|IT), profile (pre-fill), savedChildren (from listChildren), onSubmitted(result, form).
 */
const KidsRegistrationForm = ({ language = 'EN', profile = {}, savedChildren = [], onSubmitted }) => {
  const t = useMemo(() => kidsUi(language), [language]);
  const [form, setForm] = useState(() => emptyRegistration(profile));
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  const setGuardian = (patch) => setForm((f) => ({ ...f, guardian: { ...f.guardian, ...patch } }));
  const setEmergency = (patch) => setForm((f) => ({ ...f, emergency: { ...f.emergency, ...patch } }));
  const setChild = (i, patch) => setForm((f) => ({
    ...f,
    children: f.children.map((c, j) => {
      if (j !== i) return c;
      const next = { ...c, ...patch };
      // Keep the product inside what the programme allows (FR-005a).
      const allowed = allowedProducts(next.programme);
      if (allowed.durations.length && !allowed.durations.includes(Number(next.duration_minutes))) next.duration_minutes = 60;
      if (allowed.days.length && !allowed.days.includes(Number(next.days_per_week))) next.days_per_week = 1;
      return next;
    }),
  }));

  const pickSaved = (i, childId) => {
    const saved = savedChildren.find((c) => c.id === childId);
    if (!saved) { setChild(i, { child_id: null }); return; }
    setChild(i, {
      child_id: saved.id,
      first_name: saved.first_name || '',
      last_name: saved.last_name || '',
      date_of_birth: saved.date_of_birth || '',
    });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    const result = validateRegistration(form);
    setErrors(result.errors);
    if (!result.valid) return;
    setSending(true);
    try {
      const response = await submitRegistration(buildRegistrationPayload(form, t.lang));
      onSubmitted?.(response, form);
    } catch (err) {
      if (err?.code === 'product_not_allowed') setServerError(t.productNotAllowed);
      else setServerError(t.tryAgain);
    } finally {
      setSending(false);
    }
  };

  const usedIds = form.children.map((c) => c.child_id).filter(Boolean);

  return (
    <form className="space-y-6" onSubmit={onSubmit} noValidate>
      <section className={sectionClass}>
        <h3 className="text-lg font-semibold">{t.guardian}</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label htmlFor="kg-name">{t.fullName}</Label>
            <Input id="kg-name" value={form.guardian.name} onChange={(e) => setGuardian({ name: e.target.value })} />
            <FieldError errors={errors} path="guardian.name" t={t} />
          </div>
          <div>
            <Label htmlFor="kg-rel">{t.relationshipLabel}</Label>
            <select id="kg-rel" className={selectClass} value={form.guardian.relationship} onChange={(e) => setGuardian({ relationship: e.target.value })}>
              <option value="">{t.choose}</option>
              {GUARDIAN_RELATIONSHIPS.map((r) => <option key={r} value={r}>{t.relationships[r]}</option>)}
            </select>
            <FieldError errors={errors} path="guardian.relationship" t={t} />
          </div>
          <div>
            <Label htmlFor="kg-address">{t.address}</Label>
            <Input id="kg-address" value={form.guardian.address} onChange={(e) => setGuardian({ address: e.target.value })} />
            <FieldError errors={errors} path="guardian.address" t={t} />
          </div>
          <div>
            <Label htmlFor="kg-city">{t.postalCodeCity}</Label>
            <Input id="kg-city" value={form.guardian.postal_code_city} onChange={(e) => setGuardian({ postal_code_city: e.target.value })} />
            <FieldError errors={errors} path="guardian.postal_code_city" t={t} />
          </div>
          <div>
            <Label htmlFor="kg-phone">{t.phone}</Label>
            <Input id="kg-phone" type="tel" placeholder="+41 …" value={form.guardian.phone} onChange={(e) => setGuardian({ phone: e.target.value })} />
            <FieldError errors={errors} path="guardian.phone" t={t} />
          </div>
          <div>
            <Label htmlFor="kg-email">{t.email}</Label>
            <Input id="kg-email" type="email" value={form.guardian.email} onChange={(e) => setGuardian({ email: e.target.value })} />
            <FieldError errors={errors} path="guardian.email" t={t} />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="kg-billing">{t.billingAddress}</Label>
            <textarea id="kg-billing" rows={2} className="w-full rounded-md border border-gray-700 bg-gray-950 p-2 text-sm text-white"
              value={form.guardian.billing_address} onChange={(e) => setGuardian({ billing_address: e.target.value })} />
            <p className="text-xs text-gray-400">{t.billingHelp}</p>
          </div>
        </div>
      </section>

      <section className={sectionClass}>
        <h3 className="text-lg font-semibold">{t.emergency}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <Label htmlFor="ke-name">{t.fullName}</Label>
            <Input id="ke-name" value={form.emergency.name} onChange={(e) => setEmergency({ name: e.target.value })} />
            <FieldError errors={errors} path="emergency.name" t={t} />
          </div>
          <div>
            <Label htmlFor="ke-rel">{t.emergencyRelationship}</Label>
            <Input id="ke-rel" value={form.emergency.relationship} onChange={(e) => setEmergency({ relationship: e.target.value })} />
            <FieldError errors={errors} path="emergency.relationship" t={t} />
          </div>
          <div>
            <Label htmlFor="ke-phone">{t.phone}</Label>
            <Input id="ke-phone" type="tel" placeholder="+41 …" value={form.emergency.phone} onChange={(e) => setEmergency({ phone: e.target.value })} />
            <FieldError errors={errors} path="emergency.phone" t={t} />
          </div>
        </div>
      </section>

      {form.children.map((c, i) => {
        const p = `children.${i}`;
        const age = ageThisYear(c.date_of_birth, today);
        const allowed = allowedProducts(c.programme);
        return (
          <section key={i} className={sectionClass}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{t.child} {form.children.length > 1 ? i + 1 : ''}</h3>
              {form.children.length > 1 && (
                <Button type="button" variant="ghost" size="sm"
                  onClick={() => setForm((f) => ({ ...f, children: f.children.filter((_, j) => j !== i) }))}>
                  {t.removeChild}
                </Button>
              )}
            </div>
            {savedChildren.length > 0 && (
              <div>
                <Label htmlFor={`kc-saved-${i}`}>{t.savedChild}</Label>
                <select id={`kc-saved-${i}`} className={selectClass} value={c.child_id || ''} onChange={(e) => pickSaved(i, e.target.value)}>
                  <option value="">{t.newChild}</option>
                  {savedChildren.filter((s) => s.id === c.child_id || !usedIds.includes(s.id)).map((s) => (
                    <option key={s.id} value={s.id}>{s.first_name} {s.last_name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <Label htmlFor={`kc-first-${i}`}>{t.firstName}</Label>
                <Input id={`kc-first-${i}`} value={c.first_name} onChange={(e) => setChild(i, { first_name: e.target.value })} />
                <FieldError errors={errors} path={`${p}.first_name`} t={t} />
              </div>
              <div>
                <Label htmlFor={`kc-last-${i}`}>{t.lastName}</Label>
                <Input id={`kc-last-${i}`} value={c.last_name} onChange={(e) => setChild(i, { last_name: e.target.value })} />
                <FieldError errors={errors} path={`${p}.last_name`} t={t} />
              </div>
              <div>
                <Label htmlFor={`kc-dob-${i}`}>{t.dateOfBirth}</Label>
                <Input id={`kc-dob-${i}`} type="date" value={c.date_of_birth} max={today} onChange={(e) => setChild(i, { date_of_birth: e.target.value })} />
                {age != null && <p className="text-xs text-gray-400">{t.age}: {age} {t.years}</p>}
                <FieldError errors={errors} path={`${p}.date_of_birth`} t={t} />
              </div>
              <div>
                <Label htmlFor={`kc-school-${i}`}>{t.school}</Label>
                <Input id={`kc-school-${i}`} value={c.school} onChange={(e) => setChild(i, { school: e.target.value })} />
              </div>
              <div>
                <Label htmlFor={`kc-exp-${i}`}>{t.experience}</Label>
                <select id={`kc-exp-${i}`} className={selectClass} value={c.experience} onChange={(e) => setChild(i, { experience: e.target.value })}>
                  <option value="">{t.choose}</option>
                  {EXPERIENCES.map((x) => <option key={x} value={x}>{t.experiences[x]}</option>)}
                </select>
                <FieldError errors={errors} path={`${p}.experience`} t={t} />
              </div>
              <div>
                <Label htmlFor={`kc-sports-${i}`}>{t.otherSports}</Label>
                <Input id={`kc-sports-${i}`} value={c.other_sports} onChange={(e) => setChild(i, { other_sports: e.target.value })} />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="md:col-span-3">
                <Label htmlFor={`kc-prog-${i}`}>{t.programme}</Label>
                <select id={`kc-prog-${i}`} className={selectClass} value={c.programme} onChange={(e) => setChild(i, { programme: e.target.value })}>
                  <option value="">{t.choose}</option>
                  {PROGRAMME_CODES.map((x) => <option key={x} value={x}>{t.programmes[x]}</option>)}
                </select>
                {programmeAgeMismatch(c.programme, age) && <p className="text-xs text-yellow-400">{t.ageWarning}</p>}
                <FieldError errors={errors} path={`${p}.programme`} t={t} />
              </div>
              <div>
                <Label htmlFor={`kc-dur-${i}`}>{t.duration}</Label>
                <select id={`kc-dur-${i}`} className={selectClass} value={c.duration_minutes} disabled={!c.programme}
                  onChange={(e) => setChild(i, { duration_minutes: Number(e.target.value) })}>
                  {(allowed.durations.length ? allowed.durations : [60]).map((m) => <option key={m} value={m}>{m} {t.minutes}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor={`kc-days-${i}`}>{t.daysPerWeek}</Label>
                <select id={`kc-days-${i}`} className={selectClass} value={c.days_per_week} disabled={!c.programme}
                  onChange={(e) => setChild(i, { days_per_week: Number(e.target.value) })}>
                  {(allowed.days.length ? allowed.days : [1]).map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <FieldError errors={errors} path={`${p}.product`} t={t} />
            </div>

            <fieldset>
              <legend className="text-sm font-medium">{t.preferredDays}</legend>
              <div className="mt-1 flex flex-wrap gap-3 text-sm">
                {SCHOOL_WEEKDAYS.map((d) => (
                  <label key={d} className="flex items-center gap-1">
                    <input type="checkbox" checked={c.preferred_weekdays.includes(d)}
                      onChange={(e) => setChild(i, {
                        preferred_weekdays: e.target.checked ? [...c.preferred_weekdays, d] : c.preferred_weekdays.filter((x) => x !== d),
                      })} />
                    {t.weekdays[d]}
                  </label>
                ))}
              </div>
              <p className="text-xs text-gray-400">{t.preferredHelp}</p>
            </fieldset>

            <div>
              <p className="text-sm font-medium">{t.medical}</p>
              <YesNo name={`kc-med-${i}`} value={c.has_medical_info} onChange={(v) => setChild(i, { has_medical_info: v })} t={t} />
              <FieldError errors={errors} path={`${p}.has_medical_info`} t={t} />
              {c.has_medical_info && (
                <>
                  <Label htmlFor={`kc-medd-${i}`} className="mt-2 block">{t.medicalDetails}</Label>
                  <textarea id={`kc-medd-${i}`} rows={2} className="w-full rounded-md border border-gray-700 bg-gray-950 p-2 text-sm text-white"
                    value={c.medical_details} onChange={(e) => setChild(i, { medical_details: e.target.value })} />
                  <FieldError errors={errors} path={`${p}.medical_details`} t={t} />
                </>
              )}
            </div>
            <div>
              <p className="text-sm font-medium">{t.photoVideo}</p>
              <YesNo name={`kc-photo-${i}`} value={c.photo_video_consent} onChange={(v) => setChild(i, { photo_video_consent: v })} t={t} />
              <FieldError errors={errors} path={`${p}.photo_video_consent`} t={t} />
            </div>
          </section>
        );
      })}

      {form.children.length < KIDS_MAX_CHILDREN && (
        <Button type="button" variant="outline" onClick={() => setForm((f) => ({ ...f, children: [...f.children, emptyChild()] }))}>
          + {t.addSibling}
        </Button>
      )}

      <section className={sectionClass}>
        <h3 className="text-lg font-semibold">{t.conditions}</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-300">
          {t.conditionsList.map((line) => <li key={line}>{line}</li>)}
        </ul>
        {[['correct_and_authorised', t.accept1], ['conditions', t.accept2], ['photo_choice', t.accept3]].map(([key, label]) => (
          <div key={key}>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={form.accepted[key]}
                onChange={(e) => setForm((f) => ({ ...f, accepted: { ...f.accepted, [key]: e.target.checked } }))} />
              {label}
            </label>
            <FieldError errors={errors} path={`accepted.${key}`} t={t} />
          </div>
        ))}
      </section>

      <section className={sectionClass}>
        <h3 className="text-lg font-semibold">{t.signature}</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label htmlFor="ks-name">{t.signatureName}</Label>
            <Input id="ks-name" value={form.signature.name} onChange={(e) => setForm((f) => ({ ...f, signature: { ...f.signature, name: e.target.value } }))} />
            <FieldError errors={errors} path="signature.name" t={t} />
          </div>
          <div>
            <Label htmlFor="ks-place">{t.signaturePlace}</Label>
            <Input id="ks-place" value={form.signature.place} onChange={(e) => setForm((f) => ({ ...f, signature: { ...f.signature, place: e.target.value } }))} />
            <FieldError errors={errors} path="signature.place" t={t} />
          </div>
        </div>
        <p className="text-xs text-gray-400">{t.signatureDate}</p>
      </section>

      {serverError && <p className="text-sm text-red-400" role="alert">{serverError}</p>}
      {Object.keys(errors).length > 0 && <p className="text-sm text-red-400" role="alert">{t.invalid}</p>}
      <Button type="submit" disabled={sending} className="bg-green-500 text-black hover:bg-green-400">
        {sending ? t.sending : t.submit}
      </Button>
    </form>
  );
};

export default KidsRegistrationForm;
