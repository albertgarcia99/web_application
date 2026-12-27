/**
 * Fixed reminder fee for an invoice still unpaid after its due date (owner
 * decision 2026-12-27, Swiss CO arts. 102, 104, 163): one fixed fee agreed in
 * the Terms instead of a percentage. Used by adult memberships (migration 0042
 * writes the same amount) and by kids semesters.
 */
export const REMINDER_FEE_CHF = 20;
