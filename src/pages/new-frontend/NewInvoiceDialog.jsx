import { useEffect, useRef, useState } from 'react';
import { invoicePreviewDownloadName, loadInvoicePreviewBlob } from '@/lib/invoicePreview';
import NewDialog from './NewDialog';
import { useTx } from './newLanguage';

const NewInvoiceDialog = ({ open, onClose, bookingId = null, campRegistrationId = null, clothingBillId = null, tripDocumentId = null, invoiceUrl = null }) => {
  const tx = useTx();
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const ownedRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setPreviewUrl(null);
      setError('');
      setLoading(false);
      if (ownedRef.current) {
        URL.revokeObjectURL(ownedRef.current);
        ownedRef.current = null;
      }
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    setPreviewUrl(null);
    (async () => {
      try {
        const loaded = await loadInvoicePreviewBlob({ invoiceUrl, bookingId, campRegistrationId, clothingBillId, tripDocumentId });
        if (cancelled) {
          if (loaded.ownedBlob) URL.revokeObjectURL(loaded.previewUrl);
          return;
        }
        if (loaded.ownedBlob) ownedRef.current = loaded.previewUrl;
        setPreviewUrl(loaded.previewUrl);
      } catch (err) {
        if (!cancelled) setError(err.message || tx('Could not load the invoice PDF.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, invoiceUrl, bookingId, campRegistrationId, clothingBillId, tripDocumentId]);

  const download = async () => {
    if (!previewUrl) return;
    try {
      const response = await fetch(previewUrl);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = invoicePreviewDownloadName({ bookingId, campRegistrationId, clothingBillId, tripDocumentId });
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(previewUrl, '_blank');
    }
  };

  return (
    <NewDialog open={open} title={tx('Invoice')} onClose={onClose}>
      <p className="nf-lead">{tx('Scroll the invoice to the QR page to pay by bank transfer.')}</p>
      {loading && <p>{tx('Loading the invoice…')}</p>}
      {error && <p className="nf-error">{error}</p>}
      {previewUrl && <iframe title={tx('Invoice preview')} src={previewUrl} className="nf-invoice-frame" />}
      <div className="nf-row">
        <button type="button" className="nf-pill is-quiet" onClick={onClose}>{tx('Close')}</button>
        <button type="button" className="nf-pill border-0" onClick={download} disabled={!previewUrl}>{tx('Download')}</button>
      </div>
    </NewDialog>
  );
};

export default NewInvoiceDialog;
