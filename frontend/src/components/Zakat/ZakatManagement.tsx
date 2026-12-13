import React, { useState, useEffect, useRef } from 'react';
import {
  PencilIcon,
  XMarkIcon,
  DocumentArrowDownIcon,
  CurrencyRupeeIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ArrowUpOnSquareIcon,
  ArrowDownOnSquareIcon,
  TrashIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../../hooks/useAuth';
import { API_URL, resolveBackendUrl } from '../../config';
import toast from 'react-hot-toast';
import { MAX_UPLOAD_SIZE_BYTES, optimizeImageForUpload, readFileAsDataUrl } from '../../utils/imageUpload';
import { isValidUpiId, UPI_ID_ERROR_MESSAGE, UPI_ID_PLACEHOLDER } from '../../utils/upiValidation';
import RecordCollection from './RecordCollection';
import RecordSpending from './RecordSpending';
import DonorSummary from './DonorSummary';
import {
  DetailGrid,
  DetailTile,
  TransactionAmountHeader,
  TransactionViewPanel,
} from '../Funds/TransactionViewPanel';
import BankNameField from '../Funds/BankNameField';
import { useMobileModalViewport } from '../../hooks/useMobileModalViewport';


interface ZakatTransaction {
  _id: string;
  type: 'collection' | 'spending';
  purpose: 'Zakat' | 'Sadaqah';
  donorId?: {
    _id: string;
    name: string;
    type: string;
    totalDonated: number;
  };
  donorName?: string;
  donorType?: string;
  recipientName?: string;
  recipientType?: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionRefId?: string;
  bankName?: string;
  senderUpiId?: string;
  chequeNumber?: string;
  proofFilePath?: string;
  notes?: string;
  createdAt: string;
}

interface ZakatStats {
  zakat: {
    collected: number;
    spent: number;
    currentBalance: number;
  };
  sadaqah: {
    collected: number;
    spent: number;
    currentBalance: number;
  };
}

interface ZakatManagementProps {
  onClose?: () => void;
  showStats?: boolean; // Control stats visibility
  showExport?: boolean; // Control export visibility
  showDelete?: boolean; // Control delete visibility
  showDonorSummary?: boolean; // Control donor summary visibility
  showRecordButtons?: boolean; // Control record collection/spending buttons visibility
  showFilters?: boolean; // Control filter tabs visibility
  showHeader?: boolean; // Control header visibility
}

const ZakatManagement: React.FC<ZakatManagementProps> = ({ 
  onClose, 
  showStats = true, 
  showExport = true,
  showDelete = true,
  showDonorSummary = true,
  showRecordButtons = true,
  showFilters = true,
  showHeader = true
}) => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole(['superadmin', 'manager']);
  
  const [zakatStats, setZakatStats] = useState<ZakatStats>({
    zakat: { collected: 0, spent: 0, currentBalance: 0 },
    sadaqah: { collected: 0, spent: 0, currentBalance: 0 },
  });
  const [zakatTransactions, setZakatTransactions] = useState<ZakatTransaction[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<ZakatTransaction | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [viewingTransaction, setViewingTransaction] = useState<ZakatTransaction | null>(null);
  const [showProofPreview, setShowProofPreview] = useState(false);
  const [previewProofPath, setPreviewProofPath] = useState('');
  const [previewProofId, setPreviewProofId] = useState<string | null>(null);
  const [clickedProofPath, setClickedProofPath] = useState<string | null>(null);
  
  // New form modals
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [showSpendingModal, setShowSpendingModal] = useState(false);
  const [editProofFile, setEditProofFile] = useState<File | null>(null);
  const [editProofPreview, setEditProofPreview] = useState<string | null>(null);
  const editModalViewportStyle = useMobileModalViewport(Boolean(showEditModal && editingTransaction && isAdmin));

  // Filter state
  const [filterType, setFilterType] = useState<'all' | 'collection' | 'spending'>('all');
  const [filterPurpose, setFilterPurpose] = useState<'all' | 'Zakat' | 'Sadaqah'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Export State
  const [showExportOptions, setShowExportOptions] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);
  const selectAllDesktopRef = useRef<HTMLInputElement>(null);
  const selectAllMobileRef = useRef<HTMLInputElement>(null);

  // Close export dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target as Node)) {
        setShowExportOptions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Listen for export events from Dashboard
  useEffect(() => {
    const handleExportCSV = () => exportToCSV();
    const handleExportJSON = () => exportToJSON();

    window.addEventListener('export-zakat-csv', handleExportCSV);
    window.addEventListener('export-zakat-json', handleExportJSON);

    return () => {
      window.removeEventListener('export-zakat-csv', handleExportCSV);
      window.removeEventListener('export-zakat-json', handleExportJSON);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zakatTransactions]);

  const fetchZakatData = async () => {
    try {
      const token = localStorage.getItem('token');
      const [statsRes, transRes] = await Promise.all([
        fetch(`${API_URL}/zakat/stats/split`, { 
          headers: { 'Authorization': `Bearer ${token}` } 
        }),
        fetch(`${API_URL}/zakat/payments?limit=1000`, { 
          headers: { 'Authorization': `Bearer ${token}` } 
        })
      ]);

      const statsData = await statsRes.json();
      const transData = await transRes.json();

      if (statsData.status === 'success') {
        setZakatStats(statsData.data);
      }
      if (transData.status === 'success') {
        setZakatTransactions(transData.data.payments);
      }
    } catch (error) {
      console.error(error);
      toast.error('Failed to load Zakat data');
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this transaction? This action cannot be undone.')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/zakat/payment/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (data.status === 'success') {
        toast.success('Transaction deleted successfully');
        setSelectedIds((prev) => prev.filter((selectedId) => selectedId !== id));
        fetchZakatData();
        window.dispatchEvent(new CustomEvent('funds-data-changed'));
      } else {
        toast.error(data.message || 'Delete failed');
      }
    } catch (error) {
      toast.error('Delete failed');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0 || isBulkDeleting) return;
    const count = selectedIds.length;
    if (!window.confirm(`Are you sure you want to delete ${count} selected transaction${count === 1 ? '' : 's'}? This action cannot be undone.`)) {
      return;
    }

    setIsBulkDeleting(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/zakat/payments/bulk-delete`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const data = await response.json();
      if (data.status === 'success') {
        const deletedCount = data.data?.deletedCount ?? count;
        toast.success(`${deletedCount} transaction${deletedCount === 1 ? '' : 's'} deleted successfully`);
        setSelectedIds([]);
        fetchZakatData();
        window.dispatchEvent(new CustomEvent('funds-data-changed'));
      } else {
        toast.error(data.message || 'Delete failed');
      }
    } catch (error) {
      toast.error('Delete failed');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleUpdateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTransaction) return;

    if (editingTransaction.paymentMethod === 'UPI Transfer') {
      if (!editingTransaction.senderUpiId || !editingTransaction.senderUpiId.trim()) {
        toast.error('Sender UPI ID is required for UPI Transfer');
        return;
      }
      if (!isValidUpiId(editingTransaction.senderUpiId)) {
        toast.error(UPI_ID_ERROR_MESSAGE);
        return;
      }
    }

    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      
      formData.append('type', editingTransaction.type);
      formData.append('purpose', editingTransaction.purpose || 'Zakat');
      formData.append('amount', editingTransaction.amount.toString());
      formData.append('paymentDate', new Date(editingTransaction.paymentDate).toISOString().split('T')[0]);
      formData.append('paymentMethod', editingTransaction.paymentMethod);
      
      if (editingTransaction.type === 'collection') {
        formData.append('donorName', editingTransaction.donorName || '');
        formData.append('donorType', editingTransaction.donorType || 'Individual');
      } else {
        formData.append('recipientName', editingTransaction.recipientName || '');
        formData.append('recipientType', editingTransaction.recipientType || 'Individual');
      }
      
      if (editingTransaction.bankName) formData.append('bankName', editingTransaction.bankName);
      if (editingTransaction.senderUpiId) formData.append('senderUpiId', editingTransaction.senderUpiId);
      if (editingTransaction.chequeNumber) formData.append('chequeNumber', editingTransaction.chequeNumber);
      if (editingTransaction.transactionRefId) formData.append('transactionRefId', editingTransaction.transactionRefId);
      if (editingTransaction.notes) formData.append('notes', editingTransaction.notes);
      if (editProofFile) formData.append('proofOfPayment', editProofFile);
      // If user removed the existing proof (red X) and didn't upload a new one
      if (!editingTransaction.proofFilePath && !editProofFile) {
        formData.append('removeProof', 'true');
      }

      const response = await fetch(`${API_URL}/zakat/payment/${editingTransaction._id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });
      const data = await response.json();
      if (data.status === 'success') {
        toast.success('Transaction updated successfully');
        setShowEditModal(false);
        setEditProofFile(null);
        setEditProofPreview(null);
        fetchZakatData();
      } else {
        toast.error(data.message || 'Update failed');
      }
    } catch (error) {
      toast.error('Update failed');
    }
  };

  // Export Functions
  const csvEscape = (value: unknown): string => {
    const text = value == null ? '' : String(value);
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  const buildZakatExportRows = () =>
    zakatTransactions.map((t) => {
      const isCollection = t.type === 'collection';
      return {
        paymentDate: t.paymentDate
          ? new Date(t.paymentDate).toLocaleDateString('en-CA')
          : '',
        recordedAt: t.createdAt
          ? new Date(t.createdAt).toLocaleString('en-IN')
          : '',
        type: isCollection ? 'Collection' : 'Spending',
        purpose: t.purpose || 'Zakat',
        partyName: isCollection ? (t.donorName || '') : (t.recipientName || ''),
        partyType: isCollection ? (t.donorType || '') : (t.recipientType || ''),
        amount: t.amount,
        paymentMethod: t.paymentMethod || '',
        bankName: t.bankName || '',
        senderUpiId: t.senderUpiId || '',
        chequeNumber: t.chequeNumber || '',
        transactionRefId: t.transactionRefId || '',
        notes: t.notes || '',
        proofOfPayment: t.proofFilePath ? 'Image is present' : 'No',
      };
    });

  const exportToCSV = () => {
    const rows = buildZakatExportRows();
    const headers = [
      'Payment Date',
      'Recorded At',
      'Type',
      'Purpose',
      'Party Name',
      'Party Type',
      'Amount',
      'Payment Method',
      'Bank Name',
      'Sender UPI ID',
      'Cheque Number',
      'Reference ID',
      'Notes',
      'Proof of Payment',
    ];
    const csvContent = [
      headers.join(','),
      ...rows.map((row) =>
        [
          row.paymentDate,
          row.recordedAt,
          row.type,
          row.purpose,
          row.partyName,
          row.partyType,
          row.amount,
          row.paymentMethod,
          row.bankName,
          row.senderUpiId,
          row.chequeNumber,
          row.transactionRefId,
          row.notes,
          row.proofOfPayment,
        ].map(csvEscape).join(','),
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `zakat_transactions_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    setShowExportOptions(false);
    toast.success('CSV exported successfully');
  };

  const exportToJSON = () => {
    const dataStr = JSON.stringify(buildZakatExportRows(), null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `zakat_transactions_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    setShowExportOptions(false);
    toast.success('JSON exported successfully');
  };

  const matchesSearchFilter = (transaction: ZakatTransaction) => {
    if (!searchTerm) return true;

    const searchLower = searchTerm.toLowerCase();
    const name = transaction.type === 'collection' ? transaction.donorName : transaction.recipientName;
    const normalizedPurpose = (transaction.purpose || 'Zakat').toLowerCase();

    return name?.toLowerCase().includes(searchLower) ||
      normalizedPurpose.includes(searchLower) ||
      transaction.transactionRefId?.includes(searchTerm) ||
      transaction.chequeNumber?.includes(searchTerm) ||
      transaction.notes?.toLowerCase().includes(searchLower);
  };

  const typeAndSearchFiltered = zakatTransactions.filter((transaction) => {
    if (filterType !== 'all' && transaction.type !== filterType) return false;
    return matchesSearchFilter(transaction);
  });

  const purposeCounts = {
    all: typeAndSearchFiltered.length,
    zakat: typeAndSearchFiltered.filter((transaction) => (transaction.purpose || 'Zakat') === 'Zakat').length,
    sadaqah: typeAndSearchFiltered.filter((transaction) => transaction.purpose === 'Sadaqah').length,
  };

  // Filter transactions
  const filteredTransactions = typeAndSearchFiltered.filter((transaction) => {
    if (filterPurpose === 'all') return true;
    return (transaction.purpose || 'Zakat') === filterPurpose;
  });

  useEffect(() => {
    fetchZakatData();
  }, []);

  const canDelete = isAdmin && showDelete;
  const canExport = isAdmin && showExport;
  const canViewStats = isAdmin && showStats;
  const visibleIds = filteredTransactions.map((t) => t._id);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds.includes(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((selectedId) => selectedId !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  useEffect(() => {
    const indeterminate = selectedVisibleCount > 0 && !allVisibleSelected;
    if (selectAllDesktopRef.current) selectAllDesktopRef.current.indeterminate = indeterminate;
    if (selectAllMobileRef.current) selectAllMobileRef.current.indeterminate = indeterminate;
  }, [selectedVisibleCount, allVisibleSelected]);

  // Get payment details display
  const getPaymentDetails = (t: ZakatTransaction) => {
    const details: string[] = [];
    if (t.bankName) details.push(t.bankName);
    if (t.senderUpiId) details.push(`UPI: ${t.senderUpiId}`);
    if (t.chequeNumber) details.push(`Cheque: ${t.chequeNumber}`);
    if (t.transactionRefId) details.push(`Ref: ${t.transactionRefId}`);
    return details.join(' • ') || t.paymentMethod;
  };

  // Handle proof preview click
  const getProofUrl = async (transactionId: string): Promise<string> => {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_URL}/zakat/payment/${transactionId}/proof-url`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json();
    if (!response.ok || !payload.data?.url) {
      throw new Error(payload.message || 'Failed to load proof');
    }
    return resolveBackendUrl(payload.data.url);
  };

  const handleProofClick = async (e: React.MouseEvent, transactionId: string) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const proofUrl = await getProofUrl(transactionId);
      setPreviewProofPath(proofUrl);
      setPreviewProofId(transactionId);
      setClickedProofPath(proofUrl);
      setShowProofPreview(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load proof');
    }
  };

  const handleProofClose = () => {
    setShowProofPreview(false);
    setClickedProofPath(null);
    setPreviewProofId(null);
  };

  // Download proof file
  const handleDownloadProof = async (transactionId: string) => {
    try {
      const proofUrl = await getProofUrl(transactionId);
      const response = await fetch(proofUrl);
      if (!response.ok) throw new Error('Failed to download proof');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = new URL(proofUrl, window.location.origin).pathname.split('/').pop() || 'proof-document';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Download started');
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to download file');
    }
  };

  // Close preview when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showProofPreview && clickedProofPath) {
        handleProofClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showProofPreview, clickedProofPath]);

  return (
    <div className="space-y-6">
      {/* Header */}
      {showHeader && (
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Zakat Collection Management</h2>
            <p className="text-sm text-gray-500 mt-1">Manage Zakat and Sadaqah collections and spending</p>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          )}
        </div>
      )}

      {/* Stats Cards - Admin Only */}
      {canViewStats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-5">
          <div className="bg-white p-4 sm:p-5 rounded-xl shadow-md border-l-4 border-green-500 hover:shadow-lg transition-shadow">
            <div className="flex justify-between items-center gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-500 flex items-center gap-1.5">
                  <ArrowUpIcon className="h-4 w-4 text-green-600 shrink-0" />
                  Zakat Collected
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-green-700 mt-1.5 truncate">
                  ₹{zakatStats.zakat.collected.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-green-100 rounded-full flex items-center justify-center shrink-0">
                <ArrowUpOnSquareIcon className="h-5 w-5 sm:h-7 sm:w-7 text-green-600" />
              </div>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-xl shadow-md border-l-4 border-red-500 hover:shadow-lg transition-shadow">
            <div className="flex justify-between items-center gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-500 flex items-center gap-1.5">
                  <ArrowDownIcon className="h-4 w-4 text-red-600 shrink-0" />
                  Zakat Spent
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-red-700 mt-1.5 truncate">
                  ₹{zakatStats.zakat.spent.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-red-100 rounded-full flex items-center justify-center shrink-0">
                <ArrowDownOnSquareIcon className="h-5 w-5 sm:h-7 sm:w-7 text-red-600" />
              </div>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-xl shadow-md border-l-4 border-blue-500 hover:shadow-lg transition-shadow">
            <div className="flex justify-between items-center gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-500 flex items-center gap-1.5">
                  <CurrencyRupeeIcon className="h-4 w-4 text-blue-600 shrink-0" />
                  Zakat Current Balance
                </p>
                <p className={`text-2xl sm:text-3xl font-bold mt-1.5 truncate ${
                  zakatStats.zakat.currentBalance >= 0 ? 'text-blue-700' : 'text-red-700'
                }`}>
                  ₹{zakatStats.zakat.currentBalance.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
                <CurrencyRupeeIcon className="h-5 w-5 sm:h-7 sm:w-7 text-blue-600" />
              </div>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-xl shadow-md border-l-4 border-emerald-500 hover:shadow-lg transition-shadow">
            <div className="flex justify-between items-center gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-500 flex items-center gap-1.5">
                  <ArrowUpIcon className="h-4 w-4 text-emerald-600 shrink-0" />
                  Sadaqah Collected
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-emerald-700 mt-1.5 truncate">
                  ₹{zakatStats.sadaqah.collected.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-emerald-100 rounded-full flex items-center justify-center shrink-0">
                <ArrowUpOnSquareIcon className="h-5 w-5 sm:h-7 sm:w-7 text-emerald-600" />
              </div>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-xl shadow-md border-l-4 border-orange-500 hover:shadow-lg transition-shadow">
            <div className="flex justify-between items-center gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-500 flex items-center gap-1.5">
                  <ArrowDownIcon className="h-4 w-4 text-orange-600 shrink-0" />
                  Sadaqah Spent
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-orange-700 mt-1.5 truncate">
                  ₹{zakatStats.sadaqah.spent.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-orange-100 rounded-full flex items-center justify-center shrink-0">
                <ArrowDownOnSquareIcon className="h-5 w-5 sm:h-7 sm:w-7 text-orange-600" />
              </div>
            </div>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-xl shadow-md border-l-4 border-cyan-500 hover:shadow-lg transition-shadow">
            <div className="flex justify-between items-center gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-500 flex items-center gap-1.5">
                  <CurrencyRupeeIcon className="h-4 w-4 text-cyan-600 shrink-0" />
                  Sadaqah Current Balance
                </p>
                <p className={`text-2xl sm:text-3xl font-bold mt-1.5 truncate ${
                  zakatStats.sadaqah.currentBalance >= 0 ? 'text-cyan-700' : 'text-red-700'
                }`}>
                  ₹{zakatStats.sadaqah.currentBalance.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="w-11 h-11 sm:w-14 sm:h-14 bg-cyan-100 rounded-full flex items-center justify-center shrink-0">
                <CurrencyRupeeIcon className="h-5 w-5 sm:h-7 sm:w-7 text-cyan-600" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Donor Summary Section */}
      {isAdmin && showDonorSummary && <DonorSummary limit={5} />}

      {/* Action Buttons + Controls */}
      {((isAdmin && showRecordButtons) || showFilters || canExport) && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 min-w-0">
          {isAdmin && showRecordButtons && (
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowCollectionModal(true)}
                className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs sm:text-sm bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl hover:from-emerald-700 hover:to-teal-700 transition-all font-semibold shadow-sm hover:shadow-md active:scale-95"
              >
                <ArrowUpOnSquareIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">Record Collection</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSpendingModal(true)}
                className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs sm:text-sm bg-gradient-to-r from-red-600 to-orange-600 text-white rounded-xl hover:from-red-700 hover:to-orange-700 transition-all font-semibold shadow-sm hover:shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={(zakatStats.zakat.currentBalance + zakatStats.sadaqah.currentBalance) <= 0}
              >
                <ArrowDownOnSquareIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">Record Spending</span>
              </button>
            </div>
          )}

          <div className="hidden sm:block sm:flex-1" />

          {/* Filters */}
          {showFilters && (
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto min-w-0">
              <div className="grid grid-cols-3 sm:flex sm:items-center gap-1 bg-white rounded-xl border border-gray-200 p-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setFilterType('all')}
                  className={`px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-center whitespace-nowrap ${
                    filterType === 'all' ? 'bg-emerald-100 text-emerald-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  All Types
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType('collection')}
                  className={`px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-center whitespace-nowrap ${
                    filterType === 'collection' ? 'bg-green-100 text-green-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  Collections
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType('spending')}
                  className={`px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-center whitespace-nowrap ${
                    filterType === 'spending' ? 'bg-red-100 text-red-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  Spending
                </button>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 bg-white rounded-xl border border-gray-200 p-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setFilterPurpose('all')}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-center whitespace-nowrap ${
                    filterPurpose === 'all' ? 'bg-emerald-100 text-emerald-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  All Purposes ({purposeCounts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterPurpose('Zakat')}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-center whitespace-nowrap ${
                    filterPurpose === 'Zakat' ? 'bg-emerald-100 text-emerald-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  Zakat ({purposeCounts.zakat})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterPurpose('Sadaqah')}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors text-center whitespace-nowrap ${
                    filterPurpose === 'Sadaqah' ? 'bg-cyan-100 text-cyan-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  Sadaqah ({purposeCounts.sadaqah})
                </button>
              </div>
            </div>
          )}

          {/* Search */}
          <input
            type="text"
            placeholder="Search transactions..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-56 px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />

          {/* Export Dropdown - Admin Only */}
          {canExport && (
            <div className="relative" ref={exportDropdownRef}>
              <button
                onClick={() => setShowExportOptions(!showExportOptions)}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"
              >
                <DocumentArrowDownIcon className="h-5 w-5" />
                Export
              </button>

              {showExportOptions && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg z-20 ring-1 ring-black ring-opacity-5 overflow-hidden">
                  <div className="py-1">
                    <div className="px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                      Export As
                    </div>
                    <button
                      onClick={exportToCSV}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-600 transition-colors"
                    >
                      📊 CSV (Excel)
                    </button>
                    <button
                      onClick={exportToJSON}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-600 transition-colors"
                    >
                      📄 JSON Data
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Transactions Table */}
      <div className="bg-white shadow-md rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex flex-wrap justify-between items-center gap-3 bg-gray-50">
          <div className="flex items-center gap-3">
            {canDelete && filteredTransactions.length > 0 && (
              <label className="md:hidden inline-flex items-center gap-2 text-sm text-gray-600">
                <input
                  ref={selectAllMobileRef}
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAllVisible}
                  className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  aria-label="Select all visible transactions"
                />
                Select all
              </label>
            )}
            <h3 className="text-lg font-semibold text-gray-900">
              Transactions Database
            </h3>
          </div>
          <span className="text-sm text-gray-500">
            Showing {filteredTransactions.length} of {zakatTransactions.length} records
          </span>
        </div>

        {canDelete && selectedIds.length > 0 && (
          <div className="px-6 py-3 border-b border-red-100 bg-red-50 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-red-800">
              {selectedIds.length} transaction{selectedIds.length === 1 ? '' : 's'} selected
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                disabled={isBulkDeleting}
                className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-60"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => void handleBulkDelete()}
                disabled={isBulkDeleting}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60"
              >
                <TrashIcon className="h-4 w-4" />
                {isBulkDeleting ? 'Deleting...' : 'Delete selected'}
              </button>
            </div>
          </div>
        )}
        
        {filteredTransactions.length === 0 ? (
          <div className="p-12 text-center">
            <CurrencyRupeeIcon className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 text-lg">No transactions found</p>
            <p className="text-gray-400 text-sm mt-1">
              {searchTerm ? 'Try adjusting your search or filters' : isAdmin ? 'Start by recording a collection or spending' : 'No transactions available'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-hidden rounded-xl border border-gray-200">
              <table className="w-full table-fixed divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    {canDelete && (
                      <th className="w-10 px-2 py-3 text-left">
                        <input
                          ref={selectAllDesktopRef}
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          aria-label="Select all visible transactions"
                        />
                      </th>
                    )}
                    <th className="w-[6.75rem] px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                    <th className="w-[7.5rem] px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                    <th className="hidden lg:table-cell w-[6.5rem] px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Purpose</th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Party</th>
                    <th className="hidden xl:table-cell w-[9.5rem] px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Payment</th>
                    <th className="w-[6.25rem] px-3 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                    <th className="sticky right-0 z-10 w-[6.5rem] bg-gray-50 px-2 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider shadow-[-6px_0_8px_-6px_rgba(15,23,42,0.18)]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredTransactions.map((t) => (
                    <tr key={t._id} className={`group ${selectedIds.includes(t._id) ? 'bg-emerald-50/70' : ''} hover:bg-gray-50 transition-colors`}>
                      {canDelete && (
                        <td className="px-2 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(t._id)}
                            onChange={() => toggleSelected(t._id)}
                            className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            aria-label={`Select transaction from ${t.type === 'collection' ? t.donorName : t.recipientName}`}
                          />
                        </td>
                      )}
                      <td className="px-3 py-3">
                        <div className="text-sm font-medium text-gray-900">
                          {new Date(t.paymentDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </div>
                        <div className="text-xs text-gray-400">
                          Rec: {t.createdAt ? new Date(t.createdAt).toLocaleDateString('en-IN') : '-'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          t.type === 'collection'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {t.type === 'collection' ? 'Collection' : 'Spending'}
                        </span>
                      </td>
                      <td className="hidden lg:table-cell px-3 py-3">
                        <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          t.purpose === 'Sadaqah' ? 'bg-cyan-100 text-cyan-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {t.purpose || 'Zakat'}
                        </span>
                      </td>
                      <td className="px-3 py-3 min-w-0">
                        <div className="text-sm font-medium text-gray-900 break-words [overflow-wrap:anywhere]">
                          {t.type === 'collection' ? t.donorName : t.recipientName}
                        </div>
                        <div className="text-xs text-gray-500 break-words">
                          {t.type === 'collection' ? t.donorType : t.recipientType}
                        </div>
                      </td>
                      <td className="hidden xl:table-cell px-3 py-3 min-w-0 text-sm text-gray-600">
                        <div className="flex flex-col gap-1 min-w-0">
                          <span className="font-medium">{t.paymentMethod}</span>
                          {getPaymentDetails(t) !== t.paymentMethod && (
                            <span className="text-xs text-gray-500 break-all [overflow-wrap:anywhere]">{getPaymentDetails(t)}</span>
                          )}
                          {t.proofFilePath && isAdmin && (
                            <span
                              onClick={(e) => void handleProofClick(e, t._id)}
                              className="text-xs text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer inline-flex items-center gap-1 font-medium px-2 py-1 bg-emerald-50 rounded-lg hover:bg-emerald-100 transition-colors w-fit"
                            >
                              View Proof
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`px-3 py-3 text-right text-sm font-bold tabular-nums ${
                        t.type === 'collection' ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {t.type === 'collection' ? '+' : '-'}₹{t.amount.toLocaleString('en-IN')}
                      </td>
                      <td className={`sticky right-0 z-10 px-2 py-3 text-right text-sm font-medium shadow-[-6px_0_8px_-6px_rgba(15,23,42,0.18)] ${
                        selectedIds.includes(t._id) ? 'bg-emerald-50' : 'bg-white group-hover:bg-gray-50'
                      }`}>
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => { setViewingTransaction(t); setShowViewModal(true); }}
                            className="text-blue-600 hover:text-blue-900 p-1 hover:bg-blue-50 rounded transition-colors"
                            title="View Details"
                          >
                            <EyeIcon className="h-5 w-5" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                onClick={() => { setEditingTransaction(t); setEditProofFile(null); setEditProofPreview(null); setShowEditModal(true); }}
                                className="text-indigo-600 hover:text-indigo-900 p-1 hover:bg-indigo-50 rounded transition-colors"
                                title="Edit"
                              >
                                <PencilIcon className="h-5 w-5" />
                              </button>
                              {canDelete && (
                                <button
                                  onClick={() => handleDeleteTransaction(t._id)}
                                  className="text-red-600 hover:text-red-900 p-1 hover:bg-red-50 rounded transition-colors"
                                  title="Delete"
                                >
                                  <TrashIcon className="h-5 w-5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden space-y-3 p-3 sm:p-4">
              {filteredTransactions.map((t) => (
                <div
                  key={t._id}
                  className={`bg-white rounded-xl shadow-md border p-4 hover:shadow-lg transition-shadow ${
                    selectedIds.includes(t._id) ? 'border-emerald-300 bg-emerald-50/40' : 'border-gray-200'
                  }`}
                >
                  {/* Header */}
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {canDelete && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(t._id)}
                          onChange={() => toggleSelected(t._id)}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                          aria-label={`Select transaction from ${t.type === 'collection' ? t.donorName : t.recipientName}`}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2.5 py-0.5 inline-flex text-xs font-semibold rounded-full ${
                            t.type === 'collection'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {t.type === 'collection' ? 'Collection' : 'Spending'}
                          </span>
                          <span className={`px-2.5 py-0.5 inline-flex text-xs font-semibold rounded-full ${
                            t.purpose === 'Sadaqah' ? 'bg-cyan-100 text-cyan-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {t.purpose || 'Zakat'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(t.paymentDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </p>
                      </div>
                    </div>
                    <p className={`text-base sm:text-lg font-bold tabular-nums shrink-0 ${
                      t.type === 'collection' ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {t.type === 'collection' ? '+' : '-'}₹{t.amount.toLocaleString('en-IN')}
                    </p>
                  </div>

                  {/* Party Info */}
                  <div className="mb-3 pb-3 border-b border-gray-100">
                    <p className="text-sm font-medium text-gray-900">
                      {t.type === 'collection' ? t.donorName : t.recipientName}
                    </p>
                    <p className="text-xs text-gray-500">
                      {t.type === 'collection' ? t.donorType : t.recipientType}
                    </p>
                  </div>

                  {/* Payment Details */}
                  <div className="mb-3 text-sm">
                    <div className="flex items-center gap-2 text-gray-600 mb-1">
                      <span className="font-medium">{t.paymentMethod}</span>
                    </div>
                    {getPaymentDetails(t) !== t.paymentMethod && (
                      <p className="text-xs text-gray-500">{getPaymentDetails(t)}</p>
                    )}
                    {t.proofFilePath && isAdmin && (
                      <button
                        onClick={(e) => void handleProofClick(e, t._id)}
                        className="text-xs text-emerald-600 hover:text-emerald-700 font-medium mt-1 inline-flex items-center gap-1"
                      >
                        📎 View Proof
                      </button>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                    <button
                      onClick={() => { setViewingTransaction(t); setShowViewModal(true); }}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      <EyeIcon className="h-4 w-4" />
                      View
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          onClick={() => { setEditingTransaction(t); setEditProofFile(null); setEditProofPreview(null); setShowEditModal(true); }}
                          className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
                        >
                          <PencilIcon className="h-4 w-4" />
                          Edit
                        </button>
                        {canDelete && (
                          <button
                            onClick={() => handleDeleteTransaction(t._id)}
                            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                          >
                            <TrashIcon className="h-4 w-4" />
                            Delete
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Record Collection Modal */}
      {showCollectionModal && (
        <RecordCollection 
          onSuccess={fetchZakatData}
          onClose={() => setShowCollectionModal(false)}
        />
      )}

      {/* Record Spending Modal */}
      {showSpendingModal && (
        <RecordSpending 
          purposeBalances={{
            zakat: zakatStats.zakat.currentBalance,
            sadaqah: zakatStats.sadaqah.currentBalance,
          }}
          onSuccess={fetchZakatData}
          onClose={() => setShowSpendingModal(false)}
        />
      )}

      {/* View Transaction Modal */}
      {showViewModal && viewingTransaction && (
        <TransactionViewPanel onClose={() => setShowViewModal(false)}>
          <TransactionAmountHeader
            tone={viewingTransaction.type === 'collection' ? 'in' : 'out'}
            label={viewingTransaction.type === 'collection' ? 'Collection' : 'Spending'}
            amount={`${viewingTransaction.type === 'collection' ? '+' : '-'}₹${viewingTransaction.amount.toLocaleString('en-IN')}`}
          />
          <DetailGrid>
            <DetailTile label="Date">
              {new Date(viewingTransaction.paymentDate).toLocaleDateString('en-IN')}
            </DetailTile>
            <DetailTile label="Payment Method">{viewingTransaction.paymentMethod}</DetailTile>
            <DetailTile label={viewingTransaction.type === 'collection' ? 'Donor' : 'Recipient'}>
              {viewingTransaction.type === 'collection'
                ? viewingTransaction.donorName
                : viewingTransaction.recipientName}
            </DetailTile>
            <DetailTile label="Type">
              {viewingTransaction.type === 'collection'
                ? viewingTransaction.donorType
                : viewingTransaction.recipientType}
            </DetailTile>
            <DetailTile label="Purpose">{viewingTransaction.purpose || 'Zakat'}</DetailTile>
            <DetailTile label="Bank">{viewingTransaction.bankName}</DetailTile>
            <DetailTile label="Sender UPI ID" mono>
              {viewingTransaction.senderUpiId}
            </DetailTile>
            <DetailTile label="Cheque Number">{viewingTransaction.chequeNumber}</DetailTile>
            <DetailTile label="Reference ID" mono>
              {viewingTransaction.transactionRefId}
            </DetailTile>
            <DetailTile label="Recorded">
              {viewingTransaction.createdAt
                ? new Date(viewingTransaction.createdAt).toLocaleDateString('en-IN')
                : '—'}
            </DetailTile>
            <DetailTile label="Notes" full>
              {viewingTransaction.notes}
            </DetailTile>
            {viewingTransaction.proofFilePath && isAdmin ? (
              <DetailTile label="Proof of Payment" full>
                <button
                  type="button"
                  onClick={() => void handleDownloadProof(viewingTransaction._id)}
                  className="inline-flex items-center gap-1 font-medium text-emerald-600 hover:text-emerald-700"
                >
                  <DocumentArrowDownIcon className="h-4 w-4" />
                  Download document
                </button>
              </DetailTile>
            ) : null}
          </DetailGrid>
        </TransactionViewPanel>
      )}

      {/* Edit Transaction Modal */}
      {showEditModal && editingTransaction && isAdmin && (
        <div
          className="fixed inset-0 bg-gray-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 z-[70] overflow-hidden overscroll-contain"
          style={editModalViewportStyle}
          onClick={() => setShowEditModal(false)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full min-w-0 shadow-2xl max-h-[calc(100%-0.5rem)] sm:max-h-[88dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-4 sm:px-6 sm:py-4 border-b bg-white shrink-0">
              <h3 className="text-lg sm:text-xl font-bold text-gray-900 truncate">Edit Transaction</h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 shrink-0"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleUpdateTransaction} className="flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">
              <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6 space-y-4">
              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                  {editingTransaction.type === 'collection' ? 'Donor Name' : 'Recipient Name'}
                </label>
                <input
                  type="text"
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base"
                  value={editingTransaction.type === 'collection' 
                    ? (editingTransaction.donorName || '') 
                    : (editingTransaction.recipientName || '')}
                  onChange={e => setEditingTransaction({
                    ...editingTransaction,
                    [editingTransaction.type === 'collection' ? 'donorName' : 'recipientName']: e.target.value
                  })}
                />
              </div>

              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Amount</label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base"
                  value={editingTransaction.amount}
                  onChange={e => setEditingTransaction({...editingTransaction, amount: parseFloat(e.target.value) || 0})}
                />
              </div>

              <div className="min-w-0 max-w-full">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Payment Date</label>
                <input
                  type="date"
                  className="w-full min-w-0 max-w-full box-border overflow-hidden px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base"
                  value={new Date(editingTransaction.paymentDate).toISOString().split('T')[0]}
                  onChange={e => setEditingTransaction({...editingTransaction, paymentDate: e.target.value})}
                />
              </div>

              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Payment Method</label>
                <select
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base"
                  value={editingTransaction.paymentMethod}
                  onChange={e => setEditingTransaction({...editingTransaction, paymentMethod: e.target.value})}
                >
                  <option>Bank Transfer</option>
                  <option>UPI Transfer</option>
                  <option>Cash</option>
                  <option>Cheque</option>
                  <option>QR Scanner</option>
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Purpose</label>
                <select
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base"
                  value={editingTransaction.purpose || 'Zakat'}
                  onChange={e => setEditingTransaction({ ...editingTransaction, purpose: e.target.value as 'Zakat' | 'Sadaqah' })}
                >
                  <option value="Zakat">Zakat</option>
                  <option value="Sadaqah">Sadaqah</option>
                </select>
              </div>

              {(editingTransaction.paymentMethod === 'Bank Transfer' ||
                editingTransaction.paymentMethod === 'UPI Transfer' ||
                editingTransaction.paymentMethod === 'QR Scanner') && (
                <BankNameField
                  compact
                  required={editingTransaction.paymentMethod === 'Bank Transfer'}
                  value={editingTransaction.bankName || ''}
                  onChange={(value) => setEditingTransaction({ ...editingTransaction, bankName: value })}
                  tone="emerald"
                />
              )}

              {editingTransaction.paymentMethod === 'UPI Transfer' && (
                <div className="min-w-0">
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Sender UPI ID</label>
                  <input
                    type="text"
                    placeholder={UPI_ID_PLACEHOLDER}
                    className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base"
                    value={editingTransaction.senderUpiId || ''}
                    onChange={e => setEditingTransaction({...editingTransaction, senderUpiId: e.target.value})}
                  />
                </div>
              )}

              {editingTransaction.paymentMethod === 'Cheque' && (
                <div className="min-w-0">
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Cheque Number</label>
                  <input
                    type="text"
                    className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm sm:text-base"
                    value={editingTransaction.chequeNumber || ''}
                    onChange={e => setEditingTransaction({...editingTransaction, chequeNumber: e.target.value})}
                  />
                </div>
              )}

              {(editingTransaction.paymentMethod === 'UPI Transfer' || editingTransaction.paymentMethod === 'QR Scanner') && (
                <div className="min-w-0">
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Transaction Ref ID (Min 6 Digits)</label>
                  <input
                    type="text"
                    pattern="\d{6,}"
                    className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 font-mono text-sm sm:text-base"
                    value={editingTransaction.transactionRefId || ''}
                    onChange={e => setEditingTransaction({
                      ...editingTransaction,
                      transactionRefId: e.target.value.replace(/\D/g, '')
                    })}
                  />
                </div>
              )}

              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  rows={3}
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 resize-none text-sm sm:text-base"
                  value={editingTransaction.notes || ''}
                  onChange={e => setEditingTransaction({...editingTransaction, notes: e.target.value})}
                />
              </div>

              {/* Proof of Payment Upload / Replace */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Proof of Payment</label>
                
                {/* Show existing proof if present and no new file selected */}
                {editingTransaction.proofFilePath && !editProofPreview && (
                  <div className="mb-2 p-3 bg-gray-50 rounded-xl border border-gray-200 relative">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <DocumentArrowDownIcon className="w-5 h-5 text-emerald-600" />
                        <span className="text-sm text-gray-700 font-medium">Existing proof uploaded</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void getProofUrl(editingTransaction._id)
                            .then((url) => {
                              setPreviewProofPath(url);
                              setPreviewProofId(editingTransaction._id);
                              setShowProofPreview(true);
                            })
                            .catch((error) => toast.error(error instanceof Error ? error.message : 'Failed to load proof'));
                        }}
                        className="text-xs text-emerald-600 hover:text-emerald-700 font-medium hover:underline"
                      >
                        View
                      </button>
                    </div>
                    {/* Red cross to remove existing proof */}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTransaction({ ...editingTransaction, proofFilePath: undefined });
                        toast.success('Proof marked for removal. Click Save to confirm.');
                      }}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 shadow"
                      title="Remove proof"
                    >
                      <XMarkIcon className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* New file preview */}
                {editProofPreview && (
                  <div className="mb-2 relative">
                    {editProofPreview.startsWith('data:image') ? (
                      <img src={editProofPreview} alt="New proof" className="max-h-32 mx-auto rounded-lg border" />
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                        <DocumentArrowDownIcon className="w-5 h-5 text-emerald-600" />
                        <span className="text-sm text-emerald-700 font-medium">{editProofFile?.name}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => { setEditProofFile(null); setEditProofPreview(null); }}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 shadow"
                    >
                      <XMarkIcon className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <input
                  type="file"
                  id="edit-proof-upload"
                  accept="image/jpeg,image/jpg,image/png,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (file.size > MAX_UPLOAD_SIZE_BYTES) {
                        toast.error('File must be 2MB or smaller');
                        e.target.value = '';
                        return;
                      }

                      try {
                        const finalFile = file.type.startsWith('image/') ? await optimizeImageForUpload(file) : file;
                        setEditProofFile(finalFile);
                        const previewData = await readFileAsDataUrl(finalFile);
                        setEditProofPreview(previewData);
                      } catch (error) {
                        console.error('Proof optimization failed:', error);
                        toast.error('Failed to process file. Please try again.');
                        e.target.value = '';
                      }
                    }
                  }}
                />
                <label
                  htmlFor="edit-proof-upload"
                  className="inline-flex items-center gap-2 px-4 py-2 border border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-emerald-400 hover:bg-emerald-50 transition-colors text-sm text-gray-600 hover:text-emerald-700"
                >
                  <ArrowUpOnSquareIcon className="w-4 h-4" />
                  {editingTransaction.proofFilePath ? 'Replace Proof' : 'Upload Proof'}
                </label>
                <p className="text-xs text-gray-500 mt-1">JPEG, PNG, or PDF. Max 2MB.</p>
              </div>
              </div>

              <div className="shrink-0 border-t border-gray-200 bg-gray-50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-row gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 px-4 py-2.5 border border-gray-300 bg-white text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium text-sm sm:text-base"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors font-medium text-sm sm:text-base"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Proof Preview Popup */}
      {showProofPreview && previewProofPath && (
        <div className="fixed inset-0 z-[99] bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain" onClick={handleProofClose}>
          <div
            className="bg-white rounded-2xl shadow-2xl border border-emerald-200 overflow-hidden relative w-full max-w-3xl max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Close Button */}
            <div className="bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3.5 sm:px-6 sm:py-4 flex justify-between items-center shrink-0">
              <p className="text-white text-base sm:text-lg font-bold truncate">Proof of Payment</p>
              <button
                type="button"
                onClick={handleProofClose}
                className="text-white hover:bg-white/20 rounded-full p-1.5 transition-colors shrink-0"
                aria-label="Close proof preview"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>
            
            {/* Content */}
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 bg-white">
              {previewProofPath.toLowerCase().includes('.pdf') ? (
                <div className="flex flex-col items-center justify-center py-8 sm:py-12">
                  <DocumentArrowDownIcon className="w-20 h-20 sm:w-28 sm:h-28 text-emerald-500 mb-4" />
                  <p className="text-xl sm:text-2xl text-gray-700 font-bold text-center">PDF Document</p>
                  <p className="text-sm sm:text-base text-gray-500 text-center mt-2">Tap below to download the proof document</p>
                  <button
                    type="button"
                    onClick={() => previewProofId && void handleDownloadProof(previewProofId)}
                    className="mt-6 px-6 py-3 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors text-base font-semibold inline-flex items-center gap-2 shadow-lg"
                  >
                    <DocumentArrowDownIcon className="w-5 h-5" />
                    Download PDF
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center">
                  <img
                    src={previewProofPath}
                    alt="Proof of Payment"
                    className="w-full h-auto max-h-[65dvh] rounded-xl shadow-md object-contain"
                  />
                </div>
              )}
            </div>
            
            {/* Footer */}
            <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gray-50 border-t border-gray-200 flex flex-wrap justify-between items-center gap-2">
              <p className="text-xs sm:text-sm text-gray-600 font-medium">Tap outside or close to dismiss</p>
              <button
                type="button"
                onClick={() => {
                  if (previewProofId) void handleDownloadProof(previewProofId);
                }}
                className="text-sm sm:text-base text-emerald-700 hover:text-emerald-800 font-semibold inline-flex items-center gap-2 bg-emerald-50 px-4 py-2 rounded-xl hover:bg-emerald-100 transition-colors"
              >
                <DocumentArrowDownIcon className="w-5 h-5" />
                Download
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ZakatManagement;
