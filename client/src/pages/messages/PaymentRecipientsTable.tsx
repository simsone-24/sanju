import PaymentsIcon from '@mui/icons-material/Payments';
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
import * as paymentTrackerService from '../../services/paymentTrackerService';
import type { CustomerOption } from '../../types/masters';
import type { MessagePurpose } from '../../types/message';
import type { PaymentTrackerRecord, PaymentTrackerStatus } from '../../types/paymentTracker';
import { dateRangeBounds, type DateRangePreset } from '../../utils/dateRange';
import { formatCurrency, formatDate } from '../../utils/format';
import type { RecipientSelection } from './useRecipientSelection';

// Windows over the event date, looking back first: money is chased against events that have run.
const DATE_RANGE_PRESETS: readonly DateRangePreset[] = [
  'LAST_WEEK',
  'LAST_MONTH',
  'THIS_WEEK',
  'NEXT_WEEK',
  'THIS_MONTH',
  'NEXT_MONTH',
];

// "Payment pending" reaches every order still carrying a balance; the dropdown narrows within them.
const PENDING_STATUS_OPTIONS: PaymentTrackerStatus[] = ['PENDING', 'ADVANCE_PAID', 'PARTIAL_PAYMENT'];

interface PaymentRecipientsTableProps {
  purpose: Extract<MessagePurpose, 'PAYMENT_PENDING' | 'PAYMENT_COMPLETED'>;
  selection: RecipientSelection<PaymentTrackerRecord>;
}

function whatsappNumber(row: PaymentTrackerRecord): string | null {
  return row.customer.whatsapp || row.customer.mobile || null;
}

/**
 * The orders a payment message can go to, filtered server-side through the Payment Tracker's own
 * list. Pending narrows to orders with a balance; completed to fully paid ones. Remounted by the
 * panel whenever the purpose changes, so filters and paging start fresh.
 */
export function PaymentRecipientsTable({ purpose, selection }: PaymentRecipientsTableProps) {
  const isPending = purpose === 'PAYMENT_PENDING';

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PaymentTrackerStatus | ''>('');
  const [dateRange, setDateRange] = useState<DateRangeValue>('');

  const preset = dateRange && dateRange !== CUSTOM_DATE_RANGE ? dateRange : null;
  const range = preset ? dateRangeBounds(preset) : null;
  const eventDateFrom = range?.from.format('YYYY-MM-DD');
  const eventDateTo = range?.to ? range.to.format('YYYY-MM-DD') : undefined;

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      'payment-tracker',
      'message-recipients',
      { purpose, page, limit, search, paymentStatus, customerId: customer?.id, eventDateFrom, eventDateTo },
    ],
    queryFn: () =>
      paymentTrackerService.list({
        page,
        limit,
        search: search || undefined,
        customerId: customer?.id,
        // Completed is exactly the Fully Paid status; pending is the tracker's Pending group unless
        // the dropdown names one of its statuses.
        paymentStatus: isPending ? paymentStatus || undefined : 'FULLY_PAID',
        statusGroup: isPending && !paymentStatus ? 'PENDING' : undefined,
        eventDateFrom,
        eventDateTo,
      }),
    placeholderData: keepPreviousData,
  });

  const rows = data?.records ?? [];

  const columns: DataTableColumn<PaymentTrackerRecord>[] = [
    {
      key: 'orderNumber',
      header: 'Order No',
      sortable: true,
      width: 150,
      render: (row) => <span className="tw-font-bold tw-tabular-nums">{row.orderNumber}</span>,
      exportValue: (row) => row.orderNumber,
    },
    {
      key: 'customer',
      header: 'Customer',
      sortable: true,
      render: (row) => {
        const number = whatsappNumber(row);
        return (
          <div className="tw-min-w-0">
            <div className="tw-truncate tw-font-semibold tw-leading-tight">{row.customer.customerName}</div>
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
      exportValue: (row) => row.customer.customerName,
    },
    {
      key: 'event',
      header: 'Event',
      render: (row) => row.enquiry?.eventName || row.enquiry?.eventType.eventName || '—',
      exportValue: (row) => row.enquiry?.eventName || row.enquiry?.eventType.eventName || '',
    },
    {
      key: 'eventDate',
      header: 'Event Date',
      sortable: true,
      width: 120,
      render: (row) => formatDate(row.eventDate),
      exportValue: (row) => row.eventDate ?? '',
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
      key: 'pendingAmount',
      header: 'Balance',
      align: 'right' as const,
      sortable: true,
      render: (row) => (
        <span className={Number(row.pendingAmount) > 0 ? 'tw-font-semibold tw-text-danger' : ''}>
          {formatCurrency(row.pendingAmount)}
        </span>
      ),
      exportValue: (row) => row.pendingAmount,
    },
    {
      key: 'paymentStatus',
      header: 'Payment',
      width: 140,
      render: (row) => <StatusBadge type="paymentTracker" status={row.paymentTracker?.paymentStatus ?? 'PENDING'} size="sm" />,
      exportValue: (row) => row.paymentTracker?.paymentStatus ?? 'PENDING',
    },
  ];

  return (
    <div>
      <div className={`${CARD_SURFACE} tw-mb-4 tw-flex tw-flex-col tw-gap-2 tw-px-3 tw-py-2.5 sm:tw-flex-row sm:tw-flex-wrap sm:tw-items-end`}>
        <div className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[200px]">
          <SearchBar
            fullWidth
            value={search}
            placeholder="Search order, customer or mobile"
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
        {isPending && (
          <SelectField
            className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[170px]"
            label="Payment Status"
            emptyLabel="All pending"
            value={paymentStatus}
            onChange={(value) => {
              setPaymentStatus(value as PaymentTrackerStatus | '');
              setPage(1);
            }}
            options={PENDING_STATUS_OPTIONS.map((option) => ({
              value: option,
              label: resolveStatusConfig('paymentTracker', option).label,
            }))}
          />
        )}
        <DateRangeFilter
          className="tw-w-full sm:tw-w-auto sm:tw-flex-1 sm:tw-basis-[150px]"
          label="Event Date"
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
          icon: <PaymentsIcon sx={{ fontSize: 36 }} />,
          title: isPending ? 'No pending payments match these filters' : 'No completed payments match these filters',
          description: 'Try widening the date range or clearing a filter.',
        }}
      />
    </div>
  );
}
