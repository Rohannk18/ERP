import { config } from '../config';

/** Intra-state supply → CGST+SGST, inter-state → IGST. State = first two GSTIN digits. */
export function isInterState(partyGstin?: string | null) {
  const ours = config.company.gstin.slice(0, 2);
  const theirs = (partyGstin ?? '').slice(0, 2);
  return !!ours && !!theirs && ours !== theirs;
}

export function splitTax(tax: number, partyGstin?: string | null) {
  const r = (n: number) => Math.round(n * 100) / 100;
  if (isInterState(partyGstin)) return { cgst: 0, sgst: 0, igst: r(tax) };
  return { cgst: r(tax / 2), sgst: r(tax - r(tax / 2)), igst: 0 };
}
