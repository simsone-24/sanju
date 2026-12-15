import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import DoNotDisturbAltIcon from '@mui/icons-material/DoNotDisturbAlt';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  TextField,
  MenuItem,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactElement } from 'react';
import * as messageService from '../../services/messageService';
import { useToast } from '../../store/ToastContext';
import type { MessagePurposeDefinition, SendMessagesResult, SendOutcome } from '../../types/message';
import { describeApiError } from '../../utils/apiError';
import { renderTemplateBody } from './messageVariables';

/** One selected record, reduced to what the dialog shows and previews. */
export interface SendRecipient {
  id: number;
  reference: string;
  name: string;
  /** The number the message will go to, as stored — null when the customer has none. */
  phone: string | null;
  /** Placeholder values in template order. */
  variables: string[];
}

interface SendMessagesDialogProps {
  open: boolean;
  definition: MessagePurposeDefinition;
  recipients: SendRecipient[];
  onClose: () => void;
  /** Called once a send has gone through, so the panel can clear its selection. */
  onSent: () => void;
}

const OUTCOME_ICON: Record<SendOutcome, ReactElement> = {
  SENT: <CheckCircleIcon fontSize="small" color="success" />,
  FAILED: <ErrorIcon fontSize="small" color="error" />,
  SKIPPED: <DoNotDisturbAltIcon fontSize="small" color="disabled" />,
};

const PREVIEW_RECIPIENT_LIMIT = 5;

/**
 * Pick the approved template, check the preview and send. After sending, the same dialog turns into
 * the per-recipient result so a failed or skipped customer is named, with the reason.
 */
export function SendMessagesDialog({ open, definition, recipients, onClose, onSent }: SendMessagesDialogProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [templateId, setTemplateId] = useState('');
  const [allowRepeat, setAllowRepeat] = useState(false);
  const [result, setResult] = useState<SendMessagesResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['messages', 'templates', definition.purpose],
    queryFn: () => messageService.listTemplates(definition.purpose),
    enabled: open,
  });
  const activeTemplates = templates.filter((template) => template.isActive);

  // A fresh dialog each time it opens: no leftover result, and the only template preselected.
  useEffect(() => {
    if (!open) return;
    setResult(null);
    setError(null);
    setAllowRepeat(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const active = templates.filter((template) => template.isActive);
    setTemplateId((current) =>
      active.some((template) => String(template.id) === current)
        ? current
        : active.length === 1
          ? String(active[0].id)
          : '',
    );
  }, [open, templates]);

  const sendMutation = useMutation({
    mutationFn: () =>
      messageService.send({
        purpose: definition.purpose,
        templateId: Number(templateId),
        recipientIds: recipients.map((recipient) => recipient.id),
        allowRepeat,
      }),
    onSuccess: (outcome) => {
      setResult(outcome);
      void queryClient.invalidateQueries({ queryKey: ['messages', 'logs'] });
      if (outcome.sent > 0) showToast(`${outcome.sent} message${outcome.sent === 1 ? '' : 's'} sent.`, 'success');
      onSent();
    },
    onError: (caught) => setError(describeApiError(caught, 'Unable to send the messages. Please try again.')),
  });

  const selectedTemplate = activeTemplates.find((template) => String(template.id) === templateId);
  const previewRecipient = recipients.find((recipient) => recipient.phone) ?? recipients[0];
  const withoutNumber = recipients.filter((recipient) => !recipient.phone).length;

  function handleSend() {
    setError(null);
    sendMutation.mutate();
  }

  return (
    <Dialog open={open} onClose={sendMutation.isPending ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <WhatsAppIcon color="success" />
        {result ? 'Send result' : `Send ${definition.label.toLowerCase()} message`}
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {result ? (
          <Stack spacing={2}>
            <Alert severity={result.failed > 0 ? 'warning' : 'success'}>
              {result.sent} sent, {result.failed} failed, {result.skipped} skipped.
            </Alert>
            <Stack spacing={1} component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
              {result.results.map((item) => (
                <Stack key={item.recipientId} component="li" direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
                  {OUTCOME_ICON[item.outcome]}
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {item.reference}
                      {item.recipientName ? ` · ${item.recipientName}` : ''}
                    </Typography>
                    {item.reason && (
                      <Typography variant="caption" color="text.secondary">
                        {item.reason}
                      </Typography>
                    )}
                  </Box>
                </Stack>
              ))}
            </Stack>
          </Stack>
        ) : (
          <Stack spacing={2.5}>
            <Typography variant="body2" color="text.secondary">
              {recipients.length} {recipients.length === 1 ? 'client' : 'clients'} selected. Each gets this message
              with their {definition.attachment.toLowerCase()} attached.
            </Typography>

            {withoutNumber > 0 && (
              <Alert severity="warning">
                {withoutNumber} selected {withoutNumber === 1 ? 'client has' : 'clients have'} no WhatsApp number and
                will be skipped.
              </Alert>
            )}

            <TextField
              select
              size="small"
              label="Message template"
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value)}
              disabled={isLoading}
              error={!isLoading && activeTemplates.length === 0}
              helperText={
                !isLoading && activeTemplates.length === 0
                  ? 'No active template for this message type. Add one in the Templates tab.'
                  : undefined
              }
            >
              {activeTemplates.map((template) => (
                <MenuItem key={template.id} value={String(template.id)}>
                  {template.title}
                </MenuItem>
              ))}
            </TextField>

            {selectedTemplate && previewRecipient && (
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Preview for {previewRecipient.name}
                </Typography>
                <Box
                  sx={{
                    mt: 0.5,
                    p: 1.5,
                    borderRadius: '12px',
                    bgcolor: 'action.hover',
                    whiteSpace: 'pre-wrap',
                    fontSize: '0.875rem',
                  }}
                >
                  {renderTemplateBody(selectedTemplate.bodyText, previewRecipient.variables)}
                </Box>
              </Box>
            )}

            <Box>
              <Typography variant="caption" color="text.secondary">
                Sending to
              </Typography>
              <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, fontSize: '0.8125rem' }}>
                {recipients.slice(0, PREVIEW_RECIPIENT_LIMIT).map((recipient) => (
                  <li key={recipient.id}>
                    {recipient.reference} · {recipient.name} · {recipient.phone ?? 'no number'}
                  </li>
                ))}
                {recipients.length > PREVIEW_RECIPIENT_LIMIT && (
                  <li>and {recipients.length - PREVIEW_RECIPIENT_LIMIT} more</li>
                )}
              </Box>
            </Box>

            <FormControlLabel
              control={<Checkbox checked={allowRepeat} onChange={(event) => setAllowRepeat(event.target.checked)} />}
              label="Send again even if this message went out in the last 24 hours"
            />
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        {result ? (
          <Button variant="contained" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button onClick={onClose} disabled={sendMutation.isPending}>
              Cancel
            </Button>
            <Button
              variant="contained"
              color="success"
              startIcon={<WhatsAppIcon />}
              onClick={handleSend}
              disabled={!selectedTemplate || recipients.length === 0 || sendMutation.isPending}
            >
              {sendMutation.isPending ? 'Sending…' : `Send to ${recipients.length}`}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
