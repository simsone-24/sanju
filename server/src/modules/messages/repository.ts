import { MessagePurpose, OrderStatus, Prisma } from '@prisma/client';
import { PrismaClientOrTx, prisma } from '../../config/prisma';
import {
  CreateTemplateInput,
  ListMessageLogsParams,
  MessageSource,
  SaveSettingsData,
  UpdateTemplateInput,
} from './types';

const templateSelect = {
  id: true,
  purpose: true,
  title: true,
  metaTemplateName: true,
  languageCode: true,
  bodyText: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MessageTemplateSelect;

export function listTemplates(companyId: number, purpose?: MessagePurpose) {
  return prisma.messageTemplate.findMany({
    where: { companyId, deletedAt: null, ...(purpose ? { purpose } : {}) },
    select: templateSelect,
    orderBy: [{ purpose: 'asc' }, { createdAt: 'desc' }],
  });
}

export function findTemplateById(companyId: number, id: number, client: PrismaClientOrTx = prisma) {
  return client.messageTemplate.findFirst({ where: { id, companyId, deletedAt: null }, select: templateSelect });
}

export function createTemplate(companyId: number, data: CreateTemplateInput) {
  return prisma.messageTemplate.create({ data: { companyId, ...data }, select: templateSelect });
}

export function updateTemplate(id: number, data: UpdateTemplateInput) {
  return prisma.messageTemplate.update({ where: { id }, data, select: templateSelect });
}

export function softDeleteTemplate(id: number) {
  return prisma.messageTemplate.update({ where: { id }, data: { deletedAt: new Date() }, select: { id: true } });
}

// What a payment message needs about an order: its money, and the customer's two numbers. Rejected
// orders carry no payment obligation (and have no invoice), so they are never messageable.
export function findOrdersForMessage(companyId: number, ids: number[]) {
  return prisma.order.findMany({
    where: { companyId, id: { in: ids }, deletedAt: null, status: { not: OrderStatus.REJECTED } },
    select: {
      id: true,
      orderNumber: true,
      totalAmount: true,
      paidAmount: true,
      pendingAmount: true,
      customer: { select: { id: true, customerName: true, mobile: true, whatsapp: true } },
    },
  });
}

/** Ids of the records this purpose was already sent to successfully since `since`. */
export async function findRecentlySentIds(
  companyId: number,
  purpose: MessagePurpose,
  source: MessageSource,
  ids: number[],
  since: Date,
): Promise<Set<number>> {
  const idField = source === 'ORDER' ? 'orderId' : 'quotationId';
  const rows = await prisma.messageLog.findMany({
    where: { companyId, purpose, status: 'SENT', deletedAt: null, createdAt: { gte: since }, [idField]: { in: ids } },
    select: { orderId: true, quotationId: true },
  });
  const sent = new Set<number>();
  for (const row of rows) {
    const id = source === 'ORDER' ? row.orderId : row.quotationId;
    if (id !== null) sent.add(id);
  }
  return sent;
}

export function createLog(data: Prisma.MessageLogUncheckedCreateInput) {
  return prisma.messageLog.create({ data, select: { id: true } });
}

const logListSelect = {
  id: true,
  purpose: true,
  recipientName: true,
  recipientPhone: true,
  status: true,
  errorMessage: true,
  createdAt: true,
  template: { select: { id: true, title: true } },
  order: { select: { id: true, orderNumber: true } },
  quotation: { select: { id: true, quotationNumber: true } },
  sentBy: { select: { id: true, fullName: true } },
} satisfies Prisma.MessageLogSelect;

export async function listLogs(params: ListMessageLogsParams) {
  const where: Prisma.MessageLogWhereInput = {
    companyId: params.companyId,
    deletedAt: null,
    ...(params.purpose ? { purpose: params.purpose } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.dateFrom || params.dateTo
      ? {
          createdAt: {
            ...(params.dateFrom ? { gte: params.dateFrom } : {}),
            ...(params.dateTo ? { lte: params.dateTo } : {}),
          },
        }
      : {}),
    ...(params.search
      ? {
          OR: [
            { recipientName: { contains: params.search } },
            { recipientPhone: { contains: params.search } },
            { order: { orderNumber: { contains: params.search } } },
            { quotation: { quotationNumber: { contains: params.search } } },
          ],
        }
      : {}),
  };

  const [records, totalRecords] = await Promise.all([
    prisma.messageLog.findMany({
      where,
      select: logListSelect,
      orderBy: { createdAt: 'desc' },
      skip: (params.page - 1) * params.limit,
      take: params.limit,
    }),
    prisma.messageLog.count({ where }),
  ]);

  return { records, totalRecords };
}

const settingSelect = {
  phoneNumberId: true,
  accessTokenEncrypted: true,
  apiVersion: true,
  defaultCountryCode: true,
  updatedAt: true,
} satisfies Prisma.WhatsappSettingSelect;

export function findSettings(companyId: number) {
  return prisma.whatsappSetting.findFirst({ where: { companyId, deletedAt: null }, select: settingSelect });
}

export function createSettings(companyId: number, data: SaveSettingsData) {
  return prisma.whatsappSetting.create({ data: { companyId, ...data }, select: settingSelect });
}

export function updateSettings(companyId: number, data: Partial<SaveSettingsData>) {
  return prisma.whatsappSetting.update({ where: { companyId }, data, select: settingSelect });
}
