import { Link } from 'react-router-dom';
import { boldParts } from './newContent';

export const RichText = ({ text }) => (
  <>
    {boldParts(text).map((part, index) => (part.bold ? <strong key={index}>{part.text}</strong> : <span key={index}>{part.text}</span>))}
  </>
);

const InfoTable = ({ head, rows }) => (
  <div className="nf-table-wrap">
    <table className="nf-table">
      <thead>
        <tr>
          {head.map((cell) => <th key={cell} scope="col">{cell}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row[0]}>
            {row.map((cell, index) => (index === 0 ? <th key={cell} scope="row">{cell}</th> : <td key={`${row[0]}-${index}`}>{cell}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** One block of academy copy: title, intro, table, paragraphs, bullets and an optional contact button. */
const NewInfoSection = ({ section, ctaTo = '/new/contact' }) => (
  <article className="nf-card nf-info">
    <h3>{section.title}</h3>
    {section.intro && <p><RichText text={section.intro} /></p>}
    {section.table && <InfoTable head={section.table.head} rows={section.table.rows} />}
    {section.text?.map((line) => <p key={line}><RichText text={line} /></p>)}
    {section.bullets && (
      <ul>
        {section.bullets.map((line) => <li key={line}><RichText text={line} /></li>)}
      </ul>
    )}
    {section.cta && <Link to={ctaTo} className="nf-pill">{section.cta}</Link>}
  </article>
);

export default NewInfoSection;
