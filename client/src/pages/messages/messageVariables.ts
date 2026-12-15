import type { PaymentTrackerRecord } from '../../types/paymentTracker';
import type { QuotationListItem } from '../../types/quotation';

// Plain thousands-separated figures, matching what the server fills into the template — the
// approved template supplies any currency symbol.
export function formatAmount(value: string | number): string {
  return Number(value).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** The placeholder values an order's message receives, in {{1}}, {{2}}... order (server: resolveOrderRecipients). */
export function paymentVariables(row: PaymentTrackerRecord): string[] {
  return [
    row.customer.customerName,
    row.orderNumber,
    formatAmount(row.totalAmount),
    formatAmount(row.paidAmount),
    formatAmount(row.pendingAmount),
  ];
}

/** The placeholder values a quotation's message receives (server: resolveQuotationRecipients). */
export function quotationVariables(row: QuotationListItem): string[] {
  return [row.recipient.name ?? 'Customer', row.quotationNumber, formatAmount(row.totalAmount)];
}

/** The template body with each {{n}} replaced by the n-th value, as the customer will read it. */
export function renderTemplateBody(bodyText: string, values: readonly string[]): string {
  return bodyText.replace(/\{\{\s*(\d+)\s*\}\}/g, (placeholder, position: string) => values[Number(position) - 1] ?? placeholder);
}

/** Whether the body uses {{1}}..{{k}} without gaps and within `available` placeholders — mirrors the server rule. */
export function placeholderProblem(bodyText: string, available: number): string | null {
  const positions = new Set<number>();
  for (const match of bodyText.matchAll(/\{\{\s*(\d+)\s*\}\}/g)) positions.add(Number(match[1]));

  const highest = positions.size === 0 ? 0 : Math.max(...positions);
  if (highest > available) return `This message type fills only {{1}} to {{${available}}}.`;
  if (positions.size !== highest) return 'Number the placeholders in order, without skipping one.';
  return null;
}
