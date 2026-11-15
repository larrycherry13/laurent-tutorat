const currencyFormatter = new Intl.NumberFormat("fr-CA", {
  style: "currency",
  currency: "CAD",
});

/** 4500 → « 45,00 $ » */
export function formatCents(cents: number): string {
  return currencyFormatter.format(cents / 100);
}
