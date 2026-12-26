import { CURRENCY } from "./constants.js";

const whole = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 125000 -> "৳1,250" */
export function formatMoney(paisa: number): string {
  const n = (paisa % 100 === 0 ? whole : cents).format(paisa / 100);
  return CURRENCY === "BDT" ? `৳${n}` : `${CURRENCY} ${n}`;
}

/** Price after a percentage discount, rounded to a whole paisa. The API and database use the same rule. */
export function applyPercentOff(price: number, percent: number): number {
  return price - Math.floor((price * percent) / 100);
}
