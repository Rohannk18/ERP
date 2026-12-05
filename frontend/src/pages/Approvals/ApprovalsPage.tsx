import React, { useEffect, useState } from 'react';
import { CheckSquare, ShieldCheck, Check, X, Clock, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { ApprovalRequest, ApprovalWorkflowRule } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const ApprovalsPage: React.FC = () => {
  const { globalRefreshTrigger, showToast } = useApp();
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [rules, setRules] = useState<ApprovalWorkflowRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'inbox' | 'rules'>('inbox');
  const [commentText, setCommentText] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [reqData, ruleData] = await Promise.all([
        api.getApprovalInbox(),
        api.getApprovalRules(),
      ]);
      setRequests(reqData);
      setRules(ruleData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [globalRefreshTrigger]);

  const handleAction = async (id: string, action: 'APPROVED' | 'REJECTED') => {
    try {
      await api.actionApproval(id, {
        action,
        comments: commentText || `${action} by manager authorization`,
      });
      showToast(action === 'APPROVED' ? 'success' : 'warning', `Request ${action}`, `Document authorization updated.`);
      setCommentText('');
      loadData();
    } catch (err: any) {
      showToast('error', 'Action failed', err.message);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <CheckSquare className="w-6 h-6 text-amber-600" />
            Dynamic Approval Engine
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Universal approvals inbox for Quotations, Sales Orders, and Purchase Orders with configurable threshold rules.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-1">
        <button
          onClick={() => setActiveTab('inbox')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'inbox'
              ? 'bg-slate-900 text-amber-600 border-amber-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          Pending Authorization Inbox ({requests.filter(r => r.status === 'PENDING').length})
        </button>
        <button
          onClick={() => setActiveTab('rules')}
          className={`px-4 py-2 rounded-t-xl text-xs font-semibold transition-all border-b-2 ${
            activeTab === 'rules'
              ? 'bg-slate-900 text-amber-600 border-amber-500'
              : 'text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-850'
          }`}
        >
          Configured Workflow Rules ({rules.length})
        </button>
      </div>

      {/* Tab 1: Inbox */}
      {activeTab === 'inbox' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden p-6 space-y-4">
          <div className="space-y-3">
            {requests.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">
                Inbox clear. No pending approval requests.
              </div>
            ) : (
              requests.map(req => (
                <div key={req.id} className="p-4 rounded-xl bg-slate-850 border border-slate-800 flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-50 text-sm">{req.documentType}</span>
                      <span className="font-mono text-amber-600 font-bold">{req.documentCode}</span>
                      <StatusBadge status={req.status} size="sm" />
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Assigned Role: <strong className="text-slate-300">{req.assignedRole}</strong> • Submitted: {new Date(req.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  {req.status === 'PENDING' ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleAction(req.id, 'APPROVED')}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-md shadow-emerald-600/20"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => handleAction(req.id, 'REJECTED')}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-50 text-rose-600 hover:border-rose-200 border border-slate-700 font-semibold text-xs flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  ) : (
                    <div className="text-right text-xs text-slate-400 font-mono">
                      Actioned: {new Date(req.actionedAt || '').toLocaleDateString('en-IN')}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Rules */}
      {activeTab === 'rules' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-50 uppercase tracking-wider">Active Approval Triggers</h3>
          <div className="space-y-3">
            {rules.map(rule => (
              <div key={rule.id} className="p-4 rounded-xl bg-slate-850 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-50 text-sm">{rule.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Trigger: When <strong>{rule.documentType}</strong> value exceeds <strong>₹{rule.minAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong> or discount exceeds <strong>{rule.maxDiscountPercentage}%</strong>.
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-amber-600 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/30">
                    Required: {rule.requiredRole}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
