import { apiClient } from '../api/client';
import type { ApiSuccessResponse, PaginationMeta } from '../types/api';
import type {
  CreateMessageTemplateInput,
  ListMessageLogsParams,
  MessageConfig,
  MessageLogRecord,
  MessagePurpose,
  MessageSettings,
  MessageTemplate,
  SendMessagesInput,
  SendMessagesResult,
  UpdateMessageSettingsInput,
  UpdateMessageTemplateInput,
} from '../types/message';

export interface ListMessageLogsResult {
  records: MessageLogRecord[];
  meta: PaginationMeta;
}

export async function getConfig(): Promise<MessageConfig> {
  const response = await apiClient.get<ApiSuccessResponse<MessageConfig>>('/messages/config');
  return response.data.data;
}

export async function getSettings(): Promise<MessageSettings> {
  const response = await apiClient.get<ApiSuccessResponse<MessageSettings>>('/messages/settings');
  return response.data.data;
}

export async function updateSettings(input: UpdateMessageSettingsInput): Promise<MessageSettings> {
  const response = await apiClient.put<ApiSuccessResponse<MessageSettings>>('/messages/settings', input);
  return response.data.data;
}

export async function listTemplates(purpose?: MessagePurpose): Promise<MessageTemplate[]> {
  const response = await apiClient.get<ApiSuccessResponse<MessageTemplate[]>>('/messages/templates', {
    params: { purpose },
  });
  return response.data.data;
}

export async function createTemplate(input: CreateMessageTemplateInput): Promise<MessageTemplate> {
  const response = await apiClient.post<ApiSuccessResponse<MessageTemplate>>('/messages/templates', input);
  return response.data.data;
}

export async function updateTemplate(id: number, input: UpdateMessageTemplateInput): Promise<MessageTemplate> {
  const response = await apiClient.put<ApiSuccessResponse<MessageTemplate>>(`/messages/templates/${id}`, input);
  return response.data.data;
}

export async function removeTemplate(id: number): Promise<void> {
  await apiClient.delete(`/messages/templates/${id}`);
}

export async function listLogs(params: ListMessageLogsParams): Promise<ListMessageLogsResult> {
  const response = await apiClient.get<ApiSuccessResponse<MessageLogRecord[]>>('/messages/logs', { params });
  return { records: response.data.data, meta: response.data.meta! };
}

export async function send(input: SendMessagesInput): Promise<SendMessagesResult> {
  const response = await apiClient.post<ApiSuccessResponse<SendMessagesResult>>('/messages/send', input);
  return response.data.data;
}
