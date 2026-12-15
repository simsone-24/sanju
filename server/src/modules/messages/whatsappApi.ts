const REQUEST_TIMEOUT_MS = 30_000;
const PDF_MIME_TYPE = 'application/pdf';

/** A failure reported by (or reaching) the WhatsApp Cloud API; the message is safe to show staff. */
export class WhatsAppApiError extends Error {
  constructor(message: string) {
    super(message);
    Object.setPrototypeOf(this, WhatsAppApiError.prototype);
  }
}

interface GraphErrorBody {
  error?: { message?: string; code?: number; error_data?: { details?: string } };
}

interface UploadMediaResponse extends GraphErrorBody {
  id?: string;
}

interface SendMessageResponse extends GraphErrorBody {
  messages?: { id: string }[];
}

export interface SendTemplateDocumentInput {
  /** Digits-only international number. */
  to: string;
  templateName: string;
  languageCode: string;
  documentMediaId: string;
  documentFileName: string;
  /** Body placeholder values, in {{1}}, {{2}}... order. */
  bodyParameters: string[];
}

/** The connection saved on the Messages page, decrypted for one send. */
export interface WhatsAppCredentials {
  accessToken: string;
  phoneNumberId: string;
  apiVersion: string;
}

function endpoint(credentials: WhatsAppCredentials, path: string): string {
  return `https://graph.facebook.com/${credentials.apiVersion}/${credentials.phoneNumberId}/${path}`;
}

async function post<T extends GraphErrorBody>(
  credentials: WhatsAppCredentials,
  path: string,
  body: string | FormData,
  contentType?: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(endpoint(credentials, path), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        ...(contentType ? { 'Content-Type': contentType } : {}),
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    console.error('WhatsApp API request could not be completed:', error);
    throw new WhatsAppApiError('Could not reach WhatsApp. Please try again.');
  }

  const payload = (await response.json().catch(() => null)) as T | null;
  if (!response.ok || !payload) {
    console.error('WhatsApp API rejected a request:', response.status, JSON.stringify(payload?.error ?? null));
    const detail = payload?.error?.error_data?.details ?? payload?.error?.message;
    throw new WhatsAppApiError(detail ? `WhatsApp rejected the message: ${detail}` : 'WhatsApp rejected the message.');
  }
  return payload;
}

/** Uploads a PDF to WhatsApp and returns the media id a template's document header refers to. */
export async function uploadDocument(
  credentials: WhatsAppCredentials,
  content: Buffer,
  fileName: string,
): Promise<string> {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', PDF_MIME_TYPE);
  form.append('file', new Blob([new Uint8Array(content)], { type: PDF_MIME_TYPE }), fileName);

  const result = await post<UploadMediaResponse>(credentials, 'media', form);
  if (!result.id) throw new WhatsAppApiError('WhatsApp did not accept the document.');
  return result.id;
}

/** Sends an approved template whose header is a document, and returns WhatsApp's message id. */
export async function sendTemplateWithDocument(
  credentials: WhatsAppCredentials,
  input: SendTemplateDocumentInput,
): Promise<string> {
  const components: unknown[] = [
    {
      type: 'header',
      parameters: [{ type: 'document', document: { id: input.documentMediaId, filename: input.documentFileName } }],
    },
  ];
  if (input.bodyParameters.length > 0) {
    components.push({
      type: 'body',
      parameters: input.bodyParameters.map((text) => ({ type: 'text', text })),
    });
  }

  const result = await post<SendMessageResponse>(
    credentials,
    'messages',
    JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.to,
      type: 'template',
      template: { name: input.templateName, language: { code: input.languageCode }, components },
    }),
    'application/json',
  );

  const messageId = result.messages?.[0]?.id;
  if (!messageId) throw new WhatsAppApiError('WhatsApp did not confirm the message.');
  return messageId;
}
