import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import DescriptionIcon from '@mui/icons-material/Description';
import EditIcon from '@mui/icons-material/Edit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { useConfirmedAction } from '../../hooks/useConfirmedAction';
import * as messageService from '../../services/messageService';
import type { MessageConfig, MessageTemplate } from '../../types/message';
import { TemplateFormDialog } from './TemplateFormDialog';

interface TemplatesPanelProps {
  config: MessageConfig;
  canEdit: boolean;
}

/** The Templates tab: the Meta-approved templates staff can pick from when sending. */
export function TemplatesPanel({ config, canEdit }: TemplatesPanelProps) {
  const [formTemplate, setFormTemplate] = useState<MessageTemplate | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const { data: templates = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ['messages', 'templates', 'all'],
    queryFn: () => messageService.listTemplates(),
  });

  const templateDelete = useConfirmedAction<MessageTemplate>({
    title: 'Delete template?',
    message: (template) => (
      <>
        Delete the template <strong>{template.title}</strong>? It can no longer be chosen when sending. Messages
        already sent with it stay in the history.
      </>
    ),
    action: (template) => messageService.removeTemplate(template.id),
    invalidate: [['messages', 'templates']],
    fallbackError: 'Unable to delete the template. Please try again.',
  });

  const purposeLabel = (purpose: MessageTemplate['purpose']) =>
    config.purposes.find((entry) => entry.purpose === purpose)?.label ?? purpose;

  function openForm(template: MessageTemplate | null) {
    setFormTemplate(template);
    setFormOpen(true);
  }

  const columns: DataTableColumn<MessageTemplate>[] = [
    {
      key: 'title',
      header: 'Title',
      sortable: true,
      render: (row) => <span className="tw-font-semibold">{row.title}</span>,
      exportValue: (row) => row.title,
    },
    {
      key: 'purpose',
      header: 'Message Type',
      sortable: true,
      render: (row) => purposeLabel(row.purpose),
      exportValue: (row) => purposeLabel(row.purpose),
    },
    {
      key: 'metaTemplateName',
      header: 'Meta Template',
      render: (row) => <span className="tw-font-mono tw-text-xs">{row.metaTemplateName}</span>,
      exportValue: (row) => row.metaTemplateName,
    },
    { key: 'languageCode', header: 'Language', width: 100, render: (row) => row.languageCode },
    {
      key: 'body',
      header: 'Body',
      render: (row) => <span className="tw-line-clamp-2 tw-text-xs">{row.bodyText}</span>,
      exportValue: (row) => row.bodyText,
    },
    {
      key: 'isActive',
      header: 'Status',
      width: 110,
      render: (row) => <StatusBadge type="active" status={row.isActive ? 'ACTIVE' : 'INACTIVE'} size="sm" />,
      exportValue: (row) => (row.isActive ? 'Active' : 'Inactive'),
    },
    ...(canEdit
      ? [
          {
            key: 'actions',
            header: 'Actions',
            width: 100,
            align: 'center' as const,
            render: (row: MessageTemplate) => (
              <div className="tw-flex tw-items-center tw-justify-center tw-gap-1">
                <IconButton title="Edit template" size="sm" onClick={() => openForm(row)}>
                  <EditIcon fontSize="small" />
                </IconButton>
                <IconButton title="Delete template" size="sm" onClick={() => templateDelete.request(row)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </div>
            ),
          } satisfies DataTableColumn<MessageTemplate>,
        ]
      : []),
  ];

  // The list is small and arrives whole, so it is paged here rather than on the server.
  const pageRows = templates.slice((page - 1) * limit, page * limit);

  return (
    <div>
      <div className="tw-mb-4 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <p className="tw-m-0 tw-max-w-2xl tw-text-[0.8125rem] tw-text-ink-muted dark:tw-text-ink-dark-muted">
          WhatsApp only lets a business start a conversation with a template approved by Meta. Register each
          approved template here, then choose it when sending.
        </p>
        {canEdit && (
          <Button variant="primary" startIcon={<AddIcon fontSize="small" />} onClick={() => openForm(null)}>
            Add Template
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowId={(row) => row.id}
        meta={{
          page,
          limit,
          totalRecords: templates.length,
          totalPages: Math.ceil(templates.length / limit),
        }}
        loading={isLoading}
        canExport={false}
        page={page}
        limit={limit}
        dense
        onPageChange={setPage}
        onLimitChange={(newLimit) => {
          setLimit(newLimit);
          setPage(1);
        }}
        onRefresh={() => void refetch()}
        refreshing={isFetching}
        emptyState={{
          icon: <DescriptionIcon sx={{ fontSize: 36 }} />,
          title: 'No templates yet',
          description: canEdit
            ? 'Add a template approved in Meta Business Manager to start sending.'
            : 'Ask an administrator to add the approved templates.',
        }}
      />

      <TemplateFormDialog open={formOpen} template={formTemplate} config={config} onClose={() => setFormOpen(false)} />
      {templateDelete.dialog}
    </div>
  );
}
