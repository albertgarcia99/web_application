import { LEVEL_BANDS, isMinorOn } from '@/lib/trips';
import { useTx } from '@/pages/new-frontend/newLanguage';

/** Fields of one person who trains. Used to register and to replace a participant. */
const PersonFields = ({ id, person, errors, arrival, onChange }) => {
  const tx = useTx();
  const minor = isMinorOn(person.date_of_birth, arrival);
  const set = (name, value) => onChange({ ...person, [name]: value });
  const errorOf = (name) => errors[name] && <span id={`${id}-${name}-error`} className="nf-error nf-trip-error">{tx(errors[name])}</span>;
  const aria = (name) => (errors[name] ? { 'aria-invalid': true, 'aria-describedby': `${id}-${name}-error` } : {});
  const input = (name, label, props = {}) => (
    <label htmlFor={`${id}-${name}`}>
      {tx(label)}
      <input id={`${id}-${name}`} value={person[name]} onChange={(event) => set(name, event.target.value)} {...aria(name)} {...props} />
      {errorOf(name)}
    </label>
  );
  const check = (name, label) => (
    <div>
      <label className="nf-check">
        <input type="checkbox" checked={person[name]} onChange={(event) => set(name, event.target.checked)} {...aria(name)} />
        <span>{label}</span>
      </label>
      {errorOf(name)}
    </div>
  );

  return (
    <div className="nf-form">
      <div className="nf-trip-fields">
        {input('first_name', 'First name', { maxLength: 80 })}
        {input('last_name', 'Last name', { maxLength: 80 })}
        {input('date_of_birth', 'Date of birth', { type: 'date' })}
        {input('phone', minor ? 'Phone (optional)' : 'Phone', { type: 'tel', placeholder: '+41 79 123 45 67' })}
        <label htmlFor={`${id}-level_type`}>
          {tx('Level')}
          <select id={`${id}-level_type`} value={person.level_type} onChange={(event) => set('level_type', event.target.value)}>
            <option value="playtomic">{tx('Playtomic level')}</option>
            <option value="band">{tx('Not on Playtomic')}</option>
          </select>
        </label>
        {person.level_type === 'band' ? (
          <label htmlFor={`${id}-level_band`}>
            {tx('How well do you play?')}
            <select id={`${id}-level_band`} value={person.level_band} onChange={(event) => set('level_band', event.target.value)} {...aria('level')}>
              <option value="">—</option>
              {Object.entries(LEVEL_BANDS).map(([value, label]) => <option key={value} value={value}>{tx(label)}</option>)}
            </select>
            {errorOf('level')}
          </label>
        ) : (
          <label htmlFor={`${id}-playtomic_level`}>
            {tx('Playtomic level (0 to 7)')}
            <input id={`${id}-playtomic_level`} inputMode="decimal" placeholder="2.5" value={person.playtomic_level} onChange={(event) => set('playtomic_level', event.target.value)} {...aria('level')} />
            {errorOf('level')}
          </label>
        )}
      </div>
      {minor && (
        <fieldset className="nf-note nf-trip-fieldset">
          <legend>{tx('Responsible adult')}</legend>
          <div className="nf-trip-fields">
            {input('responsible_name', 'Full name', { maxLength: 160 })}
            {input('responsible_phone', 'Phone', { type: 'tel', placeholder: '+41 79 123 45 67' })}
          </div>
          {check('responsible_stays', tx('This adult stays for the whole trip.'))}
        </fieldset>
      )}
      <label htmlFor={`${id}-health_info`}>
        {tx('Health information for training (optional)')}
        <textarea id={`${id}-health_info`} rows={2} maxLength={1000} value={person.health_info} onChange={(event) => set('health_info', event.target.value)} />
        <small>{tx('Only the academy sees it.')}</small>
      </label>
      {check('whatsapp_consent', tx(minor
        ? 'Optional: the phone number of the responsible adult may be added to the WhatsApp group of the trip. The other members will see it.'
        : 'Optional: this phone number may be added to the WhatsApp group of the trip. The other members will see it.'))}
    </div>
  );
};

export default PersonFields;
