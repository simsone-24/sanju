import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack, TextField, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../../components/ui/Button';
import { CARD_SURFACE } from '../../components/ui/Card';
import * as messageService from '../../services/messageService';
import { useToast } from '../../store/ToastContext';
import { describeApiError } from '../../utils/apiError';
import { messageSettingsSchema, type MessageSettingsFormValues } from '../../validation/messageSchemas';

interface ConnectionPanelProps {
  canEdit: boolean;
}

/**
 * The Connection tab: the Meta WhatsApp Cloud API details the server sends with. The access token is
 * a credential — it is stored encrypted and never shown again, so the field stays blank and an empty
 * value means "keep the saved token".
 */
export function ConnectionPanel({ canEdit }: ConnectionPanelProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const { data: settings, isLoading, error } = useQuery({
    queryKey: ['messages', 'settings'],
    queryFn: messageService.getSettings,
  });

  const schema = useMemo(() => messageSettingsSchema(!settings?.hasAccessToken), [settings?.hasAccessToken]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<MessageSettingsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { phoneNumberId: '', accessToken: '', apiVersion: 'v21.0', defaultCountryCode: '91' },
  });

  useEffect(() => {
    if (!settings) return;
    reset({
      phoneNumberId: settings.phoneNumberId,
      accessToken: '',
      apiVersion: settings.apiVersion,
      defaultCountryCode: settings.defaultCountryCode,
    });
  }, [settings, reset]);

  const saveMutation = useMutation({
    mutationFn: (values: MessageSettingsFormValues) =>
      messageService.updateSettings({ ...values, accessToken: values.accessToken || undefined }),
    onSuccess: () => {
      // Whether sending is enabled is read from the config, so both views are refreshed.
      void queryClient.invalidateQueries({ queryKey: ['messages', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['messages', 'config'] });
      showToast('WhatsApp connection saved.', 'success');
    },
    onError: (caught) => setServerError(describeApiError(caught, 'Unable to save the connection. Please try again.')),
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    saveMutation.mutate(values);
  });

  if (isLoading) return null;
  if (error || !settings) {
    return <Alert severity="error">{describeApiError(error, 'Unable to load the WhatsApp connection.')}</Alert>;
  }

  return (
    <Box component="form" onSubmit={onSubmit} noValidate sx={{ maxWidth: 640 }}>
      <Alert severity={settings.configured ? 'success' : 'warning'} sx={{ mb: 2 }}>
        {settings.configured
          ? 'WhatsApp is connected. Messages are sent from this number.'
          : settings.phoneNumberId
            ? 'The saved access token can no longer be read. Enter it again to reconnect.'
            : 'WhatsApp is not connected yet. Enter the details from Meta below.'}
      </Alert>

      {serverError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {serverError}
        </Alert>
      )}

      <div className={`${CARD_SURFACE} tw-p-4`}>
        <Stack spacing={2.5}>
          <TextField
            size="small"
            label="Phone number ID"
            disabled={!canEdit}
            {...register('phoneNumberId')}
            error={Boolean(errors.phoneNumberId)}
            helperText={errors.phoneNumberId?.message ?? 'Meta for Developers → WhatsApp → API Setup. Not the phone number itself.'}
          />

          <TextField
            size="small"
            type="password"
            autoComplete="new-password"
            label="Access token"
            disabled={!canEdit}
            placeholder={settings.hasAccessToken ? `Saved (ends in ${settings.accessTokenHint ?? '••••'}) — leave blank to keep` : ''}
            {...register('accessToken')}
            error={Boolean(errors.accessToken)}
            helperText={
              errors.accessToken?.message ??
              'Use a permanent System User token. It is stored encrypted and is never shown again.'
            }
          />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              size="small"
              fullWidth
              label="API version"
              disabled={!canEdit}
              {...register('apiVersion')}
              error={Boolean(errors.apiVersion)}
              helperText={errors.apiVersion?.message ?? 'e.g. v21.0'}
            />
            <TextField
              size="small"
              fullWidth
              label="Default country code"
              disabled={!canEdit}
              {...register('defaultCountryCode')}
              error={Boolean(errors.defaultCountryCode)}
              helperText={errors.defaultCountryCode?.message ?? 'Added to 10-digit numbers, e.g. 91'}
            />
          </Stack>

          {canEdit ? (
            <Box>
              <Button type="submit" variant="primary" disabled={saveMutation.isPending || (!isDirty && settings.configured)}>
                {saveMutation.isPending ? 'Saving…' : 'Save connection'}
              </Button>
            </Box>
          ) : (
            <Typography variant="caption" color="text.secondary">
              You can view the connection but not change it.
            </Typography>
          )}
        </Stack>
      </div>
    </Box>
  );
}
