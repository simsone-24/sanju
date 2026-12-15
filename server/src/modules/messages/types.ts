import { MessagePurpose, MessageStatus } from '@prisma/client';

/** What a purpose's message is about — decides which record the recipient ids refer to. */
export type MessageSource = 'ORDER' | 'QUOTATION';

export interface MessageVariableDefinition {
  /** 1-based position of the {{n}} placeholder in the Meta template body. */
  position: number;
  label: string;
}

export interface MessagePurposeDefinition {
  purpose: MessagePurpose;
  label: string;
  source: MessageSource;
  /** The document attached to every message of this purpose, as a Meta DOCUMENT header. */
  attachment: string;
  /** Values the server can fill, in the order a template's {{1}}, {{2}}... receive them. */
  variables: MessageVariableDefinition[];
}

// The single source of truth for what each purpose sends. A Meta template body takes positional
// parameters, so a template is valid for a purpose only when its placeholders are {{1}}..{{k}} with
// k no larger than the list below — the service fills exactly the first k.
export const MESSAGE_PURPOSES: MessagePurposeDefinition[] = [
  {
    purpose: MessagePurpose.PAYMENT_PENDING,
    label: 'Payment pending',
    source: 'ORDER',
    attachment: 'Invoice PDF',
    variables: [
      { position: 1, label: 'Customer name' },
      { position: 2, label: 'Order number' },
      { position: 3, label: 'Total amount' },
      { position: 4, label: 'Paid amount' },
      { position: 5, label: 'Balance amount' },
    ],
  },
  {
    purpose: MessagePurpose.PAYMENT_COMPLETED,
    label: 'Payment completed',
    source: 'ORDER',
    attachment: 'Invoice PDF',
    variables: [
      { position: 1, label: 'Customer name' },
      { position: 2, label: 'Order number' },
      { position: 3, label: 'Total amount' },
    ],
  },
  {
    purpose: MessagePurpose.QUOTATION,
    label: 'Quotation',
    source: 'QUOTATION',
    attachment: 'Quotation PDF',
    variables: [
      { position: 1, label: 'Customer name' },
      { position: 2, label: 'Quotation number' },
      { position: 3, label: 'Total amount' },
    ],
  },
];

export function getPurposeDefinition(purpose: MessagePurpose): MessagePurposeDefinition {
  const definition = MESSAGE_PURPOSES.find((entry) => entry.purpose === purpose);
  if (!definition) throw new Error(`Unknown message purpose: ${purpose}`);
  return definition;
}

/** Repeating the same message to the same record inside this window is refused unless forced. */
export const DUPLICATE_WINDOW_HOURS = 24;

/** Most recipients one send request may carry — keeps a request short and the number's volume sane. */
export const MAX_RECIPIENTS_PER_SEND = 50;

export interface CreateTemplateInput {
  purpose: MessagePurpose;
  title: string;
  metaTemplateName: string;
  languageCode: string;
  bodyText: string;
  isActive: boolean;
}

export type UpdateTemplateInput = Partial<Omit<CreateTemplateInput, 'purpose'>>;

export interface SendMessagesInput {
  purpose: MessagePurpose;
  templateId: number;
  /** Order ids for the payment purposes, quotation ids for the quotation purpose. */
  recipientIds: number[];
  /** Send even where the same purpose already went to the same record inside the duplicate window. */
  allowRepeat: boolean;
}

export interface ListMessageLogsParams {
  companyId: number;
  page: number;
  limit: number;
  search?: string;
  purpose?: MessagePurpose;
  status?: MessageStatus;
  dateFrom?: Date;
  dateTo?: Date;
}

export type SendOutcome = 'SENT' | 'FAILED' | 'SKIPPED';

export interface SendRecipientResult {
  recipientId: number;
  /** Order or quotation number, for the result list. */
  reference: string;
  recipientName: string | null;
  outcome: SendOutcome;
  /** Why a recipient failed or was skipped. */
  reason: string | null;
}

export interface SendMessagesResult {
  sent: number;
  failed: number;
  skipped: number;
  results: SendRecipientResult[];
}

/** Everything the send loop needs about one recipient, whichever record it came from. */
export interface ResolvedRecipient {
  id: number;
  reference: string;
  customerId: number | null;
  name: string | null;
  /** Digits-only international number, or null when none of the customer's numbers is usable. */
  phone: string | null;
  /** Placeholder values in variable order, already formatted for the template. */
  variables: string[];
  /** Why this record cannot be messaged at all (e.g. no balance due); null when it can. */
  blockedReason: string | null;
}

/** The connection as stored; the token is already encrypted. */
export interface SaveSettingsData {
  phoneNumberId: string;
  accessTokenEncrypted: string;
  apiVersion: string;
  defaultCountryCode: string;
}

export interface UpdateSettingsInput {
  phoneNumberId: string;
  /** Omitted or blank keeps the token already saved. */
  accessToken?: string;
  apiVersion: string;
  defaultCountryCode: string;
}

/** What the settings screen may know about the saved connection — never the token itself. */
export interface MessageSettingsView {
  configured: boolean;
  phoneNumberId: string;
  apiVersion: string;
  defaultCountryCode: string;
  hasAccessToken: boolean;
  /** Last four characters of the saved token, to tell which one is in use. */
  accessTokenHint: string | null;
}
