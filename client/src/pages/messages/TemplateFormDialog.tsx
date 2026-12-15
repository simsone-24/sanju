import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { FormDialog } from '../../components/FormDialog';
import * as messageService from '../../services/messageService';
import { useToast } from '../../store/ToastContext';
import type { MessageConfig, MessageTemplate } from '../../types/message';
import { describeApiError } from '../../utils/apiError';
import { messageTemplateSchema, type MessageTemplateFormValues } from '../../validation/messageSchemas';

interface TemplateFormDialogProps {
  open: boolean;
  /** The template being edited; null opens an empty form for a new one. */
  template: MessageTemplate | null;
  config: MessageConfig;
  onClose: () => void;
}

const EMPTY_VALUES: MessageTemplateFormValues = {
  purpose: 'PAYMENT_PENDING',
  title: '',
  metaTemplateName: '',
  languageCode: 'en',
  bodyText: '',
  isActive: true,
};

/**
 * Registers a template that was approved in Meta Business Manager. The ERP cannot send free text to
 * a client who has not messaged first, so each template here is a pointer to an approved one plus a
 * copy of its body for the send preview.
 */
export function TemplateFormDialog({ open, template, config, onClose }: TemplateFormDialogProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const isEdit = template !== null;

  const schema = useMemo(() => messageTemplateSchema(config.purposes), [config.purposes]);

  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<MessageTemplateFormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    reset(
      template
        ? {
            purpose: template.purpose,
            title: template.title,
            metaTemplateName: template.metaTemplateName,
            languageCode: template.languageCode,
            bodyText: template.bodyText,
            isActive: template.isActive,
          }
        : EMPTY_VALUES,
    );
  }, [open, template, reset]);

  const purpose = watch('purpose');
  const definition = config.purposes.find((entry) => entry.purpose === purpose);

  const saveMutation = useMutation({
    mutationFn: (values: MessageTemplateFormValues) => {
      if (!template) return messageService.createTemplate(values);
      const { purpose: _purpose, ...changes } = values;
      return messageService.updateTemplate(template.id, changes);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['messages', 'templates'] });
      showToast(isEdit ? 'Template updated.' : 'Template added.', 'success');
      onClose();
    },
    onError: (caught) => setServerError(describeApiError(caught, 'Unable to save the template. Please try again.')),
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    saveMutation.mutate(values);
  });

  return (
    <FormDialog
      open={open}
      title={isEdit ? 'Edit Template' : 'Add Template'}
      subtitle="Use a template already approved in Meta Business Manager."
      onClose={onClose}
      onSave={onSubmit}
      saving={saveMutation.isPending}
      maxWidth={560}
    >
      {serverError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {serverError}
        </Alert>
      )}

      <Stack spacing={2.5}>
        <Controller
          name="purpose"
          control={control}
          render={({ field }) => (
            <TextField
              select
              size="small"
              label="Message type"
              value={field.value}
              onChange={field.onChange}
              disabled={isEdit}
              helperText={definition ? `Attaches the ${definition.attachment}.` : undefined}
            >
              {config.purposes.map((entry) => (
                <MenuItem key={entry.purpose} value={entry.purpose}>
                  {entry.label}
                </MenuItem>
              ))}
            </TextField>
          )}
        />

        <TextField
          size="small"
          label="Title"
          {...register('title')}
          error={Boolean(errors.title)}
          helperText={errors.title?.message ?? 'Shown to staff when choosing a template.'}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            size="small"
            fullWidth
            label="Meta template name"
            {...register('metaTemplateName')}
            error={Boolean(errors.metaTemplateName)}
            helperText={errors.metaTemplateName?.message ?? 'e.g. payment_pending_reminder'}
          />
          <TextField
            size="small"
            label="Language"
            sx={{ minWidth: 120 }}
            {...register('languageCode')}
            error={Boolean(errors.languageCode)}
            helperText={errors.languageCode?.message}
          />
        </Stack>

        <TextField
          size="small"
          multiline
          minRows={4}
          label="Template body"
          {...register('bodyText')}
          error={Boolean(errors.bodyText)}
          helperText={errors.bodyText?.message ?? 'Paste the approved body, with its {{1}}, {{2}} placeholders.'}
        />

        {definition && (
          <Alert severity="info" icon={false}>
            <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, mb: 0.5 }}>
              Placeholders for {definition.label.toLowerCase()}
            </Typography>
            {definition.variables.map((variable) => (
              <Typography key={variable.position} variant="caption" sx={{ display: 'block' }}>
                {`{{${variable.position}}}`} — {variable.label}
              </Typography>
            ))}
            <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
              The Meta template must have a document header and use these in order, with none skipped.
            </Typography>
          </Alert>
        )}

        <Controller
          name="isActive"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={<Switch checked={field.value} onChange={(event) => field.onChange(event.target.checked)} />}
              label="Active"
            />
          )}
        />
      </Stack>
    </FormDialog>
  );
}
