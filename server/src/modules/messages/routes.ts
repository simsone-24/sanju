import { Router } from 'express';
import { MessagePurpose } from '@prisma/client';
import { authenticate } from '../../middleware/authenticate';
import { authorize, authorizeAny, authorizeWhen } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { ModuleName } from '../permissions/catalog';
import { getPurposeDefinition } from './types';
import * as messagesController from './controller';
import { createTemplateSchema, sendMessagesSchema, updateSettingsSchema, updateTemplateSchema } from './validation';

const router = Router();

router.use(authenticate);

// Whoever may view the history or send needs the settings and the template list to do it.
const canViewOrSend = authorizeAny(
  { module: ModuleName.MESSAGES, action: 'canView' },
  { module: ModuleName.MESSAGES, action: 'canSend' },
);

// The message carries the invoice or the quotation PDF, so the sender needs the same rights the
// matching download route asks for (invoices: Payments View + Print; quotation PDF: Quotations Print).
// The purpose is read from the already-validated body.
function purposeSource(req: { body: { purpose: MessagePurpose } }) {
  return getPurposeDefinition(req.body.purpose).source;
}
const sendsInvoice = (req: { body: { purpose: MessagePurpose } }) => purposeSource(req) === 'ORDER';
const sendsQuotation = (req: { body: { purpose: MessagePurpose } }) => purposeSource(req) === 'QUOTATION';

router.get('/config', canViewOrSend, messagesController.getConfig);

// The connection holds the WhatsApp credentials, so it follows Company Settings permissions rather
// than Messages: whoever may edit company settings may change it, whoever may view them may see it.
router.get('/settings', authorize(ModuleName.SETTINGS, 'canView'), messagesController.getSettings);
router.put(
  '/settings',
  authorize(ModuleName.SETTINGS, 'canEdit'),
  validate(updateSettingsSchema),
  messagesController.updateSettings,
);
router.get('/templates', canViewOrSend, messagesController.listTemplates);
router.post(
  '/templates',
  authorize(ModuleName.MESSAGES, 'canEdit'),
  validate(createTemplateSchema),
  messagesController.createTemplate,
);
router.put(
  '/templates/:id',
  authorize(ModuleName.MESSAGES, 'canEdit'),
  validate(updateTemplateSchema),
  messagesController.updateTemplate,
);
router.delete('/templates/:id', authorize(ModuleName.MESSAGES, 'canEdit'), messagesController.removeTemplate);

router.get('/logs', authorize(ModuleName.MESSAGES, 'canView'), messagesController.listLogs);

router.post(
  '/send',
  authorize(ModuleName.MESSAGES, 'canSend'),
  validate(sendMessagesSchema),
  authorizeWhen(sendsInvoice, ModuleName.PAYMENTS, 'canView'),
  authorizeWhen(sendsInvoice, ModuleName.PAYMENTS, 'canPrint'),
  authorizeWhen(sendsQuotation, ModuleName.QUOTATIONS, 'canView'),
  authorizeWhen(sendsQuotation, ModuleName.QUOTATIONS, 'canPrint'),
  messagesController.send,
);

export default router;
