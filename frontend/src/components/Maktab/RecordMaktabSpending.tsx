import React, { useState } from 'react';
import {
  XMarkIcon,
  UserGroupIcon,
  AcademicCapIcon,
  BuildingStorefrontIcon,
  EllipsisHorizontalCircleIcon,
  DocumentTextIcon,
  ArrowDownOnSquareIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';
import { API_URL } from '../../config';
import toast from 'react-hot-toast';
import { MAX_UPLOAD_SIZE_BYTES, optimizeImageForUpload, readFileAsDataUrl } from '../../utils/imageUpload';
import { isValidUpiId, UPI_ID_ERROR_MESSAGE, UPI_ID_PLACEHOLDER } from '../../utils/upiValidation';
import {
  getMaktabCategoryBalance,
  MAKTAB_FUND_CATEGORY_META,
  type MaktabByCategoryStats,
  type MaktabFundCategory,
} from '../../utils/maktabCategories';
import BankNameField from '../Funds/BankNameField';
import { useMobileModalViewport } from '../../hooks/useMobileModalViewport';

type RecipientType = 'Teacher' | 'Student' | 'Supplier' | 'Other';
type SpendingCategory = 'Teacher Salary' | 'Books/Stationery' | 'Uniform' | 'Rent' | 'Utilities' | 'Other';

interface RecipientTypeOption {
  value: RecipientType;
  label: string;
  icon: React.ReactNode;
}

const RECIPIENT_TYPES: RecipientTypeOption[] = [
  { value: 'Teacher', label: 'Teacher', icon: <AcademicCapIcon className="w-5 h-5" /> },
  { value: 'Student', label: 'Student', icon: <UserGroupIcon className="w-5 h-5" /> },
  { value: 'Supplier', label: 'Supplier', icon: <BuildingStorefrontIcon className="w-5 h-5" /> },
  { value: 'Other', label: 'Other', icon: <EllipsisHorizontalCircleIcon className="w-5 h-5" /> },
];

const SPENDING_CATEGORIES: SpendingCategory[] = [
  'Teacher Salary',
  'Books/Stationery',
  'Uniform',
  'Rent',
  'Utilities',
  'Other',
];

interface RecordMaktabSpendingProps {
  currentBalance: number;
  categoryBalances?: MaktabByCategoryStats;
  onSuccess?: () => void;
  onClose?: () => void;
}

const RecordMaktabSpending: React.FC<RecordMaktabSpendingProps> = ({
  currentBalance,
  categoryBalances,
  onSuccess,
  onClose,
}) => {
  const modalViewportStyle = useMobileModalViewport(true);
  const [formData, setFormData] = useState({
    recipientName: '',
    recipientType: 'Teacher' as RecipientType,
    fundCategory: 'Sadaqah' as MaktabFundCategory,
    category: 'Teacher Salary' as SpendingCategory,
    studentCount: '',
    amount: '',
    spendingDate: new Date().toISOString().split('T')[0],
    paymentMethod: 'Cash' as 'Bank Transfer' | 'UPI Transfer' | 'Cash' | 'Cheque' | 'QR Scanner',
    bankName: '',
    senderUpiId: '',
    chequeNumber: '',
    transactionRefId: '',
    notes: '',
  });

  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Only PNG, JPG, and PDF files are allowed');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      toast.error('File size must be 2MB or smaller');
      e.target.value = '';
      return;
    }

    try {
      const finalFile = file.type.startsWith('image/') ? await optimizeImageForUpload(file) : file;
      setProofFile(finalFile);

      if (finalFile.type.startsWith('image/')) {
        const previewUrl = await readFileAsDataUrl(finalFile);
        setProofPreview(previewUrl);
      } else {
        setProofPreview(null);
      }
    } catch (error) {
      console.error('Proof optimization failed:', error);
      toast.error('Failed to process file. Please try again.');
      e.target.value = '';
    }
  };

  const validateForm = (): boolean => {
    if (!formData.recipientName.trim()) {
      toast.error('Recipient Name is required');
      return false;
    }

    if (!formData.recipientType) {
      toast.error('Recipient Type is required');
      return false;
    }

    const amount = parseFloat(formData.amount);
    if (!formData.amount || amount <= 0) {
      toast.error('Amount must be greater than 0');
      return false;
    }

    if (!formData.spendingDate) {
      toast.error('Spending Date is required');
      return false;
    }

    const spendDate = new Date(formData.spendingDate);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (spendDate > today) {
      toast.error('Spending date cannot be in the future');
      return false;
    }

    if (formData.paymentMethod === 'Bank Transfer') {
      if (!formData.bankName || !formData.bankName.trim()) {
        toast.error('Bank Name is required for Bank Transfer');
        return false;
      }
    }

    if (formData.paymentMethod === 'UPI Transfer') {
      if (!formData.senderUpiId || !formData.senderUpiId.trim()) {
        toast.error('Sender UPI ID is required for UPI Transfer');
        return false;
      }
      if (!isValidUpiId(formData.senderUpiId)) {
        toast.error(UPI_ID_ERROR_MESSAGE);
        return false;
      }
      if (!formData.transactionRefId || !/^\d{6,}$/.test(formData.transactionRefId)) {
        toast.error('Transaction Ref ID is required (minimum 6 digits)');
        return false;
      }
    }

    if (formData.paymentMethod === 'Cheque') {
      if (!formData.chequeNumber || !formData.chequeNumber.trim()) {
        toast.error('Cheque Number is required');
        return false;
      }
    }

    if (formData.paymentMethod === 'QR Scanner') {
      if (!formData.transactionRefId || !/^\d{6,}$/.test(formData.transactionRefId)) {
        toast.error('Transaction Ref ID is required (minimum 6 digits)');
        return false;
      }
    }

    return true;
  };

  const selectedCategoryBalance = categoryBalances
    ? getMaktabCategoryBalance(categoryBalances, formData.fundCategory).currentBalance
    : currentBalance;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    const amount = parseFloat(formData.amount);
    if (amount > selectedCategoryBalance) {
      toast.error(
        `Insufficient ${formData.fundCategory} balance. Available: ₹${selectedCategoryBalance.toLocaleString('en-IN')}, Requested: ₹${amount.toLocaleString('en-IN')}`
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const token = localStorage.getItem('token');
      const formDataToSend = new FormData();

      formDataToSend.append('type', 'spending');
      formDataToSend.append('fundCategory', formData.fundCategory);
      formDataToSend.append('recipientName', formData.recipientName.trim());
      formDataToSend.append('recipientType', formData.recipientType);
      formDataToSend.append('category', formData.category);
      if (formData.studentCount && parseInt(formData.studentCount, 10) > 0) {
        formDataToSend.append('studentCount', formData.studentCount);
      }
      formDataToSend.append('amount', formData.amount);
      formDataToSend.append('paymentDate', formData.spendingDate);
      formDataToSend.append('paymentMethod', formData.paymentMethod);

      if (
        (formData.paymentMethod === 'Bank Transfer' ||
          formData.paymentMethod === 'UPI Transfer' ||
          formData.paymentMethod === 'QR Scanner') &&
        formData.bankName.trim()
      ) {
        formDataToSend.append('bankName', formData.bankName.trim());
      }
      if (formData.paymentMethod === 'UPI Transfer') {
        formDataToSend.append('senderUpiId', formData.senderUpiId.trim());
        formDataToSend.append('transactionRefId', formData.transactionRefId);
      }
      if (formData.paymentMethod === 'Cheque') {
        formDataToSend.append('chequeNumber', formData.chequeNumber);
      }
      if (formData.paymentMethod === 'QR Scanner') {
        formDataToSend.append('transactionRefId', formData.transactionRefId);
      }

      if (formData.notes.trim()) {
        formDataToSend.append('notes', formData.notes.trim());
      }

      if (proofFile) {
        formDataToSend.append('proofOfPayment', proofFile);
      }

      const response = await fetch(`${API_URL}/maktab/transaction`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formDataToSend,
      });

      const data = await response.json();

      if (data.status === 'success') {
        toast.success('Maktab spending recorded successfully!');

        setFormData({
          recipientName: '',
          recipientType: 'Teacher',
          fundCategory: 'Sadaqah',
          category: 'Teacher Salary',
          studentCount: '',
          amount: '',
          spendingDate: new Date().toISOString().split('T')[0],
          paymentMethod: 'Cash',
          bankName: '',
          senderUpiId: '',
          chequeNumber: '',
          transactionRefId: '',
          notes: '',
        });
        setProofFile(null);
        setProofPreview(null);

        window.dispatchEvent(new CustomEvent('funds-data-changed'));
        if (onSuccess) onSuccess();
        if (onClose) onClose();
      } else {
        if (data.code === 'INSUFFICIENT_BALANCE') {
          toast.error(`Insufficient balance. Available: ₹${data.data?.availableBalance.toLocaleString('en-IN')}`);
        } else {
          toast.error(data.message || 'Failed to record spending');
        }
      }
    } catch (error) {
      console.error('Submit error:', error);
      toast.error('Failed to record spending. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBankTransfer = formData.paymentMethod === 'Bank Transfer';
  const isUpiTransfer = formData.paymentMethod === 'UPI Transfer';
  const isCheque = formData.paymentMethod === 'Cheque';
  const isQRScanner = formData.paymentMethod === 'QR Scanner';

  return (
    <div
      className="fixed inset-0 bg-gray-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 z-[70] overflow-hidden overscroll-contain"
      style={modalViewportStyle}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl w-full min-w-0 sm:max-w-xl shadow-2xl max-h-[calc(100%-0.5rem)] sm:max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center p-4 sm:px-5 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-10 h-10 bg-gradient-to-br from-red-500 to-orange-500 rounded-xl flex items-center justify-center shrink-0">
              <ArrowDownOnSquareIcon className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 truncate">Record Maktab Spending</h2>
              <p className="text-xs text-gray-500 truncate">Maktab expense (salary, supplies, etc.)</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors p-2 hover:bg-gray-100 rounded-lg shrink-0">
            <XMarkIcon className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-5 space-y-3">
          {/* Recipient Name */}
          <div>
            <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5">
              Recipient Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formData.recipientName}
              onChange={(e) => handleInputChange('recipientName', e.target.value)}
              placeholder="e.g., teacher name, shop name"
              className="w-full px-3 sm:px-4 py-2.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 text-sm sm:text-base"
              required
            />
            <p className="text-xs text-gray-500 mt-1">
              Total Maktab balance: ₹{currentBalance.toLocaleString('en-IN')}
            </p>
          </div>

          {/* Fund Category */}
          <div>
            <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5">
              Fund Source <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MAKTAB_FUND_CATEGORY_META.map((cat) => {
                const catBal = categoryBalances
                  ? getMaktabCategoryBalance(categoryBalances, cat.value).currentBalance
                  : null;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => handleInputChange('fundCategory', cat.value)}
                    className={`flex flex-col items-center justify-center px-2.5 py-2 rounded-xl border-2 text-xs sm:text-sm font-semibold transition-all ${
                      formData.fundCategory === cat.value
                        ? 'border-red-500 bg-red-50 text-red-700 shadow-sm'
                        : 'border-gray-200 text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <span>{cat.label}</span>
                    {catBal !== null && (
                      <span className="text-[10px] font-medium opacity-80">
                        ₹{catBal.toLocaleString('en-IN')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Available {formData.fundCategory} balance: ₹{selectedCategoryBalance.toLocaleString('en-IN')}
            </p>
          </div>

          {/* Recipient Type */}
          <div>
            <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5">
              Recipient Type <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {RECIPIENT_TYPES.map((type) => (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => handleInputChange('recipientType', type.value)}
                  className={`flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl border-2 transition-all text-xs sm:text-sm ${
                    formData.recipientType === type.value
                      ? 'border-red-500 bg-red-50 text-red-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  <div className="w-4 h-4 [&>svg]:w-full [&>svg]:h-full">
                    {type.icon}
                  </div>
                  <span>{type.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Category <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.category}
              onChange={(e) => handleInputChange('category', e.target.value)}
              className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500"
              required
            >
              {SPENDING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Student Count (Optional) */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Number of Students (Optional)
            </label>
            <input
              type="number"
              value={formData.studentCount}
              onChange={(e) => handleInputChange('studentCount', e.target.value)}
              placeholder="e.g., 25 students benefiting"
              min="0"
              step="1"
              className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500"
            />
            <p className="text-xs text-gray-500 mt-1">How many students this expense supports (optional)</p>
          </div>

          {/* Amount and Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5">
                Amount (₹) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={formData.amount}
                onChange={(e) => handleInputChange('amount', e.target.value)}
                placeholder="Enter amount"
                min="0.01"
                step="0.01"
                className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2.5 sm:py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 text-sm sm:text-base"
                required
              />
            </div>
            <div className="min-w-0 max-w-full">
              <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5 sm:mb-2">
                Spending Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.spendingDate}
                onChange={(e) => handleInputChange('spendingDate', e.target.value)}
                max={new Date().toISOString().split('T')[0]}
                className="w-full min-w-0 max-w-full box-border overflow-hidden px-3 sm:px-4 py-2.5 sm:py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 text-sm sm:text-base"
                required
              />
            </div>
          </div>

          {/* Payment Method */}
          <div className="min-w-0">
            <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5 sm:mb-2">
              Payment Method <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.paymentMethod}
              onChange={(e) => handleInputChange('paymentMethod', e.target.value)}
              className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2.5 sm:py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 text-sm sm:text-base"
              required
            >
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="UPI Transfer">UPI Transfer</option>
              <option value="Cheque">Cheque</option>
              <option value="QR Scanner">QR Scanner</option>
            </select>
          </div>

          {/* Payment Method Specific Fields */}
          {isBankTransfer && (
            <>
              <BankNameField
                value={formData.bankName}
                onChange={(value) => handleInputChange('bankName', value)}
                required
                tone="red"
              />
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Transaction Ref ID (Minimum 6 Digits) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.transactionRefId}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '');
                    handleInputChange('transactionRefId', value);
                  }}
                  placeholder="Enter reference ID (min 6 digits)"
                  pattern="\d{6,}"
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 font-mono tracking-wider"
                  required
                />
              </div>
            </>
          )}

          {isUpiTransfer && (
            <>
              <BankNameField
                value={formData.bankName}
                onChange={(value) => handleInputChange('bankName', value)}
                tone="red"
              />
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Sender UPI ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.senderUpiId}
                  onChange={(e) => handleInputChange('senderUpiId', e.target.value)}
                  placeholder={UPI_ID_PLACEHOLDER}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Transaction Ref ID (Minimum 6 Digits) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.transactionRefId}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '');
                    handleInputChange('transactionRefId', value);
                  }}
                  placeholder="Enter reference ID (min 6 digits)"
                  pattern="\d{6,}"
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 font-mono tracking-wider"
                  required
                />
              </div>
            </>
          )}

          {isCheque && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Cheque Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.chequeNumber}
                  onChange={(e) => handleInputChange('chequeNumber', e.target.value)}
                  placeholder="Enter cheque number"
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Transaction Ref ID (Minimum 6 Digits)
                </label>
                <input
                  type="text"
                  value={formData.transactionRefId}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '');
                    handleInputChange('transactionRefId', value);
                  }}
                  placeholder="Enter reference ID (min 6 digits)"
                  pattern="\d{6,}"
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 font-mono tracking-wider"
                />
              </div>
            </>
          )}

          {isQRScanner && (
            <>
              <BankNameField
                value={formData.bankName}
                onChange={(value) => handleInputChange('bankName', value)}
                tone="red"
              />
              <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Transaction Ref ID (Minimum 6 Digits) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.transactionRefId}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '');
                  handleInputChange('transactionRefId', value);
                }}
                placeholder="Enter reference ID (min 6 digits)"
                pattern="\d{6,}"
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 font-mono tracking-wider"
                required
              />
            </div>
            </>
          )}

          {/* Proof of Payment Upload (Optional) */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Proof of Payment (Optional)
            </label>
            <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 text-center hover:border-red-500 transition-colors">
              <input
                type="file"
                id="maktab-spending-proof-upload"
                onChange={handleFileChange}
                accept=".png,.jpg,.jpeg,.pdf"
                className="hidden"
              />
              <label htmlFor="maktab-spending-proof-upload" className="cursor-pointer">
                {proofPreview ? (
                  <div className="space-y-2 relative">
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        setProofFile(null);
                        setProofPreview(null);
                      }}
                      className="absolute top-0 right-0 bg-red-500 text-white rounded-full p-1 hover:bg-red-600 z-10"
                      title="Remove proof"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                    {proofPreview.startsWith('data:image') ? (
                      <img src={proofPreview} alt="Preview" className="max-h-40 mx-auto rounded-lg" />
                    ) : (
                      <div className="flex items-center justify-center gap-2 text-gray-600">
                        <DocumentTextIcon className="w-8 h-8" />
                        <span className="text-sm">{proofFile?.name}</span>
                      </div>
                    )}
                    <p className="text-sm text-red-600 font-medium">Click to change</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <ArrowDownOnSquareIcon className="w-10 h-10 text-gray-400 mx-auto" />
                    <p className="text-sm text-gray-600">
                      <span className="font-semibold text-red-600">Click to upload</span> or drag and drop
                    </p>
                    <p className="text-xs text-gray-500">PNG, JPG, PDF (Max 2MB) - Optional</p>
                  </div>
                )}
              </label>
            </div>
          </div>

          {/* Notes */}
          <div className="min-w-0">
            <label className="block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5 sm:mb-2">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => handleInputChange('notes', e.target.value)}
              placeholder="Optional notes about this expense..."
              rows={3}
              maxLength={1000}
              className="w-full min-w-0 max-w-full box-border px-3 sm:px-4 py-2.5 sm:py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 resize-none text-sm sm:text-base"
            />
            <p className="text-xs text-gray-500 text-right mt-1">
              {formData.notes.length}/1000 characters
            </p>
          </div>
          </div>

          {/* Pinned Footer Buttons */}
          <div className="shrink-0 border-t border-gray-200 bg-gray-50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-row gap-2.5 sm:gap-3">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2.5 sm:py-3 border-2 border-gray-300 bg-white text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-semibold text-sm sm:text-base"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 px-4 py-2.5 sm:py-3 bg-gradient-to-r from-red-600 to-orange-600 text-white rounded-xl hover:from-red-700 hover:to-orange-700 transition-all font-semibold text-sm sm:text-base disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 sm:gap-2"
            >
              {isSubmitting ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Recording...
                </>
              ) : (
                <>
                  <CheckCircleIcon className="w-5 h-5 shrink-0" />
                  <span className="truncate">Record Spending</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RecordMaktabSpending;
