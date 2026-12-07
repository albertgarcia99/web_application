import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import { safeNewPath } from './newPaths';
import NewMasthead from './NewMasthead';
import { RichText } from './NewInfoSection';
import { useNewLanguage } from './newLanguage';
import { termsFor } from './newTerms';

const TermsList = ({ ordered, items }) => {
  const List = ordered ? 'ol' : 'ul';
  return (
    <List>
      {items.map((item) => {
        if (typeof item === 'string') return <li key={item}><RichText text={item} /></li>;
        return (
          <li key={item.text}>
            <RichText text={item.text} />
            <TermsList items={item.items} />
          </li>
        );
      })}
    </List>
  );
};

const TermsBlock = ({ block }) => {
  if (block.lines) {
    return (
      <p>
        {block.lines.map((line, index) => (
          <span key={line}>
            {index > 0 && <br />}
            {line}
          </span>
        ))}
      </p>
    );
  }
  if (block.ul) return <TermsList items={block.ul} />;
  if (block.ol) return <TermsList ordered items={block.ol} />;
  return <p><RichText text={block.p} /></p>;
};

const NewTermsPage = () => {
  const [searchParams] = useSearchParams();
  const { code } = useNewLanguage();
  const terms = termsFor(code);
  const returnTo = searchParams.get('return_to');
  const back = returnTo ? safeNewPath(returnTo, '') : '';

  return (
    <>
      <Helmet>
        <title>{terms.metaTitle}</title>
        <meta name="description" content={terms.metaDescription} />
      </Helmet>
      <NewMasthead title={terms.title} lead={terms.lead} />
      <article className="nf-page nf-legal-copy">
        {back
          ? <Link to={back} className="nf-back">{terms.backRegistration}</Link>
          : <Link to="/new" className="nf-back">{terms.backHome}</Link>}

        {terms.sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            {section.blocks.map((block, index) => <TermsBlock key={index} block={block} />)}
          </section>
        ))}

        <p>{terms.updated}</p>
        <button type="button" className="nf-pill is-quiet border-0" onClick={() => window.print()}>{terms.print}</button>
      </article>
    </>
  );
};

export default NewTermsPage;
