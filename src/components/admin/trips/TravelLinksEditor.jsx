import { useState } from 'react';
import { LINK_CATEGORIES, deleteTravelLink, saveTravelLink } from '@/lib/trips';
import { useTx } from '@/pages/new-frontend/newLanguage';

const EMPTY = { id: null, category: 'hotel', name: '', note: '', url: 'https://', position: 0, is_visible: true };

/** Suggested hotels, flights, cars and insurance (FR-030). */
const TravelLinksEditor = ({ links, busy, run, ask }) => {
  const tx = useTx();
  const [form, setForm] = useState(null);
  const input = (name, label, props = {}) => (
    <label htmlFor={`trip-link-${name}`}>
      {tx(label)}
      <input id={`trip-link-${name}`} value={form[name] ?? ''} onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))} {...props} />
    </label>
  );
  const save = (event) => {
    event.preventDefault();
    run(async () => {
      await saveTravelLink(form);
      setForm(null);
    });
  };

  return (
    <article className="nf-card">
      <h3>{tx('Travel links')}</h3>
      <div className="nf-table-wrap">
        <table className="nf-table">
          <thead><tr><th>{tx('Category')}</th><th>{tx('Name')}</th><th>{tx('Position')}</th><th>{tx('Visible')}</th><th>{tx('Actions')}</th></tr></thead>
          <tbody>
            {links.map((link) => (
              <tr key={link.id}>
                <td>{tx(LINK_CATEGORIES[link.category])}</td>
                <td><a href={link.url} target="_blank" rel="noopener noreferrer"><u>{link.name}</u></a>{link.note && <><br /><small>{link.note}</small></>}</td>
                <td>{link.position}</td>
                <td>
                  <button type="button" className="nf-text-btn" disabled={busy} onClick={() => run(() => saveTravelLink({ ...link, is_visible: !link.is_visible }))}>
                    {link.is_visible ? tx('Hide') : tx('Show')}
                  </button>
                </td>
                <td>
                  <button type="button" className="nf-text-btn" disabled={busy} onClick={() => setForm(link)}>{tx('Edit')}</button>
                  {' · '}
                  <button type="button" className="nf-text-btn" disabled={busy} onClick={() => ask({ title: tx('Remove {name}?', { name: link.name }), text: link.url, label: tx('Remove'), action: () => deleteTravelLink(link.id) })}>{tx('Remove')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form ? (
        <form className="nf-form" style={{ marginTop: 16 }} onSubmit={save}>
          <div className="nf-trip-fields">
            <label htmlFor="trip-link-category">
              {tx('Category')}
              <select id="trip-link-category" value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}>
                {Object.entries(LINK_CATEGORIES).map(([value, label]) => <option key={value} value={value}>{tx(label)}</option>)}
              </select>
            </label>
            {input('name', 'Name', { required: true, maxLength: 120 })}
            {input('url', 'Web address', { required: true, type: 'url', maxLength: 500, pattern: 'https://.+' })}
            {input('note', 'Note (optional)', { maxLength: 200 })}
            {input('position', 'Position', { type: 'number' })}
          </div>
          <div className="nf-row">
            <button type="submit" className="nf-pill border-0" disabled={busy}>{tx('Save')}</button>
            <button type="button" className="nf-text-btn" onClick={() => setForm(null)}>{tx('Cancel')}</button>
          </div>
        </form>
      ) : <button type="button" className="nf-pill is-quiet border-0" onClick={() => setForm(EMPTY)}>{tx('Add a link')}</button>}
    </article>
  );
};

export default TravelLinksEditor;
