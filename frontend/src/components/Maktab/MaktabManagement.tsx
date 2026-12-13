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
import {
  EMPTY_MAKTAB_BY_CATEGORY,
  getMaktabCategoryMeta,
  MAKTAB_FUND_CATEGORIES,
  MAKTAB_FUND_CATEGORY_META,
  normalizeMaktabFundCategory,
  type MaktabByCategoryStats,
  type MaktabFundCategory,
} from '../../utils/maktabCategories';
import RecordMaktabCollection from './RecordMaktabCollection';
import RecordMaktabSpending from './RecordMaktabSpending';
import MaktabContributorSummary from './MaktabContributorSummary';
import {
  DetailGrid,
  DetailTile,
  TransactionAmountHeader,
  TransactionViewPanel,
} from '../Funds/TransactionViewPanel';
import BankNameField from '../Funds/BankNameField';
import { useMobileModalViewport } from '../../hooks/useMobileModalViewport';


type SpendingCategory = 'Teacher Salary' | 'Books/Stationery' | 'Uniform' | 'Rent' | 'Utilities' | 'Other';

interface MaktabTransaction {
  _id: string;
  type: 'collection' | 'spending';
  fundCategory?: MaktabFundCategory;
  contributorId?: {
    _id: string;
    name: string;
    type: string;
    totalContributed: number;
  };
  contributorName?: string;
  contributorType?: string;
  contributionFrequency?: 'One-time' | 'Monthly';
  recipientName?: string;
  recipientType?: string;
  category?: SpendingCategory;
  studentCount?: number;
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

interface MaktabStats {
  totalCollected: number;
  totalSpent: number;
  currentBalance: number;
  byCategory?: MaktabByCategoryStats;
}

interface MaktabManagementProps {
  onClose?: () => void;
  showStats?: boolean;
  showExport?: boolean;
  showDelete?: boolean;
  showContributorSummary?: boolean;
  showRecordButtons?: boolean;
  showFilters?: boolean;
  showHeader?: boolean;
}

const SPENDING_CATEGORIES: SpendingCategory[] = [
  'Teacher Salary',
  'Books/Stationery',
  'Uniform',
  'Rent',
  'Utilities',
  'Other',
];

const MaktabManagement: React.FC<MaktabManagementProps> = ({
  onClose,
  showStats = true,
  showExport = true,
  showDelete = true,
  showContributorSummary = true,
  showRecordButtons = true,
  showFilters = true,
  showHeader = true
}) => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole(['superadmin', 'manager']);

