import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import NewMasthead from './NewMasthead';
import { useNewLanguage, useTx } from './newLanguage';

const EMPTY = { name: '', email: '', phone: '', subject: '', message: '' };

const NewContactPage = () => {
  const { toast } = useToast();
  const { t } = useNewLanguage();
  const tx = useTx();
  const [formData, setFormData] = useState(EMPTY);
  const [sending, setSending] = useState(false);

  const onChange = (event) => {
    setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke('submit-contact-form', { body: formData });
      if (error) throw error;
      toast({ title: tx('Message sent'), description: tx('Thank you for contacting us. We have received your message successfully.') });
      setFormData(EMPTY);
    } catch (error) {
      console.error('Error sending message:', error);
      toast({ title: tx('Error'), description: tx('There was a problem sending your message. Please try again.'), variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Helmet>
        <title>{tx('AGC Padel Academy — Contact')}</title>
      </Helmet>
      <NewMasthead
        title={t.contact.title}
        lead={t.contact.lead}
      />
      <section className="nf-page">
        <div className="nf-grid nf-grid-2">
          <form className="nf-card nf-form" onSubmit={onSubmit}>
            <label htmlFor="nf-name">{tx('Name')}</label>
            <input id="nf-name" name="name" autoComplete="name" required value={formData.name} onChange={onChange} />
            <label htmlFor="nf-email">{tx('Email')}</label>
            <input id="nf-email" name="email" type="email" autoComplete="email" required value={formData.email} onChange={onChange} />
            <label htmlFor="nf-phone">{tx('Phone')}</label>
            <input id="nf-phone" name="phone" type="tel" autoComplete="tel" required value={formData.phone} onChange={onChange} />
            <label htmlFor="nf-subject">{tx('Subject')}</label>
            <input id="nf-subject" name="subject" required value={formData.subject} onChange={onChange} />
            <label htmlFor="nf-message">{tx('Message')}</label>
            <textarea id="nf-message" name="message" required value={formData.message} onChange={onChange} />
            <button type="submit" className="nf-pill border-0" disabled={sending}>{sending ? tx('Sending…') : tx('Send message')}</button>
          </form>
          <article className="nf-card nf-info nf-contact-lines">
            <h3>{t.contact.whereTitle}</h3>
            <p>{t.contact.address}</p>
            <p>{t.contact.amenities}</p>
            <h3>{t.contact.hoursTitle}</h3>
            {t.contact.hours.map((line) => <p key={line}>{line}</p>)}
            <h3>{t.contact.coachesTitle}</h3>
            {t.contact.coaches.map((line) => <p key={line}>{line}</p>)}
            <p>{t.contact.languages}</p>
            <h3>{t.nav.contact}</h3>
            <p>+41 76 611 40 61</p>
            <p>agcpadelacademy@gmail.com</p>
            <p>
              <a href="https://www.instagram.com/agc.padelacademy/" target="_blank" rel="noopener noreferrer">Instagram</a>
            </p>
          </article>
        </div>
      </section>
    </>
  );
};

export default NewContactPage;
