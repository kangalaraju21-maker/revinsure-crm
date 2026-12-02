import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Lock,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AdvisorProfileRecord,
  CreateLeadInput,
  CrmFileCategory,
  CrmFileRecord,
  LeadRecord,
  createCrmFileRecord,
  createLeadRecord,
  deleteCrmFileRecord,
  downloadServerCrmFile,
  findDuplicateLeads,
  updateCrmFileRecord,
  uploadCrmFileToServer,
} from '../services/crmService';
import {
  ParsedCsvLeadRow,
  downloadSampleLeadsCsvTemplate,
  parseLeadsCsvText,
} from '../utils/importLeadsCsv';

interface CrmFilesPanelProps {
  user: User;
  leads: LeadRecord[];
  advisors: AdvisorProfileRecord[];
  files: CrmFileRecord[];
  isAdmin: boolean;
  canEdit: boolean;
  initialLeadId?: string | null;
  onSelectLead: (leadId: string) => void;
  onNotify: (message: string) => void;
  onError: (message: string) => void;
  onAudit?: (
    action: string,
    module: string,
    entityName?: string,
    details?: string
  ) => void;
}

type ActiveVaultCategory = Exclude<CrmFileCategory, 'policy_brochure'>;

const CATEGORY_LABELS: Record<ActiveVaultCategory, string> = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  photo: 'Passport Photo',
  address_proof: 'Address Proof',
  income_proof: 'Income Proof / ITR',
  medical_reports: 'Medical Reports',
  policy_copy: 'Policy Copy',
  proposal_form: 'Proposal Form',
  payment_receipt: 'Payment Receipt',
  kyc_document: 'KYC Bundle (Legacy)',
  quote_illustration: 'Quote Illustration',
  lead_import_csv: 'Lead Import CSV',
  medical_form: 'Medical / Underwriting',
  other: 'Other CRM File',
};

const CATEGORY_BADGES: Record<string, string> = {
  aadhaar: 'bg-primary/10 text-primary',
  pan: 'bg-accent/10 text-accent',
  photo: 'bg-muted text-foreground',
  address_proof: 'bg-accent/10 text-accent',
  income_proof: 'bg-success/10 text-success',
  medical_reports: 'bg-danger/10 text-danger',
  policy_copy: 'bg-primary/10 text-primary',
  proposal_form: 'bg-warning/10 text-warning',
  payment_receipt: 'bg-success/10 text-success',
  quote_illustration: 'bg-accent/10 text-accent',
  lead_import_csv: 'bg-muted text-foreground',
};

function getCategoryLabel(category: CrmFileCategory): string {
  if (category === 'policy_brochure') return 'Policy Document';
  return CATEGORY_LABELS[category] || category;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Link / Text';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read text file.'));
    reader.readAsText(file);
  });
}

