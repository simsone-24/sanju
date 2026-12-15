import fs from 'fs';
import { MessagePurpose } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { logActivity } from '../../utils/activityLogger';
import { buildPaginationMeta } from '../../utils/pagination';
import { decryptSecret, encryptSecret } from '../../utils/secretCrypto';
import * as invoicesService from '../invoices/service';
import * as quotationsRepository from '../quotations/repository';
import * as quotationsService from '../quotations/service';
import { pickPhone } from './phone';
import * as messagesRepository from './repository';
import {
  CreateTemplateInput,
  DUPLICATE_WINDOW_HOURS,
  ListMessageLogsParams,
  MESSAGE_PURPOSES,
  MessageSettingsView,
  ResolvedRecipient,
  SendMessagesInput,
  SendMessagesResult,
  SendRecipientResult,
  UpdateSettingsInput,
  UpdateTemplateInput,
  getPurposeDefinition,
} from './types';
import * as whatsappApi from './whatsappApi';
import { WhatsAppApiError, type WhatsAppCredentials } from './whatsappApi';

const PLACEHOLDER_PATTERN = /\{\{\s*(\d+)\s*\}\}/g;
const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;
const NOT_CONFIGURED_MESSAGE =
  'WhatsApp is not connected. Add the Meta access token and phone number id on the Messages page, under Connection.';
const TOKEN_HINT_LENGTH = 4;

// ---------------------------------------------------------------------------
// Connection settings
// ---------------------------------------------------------------------------

interface WhatsAppConnection {
  credentials: WhatsAppCredentials;
  defaultCountryCode: string;
}

// The saved connection with its token decrypted, or null when none is saved or the token can no
// longer be decrypted (the server's JWT secret changed) — in both cases it has to be entered again.
async function loadConnection(companyId: number): Promise<WhatsAppConnection | null> {
  const settings = await messagesRepository.findSettings(companyId);
  if (!settings) return null;

  const accessToken = decryptSecret(settings.accessTokenEncrypted);
  if (!accessToken) return null;

  return {
    credentials: { accessToken, phoneNumberId: settings.phoneNumberId, apiVersion: settings.apiVersion },
    defaultCountryCode: settings.defaultCountryCode,
  };
}

export async function getConfig(companyId: number) {
  return { configured: (await loadConnection(companyId)) !== null, purposes: MESSAGE_PURPOSES };
}

const DEFAULT_API_VERSION = 'v21.0';
const DEFAULT_COUNTRY_CODE = '91';

export async function getSettings(companyId: number): Promise<MessageSettingsView> {
  const settings = await messagesRepository.findSettings(companyId);
  const connection = settings ? await loadConnection(companyId) : null;

  return {
    configured: connection !== null,
    phoneNumberId: settings?.phoneNumberId ?? '',
    apiVersion: settings?.apiVersion ?? DEFAULT_API_VERSION,
    defaultCountryCode: settings?.defaultCountryCode ?? DEFAULT_COUNTRY_CODE,
    hasAccessToken: connection !== null,
    accessTokenHint: connection ? connection.credentials.accessToken.slice(-TOKEN_HINT_LENGTH) : null,
  };
}

