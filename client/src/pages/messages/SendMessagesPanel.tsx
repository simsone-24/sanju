import SendIcon from '@mui/icons-material/Send';
import { Alert } from '@mui/material';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { CARD_SURFACE } from '../../components/ui/Card';
import type { PaymentTrackerRecord } from '../../types/paymentTracker';
import type { MessageConfig, MessagePurpose } from '../../types/message';
import type { QuotationListItem } from '../../types/quotation';
import { PaymentRecipientsTable } from './PaymentRecipientsTable';
import { QuotationRecipientsTable } from './QuotationRecipientsTable';
import { SendMessagesDialog, type SendRecipient } from './SendMessagesDialog';
import { paymentVariables, quotationVariables } from './messageVariables';
import { useRecipientSelection } from './useRecipientSelection';

/** Server cap per send request (server: MAX_RECIPIENTS_PER_SEND). */
const MAX_RECIPIENTS_PER_SEND = 50;

interface SendMessagesPanelProps {
  config: MessageConfig;
  /** Message types the signed-in user may actually send — Payments / Quotations access narrows these. */
  allowedPurposes: MessagePurpose[];
}

function paymentRecipient(row: PaymentTrackerRecord): SendRecipient {
  return {
    id: row.id,
    reference: row.orderNumber,
    name: row.customer.customerName,
    phone: row.customer.whatsapp || row.customer.mobile || null,
    variables: paymentVariables(row),
  };
}

function quotationRecipient(row: QuotationListItem): SendRecipient {
  return {
    id: row.id,
    reference: row.quotationNumber,
    name: row.recipient.name ?? 'Customer',
    phone: row.recipient.whatsapp || row.recipient.phone || null,
    variables: quotationVariables(row),
  };
}

/**
 * The Send tab: choose what to tell the client (payment pending, payment completed, quotation),
 * filter the matching records, tick the clients and send the approved template with its PDF.
 */
export function SendMessagesPanel({ config, allowedPurposes }: SendMessagesPanelProps) {
  const definitions = config.purposes.filter((definition) => allowedPurposes.includes(definition.purpose));
  const [purpose, setPurpose] = useState<MessagePurpose | null>(definitions[0]?.purpose ?? null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const paymentSelection = useRecipientSelection<PaymentTrackerRecord>((row) => row.id);
  const quotationSelection = useRecipientSelection<QuotationListItem>((row) => row.id);

  const definition = definitions.find((entry) => entry.purpose === purpose);
  if (!definition) {
    return <Alert severity="info">You do not have access to send any message type.</Alert>;
  }

  const isQuotation = definition.source === 'QUOTATION';
  const selectedCount = isQuotation ? quotationSelection.selectedIds.length : paymentSelection.selectedIds.length;
  const recipients: SendRecipient[] = isQuotation
    ? quotationSelection.selectedRows.map(quotationRecipient)
    : paymentSelection.selectedRows.map(paymentRecipient);

  const overLimit = selectedCount > MAX_RECIPIENTS_PER_SEND;
  const canSendNow = config.configured && selectedCount > 0 && !overLimit;

  function choosePurpose(next: MessagePurpose) {
    if (next === purpose) return;
    // Orders and quotations are different records, and the two payment purposes want different
    // orders — a selection made for one is never carried into another.
    paymentSelection.clear();
    quotationSelection.clear();
    setPurpose(next);
  }

  function clearSelection() {
    paymentSelection.clear();
    quotationSelection.clear();
  }

  return (
    <div>
      {!config.configured && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          WhatsApp is not connected yet. Add the Meta access token and phone number id under the Connection tab,
          then sending will be enabled.
        </Alert>
      )}

      <div className={`${CARD_SURFACE} tw-mb-4 tw-flex tw-flex-col tw-gap-3 tw-px-3 tw-py-3 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between`}>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {definitions.map((entry) => (
            <Button
              key={entry.purpose}
              size="sm"
              variant={entry.purpose === purpose ? 'primary' : 'outlined'}
              onClick={() => choosePurpose(entry.purpose)}
            >
              {entry.label}
            </Button>
          ))}
        </div>

        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span className="tw-text-[0.8125rem] tw-text-ink-muted dark:tw-text-ink-dark-muted">
            {selectedCount === 0
              ? 'Tick the clients to message'
              : overLimit
                ? `${selectedCount} selected — send at most ${MAX_RECIPIENTS_PER_SEND} at a time`
                : `${selectedCount} selected`}
          </span>
          {selectedCount > 0 && (
            <Button variant="ghost" size="sm" onClick={clearSelection}>
              Clear
            </Button>
          )}
          <Button
            variant="primary"
            startIcon={<SendIcon fontSize="small" />}
            disabled={!canSendNow}
            title={config.configured ? undefined : 'WhatsApp is not connected yet.'}
            onClick={() => setDialogOpen(true)}
          >
            Send message
          </Button>
        </div>
      </div>

      {isQuotation ? (
        <QuotationRecipientsTable key={definition.purpose} selection={quotationSelection} />
      ) : (
        <PaymentRecipientsTable
          key={definition.purpose}
          purpose={definition.purpose as 'PAYMENT_PENDING' | 'PAYMENT_COMPLETED'}
          selection={paymentSelection}
        />
      )}

      <SendMessagesDialog
        open={dialogOpen}
        definition={definition}
        recipients={recipients}
        onClose={() => setDialogOpen(false)}
        onSent={clearSelection}
      />
    </div>
  );
}
