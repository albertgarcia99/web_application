import { fetchCampInvoicePdfBlob, fetchClothingInvoicePdfBlob, fetchInvoicePdfBlob, fetchTripInvoicePdfBlob } from '@/lib/billing';

export function invoicePreviewDownloadName({ bookingId, campRegistrationId, clothingBillId, tripDocumentId } = {}) {
  if (tripDocumentId) return `Invoice_trip_${tripDocumentId}.pdf`;
  if (clothingBillId) return `Invoice_clothing_${clothingBillId}.pdf`;
  if (campRegistrationId) return `Invoice_${campRegistrationId}.pdf`;
  if (bookingId) return `Invoice_${bookingId}.pdf`;
  return 'Invoice_receipt.pdf';
}

export async function loadInvoicePreviewBlob({ invoiceUrl, bookingId, campRegistrationId, clothingBillId, tripDocumentId } = {}) {
  if (invoiceUrl) {
    return { previewUrl: invoiceUrl, ownedBlob: false };
  }
  if (tripDocumentId) {
    const previewUrl = await fetchTripInvoicePdfBlob(tripDocumentId);
    return { previewUrl, ownedBlob: true };
  }
  if (clothingBillId) {
    const previewUrl = await fetchClothingInvoicePdfBlob(clothingBillId);
    return { previewUrl, ownedBlob: true };
  }
  if (campRegistrationId) {
    const previewUrl = await fetchCampInvoicePdfBlob(campRegistrationId);
    return { previewUrl, ownedBlob: true };
  }
  if (bookingId) {
    const previewUrl = await fetchInvoicePdfBlob(bookingId);
    return { previewUrl, ownedBlob: true };
  }
  throw new Error('Invoice is not available yet.');
}
