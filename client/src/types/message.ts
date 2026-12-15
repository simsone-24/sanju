export type MessagePurpose = 'PAYMENT_PENDING' | 'PAYMENT_COMPLETED' | 'QUOTATION';

export type MessageStatus = 'SENT' | 'FAILED';

/** Which record the recipient ids of a purpose refer to. */
export type MessageSource = 'ORDER' | 'QUOTATION';

export interface MessageVariable {
  /** 1-based position of the {{n}} placeholder in the Meta template body. */
  position: number;
  label: string;
}

/** What one purpose sends — mirrors server MESSAGE_PURPOSES, served by GET /messages/config. */
export interface MessagePurposeDefinition {
  purpose: MessagePurpose;
  label: string;
  source: MessageSource;
  attachment: string;
  variables: MessageVariable[];
}

export interface MessageConfig {
  /** False until the Meta access token and phone number id are set on the server. */
  configured: boolean;
  purposes: MessagePurposeDefinition[];
}

export interface MessageTemplate {
  id: number;
  purpose: MessagePurpose;
  title: string;
  metaTemplateName: string;
  languageCode: string;
  bodyText: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMessageTemplateInput {
  purpose: MessagePurpose;
  title: string;
  metaTemplateName: string;
  languageCode: string;
  bodyText: string;
  isActive: boolean;
}

export type UpdateMessageTemplateInput = Partial<Omit<CreateMessageTemplateInput, 'purpose'>>;

export interface SendMessagesInput {
  purpose: MessagePurpose;
  templateId: number;
  /** Order ids for the payment purposes, quotation ids for the quotation purpose. */
  recipientIds: number[];
  /** Send even to a record this purpose already reached in the last 24 hours. */
  allowRepeat: boolean;
}

export type SendOutcome = 'SENT' | 'FAILED' | 'SKIPPED';

export interface SendRecipientResult {
  recipientId: number;
  reference: string;
  recipientName: string | null;
  outcome: SendOutcome;
  reason: string | null;
}

export interface SendMessagesResult {
  sent: number;
  failed: number;
  skipped: number;
  results: SendRecipientResult[];
}

export interface MessageLogRecord {
  id: number;
  purpose: MessagePurpose;
  recipientName: string | null;
  recipientPhone: string;
  status: MessageStatus;
  errorMessage: string | null;
  createdAt: string;
  template: { id: number; title: string };
  order: { id: number; orderNumber: string } | null;
  quotation: { id: number; quotationNumber: string } | null;
  sentBy: { id: number; fullName: string } | null;
}

export interface ListMessageLogsParams {
  page: number;
  limit: number;
  search?: string;
  purpose?: MessagePurpose;
  status?: MessageStatus;
  dateFrom?: string;
  dateTo?: string;
}

/** The saved WhatsApp connection as the settings screen sees it — the token itself is never sent. */
export interface MessageSettings {
  configured: boolean;
  phoneNumberId: string;
  apiVersion: string;
  defaultCountryCode: string;
  hasAccessToken: boolean;
  /** Last four characters of the saved token, to tell which one is in use. */
  accessTokenHint: string | null;
}

export interface UpdateMessageSettingsInput {
  phoneNumberId: string;
  /** Left out to keep the token already saved. */
  accessToken?: string;
  apiVersion: string;
  defaultCountryCode: string;
}
