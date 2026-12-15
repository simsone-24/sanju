import HistoryIcon from '@mui/icons-material/History';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { DateRangeFilter, type DateRangeValue, CUSTOM_DATE_RANGE } from '../../components/DateRangeFilter';
import { SearchBar } from '../../components/SearchBar';
import { StatusBadge } from '../../components/StatusBadge';
import { CARD_SURFACE } from '../../components/ui/Card';
import { SelectField } from '../../components/ui/Select';
import * as messageService from '../../services/messageService';
import type { MessageConfig, MessageLogRecord, MessagePurpose, MessageStatus } from '../../types/message';
import { dateRangeBounds, type DateRangePreset } from '../../utils/dateRange';
import { formatDateTime } from '../../utils/format';

const DATE_RANGE_PRESETS: readonly DateRangePreset[] = ['TODAY', 'YESTERDAY', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH'];

const STATUS_OPTIONS: { value: MessageStatus; label: string }[] = [
  { value: 'SENT', label: 'Sent' },
  { value: 'FAILED', label: 'Failed' },
];

interface MessageHistoryPanelProps {
  config: MessageConfig;
}

/** The History tab: every send attempt, newest first, with the reason when one failed. */
export function MessageHistoryPanel({ config }: MessageHistoryPanelProps) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState('');
  const [purpose, setPurpose] = useState<MessagePurpose | ''>('');
  const [status, setStatus] = useState<MessageStatus | ''>('');
  const [dateRange, setDateRange] = useState<DateRangeValue>('');

  const preset = dateRange && dateRange !== CUSTOM_DATE_RANGE ? dateRange : null;
  const range = preset ? dateRangeBounds(preset) : null;
  const dateFrom = range?.from.format('YYYY-MM-DD');
  // The server compares against a timestamp, so the end of the window is the end of its last day.
  const dateTo = range?.to ? `${range.to.format('YYYY-MM-DD')}T23:59:59.999` : undefined;

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['messages', 'logs', { page, limit, search, purpose, status, dateFrom, dateTo }],
    queryFn: () =>
      messageService.listLogs({
        page,
        limit,
        search: search || undefined,
        purpose: purpose || undefined,
        status: status || undefined,
        dateFrom,
        dateTo,
      }),
    placeholderData: keepPreviousData,
  });

  const purposeLabel = (value: MessagePurpose) => config.purposes.find((entry) => entry.purpose === value)?.label ?? value;

  const columns: DataTableColumn<MessageLogRecord>[] = [
    {
      key: 'createdAt',
      header: 'Sent At',
      sortable: true,
      width: 170,
      render: (row) => formatDateTime(row.createdAt),
      exportValue: (row) => row.createdAt,
    },
    {
      key: 'purpose',
      header: 'Message Type',
      render: (row) => purposeLabel(row.purpose),
      exportValue: (row) => purposeLabel(row.purpose),
    },
    {
      key: 'reference',
      header: 'Reference',
      render: (row) => (
        <span className="tw-font-bold tw-tabular-nums">{row.order?.orderNumber ?? row.quotation?.quotationNumber ?? '—'}</span>
      ),
      exportValue: (row) => row.order?.orderNumber ?? row.quotation?.quotationNumber ?? '',
    },
    {
      key: 'recipient',
      header: 'Sent To',
      render: (row) => (
        <div className="tw-min-w-0">
          <div className="tw-truncate tw-font-semibold tw-leading-tight">{row.recipientName ?? '—'}</div>
          <div className="tw-truncate tw-text-xs tw-text-ink-muted dark:tw-text-ink-dark-muted">{row.recipientPhone}</div>
        </div>
      ),
      exportValue: (row) => row.recipientName ?? '',
    },
    { key: 'template', header: 'Template', render: (row) => row.template.title, exportValue: (row) => row.template.title },
    {
      key: 'status',
      header: 'Status',
      width: 110,
      render: (row) => (
        <span title={row.errorMessage ?? undefined}>
          <StatusBadge type="message" status={row.status} size="sm" />
        </span>
      ),
      exportValue: (row) => row.status,
    },
    {
      key: 'error',
      header: 'Reason',
      render: (row) => <span className="tw-text-xs tw-text-danger">{row.errorMessage ?? ''}</span>,
      exportValue: (row) => row.errorMessage ?? '',
    },
    {
      key: 'sentBy',
      header: 'Sent By',
      render: (row) => row.sentBy?.fullName ?? '—',
      exportValue: (row) => row.sentBy?.fullName ?? '',
    },
  ];

  return (
    <div>
      <div className={`${CARD_SURFACE} tw-mb-4 tw-flex tw-flex-col tw-gap-2 tw-px-3 tw-py-2.5 sm:tw-flex-row sm:tw-flex-wrap sm:tw-items-end`}>
        <div className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[200px]">
          <SearchBar
            fullWidth
            value={search}
            placeholder="Search name, number or reference"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
        </div>
        <SelectField
          className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[170px]"
          label="Message Type"
          emptyLabel="All"
          value={purpose}
          onChange={(value) => {
            setPurpose(value as MessagePurpose | '');
            setPage(1);
          }}
          options={config.purposes.map((entry) => ({ value: entry.purpose, label: entry.label }))}
        />
        <SelectField
          className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[140px]"
          label="Status"
          emptyLabel="All"
          value={status}
          onChange={(value) => {
            setStatus(value as MessageStatus | '');
            setPage(1);
          }}
          options={STATUS_OPTIONS}
        />
        <DateRangeFilter
          className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[150px]"
          label="Sent"
          presets={DATE_RANGE_PRESETS}
          value={dateRange}
          onChange={(value) => {
            setDateRange(value);
            setPage(1);
          }}
        />
      </div>

      <DataTable
        columns={columns}
        rows={data?.records ?? []}
        getRowId={(row) => row.id}
        meta={data?.meta}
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
          icon: <HistoryIcon sx={{ fontSize: 36 }} />,
          title: 'No messages sent yet',
          description: 'Messages appear here as soon as they are sent from the Send tab.',
        }}
      />
    </div>
  );
}
