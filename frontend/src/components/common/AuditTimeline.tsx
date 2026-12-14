import React from 'react';
import { ActivityLog } from '../../types';
import { Clock, User, ArrowRight, ShieldCheck, Tag } from 'lucide-react';

interface Props {
  logs: ActivityLog[];
}

export const AuditTimeline: React.FC<Props> = ({ logs }) => {
  const getActionColor = (action: string) => {
    if (action.includes('CREATED') || action.includes('APPROVED') || action.includes('CONFIRMED')) {
      return 'bg-emerald-500/10 text-emerald-600 border-emerald-200';
    }
    if (action.includes('ALLOCATED') || action.includes('DISPATCH')) {
      return 'bg-blue-500/10 text-blue-600 border-blue-200';
    }
    if (action.includes('SHORTAGE') || action.includes('REJECTED')) {
      return 'bg-rose-500/10 text-rose-600 border-rose-200';
    }
    return 'bg-slate-800 text-slate-300 border-slate-700';
  };

  return (
    <div className="space-y-4">
      {logs.length === 0 ? (
        <div className="text-center py-8 text-slate-500 text-sm">No activity recorded yet.</div>
      ) : (
        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
          {logs.map(log => {
            const formattedTime = new Date(log.timestamp).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });

            return (
              <div key={log.id} className="relative group">
                {/* Dot */}
                <div className="absolute -left-6 mt-1.5 w-3 h-3 rounded-full bg-slate-900 border-2 border-emerald-500 group-hover:scale-125 transition-transform" />

                <div className="bg-slate-850 border border-slate-800 hover:border-slate-700 rounded-xl p-4 transition-all">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${getActionColor(log.action)}`}>
                        {log.action.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-slate-400 font-mono flex items-center gap-1">
                        <Tag className="w-3 h-3 text-slate-500" />
                        {log.entityType}
                      </span>
                    </div>

                    <span className="text-xs text-slate-500 flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3" />
                      {formattedTime}
                    </span>
                  </div>

                  <p className="text-sm text-slate-200 mt-2 font-medium">
                    {log.notes || 'System transaction recorded.'}
                  </p>

                  <div className="flex items-center justify-between text-xs text-slate-400 mt-3 pt-2 border-t border-slate-800/80">
                    <span className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      User: <strong className="text-slate-300">{log.userId}</strong>
                    </span>

                    {log.newValues && (
                      <span className="text-[11px] font-mono text-slate-400 truncate max-w-xs">
                        Payload: {JSON.stringify(log.newValues).substring(0, 50)}...
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
