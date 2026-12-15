import { NextFunction, Request, Response } from 'express';
import { AuthenticatedUser } from '../auth/types';
import { AppError } from '../../utils/AppError';
import { normalizeLimit, normalizePage } from '../../utils/pagination';
import { parseId } from '../../utils/parseId';
import { parseQuery } from '../../utils/parseQuery';
import { sendSuccess } from '../../utils/response';
import * as messagesService from './service';
import {
  CreateTemplateSchema,
  SendMessagesSchema,
  UpdateSettingsSchema,
  UpdateTemplateSchema,
  listMessageLogsQuerySchema,
  listTemplatesQuerySchema,
} from './validation';

function requireUser(req: Request): AuthenticatedUser {
  if (!req.user) throw new AppError(401, 'Authentication required.');
  return req.user;
}

export async function getConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = requireUser(req);
    sendSuccess(res, await messagesService.getConfig(actor.companyId), 'Messaging configuration retrieved successfully.');
  } catch (error) {
    next(error);
  }
}

export async function getSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = requireUser(req);
    sendSuccess(res, await messagesService.getSettings(actor.companyId), 'WhatsApp connection retrieved successfully.');
  } catch (error) {
    next(error);
  }
}

export async function updateSettings(
  req: Request<Record<string, never>, unknown, UpdateSettingsSchema>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireUser(req);
    const settings = await messagesService.updateSettings(actor.companyId, actor.id, req.body);
    sendSuccess(res, settings, 'WhatsApp connection saved successfully.');
  } catch (error) {
    next(error);
  }
}

export async function listTemplates(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = requireUser(req);
    const query = parseQuery(listTemplatesQuerySchema, req.query);
    const templates = await messagesService.listTemplates(actor.companyId, query.purpose);
    sendSuccess(res, templates, 'Message templates retrieved successfully.');
  } catch (error) {
    next(error);
  }
}

export async function createTemplate(
  req: Request<Record<string, never>, unknown, CreateTemplateSchema>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireUser(req);
    const template = await messagesService.createTemplate(actor.companyId, actor.id, req.body);
    sendSuccess(res, template, 'Message template created successfully.', 201);
  } catch (error) {
    next(error);
  }
}

export async function updateTemplate(
  req: Request<{ id: string }, unknown, UpdateTemplateSchema>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireUser(req);
    const template = await messagesService.updateTemplate(actor.companyId, actor.id, parseId(req.params.id), req.body);
    sendSuccess(res, template, 'Message template updated successfully.');
  } catch (error) {
    next(error);
  }
}

export async function removeTemplate(req: Request<{ id: string }>, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = requireUser(req);
    await messagesService.removeTemplate(actor.companyId, actor.id, parseId(req.params.id));
    sendSuccess(res, null, 'Message template deleted successfully.');
  } catch (error) {
    next(error);
  }
}

export async function listLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = requireUser(req);
    const query = parseQuery(listMessageLogsQuerySchema, req.query);
    const result = await messagesService.listLogs({
      companyId: actor.companyId,
      page: normalizePage(query.page),
      limit: normalizeLimit(query.limit),
      search: query.search,
      purpose: query.purpose,
      status: query.status,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
    });
    sendSuccess(res, result.records, 'Message history retrieved successfully.', 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function send(
  req: Request<Record<string, never>, unknown, SendMessagesSchema>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = requireUser(req);
    const result = await messagesService.send(actor.companyId, actor.id, req.body);
    sendSuccess(res, result, 'Messages processed.');
  } catch (error) {
    next(error);
  }
}