export function CrmFilesPanel({
  user,
  leads,
  advisors,
  files,
  isAdmin,
  canEdit,
  initialLeadId,
  onSelectLead,
  onNotify,
  onError,
  onAudit,
}: CrmFilesPanelProps) {
  // Upload / Add CRM File state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ActiveVaultCategory>('aadhaar');
  const [targetLeadId, setTargetLeadId] = useState(initialLeadId || '');
  const [notes, setNotes] = useState('');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit CRM File Modal state
  const [editingFile, setEditingFile] = useState<CrmFileRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<CrmFileCategory>('aadhaar');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // CSV Bulk Lead File Import state
  const [csvFileName, setCsvFileName] = useState('');
  const [csvRawText, setCsvRawText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedCsvLeadRow[]>([]);
  const [csvAssigneeUid, setCsvAssigneeUid] = useState('');
  const [archiveCsvToVault, setArchiveCsvToVault] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importingCsv, setImportingCsv] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Vault filter & preview state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CrmFileCategory>(
    'all'
  );
  const [previewTextFile, setPreviewTextFile] = useState<CrmFileRecord | null>(
    null
  );

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        (f.leadName || '').toLowerCase().includes(q) ||
        (f.notes || '').toLowerCase().includes(q)
      );
    });
  }, [files, searchQuery, categoryFilter]);

  const validCsvRows = useMemo(
    () => parsedRows.filter((r) => r.valid && r.data),
    [parsedRows]
  );

  const duplicateRowIndices = useMemo(() => {
    const dups = new Set<number>();
    for (const r of validCsvRows) {
      if (!r.data) continue;
      const matches = findDuplicateLeads(leads, r.data.phone, r.data.email);
      if (matches.length > 0) dups.add(r.rowIndex);
    }
    return dups;
  }, [validCsvRows, leads]);

  const handlePickedFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setPickedFile(file);
    if (file && !title.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(base.slice(0, 120));
    }
  };

  const handleAddCrmFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      onError('Only active CRM advisors or administrators can upload files.');
      return;
    }
    if (!pickedFile) {
      onError('Please choose a file from your device to save.');
      return;
    }

    const linkedLead = leads.find((l) => l.id === targetLeadId) || null;
    const isTeamResource = !linkedLead;

    setUploadingFile(true);
    onError('');
    try {
      if (pickedFile.size > 3_500_000) {
        throw new Error('File exceeds the 3.5 MB upload limit.');
      }

      const isInlineText =
        (pickedFile.type.startsWith('text/') ||
          /\.(csv|txt|md|json)$/i.test(pickedFile.name)) &&
        pickedFile.size <= 25_000;

      const cleanTitle = title.trim() || pickedFile.name;

      if (isInlineText) {
        const textContent = await readFileAsText(pickedFile);
        await createCrmFileRecord(user, {
          title: cleanTitle,
          fileName: pickedFile.name,
          category,
          mimeType: pickedFile.type || 'text/plain',
          fileSizeBytes: pickedFile.size,
          storageMode: 'inline_text',
          textContent: textContent.slice(0, 30000),
          leadId: linkedLead?.id || '',
          leadName: linkedLead?.fullName || '',
          assignedToUid: linkedLead?.assignedToUid || user.uid,
          isTeamResource,
          notes,
        });
      } else {
        const b64 = await readFileAsBase64(pickedFile);
        const uploaded = await uploadCrmFileToServer(
          user,
          pickedFile.name,
          pickedFile.type || 'application/octet-stream',
          b64
        );
        await createCrmFileRecord(user, {
          title: cleanTitle,
          fileName: uploaded.fileName,
          category,
          mimeType: pickedFile.type || 'application/octet-stream',
          fileSizeBytes: uploaded.fileSizeBytes,
          storageMode: 'server_file',
          fileUrl: uploaded.fileUrl,
          leadId: linkedLead?.id || '',
          leadName: linkedLead?.fullName || '',
          assignedToUid: linkedLead?.assignedToUid || user.uid,
          isTeamResource,
          notes,
        });
      }

      onNotify(
        `Saved "${cleanTitle}" (${getCategoryLabel(category)})${
          linkedLead ? ` for ${linkedLead.fullName}` : ' to Shared Team Vault'
        }.`
      );
      onAudit?.('Upload Document', 'Documents', cleanTitle, category);
      setTitle('');
      setNotes('');
      setPickedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to add CRM file.');
    } finally {
      setUploadingFile(false);
    }
  };

  const openEditFile = (file: CrmFileRecord) => {
    setEditingFile(file);
    setEditTitle(file.title);
    setEditCategory(file.category);
    setEditNotes(file.notes || '');
  };

  const handleSaveEditFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingFile) return;
    setSavingEdit(true);
    onError('');
    try {
      await updateCrmFileRecord(editingFile.id, editingFile, {
        title: editTitle,
        category: editCategory,
        notes: editNotes,
      });
      onNotify(`Updated document "${editTitle}".`);
      onAudit?.('Edit Document', 'Documents', editTitle, editCategory);
      setEditingFile(null);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to update document details.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCsvFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onError('');
    try {
      const text = await readFileAsText(file);
      const { rows } = parseLeadsCsvText(text);
      if (rows.length === 0) {
        onError('No data rows detected in this CSV file.');
        setParsedRows([]);
        return;
      }
      setCsvFileName(file.name);
      setCsvRawText(text);
      setParsedRows(rows);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to read CSV file.');
    }
  };

  const handleConfirmCsvImport = async () => {
    if (validCsvRows.length === 0) {
      onError('No valid lead rows ready to import.');
      return;
    }
    setImportingCsv(true);
    onError('');
    try {
      const selectedAdv = advisors.find((a) => a.uid === csvAssigneeUid);
      const assignedUid = selectedAdv?.uid || user.uid;
      const assignedName =
        selectedAdv?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Advisor';

      let importedCount = 0;
      let skippedCount = 0;
      for (const row of validCsvRows) {
        if (skipDuplicates && duplicateRowIndices.has(row.rowIndex)) {
          skippedCount += 1;
          continue;
        }
        const input: CreateLeadInput = {
          ...(row.data as CreateLeadInput),
          assignedToUid: assignedUid,
          assignedToName: assignedName,
        };
        await createLeadRecord(user, input);
        importedCount += 1;
      }

      if (archiveCsvToVault && csvFileName && canEdit) {
        await createCrmFileRecord(user, {
          title: `Lead Import: ${csvFileName}`.slice(0, 120),
          fileName: csvFileName,
          category: 'lead_import_csv',
          mimeType: 'text/csv',
          fileSizeBytes: new Blob([csvRawText]).size,
          storageMode: 'inline_text',
          textContent: csvRawText.slice(0, 30000),
          leadId: '',
          leadName: '',
          assignedToUid: user.uid,
          isTeamResource: true,
          notes: `Imported ${importedCount} lead(s)${
            skippedCount > 0 ? `, skipped ${skippedCount} duplicate(s)` : ''
          }.`,
        });
      }

      onNotify(
        `Imported ${importedCount} lead${importedCount === 1 ? '' : 's'} from ${csvFileName}${
          skippedCount > 0 ? ` (${skippedCount} duplicates skipped)` : ''
        }.`
      );
      onAudit?.(
        'CSV Lead Import',
        'Documents',
        csvFileName,
        `Imported ${importedCount}, skipped ${skippedCount}`
      );
      setParsedRows([]);
      setCsvFileName('');
      setCsvRawText('');
      if (csvInputRef.current) csvInputRef.current.value = '';
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'CSV lead import failed.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleOpenOrDownloadFile = async (file: CrmFileRecord) => {
    onError('');
    try {
      if (file.storageMode === 'inline_text' && file.textContent !== undefined) {
        const blob = new Blob([file.textContent], {
          type: file.mimeType || 'text/plain;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.setAttribute('download', file.fileName);
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }

      if (file.storageMode === 'server_file' && file.fileUrl) {
        await downloadServerCrmFile(user, file.fileUrl, file.fileName);
        return;
      }

      if (file.storageMode === 'external_link' && file.fileUrl) {
        const a = document.createElement('a');
        a.href = file.fileUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Could not access CRM file.');
    }
  };

  const handleDeleteFile = async (file: CrmFileRecord) => {
    onError('');
    try {
      await deleteCrmFileRecord(file.id);
      if (previewTextFile?.id === file.id) setPreviewTextFile(null);
      onNotify(`Removed CRM file "${file.title}".`);
      onAudit?.('Delete Document', 'Documents', file.title);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Could not delete CRM file.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Role-Based Access Scope + Total CRM Source ZIP Download */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>Document Management Vault &amp; CSV Import</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Securely store Aadhaar, PAN, Photo, Address/Income Proofs, Medical
            Reports, Policy Copy, Proposal Forms &amp; Payment Receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold ${
              isAdmin
                ? 'bg-success/10 text-success'
                : canEdit
                  ? 'bg-primary/10 text-primary'
                  : 'bg-warning/10 text-warning'
            }`}
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isAdmin
                ? 'RBAC: Admin Full Vault'
                : canEdit
                  ? 'RBAC: Advisor Assigned Scope'
                  : 'RBAC: Read-Only Scope'}
            </span>
          </span>
          <a
            href="/api/download-project.zip"
            download="revinsure-project.zip"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download CRM (.zip)</span>
          </a>
        </div>
      </div>

      {/* Add CRM File + Import CSV Lead File Split */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Card 1: Add CRM File */}
        <form
          onSubmit={handleAddCrmFile}
          className="bg-card border border-border rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <FilePlus2 className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Upload Customer KYC / Policy Document</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Upload PDF, image, Word, or CSV files with role-based access control.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="crm-file-title"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Document Title *
              </label>
              <input
                id="crm-file-title"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Rajesh PAN Card or Policy Copy"
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
              />
            </div>

            <div>
              <label
                htmlFor="crm-file-category"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Document Category
              </label>
              <select
                id="crm-file-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ActiveVaultCategory)}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
              >
                {(Object.keys(CATEGORY_LABELS) as ActiveVaultCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="crm-file-lead"
              className="block text-xs font-semibold text-foreground mb-1"
            >
              Link to Lead / Customer (or Shared Team Vault)
            </label>
            <select
              id="crm-file-lead"
              value={targetLeadId}
              onChange={(e) => setTargetLeadId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
            >
              <option value="">
                Shared Team Resource (All Active Advisors)
              </option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.fullName} · {lead.planName} ({lead.phone})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="crm-file-picker"
              className="block text-xs font-semibold text-foreground mb-1"
            >
              Choose File (max 3.5 MB)
            </label>
            <input
              ref={fileInputRef}
              id="crm-file-picker"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt,.md,.json,.doc,.docx"
              onChange={handlePickedFileChange}
              className="w-full text-xs text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-border file:text-xs file:font-semibold file:bg-background file:text-foreground hover:file:border-accent cursor-pointer"
            />
            {pickedFile && (
              <div className="text-[11px] text-accent mt-1 truncate tabular-nums">
                Selected: {pickedFile.name} ({formatBytes(pickedFile.size)})
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="crm-file-notes"
              className="block text-xs font-semibold text-foreground mb-1"
            >
              Verification Notes (optional)
            </label>
            <input
              id="crm-file-notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Self-attested PAN & Aadhaar verified for Video KYC"
              className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
            />
          </div>

          <button
            type="submit"
            disabled={uploadingFile || !canEdit}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs sm:text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>
              {uploadingFile ? 'Encrypting & Uploading...' : 'Save Document to Vault'}
            </span>
          </button>
        </form>

        {/* Card 2: Bulk Import Leads from CSV / Excel Export */}
        <div className="bg-card border border-border rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                <FileSpreadsheet
                  className="w-4 h-4 text-success"
                  aria-hidden="true"
                />
                <span>Import Excel / CSV Leads (.csv)</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Upload Excel CSV exports with built-in Duplicate Lead Detection.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleLeadsCsvTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sample CSV</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="crm-csv-upload"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Select Leads CSV File
              </label>
              <input
                ref={csvInputRef}
                id="crm-csv-upload"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFileSelected(e)}
                className="w-full text-xs text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-border file:text-xs file:font-semibold file:bg-background file:text-foreground hover:file:border-accent cursor-pointer"
              />
            </div>

            <div>
              <label
                htmlFor="crm-csv-assignee"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Assign Imported Leads To
              </label>
              <select
                id="crm-csv-assignee"
                value={csvAssigneeUid}
                onChange={(e) => setCsvAssigneeUid(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
              >
                <option value="">
                  Self ({user.displayName || user.email?.split('@')[0] || 'Me'})
                </option>
                {isAdmin &&
                  advisors
                    .filter((a) => a.uid !== user.uid)
                    .map((adv) => (
                      <option key={adv.uid} value={adv.uid}>
                        {adv.displayName} ({adv.email})
                      </option>
                    ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="rounded accent-primary w-4 h-4"
              />
              <span>Skip Duplicate Phone / Email Leads</span>
            </label>
            <label className="inline-flex items-center gap-2 text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={archiveCsvToVault}
                onChange={(e) => setArchiveCsvToVault(e.target.checked)}
                className="rounded accent-primary w-4 h-4"
              />
              <span>Archive CSV copy to Vault</span>
            </label>
          </div>

          {parsedRows.length > 0 ? (
            <div className="space-y-3">
              <div className="text-xs text-muted-foreground tabular-nums flex flex-wrap items-center gap-2">
                <span>
                  Parsed <strong className="text-foreground">{parsedRows.length}</strong>{' '}
                  row(s) · <strong className="text-success">{validCsvRows.length} Valid</strong>
                </span>
                {duplicateRowIndices.size > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-warning/10 text-warning font-semibold">
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                    <span>{duplicateRowIndices.size} Duplicate(s) Detected</span>
                  </span>
                )}
              </div>

              <div className="max-h-44 overflow-y-auto border border-border rounded-md divide-y divide-border text-xs">
                {parsedRows.slice(0, 12).map((r) => {
                  const isDup = duplicateRowIndices.has(r.rowIndex);
                  return (
                    <div
                      key={r.rowIndex}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-foreground">
                          Row {r.rowIndex}: {r.previewName}
                        </span>{' '}
                        <span className="text-muted-foreground tabular-nums">
                          · {r.previewPhone} · {r.previewPlan}
                        </span>
                      </div>
                      <span
                        className={`font-semibold shrink-0 ${
                          !r.valid
                            ? 'text-danger'
                            : isDup
                              ? 'text-warning'
                              : 'text-success'
                        }`}
                      >
                        {!r.valid ? r.error : isDup ? 'Duplicate' : 'Ready'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={importingCsv || validCsvRows.length === 0}
                onClick={() => void handleConfirmCsvImport()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs sm:text-sm font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {importingCsv
                    ? 'Importing Leads...'
                    : `Import ${
                        skipDuplicates
                          ? Math.max(0, validCsvRows.length - duplicateRowIndices.size)
                          : validCsvRows.length
                      } Lead(s) into CRM`}
                </span>
              </button>
            </div>
          ) : (
            <div className="bg-muted/50 border border-border rounded-md p-4 text-xs text-muted-foreground leading-relaxed">
              Supported Excel/CSV columns:{' '}
              <strong className="text-foreground">Full Name</strong>,{' '}
              <strong className="text-foreground">Phone</strong>,{' '}
              <strong className="text-foreground">Email</strong>, Age, Plan,
              Cover (Cr), Est. Monthly, NRI, Source, Stage, Priority, Next
              Follow-Up, and Notes.
            </div>
          )}
        </div>
      </div>

      {/* Saved CRM Files Vault Table */}
      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-base text-foreground">
              Stored KYC &amp; Policy Documents ({filteredFiles.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Download, preview, edit metadata, or delete documents per RBAC permissions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search CRM files..."
                aria-label="Search CRM files"
                className="pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-md w-48"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | CrmFileCategory)
              }
              aria-label="Filter CRM files by category"
              className="px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
            >
              <option value="all">All Categories</option>
              {(Object.keys(CATEGORY_LABELS) as ActiveVaultCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredFiles.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No documents stored yet. Upload Aadhaar, PAN, Income Proof, or Policy
            Copies above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Document Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Access Scope / Customer</th>
                  <th className="py-3 px-4">Size &amp; Uploader</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredFiles.map((file) => {
                  const canModify =
                    isAdmin || (canEdit && file.uploadedByUid === user.uid);
                  const badgeClass =
                    CATEGORY_BADGES[file.category] ||
                    'bg-muted text-foreground';
                  return (
                    <tr key={file.id} className="hover:bg-muted/35">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          <FileText
                            className="w-3.5 h-3.5 text-primary shrink-0"
                            aria-hidden="true"
                          />
                          <span>{file.title}</span>
                        </div>
                        <div className="text-xs text-muted-foreground truncate max-w-[260px]">
                          {file.fileName}
                          {file.notes ? ` · ${file.notes}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-semibold ${badgeClass}`}
                        >
                          {getCategoryLabel(file.category)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {file.isTeamResource || !file.leadId ? (
                          <span className="text-muted-foreground">
                            Shared Team Resource
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectLead(file.leadId)}
                            className="font-semibold text-accent hover:underline cursor-pointer"
                          >
                            {file.leadName || 'Open Lead'}
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatBytes(file.fileSizeBytes)} · {file.uploadedByName}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {file.storageMode === 'inline_text' &&
                            file.textContent && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewTextFile(
                                    previewTextFile?.id === file.id ? null : file
                                  )
                                }
                                className="px-2 py-1 text-xs font-semibold rounded-md border border-border bg-background hover:border-accent cursor-pointer"
                              >
                                {previewTextFile?.id === file.id
                                  ? 'Hide'
                                  : 'Preview'}
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => void handleOpenOrDownloadFile(file)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-md bg-navy text-navy-foreground cursor-pointer"
                          >
                            {file.storageMode === 'external_link' ? (
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Download className="w-3 h-3" aria-hidden="true" />
                            )}
                            <span>
                              {file.storageMode === 'external_link'
                                ? 'Open'
                                : 'Download'}
                            </span>
                          </button>
                          {canModify && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditFile(file)}
                                aria-label={`Edit ${file.title}`}
                                className="p-1.5 rounded-md border border-border bg-background text-primary hover:border-primary/60 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteFile(file)}
                                aria-label={`Delete ${file.title}`}
                                className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {previewTextFile && (
          <div className="border-t border-border bg-muted/40 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-foreground">
                Preview: {previewTextFile.fileName}
              </div>
              <button
                type="button"
                onClick={() => setPreviewTextFile(null)}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Close Preview
              </button>
            </div>
            <pre className="text-xs font-mono bg-card border border-border rounded p-3 overflow-x-auto max-h-56 whitespace-pre-wrap">
              {previewTextFile.textContent}
            </pre>
          </div>
        )}
      </div>

      {/* Edit Document Modal */}
      {editingFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Document Metadata"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4"
        >
          <div className="w-full max-w-md bg-card border border-border rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-base text-foreground">
                Edit Document Metadata
              </h3>
              <button
                type="button"
                onClick={() => setEditingFile(null)}
                aria-label="Close modal"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveEditFile} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Document Title *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) =>
                    setEditCategory(e.target.value as CrmFileCategory)
                  }
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                >
                  {(Object.keys(CATEGORY_LABELS) as ActiveVaultCategory[]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Verification Notes
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={savingEdit}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Document Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