export async function updateSettings(
  companyId: number,
  actorId: number,
  input: UpdateSettingsInput,
): Promise<MessageSettingsView> {
  const existing = await messagesRepository.findSettings(companyId);
  const base = {
    phoneNumberId: input.phoneNumberId,
    apiVersion: input.apiVersion,
    defaultCountryCode: input.defaultCountryCode,
  };

  if (existing) {
    // A blank token field means "keep what is saved" — the saved token is never sent to the screen.
    await messagesRepository.updateSettings(companyId, {
      ...base,
      ...(input.accessToken ? { accessTokenEncrypted: encryptSecret(input.accessToken) } : {}),
    });
  } else {
    if (!input.accessToken) {
      throw new AppError(400, 'Enter the access token to connect WhatsApp.', [
        { field: 'accessToken', message: 'Enter the access token from Meta.' },
      ]);
    }
    await messagesRepository.createSettings(companyId, {
      ...base,
      accessTokenEncrypted: encryptSecret(input.accessToken),
    });
  }

  // The token itself is deliberately kept out of the log.
  await logActivity({
    companyId,
    module: 'MESSAGE_SETTINGS',
    referenceId: companyId,
    action: 'UPDATE',
    description: input.accessToken ? 'WhatsApp connection updated, with a new access token.' : 'WhatsApp connection updated.',
    performedById: actorId,
  });

  return getSettings(companyId);
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

/**
 * How many placeholders a template body takes. Meta rejects a send whose parameter count differs
 * from the approved body, so the body must use {{1}}..{{k}} with no gaps, k within what the purpose
 * can fill; the send then supplies exactly k values.
 */
function countPlaceholders(purpose: MessagePurpose, bodyText: string): number {
  const positions = new Set<number>();
  for (const match of bodyText.matchAll(PLACEHOLDER_PATTERN)) positions.add(Number(match[1]));

  const available = getPurposeDefinition(purpose).variables.length;
  const highest = positions.size === 0 ? 0 : Math.max(...positions);
  const contiguous = positions.size === highest;

  if (highest > available || !contiguous) {
    throw new AppError(400, 'Template body is not valid for this message type.', [
      {
        field: 'bodyText',
        message: `Use placeholders {{1}} to {{${available}}} in order, without skipping a number. Positions: ${getPurposeDefinition(purpose)
          .variables.map((variable) => `{{${variable.position}}} ${variable.label}`)
          .join(', ')}.`,
      },
    ]);
  }
  return highest;
}

export function listTemplates(companyId: number, purpose?: MessagePurpose) {
  return messagesRepository.listTemplates(companyId, purpose);
}

export async function createTemplate(companyId: number, actorId: number, input: CreateTemplateInput) {
  countPlaceholders(input.purpose, input.bodyText);
  const template = await messagesRepository.createTemplate(companyId, input);

  await logActivity({
    companyId,
    module: 'MESSAGE_TEMPLATES',
    referenceId: template.id,
    action: 'CREATE',
    description: `Message template "${template.title}" created.`,
    performedById: actorId,
  });
  return template;
}

export async function updateTemplate(companyId: number, actorId: number, id: number, input: UpdateTemplateInput) {
  const existing = await messagesRepository.findTemplateById(companyId, id);
  if (!existing) throw new AppError(404, 'Message template not found.');

  if (input.bodyText !== undefined) countPlaceholders(existing.purpose, input.bodyText);
  const template = await messagesRepository.updateTemplate(id, input);

  await logActivity({
    companyId,
    module: 'MESSAGE_TEMPLATES',
    referenceId: id,
    action: 'UPDATE',
    description: `Message template "${template.title}" updated.`,
    performedById: actorId,
  });
  return template;
}

export async function removeTemplate(companyId: number, actorId: number, id: number): Promise<void> {
  const existing = await messagesRepository.findTemplateById(companyId, id);
  if (!existing) throw new AppError(404, 'Message template not found.');

  await messagesRepository.softDeleteTemplate(id);
  await logActivity({
    companyId,
    module: 'MESSAGE_TEMPLATES',
    referenceId: id,
    action: 'DELETE',
    description: `Message template "${existing.title}" deleted.`,
    performedById: actorId,
  });
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

export async function listLogs(params: ListMessageLogsParams) {
  const { records, totalRecords } = await messagesRepository.listLogs(params);
  return { records, meta: buildPaginationMeta(params.page, params.limit, totalRecords) };
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

// Plain thousands-separated figures; the approved template supplies any currency symbol.
function formatAmount(value: number): string {
  return value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// Meta rejects a text parameter that contains line breaks, tabs or long runs of spaces, or that is
// empty — a stored name or number can carry any of these.
function toTemplateParameter(value: string): string {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  return cleaned || '-';
}

async function resolveOrderRecipients(
  companyId: number,
  purpose: MessagePurpose,
  ids: number[],
  defaultCountryCode: string,
): Promise<Map<number, ResolvedRecipient>> {
  const orders = await messagesRepository.findOrdersForMessage(companyId, ids);

  return new Map(
    orders.map((order) => {
      const balance = Number(order.pendingAmount);
      // A "payment pending" note to a settled order, or a "payment received" note to one that still
      // owes money, would tell the customer something untrue.
      let blockedReason: string | null = null;
      if (purpose === MessagePurpose.PAYMENT_PENDING && balance <= 0) blockedReason = 'No balance is due on this order.';
      if (purpose === MessagePurpose.PAYMENT_COMPLETED && balance > 0) blockedReason = 'A balance is still pending on this order.';

      const recipient: ResolvedRecipient = {
        id: order.id,
        reference: order.orderNumber,
        customerId: order.customer.id,
        name: order.customer.customerName,
        phone: pickPhone([order.customer.whatsapp, order.customer.mobile], defaultCountryCode),
        variables: [
          order.customer.customerName,
          order.orderNumber,
          formatAmount(Number(order.totalAmount)),
          formatAmount(Number(order.paidAmount)),
          formatAmount(balance),
        ],
        blockedReason,
      };
      return [order.id, recipient];
    }),
  );
}

async function resolveQuotationRecipients(
  companyId: number,
  ids: number[],
  defaultCountryCode: string,
): Promise<Map<number, ResolvedRecipient>> {
  const quotations = await quotationsRepository.findQuotationsByIds(companyId, ids);

  return new Map(
    quotations.map((quotation) => {
      const snapshot = quotationsService.buildSnapshot(quotation);
      const customerId =
        quotation.customer?.id ?? quotation.enquiry?.customer?.id ?? quotation.sourceOrder?.customer?.id ?? null;

      const recipient: ResolvedRecipient = {
        id: quotation.id,
        reference: quotation.quotationNumber,
        customerId,
        name: snapshot.name,
        phone: pickPhone([snapshot.whatsapp, snapshot.phone], defaultCountryCode),
        variables: [snapshot.name ?? 'Customer', quotation.quotationNumber, formatAmount(Number(quotation.totalAmount))],
        blockedReason: null,
      };
      return [quotation.id, recipient];
    }),
  );
}

function describeFailure(error: unknown): string {
  if (error instanceof AppError || error instanceof WhatsAppApiError) return error.message;
  console.error('Unexpected error while sending a WhatsApp message:', error);
  return 'Unable to send this message. Please try again.';
}

interface SendContext {
  credentials: WhatsAppCredentials;
  companyId: number;
  actorId: number;
  purpose: MessagePurpose;
  template: NonNullable<Awaited<ReturnType<typeof messagesRepository.findTemplateById>>>;
  placeholderCount: number;
}

// The PDF this purpose attaches, as the same authenticated download the staff UI offers — so the
// recipient sees exactly the document staff would print.
async function loadDocument(context: SendContext, recipientId: number) {
  const source = getPurposeDefinition(context.purpose).source;
  const { absolutePath, fileName } =
    source === 'ORDER'
      ? await invoicesService.getPdfForDownload(context.companyId, context.actorId, recipientId)
      : await quotationsService.getPdfForDownload(context.companyId, recipientId);

  return { content: await fs.promises.readFile(absolutePath), fileName };
}

async function sendToRecipient(
  context: SendContext,
  recipient: ResolvedRecipient,
  phone: string,
): Promise<SendRecipientResult> {
  const source = getPurposeDefinition(context.purpose).source;
  const base = { recipientId: recipient.id, reference: recipient.reference, recipientName: recipient.name };

  let status: 'SENT' | 'FAILED' = 'SENT';
  let providerMessageId: string | null = null;
  let errorMessage: string | null = null;

  try {
    const document = await loadDocument(context, recipient.id);
    const mediaId = await whatsappApi.uploadDocument(context.credentials, document.content, document.fileName);
    providerMessageId = await whatsappApi.sendTemplateWithDocument(context.credentials, {
      to: phone,
      templateName: context.template.metaTemplateName,
      languageCode: context.template.languageCode,
      documentMediaId: mediaId,
      documentFileName: document.fileName,
      bodyParameters: recipient.variables.slice(0, context.placeholderCount).map(toTemplateParameter),
    });
  } catch (error) {
    status = 'FAILED';
    errorMessage = describeFailure(error);
  }

  const log = await messagesRepository.createLog({
    companyId: context.companyId,
    purpose: context.purpose,
    templateId: context.template.id,
    orderId: source === 'ORDER' ? recipient.id : null,
    quotationId: source === 'QUOTATION' ? recipient.id : null,
    customerId: recipient.customerId,
    recipientName: recipient.name,
    recipientPhone: phone,
    status,
    providerMessageId,
    errorMessage,
    sentById: context.actorId,
  });

  if (status === 'SENT') {
    await logActivity({
      companyId: context.companyId,
      module: 'MESSAGES',
      referenceId: log.id,
      action: 'SEND',
      description: `${getPurposeDefinition(context.purpose).label} message for ${recipient.reference} sent to ${recipient.name ?? phone}.`,
      performedById: context.actorId,
    });
  }

  return { ...base, outcome: status, reason: errorMessage };
}

/**
 * Sends one approved template, with its PDF, to each selected order or quotation's customer.
 * Recipients are handled one after another and each outcome is recorded on its own, so one bad
 * number or one rejected send never stops the rest of the batch.
 */
export async function send(companyId: number, actorId: number, input: SendMessagesInput): Promise<SendMessagesResult> {
  const connection = await loadConnection(companyId);
  if (!connection) throw new AppError(503, NOT_CONFIGURED_MESSAGE);

  const template = await messagesRepository.findTemplateById(companyId, input.templateId);
  if (!template) throw new AppError(404, 'Message template not found.');
  if (template.purpose !== input.purpose) throw new AppError(400, 'This template is not for the selected message type.');
  if (!template.isActive) throw new AppError(400, 'This template is switched off. Turn it on or pick another template.');

  const recipientIds = [...new Set(input.recipientIds)];
  const definition = getPurposeDefinition(input.purpose);
  const context: SendContext = {
    credentials: connection.credentials,
    companyId,
    actorId,
    purpose: input.purpose,
    template,
    placeholderCount: countPlaceholders(input.purpose, template.bodyText),
  };

  const [resolved, recentlySent] = await Promise.all([
    definition.source === 'ORDER'
      ? resolveOrderRecipients(companyId, input.purpose, recipientIds, connection.defaultCountryCode)
      : resolveQuotationRecipients(companyId, recipientIds, connection.defaultCountryCode),
    input.allowRepeat
      ? Promise.resolve(new Set<number>())
      : messagesRepository.findRecentlySentIds(
          companyId,
          input.purpose,
          definition.source,
          recipientIds,
          new Date(Date.now() - DUPLICATE_WINDOW_HOURS * MILLISECONDS_PER_HOUR),
        ),
  ]);

  const results: SendRecipientResult[] = [];
  for (const id of recipientIds) {
    const recipient = resolved.get(id);
    if (!recipient) {
      results.push({
        recipientId: id,
        reference: `#${id}`,
        recipientName: null,
        outcome: 'SKIPPED',
        reason: `${definition.source === 'ORDER' ? 'Order' : 'Quotation'} not found.`,
      });
      continue;
    }

    const skip = (reason: string): SendRecipientResult => ({
      recipientId: id,
      reference: recipient.reference,
      recipientName: recipient.name,
      outcome: 'SKIPPED',
      reason,
    });

    const phone = recipient.phone;
    if (recipient.blockedReason) {
      results.push(skip(recipient.blockedReason));
    } else if (!phone) {
      results.push(skip('No valid WhatsApp number on file.'));
    } else if (recentlySent.has(id)) {
      results.push(skip(`Already sent in the last ${DUPLICATE_WINDOW_HOURS} hours.`));
    } else {
      results.push(await sendToRecipient(context, recipient, phone));
    }
  }

  return {
    sent: results.filter((result) => result.outcome === 'SENT').length,
    failed: results.filter((result) => result.outcome === 'FAILED').length,
    skipped: results.filter((result) => result.outcome === 'SKIPPED').length,
    results,
  };
}
