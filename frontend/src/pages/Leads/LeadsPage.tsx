import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, Plus, Search, Filter, Phone, Mail, MapPin, ArrowRight, CheckCircle2, X, FileText } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Lead, LeadStatus } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';

export const LeadsPage: React.FC = () => {
  const { globalRefreshTrigger, showToast } = useApp();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [isConvertModalOpen, setConvertModalOpen] = useState(false);
  const [activeLead, setActiveLead] = useState<Lead | null>(null);
  const navigate = useNavigate();

  // Form State for Create Lead
  const [newLeadForm, setNewLeadForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    leadSource: 'Trade Show',
    expectedValue: 500000,
    requirementSummary: '',
  });

  const loadLeads = async () => {
    try {
      setLoading(true);
      const data = await api.getLeads();
      setLeads(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeads();
  }, [globalRefreshTrigger]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createLead(newLeadForm);
      showToast('success', 'Lead Created', `Lead ${created.leadCode} successfully captured.`);
      setCreateModalOpen(false);
      setNewLeadForm({
        companyName: '',
        contactPerson: '',
        phone: '',
        email: '',
        address: '',
        leadSource: 'Trade Show',
        expectedValue: 500000,
        requirementSummary: '',
      });
      loadLeads();
    } catch (err: any) {
      showToast('error', 'Failed to create lead', err.message);
    }
  };

  const handleConvertToEnquiry = async () => {
    if (!activeLead) return;
    try {
      const result = await api.convertLead(activeLead.id, {
        requiredDeliveryDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      });
      showToast('success', 'Lead Converted!', `Enquiry ${result.enquiry.enquiryCode} created and customer profile synced.`);
      setConvertModalOpen(false);
      loadLeads();
      navigate('/sales/enquiries');
    } catch (err: any) {
      showToast('error', 'Conversion Failed', err.message);
    }
  };

  const filteredLeads = leads.filter(lead => {
    const matchesSearch =
      lead.leadCode.toLowerCase().includes(search.toLowerCase()) ||
      lead.companyName.toLowerCase().includes(search.toLowerCase()) ||
      lead.contactPerson.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = selectedStatus === 'ALL' || lead.status === selectedStatus;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-50 tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-blue-600" />
            Lead Management
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Capture and qualify prospective customer requirements before generating active sales enquiries.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/sales/quotations/create')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all"
          >
            <FileText className="w-4 h-4" />
            Open Quotation Maker
          </button>

          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            Capture New Lead
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search company, contact person, or Lead ID..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-4 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {['ALL', 'NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'UNQUALIFIED'].map(st => (
            <button
              key={st}
              onClick={() => setSelectedStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedStatus === st
                  ? 'bg-blue-500/20 text-blue-600 border border-blue-500/50'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Leads Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 uppercase tracking-wider border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3.5 px-4">Lead ID</th>
                <th className="py-3.5 px-4">Company & Contact</th>
                <th className="py-3.5 px-4">Contact Info</th>
                <th className="py-3.5 px-4">Source</th>
                <th className="py-3.5 px-4">Est. Value</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No leads found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredLeads.map(lead => (
                  <tr key={lead.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-blue-600">{lead.leadCode}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-50 text-sm">{lead.companyName}</div>
                      <div className="text-slate-400">{lead.contactPerson}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-slate-300">
                        <Phone className="w-3 h-3 text-slate-500" /> {lead.phone}
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400 mt-0.5">
                        <Mail className="w-3 h-3 text-slate-500" /> {lead.email}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
                        {lead.leadSource}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-600">
                      ₹{lead.expectedValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={lead.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2 flex-wrap">
                        {/* Direct Create Quotation button */}
                        <button
                          onClick={() => navigate(`/sales/quotations/create?leadId=${lead.id}`)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-emerald-700/30 text-amber-700 border border-amber-500/40 font-semibold text-xs transition-all flex items-center gap-1"
                          title="Open Manual Quotation Studio for this Lead"
                        >
                          <FileText className="w-3.5 h-3.5" /> Make Quote
                        </button>

                        {lead.status === 'QUALIFIED' && (
                          <button
                            onClick={() => {
                              setActiveLead(lead);
                              setConvertModalOpen(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 border border-emerald-500/40 font-semibold text-xs transition-all flex items-center gap-1"
                          >
                            Convert <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                        {['NEW', 'CONTACTED'].includes(lead.status) && (
                          <button
                            onClick={async () => {
                              await api.updateLead(lead.id, { status: 'QUALIFIED' });
                              showToast('success', 'Lead Qualified', `${lead.leadCode} is now qualified for enquiry creation.`);
                              loadLeads();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-colors"
                          >
                            Qualify
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create New Lead */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-700 w-full max-w-xl rounded-xl shadow-sm overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-850">
                <h3 className="text-base font-bold text-slate-50 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-600" />
                  Capture New Lead
                </h3>
                <button
                  onClick={() => setCreateModalOpen(false)}
                  className="text-slate-400 hover:text-slate-50 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateLead} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Company Name *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Godrej Process Ltd"
                      value={newLeadForm.companyName}
                      onChange={e => setNewLeadForm({ ...newLeadForm, companyName: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Contact Person *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Vikram Sharma"
                      value={newLeadForm.contactPerson}
                      onChange={e => setNewLeadForm({ ...newLeadForm, contactPerson: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Phone Number *</label>
                    <input
                      required
                      type="text"
                      placeholder="+91 98..."
                      value={newLeadForm.phone}
                      onChange={e => setNewLeadForm({ ...newLeadForm, phone: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Email Address *</label>
                    <input
                      required
                      type="email"
                      placeholder="vikram@godrej.com"
                      value={newLeadForm.email}
                      onChange={e => setNewLeadForm({ ...newLeadForm, email: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Lead Source</label>
                    <select
                      value={newLeadForm.leadSource}
                      onChange={e => setNewLeadForm({ ...newLeadForm, leadSource: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                    >
                      <option value="Trade Show">Trade Show / Expo</option>
                      <option value="Website Inbound">Website Inbound</option>
                      <option value="Referral">Client Referral</option>
                      <option value="Cold Outreach">Cold Outreach</option>
                      <option value="Partner">Channel Partner</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Expected Commercial Value (₹)</label>
                    <input
                      type="number"
                      value={newLeadForm.expectedValue}
                      onChange={e => setNewLeadForm({ ...newLeadForm, expectedValue: Number(e.target.value) })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Client Address / Location</label>
                  <input
                    type="text"
                    placeholder="Plant Location, City, State"
                    value={newLeadForm.address}
                    onChange={e => setNewLeadForm({ ...newLeadForm, address: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Requirement Summary</label>
                  <textarea
                    rows={3}
                    placeholder="Describe machinery, pump specifications, electric motor requirements..."
                    value={newLeadForm.requirementSummary}
                    onChange={e => setNewLeadForm({ ...newLeadForm, requirementSummary: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-50 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="pt-4 border-t border-slate-800 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm"
                  >
                    Save Lead
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Convert Lead to Enquiry */}
      <AnimatePresence>
        {isConvertModalOpen && activeLead && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-emerald-500/50 w-full max-w-lg rounded-xl shadow-sm p-6 space-y-4"
            >
              <div className="flex items-center gap-3 text-emerald-600">
                <div className="p-2 rounded-lg bg-emerald-500/20">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-50">Convert Lead to Formal Enquiry</h3>
                  <p className="text-xs text-slate-400">Automatic customer profile syncing & RFQ generation.</p>
                </div>
              </div>

              <div className="bg-slate-850 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Source Lead:</span>
                  <span className="font-mono text-slate-50 font-bold">{activeLead.leadCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Company Name:</span>
                  <span className="text-slate-50 font-semibold">{activeLead.companyName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Contact:</span>
                  <span className="text-slate-50">{activeLead.contactPerson} ({activeLead.phone})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Requirement:</span>
                  <span className="text-slate-300 truncate max-w-xs">{activeLead.requirementSummary}</span>
                </div>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Converting this lead will automatically synchronize customer master details, create a linked <strong>Enquiry (ENQ)</strong>, and advance the status of <strong>{activeLead.leadCode}</strong> to <strong>CONVERTED</strong>.
              </p>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConvertModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConvertToEnquiry}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm flex items-center gap-2"
                >
                  Confirm & Create Enquiry <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
