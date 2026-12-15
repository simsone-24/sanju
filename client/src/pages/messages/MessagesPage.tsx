import DescriptionIcon from '@mui/icons-material/Description';
import HistoryIcon from '@mui/icons-material/History';
import LinkIcon from '@mui/icons-material/Link';
import SendIcon from '@mui/icons-material/Send';
import { Alert, CircularProgress } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { AppTabs, type AppTabItem } from '../../components/AppTabs';
import { PageHeader } from '../../components/PageHeader';
import { usePermission } from '../../hooks/usePermission';
import * as messageService from '../../services/messageService';
import type { MessagePurpose } from '../../types/message';
import { describeApiError } from '../../utils/apiError';
import { ConnectionPanel } from './ConnectionPanel';
import { MessageHistoryPanel } from './MessageHistoryPanel';
import { SendMessagesPanel } from './SendMessagesPanel';
import { TemplatesPanel } from './TemplatesPanel';

/**
 * Messages — WhatsApp messages to clients. Staff pick a message type, filter the matching payments or
 * quotations, tick the clients and send an approved template with the invoice or quotation PDF.
 * What each tab offers follows the signed-in user's permissions; the server enforces the same.
 */
export default function MessagesPage() {
  const canView = usePermission('MESSAGES', 'canView');
  const canSend = usePermission('MESSAGES', 'canSend');
  const canEdit = usePermission('MESSAGES', 'canEdit');
  const canViewSettings = usePermission('SETTINGS', 'canView');
  const canEditSettings = usePermission('SETTINGS', 'canEdit');
  const canViewPayments = usePermission('PAYMENTS', 'canView');
  const canPrintPayments = usePermission('PAYMENTS', 'canPrint');
  const canViewQuotations = usePermission('QUOTATIONS', 'canView');
  const canPrintQuotations = usePermission('QUOTATIONS', 'canPrint');

  const hasAccess = canView || canSend;

  const { data: config, isLoading, error } = useQuery({
    queryKey: ['messages', 'config'],
    queryFn: messageService.getConfig,
    enabled: hasAccess,
  });

  // The message carries the invoice or quotation PDF, so a type is offered only to someone who may
  // also print that document — the same rule the send endpoint applies.
  const allowedPurposes: MessagePurpose[] = [];
  if (canViewPayments && canPrintPayments) allowedPurposes.push('PAYMENT_PENDING', 'PAYMENT_COMPLETED');
  if (canViewQuotations && canPrintQuotations) allowedPurposes.push('QUOTATION');

  const tabs: AppTabItem[] = [];
  if (config) {
    if (canSend) {
      tabs.push({
        label: 'Send',
        icon: <SendIcon fontSize="small" />,
        content: <SendMessagesPanel config={config} allowedPurposes={allowedPurposes} />,
      });
    }
    if (canView || canEdit) {
      tabs.push({
        label: 'Templates',
        icon: <DescriptionIcon fontSize="small" />,
        content: <TemplatesPanel config={config} canEdit={canEdit} />,
      });
    }
    if (canView) {
      tabs.push({ label: 'History', icon: <HistoryIcon fontSize="small" />, content: <MessageHistoryPanel config={config} /> });
    }
    // The credentials follow Company Settings permissions, as on the server.
    if (canViewSettings) {
      tabs.push({
        label: 'Connection',
        icon: <LinkIcon fontSize="small" />,
        content: <ConnectionPanel canEdit={canEditSettings} />,
      });
    }
  }

  return (
    <div>
      <PageHeader
        title="Messages"
        subtitle="Send payment and quotation updates to clients on WhatsApp."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Messages' }]}
      />

      {!hasAccess ? (
        <p className="tw-text-sm tw-text-ink-muted dark:tw-text-ink-dark-muted">You do not have access to Messages.</p>
      ) : isLoading ? (
        <div className="tw-flex tw-justify-center tw-py-10">
          <CircularProgress size={28} />
        </div>
      ) : error || !config ? (
        <Alert severity="error">{describeApiError(error, 'Unable to load Messages. Please try again.')}</Alert>
      ) : (
        <AppTabs idPrefix="messages" tabs={tabs} />
      )}
    </div>
  );
}
