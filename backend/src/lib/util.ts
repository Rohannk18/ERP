/** Round to 2 decimal places (money). */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const today = () => new Date().toISOString().split('T')[0];

export const addDays = (days: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
