import { z } from 'zod';
import type { MessagePurposeDefinition } from '../types/message';
import { placeholderProblem } from '../pages/messages/messageVariables';

const PURPOSE_VALUES = ['PAYMENT_PENDING', 'PAYMENT_COMPLETED', 'QUOTATION'] as const;

/**
 * The Add / Edit Template form. The placeholder rule needs to know how many values the chosen
 * purpose can fill, so the schema is built from the server's purpose list.
 */
export function messageTemplateSchema(purposes: readonly MessagePurposeDefinition[]) {
  return z
    .object({
      purpose: z.enum(PURPOSE_VALUES),
      title: z.string().trim().min(1, 'Enter a title.').max(100, 'Title cannot exceed 100 characters.'),
      metaTemplateName: z
        .string()
        .trim()
        .min(1, 'Enter the template name exactly as approved in Meta.')
        .max(512)
        .regex(/^[a-z0-9_]+$/, 'Use only lower-case letters, digits and underscores, as Meta names templates.'),
      languageCode: z
        .string()
        .trim()
        .regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, 'Use a Meta language code such as en, en_US or ta.'),
      bodyText: z.string().trim().min(1, 'Enter the template body.').max(1024, 'Body cannot exceed 1024 characters.'),
      isActive: z.boolean(),
    })
    .superRefine((value, context) => {
      const available = purposes.find((entry) => entry.purpose === value.purpose)?.variables.length ?? 0;
      const problem = placeholderProblem(value.bodyText, available);
      if (problem) context.addIssue({ code: 'custom', path: ['bodyText'], message: problem });
    });
}

export type MessageTemplateFormValues = z.infer<ReturnType<typeof messageTemplateSchema>>;

/** The Connection tab. A blank token keeps the one already saved (the server never returns it). */
export function messageSettingsSchema(tokenRequired: boolean) {
  return z.object({
    phoneNumberId: z.string().trim().regex(/^\d{5,30}$/, 'Enter the Phone number ID from Meta — digits only.'),
    accessToken: z
      .string()
      .trim()
      .refine((value) => (tokenRequired ? value.length > 0 : true), 'Enter the access token from Meta.')
      .refine((value) => value === '' || value.length >= 20, 'That does not look like a Meta access token.'),
    apiVersion: z.string().trim().regex(/^v\d{1,2}\.\d{1,2}$/, 'Use a Graph API version such as v21.0.'),
    defaultCountryCode: z.string().trim().regex(/^\d{1,4}$/, 'Enter the country code as digits, e.g. 91.'),
  });
}

export type MessageSettingsFormValues = z.infer<ReturnType<typeof messageSettingsSchema>>;
