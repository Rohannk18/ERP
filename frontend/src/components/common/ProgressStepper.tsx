import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Circle, ArrowRight } from 'lucide-react';
import { SalesOrderStatus } from '../../types';

interface Props {
  status: SalesOrderStatus;
  allocationProgress?: number;
  dispatchProgress?: number;
}

interface Step {
  id: string;
  label: string;
  subLabel?: string;
  isComplete: boolean;
  isCurrent: boolean;
}

export const ProgressStepper: React.FC<Props> = ({ status, allocationProgress = 0, dispatchProgress = 0 }) => {
  const steps: Step[] = [
    {
      id: 'quote',
      label: 'Quotation',
      subLabel: 'Accepted',
      isComplete: true,
      isCurrent: false,
    },
    {
      id: 'order',
      label: 'Sales Order',
      subLabel: status === 'DRAFT' || status === 'PENDING_APPROVAL' ? 'Pending Approval' : 'Approved',
      isComplete: !['DRAFT', 'PENDING_APPROVAL'].includes(status),
      isCurrent: ['DRAFT', 'PENDING_APPROVAL'].includes(status),
    },
    {
      id: 'stock',
      label: 'Stock Allocation',
      subLabel: `${allocationProgress}% Allocated`,
      isComplete: ['FULLY_ALLOCATED', 'READY_FOR_DISPATCH', 'PARTIALLY_DISPATCHED', 'DISPATCHED', 'IN_EXECUTION', 'EXECUTED', 'INVOICED', 'COMPLETED'].includes(status),
      isCurrent: ['STOCK_CHECKING', 'PARTIALLY_ALLOCATED', 'PROCUREMENT_PENDING'].includes(status),
    },
    {
      id: 'dispatch',
      label: 'Dispatch',
      subLabel: dispatchProgress > 0 ? `${dispatchProgress}% Shipped` : (status === 'READY_FOR_DISPATCH' ? 'Ready to Ship' : 'Pending Stock'),
      isComplete: ['DISPATCHED', 'IN_EXECUTION', 'EXECUTED', 'INVOICED', 'COMPLETED'].includes(status),
      isCurrent: ['READY_FOR_DISPATCH', 'PARTIALLY_DISPATCHED'].includes(status),
    },
    {
      id: 'execution',
      label: 'Execution',
      subLabel: status === 'EXECUTED' || status === 'INVOICED' || status === 'COMPLETED' ? 'Completed' : (status === 'IN_EXECUTION' ? 'In Progress' : 'Pending'),
      isComplete: ['EXECUTED', 'INVOICED', 'COMPLETED'].includes(status),
      isCurrent: status === 'IN_EXECUTION',
    },
    {
      id: 'invoice',
      label: 'Sales Invoice',
      subLabel: status === 'INVOICED' || status === 'COMPLETED' ? 'Issued' : 'Pending',
      isComplete: ['INVOICED', 'COMPLETED'].includes(status),
      isCurrent: status === 'EXECUTED',
    },
    {
      id: 'complete',
      label: 'Settled / Closed',
      subLabel: status === 'COMPLETED' ? 'Fully Paid' : 'Awaiting Settlement',
      isComplete: status === 'COMPLETED',
      isCurrent: status === 'INVOICED',
    },
  ];

  return (
    <div className="w-full bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-sm backdrop-blur-sm">
      <div className="flex items-center justify-between overflow-x-auto pb-2 scrollbar-none">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;

          return (
            <React.Fragment key={step.id}>
              <div className="flex flex-col items-center min-w-[110px] text-center">
                <motion.div
                  initial={{ scale: 0.8 }}
                  animate={{ scale: 1 }}
                  className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                    step.isComplete
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-600 shadow-md shadow-emerald-500/20'
                      : step.isCurrent
                      ? 'bg-amber-500/20 border-amber-400 text-amber-700 ring-4 ring-amber-500/20 animate-pulse'
                      : 'bg-slate-900 border-slate-700 text-slate-500'
                  }`}
                >
                  {step.isComplete ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : step.isCurrent ? (
                    <Clock className="w-4 h-4" />
                  ) : (
                    <span className="text-xs font-semibold">{idx + 1}</span>
                  )}
                </motion.div>

                <span className={`text-xs font-medium mt-2 ${step.isComplete ? 'text-slate-200' : step.isCurrent ? 'text-amber-700 font-semibold' : 'text-slate-500'}`}>
                  {step.label}
                </span>
                {step.subLabel && (
                  <span className={`text-[10px] mt-0.5 ${step.isCurrent ? 'text-amber-600' : 'text-slate-400'}`}>
                    {step.subLabel}
                  </span>
                )}
              </div>

              {!isLast && (
                <div className="flex-1 h-0.5 mx-2 relative min-w-[24px]">
                  <div className="absolute inset-0 bg-slate-700" />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: step.isComplete ? '100%' : '0%' }}
                    transition={{ duration: 0.4 }}
                    className="absolute inset-y-0 left-0 bg-emerald-500"
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
