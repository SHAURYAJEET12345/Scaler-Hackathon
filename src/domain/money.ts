/** Rupee formatter with Indian digit grouping and no forced decimals. */
const NUMBER_FORMAT = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Converts rupees into integer paise.
 * @param rupees Amount in rupees, may carry decimals.
 * @returns Integer paise.
 */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Computes a line total in paise, rounding loose weights to the nearest paisa.
 * @param unitPricePaise Item price per unit in paise.
 * @param qty Quantity sold.
 * @returns Line total in paise.
 */
export function lineTotalPaise(unitPricePaise: number, qty: number): number {
  return Math.round(unitPricePaise * qty);
}

/**
 * Sums a list of paise amounts.
 * @param values Paise amounts.
 * @returns Total in paise.
 */
export function sumPaise(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * Formats paise as rupees with the ₹ symbol and at most two decimals.
 * @param paise Integer paise amount.
 * @returns Text such as "₹162" or "₹11.25".
 */
export function formatINR(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const absolute = Math.abs(paise);
  return `${sign}₹${NUMBER_FORMAT.format(absolute / 100)}`;
}

/**
 * Formats paise as a plain grouped number, without the currency symbol.
 * @param paise Integer paise amount.
 * @returns Text such as "1,450".
 */
export function formatINRNumber(paise: number): string {
  return NUMBER_FORMAT.format(Math.abs(paise) / 100);
}