  const [maktabStats, setMaktabStats] = useState<MaktabStats>({
    totalCollected: 0,
    totalSpent: 0,
    currentBalance: 0,
    byCategory: EMPTY_MAKTAB_BY_CATEGORY,
  });
  const [maktabTransactions, setMaktabTransactions] = useState<MaktabTransaction[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<MaktabTransaction | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [viewingTransaction, setViewingTransaction] = useState<MaktabTransaction | null>(null);
  const [showProofPreview, setShowProofPreview] = useState(false);
  const [previewProofPath, setPreviewProofPath] = useState('');
  const [previewProofId, setPreviewProofId] = useState<string | null>(null);
  const [clickedProofPath, setClickedProofPath] = useState<string | null>(null);

  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [showSpendingModal, setShowSpendingModal] = useState(false);
  const [editProofFile, setEditProofFile] = useState<File | null>(null);
  const [editProofPreview, setEditProofPreview] = useState<string | null>(null);
  const editModalViewportStyle = useMobileModalViewport(Boolean(showEditModal && editingTransaction && isAdmin));

  const [filterType, setFilterType] = useState<'all' | 'collection' | 'spending'>('all');
  const [filterFundCategory, setFilterFundCategory] = useState<'all' | MaktabFundCategory>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | SpendingCategory>('all');
  const [filterFrequency, setFilterFrequency] = useState<'all' | 'One-time' | 'Monthly'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const [showExportOptions, setShowExportOptions] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);
  const selectAllDesktopRef = useRef<HTMLInputElement>(null);
  const selectAllMobileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target as Node)) {
        setShowExportOptions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchMaktabData = async () => {
    try {
      const token = localStorage.getItem('token');
      const [statsRes, transRes] = await Promise.all([
        fetch(`${API_URL}/maktab/stats`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${API_URL}/maktab/payments?limit=1000`, {
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ]);

      const statsData = await statsRes.json();
      const transData = await transRes.json();

      if (statsData.status === 'success') {
        setMaktabStats(statsData.data);
      }
      if (transData.status === 'success') {
        setMaktabTransactions(transData.data.payments);
      }
    } catch (error) {
      console.error(error);
      toast.error('Failed to load Maktab data');
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this transaction? This action cannot be undone.')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/maktab/payment/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (data.status === 'success') {
        toast.success('Transaction deleted successfully');
        setSelectedIds((prev) => prev.filter((selectedId) => selectedId !== id));
        fetchMaktabData();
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
      const response = await fetch(`${API_URL}/maktab/payments/bulk-delete`, {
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
        fetchMaktabData();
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
      formData.append('fundCategory', normalizeMaktabFundCategory(editingTransaction.fundCategory));
      formData.append('amount', editingTransaction.amount.toString());
      formData.append('paymentDate', new Date(editingTransaction.paymentDate).toISOString().split('T')[0]);
      formData.append('paymentMethod', editingTransaction.paymentMethod);

      if (editingTransaction.type === 'collection') {
        formData.append('contributorName', editingTransaction.contributorName || '');
        formData.append('contributorType', editingTransaction.contributorType || 'Individual');
        formData.append('contributionFrequency', editingTransaction.contributionFrequency || 'One-time');
      } else {
        formData.append('recipientName', editingTransaction.recipientName || '');
        formData.append('recipientType', editingTransaction.recipientType || 'Teacher');
        formData.append('category', editingTransaction.category || 'Other');
        if (editingTransaction.studentCount !== undefined && editingTransaction.studentCount !== null) {
          formData.append('studentCount', editingTransaction.studentCount.toString());
        }
      }

      if (editingTransaction.bankName) formData.append('bankName', editingTransaction.bankName);
      if (editingTransaction.senderUpiId) formData.append('senderUpiId', editingTransaction.senderUpiId.trim());
      if (editingTransaction.chequeNumber) formData.append('chequeNumber', editingTransaction.chequeNumber);
      if (editingTransaction.transactionRefId) formData.append('transactionRefId', editingTransaction.transactionRefId);
      if (editingTransaction.notes) formData.append('notes', editingTransaction.notes);
      if (editProofFile) formData.append('proofOfPayment', editProofFile);
      if (!editingTransaction.proofFilePath && !editProofFile) {
        formData.append('removeProof', 'true');
      }

      const response = await fetch(`${API_URL}/maktab/payment/${editingTransaction._id}`, {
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
        fetchMaktabData();
        window.dispatchEvent(new CustomEvent('funds-data-changed'));
      } else {
        toast.error(data.message || 'Update failed');
      }
    } catch (error) {
      toast.error('Update failed');
    }
  };

  const csvEscape = (value: unknown): string => {
    const text = value == null ? '' : String(value);
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  const buildMaktabExportRows = () =>
    maktabTransactions.map((t) => {
      const isCollection = t.type === 'collection';
      const proofStatus = t.proofFilePath ? 'Image is present' : 'No';
      return {
        paymentDate: t.paymentDate
          ? new Date(t.paymentDate).toLocaleDateString('en-CA')
          : '',
        recordedAt: t.createdAt
          ? new Date(t.createdAt).toLocaleString('en-IN')
          : '',
        type: isCollection ? 'Contribution' : 'Spending',
        fundCategory: normalizeMaktabFundCategory(t.fundCategory),
        partyName: isCollection ? (t.contributorName || '') : (t.recipientName || ''),
        partyType: isCollection ? (t.contributorType || '') : (t.recipientType || ''),
        frequency: isCollection ? (t.contributionFrequency || 'One-time') : '',
        category: !isCollection ? (t.category || 'Other') : '',
        studentsSupported: !isCollection && t.studentCount != null ? t.studentCount : '',
        amount: t.amount,
        paymentMethod: t.paymentMethod || '',
        bankName: t.bankName || '',
        senderUpiId: t.senderUpiId || '',
        chequeNumber: t.chequeNumber || '',
        transactionRefId: t.transactionRefId || '',
        notes: t.notes || '',
        proofOfPayment: proofStatus,
      };
    });

  const exportToCSV = () => {
    const rows = buildMaktabExportRows();
    const headers = [
      'Payment Date',
      'Recorded At',
      'Type',
      'Fund Category',
      'Party Name',
      'Party Type',
      'Frequency',
      'Category',
      'Students Supported',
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
          row.fundCategory,
          row.partyName,
          row.partyType,
          row.frequency,
          row.category,
          row.studentsSupported,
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
    link.download = `maktab_transactions_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    setShowExportOptions(false);
    toast.success('CSV exported successfully');
  };

  const exportToJSON = () => {
    const exportData = buildMaktabExportRows();
    const dataStr = JSON.stringify(exportData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `maktab_transactions_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    setShowExportOptions(false);
    toast.success('JSON exported successfully');
  };

  // Listen for export events from the Funds Management header
  useEffect(() => {
    const handleExportCSV = () => exportToCSV();
    const handleExportJSON = () => exportToJSON();

    window.addEventListener('export-maktab-csv', handleExportCSV);
    window.addEventListener('export-maktab-json', handleExportJSON);

    return () => {
      window.removeEventListener('export-maktab-csv', handleExportCSV);
      window.removeEventListener('export-maktab-json', handleExportJSON);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maktabTransactions]);

  const matchesSearchFilter = (transaction: MaktabTransaction) => {
    if (!searchTerm) return true;

    const searchLower = searchTerm.toLowerCase();
    const name = transaction.type === 'collection' ? transaction.contributorName : transaction.recipientName;
    const tag = transaction.type === 'collection'
      ? (transaction.contributionFrequency || '')
      : (transaction.category || '');
    const fundCategory = normalizeMaktabFundCategory(transaction.fundCategory);

    return name?.toLowerCase().includes(searchLower) ||
      fundCategory.toLowerCase().includes(searchLower) ||
      tag.toLowerCase().includes(searchLower) ||
      transaction.transactionRefId?.includes(searchTerm) ||
      transaction.chequeNumber?.includes(searchTerm) ||
      transaction.notes?.toLowerCase().includes(searchLower);
  };

  const typeAndSearchFiltered = maktabTransactions.filter((transaction) => {
    if (filterType !== 'all' && transaction.type !== filterType) return false;
    if (
      filterFundCategory !== 'all' &&
      normalizeMaktabFundCategory(transaction.fundCategory) !== filterFundCategory
    ) {
      return false;
    }
    if (filterFrequency !== 'all') {
      if (transaction.type !== 'collection') return false;
      if ((transaction.contributionFrequency || 'One-time') !== filterFrequency) return false;
    }
    return matchesSearchFilter(transaction);
  });

  const filteredTransactions = typeAndSearchFiltered.filter((transaction) => {
    if (filterCategory === 'all') return true;
    if (transaction.type !== 'spending') return false;
    return (transaction.category || 'Other') === filterCategory;
  });

  const fundCategoryCounts = MAKTAB_FUND_CATEGORIES.reduce(
    (acc, category) => {
      acc[category] = maktabTransactions.filter(
        (t) => normalizeMaktabFundCategory(t.fundCategory) === category
      ).length;
      return acc;
    },
    {} as Record<MaktabFundCategory, number>
  );

  useEffect(() => {
    fetchMaktabData();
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

  const getPaymentDetails = (t: MaktabTransaction) => {
    const details: string[] = [];
    if (t.bankName) details.push(t.bankName);
    if (t.senderUpiId) details.push(`UPI: ${t.senderUpiId}`);
    if (t.chequeNumber) details.push(`Cheque: ${t.chequeNumber}`);
    if (t.transactionRefId) details.push(`Ref: ${t.transactionRefId}`);
    return details.join(' • ') || t.paymentMethod;
  };

  const getProofUrl = async (transactionId: string): Promise<string> => {
    const token = localStorage.getItem('token');
    const response = await fetch(`${API_URL}/maktab/payment/${transactionId}/proof-url`, {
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

  useEffect(() => {
    const handleClickOutside = () => {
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
            <h2 className="text-2xl font-bold text-gray-900">Maktab Collection Management</h2>
            <p className="text-sm text-gray-500 mt-1">Manage maktab contributions and expenses (teacher salary, books, etc.)</p>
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
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
            <div className="bg-white p-5 sm:p-6 rounded-xl shadow-md border-l-4 border-green-500 hover:shadow-lg transition-shadow">
              <div className="flex justify-between items-center gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-500 flex items-center gap-2">
                    <ArrowUpIcon className="h-4 w-4 text-green-600 shrink-0" />
                    Total Collected
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold text-green-700 mt-2 truncate">
                    ₹{maktabStats.totalCollected.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="w-12 h-12 sm:w-14 sm:h-14 bg-green-100 rounded-full flex items-center justify-center shrink-0">
                  <ArrowUpOnSquareIcon className="h-6 w-6 sm:h-7 sm:w-7 text-green-600" />
                </div>
              </div>
            </div>

            <div className="bg-white p-5 sm:p-6 rounded-xl shadow-md border-l-4 border-red-500 hover:shadow-lg transition-shadow">
              <div className="flex justify-between items-center gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-500 flex items-center gap-2">
                    <ArrowDownIcon className="h-4 w-4 text-red-600 shrink-0" />
                    Total Spent
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold text-red-700 mt-2 truncate">
                    ₹{maktabStats.totalSpent.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="w-12 h-12 sm:w-14 sm:h-14 bg-red-100 rounded-full flex items-center justify-center shrink-0">
                  <ArrowDownOnSquareIcon className="h-6 w-6 sm:h-7 sm:w-7 text-red-600" />
                </div>
              </div>
            </div>

            <div className="bg-white p-5 sm:p-6 rounded-xl shadow-md border-l-4 border-indigo-500 hover:shadow-lg transition-shadow md:col-span-2 xl:col-span-1">
              <div className="flex justify-between items-center gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-500 flex items-center gap-2">
                    <CurrencyRupeeIcon className="h-4 w-4 text-indigo-600 shrink-0" />
                    Current Balance
                  </p>
                  <p className={`text-2xl sm:text-3xl font-bold mt-2 truncate ${
                    maktabStats.currentBalance >= 0 ? 'text-indigo-700' : 'text-red-700'
                  }`}>
                    ₹{maktabStats.currentBalance.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="w-12 h-12 sm:w-14 sm:h-14 bg-indigo-100 rounded-full flex items-center justify-center shrink-0">
                  <CurrencyRupeeIcon className="h-6 w-6 sm:h-7 sm:w-7 text-indigo-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Per-Category Breakdown (Zakat, Sadaqah, Interest, Other) */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {MAKTAB_FUND_CATEGORY_META.map((cat) => {
              const bucket = (maktabStats.byCategory || EMPTY_MAKTAB_BY_CATEGORY)[cat.key];
              return (
                <div
                  key={cat.value}
                  className={`bg-white p-3.5 sm:p-4 rounded-xl shadow-sm border border-gray-100 border-l-4 ${cat.cardBorderClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-gray-800">{cat.label}</span>
                    <span className={`text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-full border ${cat.pillBgClass}`}>
                      Maktab
                    </span>
                  </div>
                  <p className={`text-lg sm:text-xl font-extrabold mt-1.5 ${
                    bucket.currentBalance >= 0 ? cat.textClass : 'text-red-600'
                  }`}>
                    ₹{bucket.currentBalance.toLocaleString('en-IN')}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs text-gray-500">
                    <span className="text-green-700 font-medium">In: ₹{bucket.collected.toLocaleString('en-IN')}</span>
                    <span className="text-red-600 font-medium">Out: ₹{bucket.spent.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Contributor Summary Section */}
      {isAdmin && showContributorSummary && <MaktabContributorSummary limit={5} />}

      {/* Action Buttons + Controls */}
      {((isAdmin && showRecordButtons) || showFilters || canExport) && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 min-w-0">
          {isAdmin && showRecordButtons && (
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowCollectionModal(true)}
                className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2.5 text-xs sm:text-sm bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl hover:from-indigo-700 hover:to-violet-700 transition-all font-semibold shadow-sm hover:shadow-md active:scale-95"
              >
                <ArrowUpOnSquareIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">Record Contribution</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSpendingModal(true)}
                className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2.5 text-xs sm:text-sm bg-gradient-to-r from-red-600 to-orange-600 text-white rounded-xl hover:from-red-700 hover:to-orange-700 transition-all font-semibold shadow-sm hover:shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={maktabStats.currentBalance <= 0}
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
                    filterType === 'all' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-600 hover:bg-gray-100'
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
                  Contributions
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

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-white rounded-xl border border-gray-200 p-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setFilterFundCategory('all')}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap text-center ${
                    filterFundCategory === 'all' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  All Funds ({maktabTransactions.length})
                </button>
                {MAKTAB_FUND_CATEGORY_META.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setFilterFundCategory(cat.value)}
                    className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap text-center ${
                      filterFundCategory === cat.value
                        ? cat.pillBgClass
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {cat.label} ({fundCategoryCounts[cat.value]})
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                <select
                  value={filterFrequency}
                  onChange={(e) => setFilterFrequency(e.target.value as 'all' | 'One-time' | 'Monthly')}
                  className="w-full sm:w-auto min-w-0 px-3 py-2 border border-gray-300 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                >
                  <option value="all">All Frequencies</option>
                  <option value="One-time">One-time</option>
                  <option value="Monthly">Monthly</option>
                </select>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as 'all' | SpendingCategory)}
                  className="w-full sm:w-auto min-w-0 px-3 py-2 border border-gray-300 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                >
                  <option value="all">All Categories</option>
                  {SPENDING_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Search */}
          <input
            type="text"
            placeholder="Search transactions..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-56 px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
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
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                    >
                      CSV (Excel)
                    </button>
                    <button
                      onClick={exportToJSON}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                    >
                      JSON Data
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
                  className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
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
            Showing {filteredTransactions.length} of {maktabTransactions.length} records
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
              {searchTerm ? 'Try adjusting your search or filters' : isAdmin ? 'Start by recording a contribution or spending' : 'No transactions available'}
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
                          className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          aria-label="Select all visible transactions"
                        />
                      </th>
                    )}
                    <th className="w-[6.75rem] px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                    <th className="w-[8rem] px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                    <th className="hidden lg:table-cell w-[10rem] px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fund / Category</th>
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
                    <tr key={t._id} className={`group ${selectedIds.includes(t._id) ? 'bg-indigo-50/70' : ''} hover:bg-gray-50 transition-colors`}>
                      {canDelete && (
                        <td className="px-2 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(t._id)}
                            onChange={() => toggleSelected(t._id)}
                            className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            aria-label={`Select transaction from ${t.type === 'collection' ? t.contributorName : t.recipientName}`}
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
                          {t.type === 'collection' ? 'Contribution' : 'Spending'}
                        </span>
                      </td>
                      <td className="hidden lg:table-cell px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-2 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full border ${
                              getMaktabCategoryMeta(t.fundCategory).badgeClass
                            }`}
                          >
                            {normalizeMaktabFundCategory(t.fundCategory)}
                          </span>
                          <span className={`px-2 py-0.5 inline-flex max-w-full text-xs leading-5 font-semibold rounded-full ${
                            t.type === 'collection' ? 'bg-indigo-100 text-indigo-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            <span className="truncate">
                              {t.type === 'collection' ? (t.contributionFrequency || 'One-time') : (t.category || 'Other')}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 min-w-0">
                        <div className="text-sm font-medium text-gray-900 break-words [overflow-wrap:anywhere]">
                          {t.type === 'collection' ? t.contributorName : t.recipientName}
                        </div>
                        <div className="text-xs text-gray-500 break-words">
                          {t.type === 'collection' ? t.contributorType : t.recipientType}
                          {t.type === 'spending' && t.studentCount ? ` • ${t.studentCount} students` : ''}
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
                              className="text-xs text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer inline-flex items-center gap-1 font-medium px-2 py-1 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors w-fit"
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
                        selectedIds.includes(t._id) ? 'bg-indigo-50' : 'bg-white group-hover:bg-gray-50'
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
                    selectedIds.includes(t._id) ? 'border-indigo-300 bg-indigo-50/40' : 'border-gray-200'
                  }`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-start gap-3">
                      {canDelete && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(t._id)}
                          onChange={() => toggleSelected(t._id)}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          aria-label={`Select transaction from ${t.type === 'collection' ? t.contributorName : t.recipientName}`}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2.5 py-0.5 inline-flex text-xs font-semibold rounded-full ${
                            t.type === 'collection'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {t.type === 'collection' ? 'Contribution' : 'Spending'}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 inline-flex text-xs font-semibold rounded-full border ${
                              getMaktabCategoryMeta(t.fundCategory).badgeClass
                            }`}
                          >
                            {normalizeMaktabFundCategory(t.fundCategory)}
                          </span>
                          <span className={`px-2.5 py-0.5 inline-flex text-xs font-semibold rounded-full ${
                            t.type === 'collection' ? 'bg-indigo-100 text-indigo-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {t.type === 'collection' ? (t.contributionFrequency || 'One-time') : (t.category || 'Other')}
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
                    <p className={`text-lg font-bold ${
                      t.type === 'collection' ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {t.type === 'collection' ? '+' : '-'}₹{t.amount.toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="mb-3 pb-3 border-b border-gray-100">
                    <p className="text-sm font-medium text-gray-900">
                      {t.type === 'collection' ? t.contributorName : t.recipientName}
                    </p>
                    <p className="text-xs text-gray-500">
                      {t.type === 'collection' ? t.contributorType : t.recipientType}
                      {t.type === 'spending' && t.studentCount ? ` • ${t.studentCount} students` : ''}
                    </p>
                  </div>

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
                        className="text-xs text-indigo-600 hover:text-indigo-700 font-medium mt-1 inline-flex items-center gap-1"
                      >
                        View Proof
                      </button>
                    )}
                  </div>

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
        <RecordMaktabCollection
          onSuccess={fetchMaktabData}
          onClose={() => setShowCollectionModal(false)}
        />
      )}

      {/* Record Spending Modal */}
      {showSpendingModal && (
        <RecordMaktabSpending
          currentBalance={maktabStats.currentBalance}
          categoryBalances={maktabStats.byCategory || EMPTY_MAKTAB_BY_CATEGORY}
          onSuccess={fetchMaktabData}
          onClose={() => setShowSpendingModal(false)}
        />
      )}

      {/* View Transaction Modal */}
      {showViewModal && viewingTransaction && (
        <TransactionViewPanel onClose={() => setShowViewModal(false)}>
          <TransactionAmountHeader
            tone={viewingTransaction.type === 'collection' ? 'in' : 'out'}
            label={viewingTransaction.type === 'collection' ? 'Contribution' : 'Spending'}
            amount={`${viewingTransaction.type === 'collection' ? '+' : '-'}₹${viewingTransaction.amount.toLocaleString('en-IN')}`}
          />
          <DetailGrid>
            <DetailTile label="Date">
              {new Date(viewingTransaction.paymentDate).toLocaleDateString('en-IN')}
            </DetailTile>
            <DetailTile label="Fund Category">
              {normalizeMaktabFundCategory(viewingTransaction.fundCategory)}
            </DetailTile>
            <DetailTile label="Payment Method">{viewingTransaction.paymentMethod}</DetailTile>
            <DetailTile label={viewingTransaction.type === 'collection' ? 'Contributor' : 'Recipient'}>
              {viewingTransaction.type === 'collection'
                ? viewingTransaction.contributorName
                : viewingTransaction.recipientName}
            </DetailTile>
            <DetailTile label="Type">
              {viewingTransaction.type === 'collection'
                ? viewingTransaction.contributorType
                : viewingTransaction.recipientType}
            </DetailTile>
            {viewingTransaction.type === 'collection' ? (
              <DetailTile label="Frequency">{viewingTransaction.contributionFrequency || 'One-time'}</DetailTile>
            ) : (
              <DetailTile label="Category">{viewingTransaction.category || 'Other'}</DetailTile>
            )}
            {viewingTransaction.type === 'spending' && viewingTransaction.studentCount ? (
              <DetailTile label="Students Supported">{viewingTransaction.studentCount}</DetailTile>
            ) : null}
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
                  className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700"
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
                  {editingTransaction.type === 'collection' ? 'Contributor Name' : 'Recipient Name'}
                </label>
                <input
                  type="text"
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                  value={editingTransaction.type === 'collection'
                    ? (editingTransaction.contributorName || '')
                    : (editingTransaction.recipientName || '')}
                  onChange={e => setEditingTransaction({
                    ...editingTransaction,
                    [editingTransaction.type === 'collection' ? 'contributorName' : 'recipientName']: e.target.value
                  })}
                />
              </div>

              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Fund Category</label>
                <select
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                  value={normalizeMaktabFundCategory(editingTransaction.fundCategory)}
                  onChange={e => setEditingTransaction({
                    ...editingTransaction,
                    fundCategory: e.target.value as MaktabFundCategory,
                  })}
                >
                  {MAKTAB_FUND_CATEGORIES.map((fundCat) => (
                    <option key={fundCat} value={fundCat}>{fundCat}</option>
                  ))}
                </select>
              </div>

              {editingTransaction.type === 'collection' && (
                <div className="min-w-0">
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Frequency</label>
                  <select
                    className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                    value={editingTransaction.contributionFrequency || 'One-time'}
                    onChange={e => setEditingTransaction({ ...editingTransaction, contributionFrequency: e.target.value as 'One-time' | 'Monthly' })}
                  >
                    <option value="One-time">One-time</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>
              )}

              {editingTransaction.type === 'spending' && (
                <>
                  <div className="min-w-0">
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Recipient Type</label>
                    <select
                      className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                      value={editingTransaction.recipientType || 'Teacher'}
                      onChange={e => setEditingTransaction({ ...editingTransaction, recipientType: e.target.value })}
                    >
                      <option value="Teacher">Teacher</option>
                      <option value="Student">Student</option>
                      <option value="Supplier">Supplier</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Category</label>
                    <select
                      className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                      value={editingTransaction.category || 'Other'}
                      onChange={e => setEditingTransaction({ ...editingTransaction, category: e.target.value as SpendingCategory })}
                    >
                      {SPENDING_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Number of Students (Optional)</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                      value={editingTransaction.studentCount ?? ''}
                      onChange={e => setEditingTransaction({ ...editingTransaction, studentCount: e.target.value === '' ? undefined : parseInt(e.target.value, 10) })}
                    />
                  </div>
                </>
              )}

              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Amount</label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                  value={editingTransaction.amount}
                  onChange={e => setEditingTransaction({...editingTransaction, amount: parseFloat(e.target.value) || 0})}
                />
              </div>

              <div className="min-w-0 max-w-full">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Payment Date</label>
                <input
                  type="date"
                  className="w-full min-w-0 max-w-full box-border overflow-hidden px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
                  value={new Date(editingTransaction.paymentDate).toISOString().split('T')[0]}
                  onChange={e => setEditingTransaction({...editingTransaction, paymentDate: e.target.value})}
                />
              </div>

              <div className="min-w-0">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Payment Method</label>
                <select
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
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

              {(editingTransaction.paymentMethod === 'Bank Transfer' ||
                editingTransaction.paymentMethod === 'UPI Transfer' ||
                editingTransaction.paymentMethod === 'QR Scanner') && (
                <BankNameField
                  compact
                  required={editingTransaction.paymentMethod === 'Bank Transfer'}
                  value={editingTransaction.bankName || ''}
                  onChange={(value) => setEditingTransaction({ ...editingTransaction, bankName: value })}
                  tone="indigo"
                />
              )}

              {editingTransaction.paymentMethod === 'UPI Transfer' && (
                <div className="min-w-0">
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Sender UPI ID</label>
                  <input
                    type="text"
                    placeholder={UPI_ID_PLACEHOLDER}
                    className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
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
                    className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base"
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
                    className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono text-sm sm:text-base"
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
                  className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none text-sm sm:text-base"
                  value={editingTransaction.notes || ''}
                  onChange={e => setEditingTransaction({...editingTransaction, notes: e.target.value})}
                />
              </div>

              {/* Proof of Payment Upload / Replace */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Proof of Payment</label>

                {editingTransaction.proofFilePath && !editProofPreview && (
                  <div className="mb-2 p-3 bg-gray-50 rounded-xl border border-gray-200 relative">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <DocumentArrowDownIcon className="w-5 h-5 text-indigo-600" />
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
                        className="text-xs text-indigo-600 hover:text-indigo-700 font-medium hover:underline"
                      >
                        View
                      </button>
                    </div>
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

                {editProofPreview && (
                  <div className="mb-2 relative">
                    {editProofPreview.startsWith('data:image') ? (
                      <img src={editProofPreview} alt="New proof" className="max-h-32 mx-auto rounded-lg border" />
                    ) : (
                      <div className="flex items-center gap-2 p-3 bg-indigo-50 rounded-xl border border-indigo-200">
                        <DocumentArrowDownIcon className="w-5 h-5 text-indigo-600" />
                        <span className="text-sm text-indigo-700 font-medium">{editProofFile?.name}</span>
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
                  id="edit-maktab-proof-upload"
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
                  htmlFor="edit-maktab-proof-upload"
                  className="inline-flex items-center gap-2 px-4 py-2 border border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-indigo-400 hover:bg-indigo-50 transition-colors text-sm text-gray-600 hover:text-indigo-700"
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
                  className="flex-1 px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-medium text-sm sm:text-base"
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
            className="bg-white rounded-2xl shadow-2xl border border-indigo-200 overflow-hidden relative w-full max-w-3xl max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-3.5 sm:px-6 sm:py-4 flex justify-between items-center shrink-0">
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

            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 bg-white">
              {previewProofPath.toLowerCase().includes('.pdf') ? (
                <div className="flex flex-col items-center justify-center py-8 sm:py-12">
                  <DocumentArrowDownIcon className="w-20 h-20 sm:w-28 sm:h-28 text-indigo-500 mb-4" />
                  <p className="text-xl sm:text-2xl text-gray-700 font-bold text-center">PDF Document</p>
                  <p className="text-sm sm:text-base text-gray-500 text-center mt-2">Tap below to download the proof document</p>
                  <button
                    type="button"
                    onClick={() => previewProofId && void handleDownloadProof(previewProofId)}
                    className="mt-6 px-6 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors text-base font-semibold inline-flex items-center gap-2 shadow-lg"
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

            <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gray-50 border-t border-gray-200 flex flex-wrap justify-between items-center gap-2">
              <p className="text-xs sm:text-sm text-gray-600 font-medium">Tap outside or close to dismiss</p>
              <button
                type="button"
                onClick={() => previewProofId && void handleDownloadProof(previewProofId)}
                className="text-sm sm:text-base text-indigo-700 hover:text-indigo-800 font-semibold inline-flex items-center gap-2 bg-indigo-50 px-4 py-2 rounded-xl hover:bg-indigo-100 transition-colors"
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

export default MaktabManagement;
