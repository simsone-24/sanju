import RequestQuoteIcon from '@mui/icons-material/RequestQuote';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CustomerFilter } from '../../components/CustomerFilter';
import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { CUSTOM_DATE_RANGE, DateRangeFilter, type DateRangeValue } from '../../components/DateRangeFilter';
import { SearchBar } from '../../components/SearchBar';
import { resolveStatusConfig } from '../../components/statusConfig';
import { StatusBadge } from '../../components/StatusBadge';
import { CARD_SURFACE } from '../../components/ui/Card';
import { SelectField } from '../../components/ui/Select';
import * as quotationService from '../../services/quotationService';
import type { CustomerOption } from '../../types/masters';
import type { QuotationListItem, QuotationStatus } from '../../types/quotation';
import { dateRangeBounds, type DateRangePreset } from '../../utils/dateRange';
import { formatCurrency, formatDate } from '../../utils/format';
import type { RecipientSelection } from './useRecipientSelection';

const STATUS_OPTIONS: QuotationStatus[] = ['DRAFT', 'SENT', 'APPROVED', 'REJECTED', 'REVISED'];

// Windows over the quotation date.
const DATE_RANGE_PRESETS: readonly DateRangePreset[] = [
  'TODAY',
  'THIS_WEEK',
  'LAST_WEEK',
  'THIS_MONTH',
  'LAST_MONTH',
];

interface QuotationRecipientsTableProps {
  selection: RecipientSelection<QuotationListItem>;
}

function whatsappNumber(row: QuotationListItem): string | null {
  return row.recipient.whatsapp || row.recipient.phone || null;
}

/**
 * The quotations a quotation message can go to, filtered server-side through the Quotations list.
 * Remounted by the panel when the purpose changes, so filters and paging start fresh.
 */
export function QuotationRecipientsTable({ selection }: QuotationRecipientsTableProps) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [status, setStatus] = useState<QuotationStatus | ''>('');
  const [dateRange, setDateRange] = useState<DateRangeValue>('');

  const preset = dateRange && dateRange !== CUSTOM_DATE_RANGE ? dateRange : null;
  const range = preset ? dateRangeBounds(preset) : null;
  const dateFrom = range?.from.format('YYYY-MM-DD');
  const dateTo = range?.to ? range.to.format('YYYY-MM-DD') : undefined;

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      'quotations',
      'message-recipients',
      { page, limit, search, status, customerId: customer?.id, dateFrom, dateTo },
    ],
    queryFn: () =>
      quotationService.list({
        page,
        limit,
        search: search || undefined,
        status: status || undefined,
        customerId: customer?.id,
        dateFrom,
        dateTo,
      }),
    placeholderData: keepPreviousData,
  });

  const rows = data?.records ?? [];

  const columns: DataTableColumn<QuotationListItem>[] = [
    {
      key: 'quotationNumber',
      header: 'Quotation No',
      sortable: true,
      width: 170,
      render: (row) => (
        <span className="tw-font-bold tw-tabular-nums">
          {row.quotationNumber}
          {row.version > 1 ? ` · v${row.version}` : ''}
        </span>
      ),
      exportValue: (row) => row.quotationNumber,
    },
    {
      key: 'customer',
      header: 'Customer',
      sortable: true,
      render: (row) => {
        const number = whatsappNumber(row);
        return (
          <div className="tw-min-w-0">
            <div className="tw-truncate tw-font-semibold tw-leading-tight">{row.recipient.name ?? '—'}</div>
            <div
              className={`tw-truncate tw-text-xs ${
                number ? 'tw-text-ink-muted dark:tw-text-ink-dark-muted' : 'tw-font-semibold tw-text-danger'
              }`}
            >
              {number ?? 'No WhatsApp number'}
            </div>
          </div>
        );
      },
      exportValue: (row) => row.recipient.name ?? '',
    },
    {
      key: 'event',
      header: 'Event',
      render: (row) => row.event?.eventName || row.event?.eventType || '—',
      exportValue: (row) => row.event?.eventName || row.event?.eventType || '',
    },
    {
      key: 'quotationDate',
      header: 'Date',
      sortable: true,
      width: 120,
      render: (row) => formatDate(row.quotationDate),
      exportValue: (row) => row.quotationDate,
    },
    {
      key: 'totalAmount',
      header: 'Total',
      align: 'right' as const,
      sortable: true,
      render: (row) => formatCurrency(row.totalAmount),
      exportValue: (row) => row.totalAmount,
    },
    {
      key: 'status',
      header: 'Status',
      width: 170,
      render: (row) => <StatusBadge type="quotation" status={row.status} size="sm" />,
      exportValue: (row) => row.status,
    },
  ];

  return (
    <div>
      <div className={`${CARD_SURFACE} tw-mb-4 tw-flex tw-flex-col tw-gap-2 tw-px-3 tw-py-2.5 sm:tw-flex-row sm:tw-flex-wrap sm:tw-items-end`}>
        <div className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[200px]">
          <SearchBar
            fullWidth
            value={search}
            placeholder="Search quotation, customer or mobile"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
        </div>
        <CustomerFilter
          className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[170px]"
          value={customer}
          onChange={(next) => {
            setCustomer(next);
            setPage(1);
          }}
        />
        <SelectField
          className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[170px]"
          label="Status"
          emptyLabel="All"
          value={status}
          onChange={(value) => {
            setStatus(value as QuotationStatus | '');
            setPage(1);
          }}
          options={STATUS_OPTIONS.map((option) => ({
            value: option,
            label: resolveStatusConfig('quotation', option).label,
          }))}
        />
        <DateRangeFilter
          className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[150px]"
          label="Quotation Date"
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
        rows={rows}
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
        selection={{
          selectedIds: selection.selectedIds,
          onChange: (ids) => selection.change(ids, rows),
          getId: (row) => row.id,
        }}
        emptyState={{
          icon: <RequestQuoteIcon sx={{ fontSize: 36 }} />,
          title: 'No quotations match these filters',
          description: 'Try widening the date range or clearing a filter.',
        }}
      />
    </div>
  );
}
