import { MessagePurpose, MessageStatus } from '@prisma/client';
import { z } from 'zod';
import { idSchema } from '../../utils/parseId';
import { MAX_RECIPIENTS_PER_SEND } from './types';

// Meta only accepts lower-case letters, digits and underscores in a template name.
const metaTemplateNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter the template name exactly as approved in Meta.')
  .max(512)
  .regex(/^[a-z0-9_]+$/, 'Use only lower-case letters, digits and underscores, as Meta names templates.');

const languageCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, 'Use a Meta language code such as en, en_US or ta.');

const bodyTextSchema = z.string().trim().min(1, 'Enter the template body.').max(1024);

export const createTemplateSchema = z.object({
  purpose: z.nativeEnum(MessagePurpose),
  title: z.string().trim().min(1, 'Enter a title.').max(100),
  metaTemplateName: metaTemplateNameSchema,
  languageCode: languageCodeSchema.default('en'),
  bodyText: bodyTextSchema,
  isActive: z.boolean().default(true),
});

export const updateTemplateSchema = z
  .object({
    title: z.string().trim().min(1, 'Enter a title.').max(100).optional(),
    metaTemplateName: metaTemplateNameSchema.optional(),
    languageCode: languageCodeSchema.optional(),
    bodyText: bodyTextSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one field to update.',
  });

export const updateSettingsSchema = z.object({
  phoneNumberId: z
    .string()
    .trim()
    .regex(/^\d{5,30}$/, 'Enter the Phone number ID from Meta — digits only.'),
  // Blank keeps the saved token, so the screen never has to be given it back.
  accessToken: z
    .string()
    .trim()
    .min(20, 'That does not look like a Meta access token.')
    .max(1000)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  apiVersion: z.string().trim().regex(/^v\d{1,2}\.\d{1,2}$/, 'Use a Graph API version such as v21.0.'),
  defaultCountryCode: z.string().trim().regex(/^\d{1,4}$/, 'Enter the country code as digits, e.g. 91.'),
});

export const sendMessagesSchema = z.object({
  purpose: z.nativeEnum(MessagePurpose),
  templateId: idSchema(),
  recipientIds: z
    .array(idSchema())
    .min(1, 'Select at least one recipient.')
    .max(MAX_RECIPIENTS_PER_SEND, `Send to at most ${MAX_RECIPIENTS_PER_SEND} recipients at a time.`),
  allowRepeat: z.boolean().default(false),
});

export const listTemplatesQuerySchema = z.object({
  purpose: z.nativeEnum(MessagePurpose).optional(),
});

export const listMessageLogsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().min(1).optional(),
  purpose: z.nativeEnum(MessagePurpose).optional(),
  status: z.nativeEnum(MessageStatus).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});

export type CreateTemplateSchema = z.infer<typeof createTemplateSchema>;
export type UpdateTemplateSchema = z.infer<typeof updateTemplateSchema>;
export type UpdateSettingsSchema = z.infer<typeof updateSettingsSchema>;
export type SendMessagesSchema = z.infer<typeof sendMessagesSchema>;
export type ListTemplatesQuery = z.infer<typeof listTemplatesQuerySchema>;
export type ListMessageLogsQuery = z.infer<typeof listMessageLogsQuerySchema>;
