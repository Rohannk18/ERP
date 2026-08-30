import React from 'react';
import { SalesOrderStatus } from '../../types';

interface Props {
  status: string;
  size?: 'sm' | 'md' | 'lg';
  showDot?: boolean;
}

export const StatusBadge: React.FC<Props> = ({ status, size = 'md', showDot = true }) => {
  const getStyle = (st: string) => {
    switch (st?.toUpperCase()) {
      case 'DRAFT':
        return 'bg-slate-800 text-slate-300 border-slate-700';
      case 'SUBMITTED':
      case 'IN_REVIEW':
      case 'PENDING_APPROVAL':
      case 'PENDING':
        return 'bg-amber-950/70 text-amber-300 border-amber-800/80 animate-pulse-subtle';
      case 'APPROVED':
        return 'bg-blue-950/70 text-blue-300 border-blue-800/80';
      case 'STOCK_CHECKING':
        return 'bg-purple-950/70 text-purple-300 border-purple-800/80';
      case 'PARTIALLY_ALLOCATED':
        return 'bg-orange-950/70 text-orange-300 border-orange-800/80';
      case 'PROCUREMENT_PENDING':
      case 'SHORTAGE':
        return 'bg-rose-950/80 text-rose-300 border-rose-800/90 font-semibold';
      case 'FULLY_ALLOCATED':
      case 'READY_FOR_DISPATCH':
        return 'bg-emerald-950/80 text-emerald-300 border-emerald-800/80 font-medium';
      case 'PARTIALLY_DISPATCHED':
        return 'bg-indigo-950/70 text-indigo-300 border-indigo-800/80';
      case 'DISPATCHED':
        return 'bg-cyan-950/70 text-cyan-300 border-cyan-800/80';
      case 'IN_EXECUTION':
        return 'bg-teal-950/70 text-teal-300 border-teal-800/80';
      case 'EXECUTED':
        return 'bg-violet-950/70 text-violet-300 border-violet-800/80';
      case 'INVOICED':
      case 'PAID':
      case 'COMPLETED':
      case 'ACCEPTED':
      case 'QUALIFIED':
      case 'CONVERTED':
        return 'bg-green-950/80 text-green-300 border-green-800/80 font-semibold';
      case 'REJECTED':
      case 'CANCELLED':
      case 'UNQUALIFIED':
      case 'OVERDUE':
        return 'bg-red-950/80 text-red-300 border-red-800/80';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const getLabel = (st: string) => {
    return st?.replace(/_/g, ' ') || 'UNKNOWN';
  };

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1.5',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border shadow-sm transition-all duration-200 ${getStyle(status)} ${sizeClasses[size]}`}
    >
      {showDot && (
        <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      )}
      <span className="capitalize">{getLabel(status).toLowerCase()}</span>
    </span>
  );
};
