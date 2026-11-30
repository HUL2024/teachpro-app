// Validation for the payment reference a learner enters when requesting a
// certificate. The rule (digits only, minimum length) is deliberately NOT
// described anywhere in the UI -- a rejected learner is only told to contact
// the TeachPro admin. Keep it in sync with add-cert-ref-and-reject.sql.
export const BAD_REF_MESSAGE = 'Invalid reference. Please contact TeachPro Admin.'

// Returns the cleaned reference (digits only), or null if it isn't acceptable.
export function normalizeCertRef(input: string | undefined | null): string | null {
  const cleaned = (input ?? '').replace(/[\s-]/g, '')
  return /^\d{10,}$/.test(cleaned) ? cleaned : null
}

export const REF_USED_MESSAGE = 'This reference # has already been used. Please check and try again.'
export const REF_REJECTED_MESSAGE = 'Reference # was rejected, please check and try again.'
