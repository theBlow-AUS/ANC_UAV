import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, CheckRow, Panel, Screen, SectionHeading, Seg, TextField } from '@/components/FieldKit';
import { getLocalDateIso } from '@/lib/local-date';
import { useAppData } from '@/context/AppDataContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { agencyFrequencyStore } from '@/lib/agency-frequencies';
import { newAircraftId, parseDistance, type Aircraft } from '@/lib/aircraft';
import {
  OPERATION_TYPES,
  PROCEDURE_SITUATION_LABELS,
  flightProcedureStore,
  type OperationType,
} from '@/lib/flight-procedures';
import {
  canFillOperatorStores,
  createInitialGuidedImportProgress,
  guidedImportStore,
  hasUnsavedReviewDecisions,
  useGuidedImport,
  type FigureDecisionMode,
  type GuidedImportProgress,
  type GuidedImportStep,
  type ManualOwnershipClass,
  type ReviewGroupKey,
} from '@/lib/guided-import-store';
import { buildManualAnalysisIndex, MAX_MANUAL_PAGES } from '@/lib/manual-analysis-model';
import {
  extractManualPages,
  ManualAnalysisCancelledError,
  ManualPageLimitError,
  saveManualAnalysisIndex,
} from '@/lib/manual-analysis-storage';
import {
  analyzeManualInParts,
  cleanManualTitle,
  cleanManualVersion,
  cleanSuggestedOperatorName,
  computeUnreadPageRanges,
  formatPageRanges,
  mergeExtractedPages,
  suggestNextPartRange,
} from '@/lib/manual-multipart';
import type { ProfileLimitField } from '@/lib/manual-profile-candidates';
import { PROCEDURE_SAVE_CHAR_LIMIT } from '@/lib/manual-suggestions';
import { profileStore } from '@/lib/profile-store';
import { createBlankReocRecord } from '@/lib/reoc-records';
import { reocStore } from '@/lib/reoc-store';
import { pickAndImportContent } from '@/lib/imports';
import { setUi } from '@/lib/ui-store';
import type { ExtractedManualPage, ManualSourceMetadata } from '@/data/types';

const STEPS: Array<{ num: GuidedImportStep; label: string }> = [
  { num: 1, label: '1. Choose' },
  { num: 2, label: '2. Read' },
  { num: 3, label: '3. Basics' },
  { num: 4, label: '4. Figures' },
  { num: 5, label: '5. Rest' },
  { num: 6, label: '6. Save' },
];

const LIMIT_FIELDS: Array<{ field: ProfileLimitField; label: string; unit: string }> = [
  { field: 'maxHeightM', label: 'Max height', unit: 'm AGL' },
  { field: 'peopleM', label: 'Distance from people', unit: 'm' },
  { field: 'verticalFt', label: 'Crewed aircraft vertical', unit: 'ft' },
  { field: 'horizontalM', label: 'Crewed aircraft horizontal', unit: 'm' },
];

const GROUPS: Array<{ key: ReviewGroupKey; label: string }> = [
  { key: 'people', label: 'People' },
  { key: 'contacts', label: 'Contacts' },
  { key: 'frequencies', label: 'Frequencies' },
  { key: 'approvals', label: 'Approvals' },
  { key: 'requirements', label: 'Requirements' },
  { key: 'procedures', label: 'Procedures' },
];

const OWNERSHIP_OPTIONS: Array<{ value: ManualOwnershipClass; label: string; detail: string }> = [
  {
    value: 'own_operator',
    label: "My operator's manual",
    detail: 'Can fill your operating profile, ReOC record, frequencies, and procedures after you review each item.',
  },
  {
    value: 'other_operator',
    label: "Another operator's manual",
    detail: 'Reference only. Cannot fill your profile, ReOC record, or procedures.',
  },
  {
    value: 'template',
    label: 'Template',
    detail: 'Reference only. Cannot fill your profile, ReOC record, or procedures.',
  },
  {
    value: 'guidance',
    label: 'Guidance',
    detail: 'Reference only. Cannot fill your profile, ReOC record, or procedures.',
  },
];

function formatPageOrSection(pageNumber: number | null, section?: string): string {
  if (pageNumber !== null) return `p. ${pageNumber}`;
  if (section?.trim()) return `section: ${cleanManualTitle(section)}`;
  return 'section: Manual text';
}

export default function ImportManualScreen() {
  const c = useColors();
  const ui = useUi();
  const { localDocuments, addLocalDocument, updateLocalDocument } = useAppData();
  const { progress: savedProgress, hydrated, readBlocked, storageError } = useGuidedImport();

  const [state, setState] = useState<GuidedImportProgress>(() => createInitialGuidedImportProgress());
  const [initialized, setInitialized] = useState(false);
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [readProgress, setReadProgress] = useState<{ completed: number; total: number } | null>(null);
  const [pageRangeStart, setPageRangeStart] = useState('1');
  const [pageRangeEnd, setPageRangeEnd] = useState(String(MAX_MANUAL_PAGES));
  const [pageLimitHit, setPageLimitHit] = useState<{ totalPages: number; maxPages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveProgressError, setSaveProgressError] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);
  const [editFieldDraft, setEditFieldDraft] = useState<Record<string, string>>({});
  const [procOpChoices, setProcOpChoices] = useState<Record<string, OperationType[]>>({});
  const [procEditingId, setProcEditingId] = useState<string | null>(null);
  const [procEditDraft, setProcEditDraft] = useState('');
  const [expandedSourceIds, setExpandedSourceIds] = useState<Record<string, boolean>>({});
  const [reqVisibleCount, setReqVisibleCount] = useState(30);
  const [confirmStartAgain, setConfirmStartAgain] = useState(false);
  const [blankLimitsWarning, setBlankLimitsWarning] = useState(false);
  const [needReselectForPart, setNeedReselectForPart] = useState<{ startPage: number; endPage: number } | null>(null);
  const cancelRef = useRef(false);

  // Restore saved progress across app restarts
  useEffect(() => {
    if (!hydrated || initialized) return;
    setInitialized(true);
    if (savedProgress) {
      setState(savedProgress);
      const doc = savedProgress.documentId
        ? localDocuments.find((d) => d.id === savedProgress.documentId)
        : null;
      const uri = savedProgress.localUri ?? doc?.localUri ?? null;
      if (uri) setLocalUri(uri);
    }
  }, [hydrated, initialized, savedProgress, localDocuments]);

  function clearLocalComponentState() {
    setEditFieldDraft({});
    setProcOpChoices({});
    setProcEditingId(null);
    setProcEditDraft('');
    setExpandedSourceIds({});
    setReqVisibleCount(30);
    setPageRangeStart('1');
    setPageRangeEnd(String(MAX_MANUAL_PAGES));
    setPageLimitHit(null);
    setNotice(null);
    setError(null);
    setSaveProgressError(null);
    setActivated(false);
    setConfirmStartAgain(false);
    setBlankLimitsWarning(false);
    setNeedReselectForPart(null);
  }

  function persistState(next: GuidedImportProgress) {
    setState(next);
    void guidedImportStore.save(next).then((res) => {
      if (!res.ok) setSaveProgressError(res.error);
      else setSaveProgressError(null);
    });
  }

  function updateProgress(patch: Partial<GuidedImportProgress>) {
    setState((prev) => {
      const next: GuidedImportProgress = { ...prev, ...patch, updatedAt: new Date().toISOString() };
      void guidedImportStore.save(next).then((res) => {
        if (!res.ok) setSaveProgressError(res.error);
        else setSaveProgressError(null);
      });
      return next;
    });
  }

  // Multi-part analysis across ALL read pages (up to 200 per part, merged with real page numbers & whole 200-201 procedures)
  const analysis = useMemo(() => {
    if (state.extractedPages.length === 0 || !state.extractionMethod) return null;
    const metadata: ManualSourceMetadata = {
      operatorName: state.operatorName.trim(),
      reocLabel: state.reocLabel.trim(),
      sourceIssuer: state.operatorName.trim(),
      manualTitle: cleanManualTitle(state.manualTitle || state.fileName || 'Imported manual'),
      manualVersion: cleanManualVersion(state.manualVersion) || 'Unknown',
      country: 'Australia',
      region: 'National',
      effectiveDateNote: state.manualDate.trim(),
      rightsConfirmed: state.rightsConfirmed,
      rightsNote: state.rightsNote || 'Operator-supplied copy stored offline on this device.',
    };
    return analyzeManualInParts({
      documentId: state.documentId ?? 'guided-import-doc',
      fileName: state.fileName || 'manual.txt',
      mimeType: state.mimeType || 'text/plain',
      extractionMethod: state.extractionMethod,
      metadata,
      pages: state.extractedPages,
      totalPdfPages: state.totalPdfPages,
    });
  }, [
    state.extractedPages,
    state.extractionMethod,
    state.operatorName,
    state.reocLabel,
    state.manualTitle,
    state.manualVersion,
    state.manualDate,
    state.rightsConfirmed,
    state.rightsNote,
    state.documentId,
    state.fileName,
    state.mimeType,
    state.totalPdfPages,
  ]);

  const sourceSuggestions = analysis?.sourceSuggestions ?? null;
  const profileExtraction = analysis?.profileExtraction ?? null;
  const reocExtraction = analysis?.reocExtraction ?? null;
  const allApprovals = analysis?.allApprovals ?? [];
  const freqSuggestions = analysis?.freqSuggestions ?? [];
  const procSuggestions = analysis?.procSuggestions ?? [];
  const unreadPageRanges = useMemo(
    () => computeUnreadPageRanges(state.totalPdfPages, state.extractedPages),
    [state.totalPdfPages, state.extractedPages],
  );
  const nextPartRange = useMemo(
    () => suggestNextPartRange(state.totalPdfPages, state.extractedPages, MAX_MANUAL_PAGES),
    [state.totalPdfPages, state.extractedPages],
  );

  const activeDraftProposal = useMemo(() => {
    if (!profileExtraction) return null;
    return (
      profileExtraction.drafts.find((d) => d.operationScope === state.operationScope) ??
      profileExtraction.drafts[0] ??
      null
    );
  }, [profileExtraction, state.operationScope]);

  function onChooseFilePress() {
    if (busy) return;
    if (!state.rightsConfirmed) {
      setHighlightRights(true);
      setError('Tick the permission box below before choosing a file.');
      scrollRef.current?.scrollTo?.({ y: Math.max(0, rightsRowY.current - 20), animated: true });
      return;
    }
    if (hasUnsavedReviewDecisions(state)) {
      setConfirmStartAgain(true);
      return;
    }
    void chooseFile();
  }

  async function chooseFile() {
    if (busy) return;
    const keepRightsConfirmed = state.rightsConfirmed;
    const keepRightsNote = state.rightsNote;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const picked = await pickAndImportContent();
      if (!picked) {
        setConfirmStartAgain(false);
        return;
      }
      if (picked.kind !== 'document') {
        setError('That file is a JSON content pack, not a PDF, Word (.docx), text, or Markdown manual.');
        setConfirmStartAgain(false);
        return;
      }

      await addLocalDocument(picked.document);

      // A1: Fresh reset from createInitialGuidedImportProgress(), keeping ONLY permission tick + note
      clearLocalComponentState();
      setLocalUri(picked.document.localUri);

      const fresh: GuidedImportProgress = {
        ...createInitialGuidedImportProgress(),
        step: 2,
        rightsConfirmed: keepRightsConfirmed,
        rightsNote: keepRightsNote,
        documentId: picked.document.id,
        fileName: picked.document.fileName,
        mimeType: picked.document.mimeType,
        localUri: picked.document.localUri,
        fileSize: null,
      };
      persistState(fresh);

      // Pass fresh context explicitly so runExtraction NEVER reads stale state from closure (A1)
      await runExtraction({
        documentId: picked.document.id,
        fileName: picked.document.fileName,
        mimeType: picked.document.mimeType,
        uri: picked.document.localUri,
        fileSize: null,
        rightsConfirmed: keepRightsConfirmed,
        rightsNote: keepRightsNote,
        existingPages: [],
        existingRanges: [],
        existingBasics: { operatorName: '', manualTitle: '', manualVersion: '', manualDate: '' },
        baseProgress: fresh,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that file.');
    } finally {
      setBusy(false);
    }
  }

  async function reselectFileForNextPart(range: { startPage: number; endPage: number }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const picked = await pickAndImportContent();
      if (!picked) return;
      if (picked.kind !== 'document') {
        setError('Choose the same PDF manual file to read the next part.');
        return;
      }
      if (picked.document.fileName !== state.fileName) {
        setError(`Selected file "${picked.document.fileName}" does not match "${state.fileName}". Choose the same PDF to continue adding parts.`);
        return;
      }
      if (state.mimeType && picked.document.mimeType && state.mimeType !== picked.document.mimeType) {
        setError('That file has a different file type from the original PDF. Choose the exact same PDF file to continue.');
        return;
      }
      setLocalUri(picked.document.localUri);
      setNeedReselectForPart(null);
      updateProgress({ localUri: picked.document.localUri });
      await runExtraction({
        documentId: state.documentId ?? picked.document.id,
        fileName: state.fileName,
        mimeType: state.mimeType || picked.document.mimeType,
        uri: picked.document.localUri,
        fileSize: state.fileSize ?? null,
        rightsConfirmed: state.rightsConfirmed,
        rightsNote: state.rightsNote,
        existingPages: state.extractedPages,
        existingRanges: state.pageRangesAdded,
        existingBasics: {
          operatorName: state.operatorName,
          manualTitle: state.manualTitle,
          manualVersion: state.manualVersion,
          manualDate: state.manualDate,
        },
        baseProgress: { ...state, localUri: picked.document.localUri },
        range,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that PDF.');
    } finally {
      setBusy(false);
    }
  }

  async function runExtraction(params: {
    documentId: string;
    fileName: string;
    mimeType: string;
    uri: string;
    fileSize: number | null;
    rightsConfirmed: boolean;
    rightsNote: string;
    existingPages: ExtractedManualPage[];
    existingRanges: GuidedImportProgress['pageRangesAdded'];
    existingBasics: { operatorName: string; manualTitle: string; manualVersion: string; manualDate: string };
    baseProgress: GuidedImportProgress;
    range?: { startPage: number; endPage: number };
  }) {
    cancelRef.current = false;
    setBusy(true);
    setError(null);
    setReadProgress({ completed: 0, total: 1 });
    try {
      const extracted = await extractManualPages(
        { fileName: params.fileName, mimeType: params.mimeType, localUri: params.uri },
        (p) => setReadProgress({ completed: p.completedPages, total: p.totalPages }),
        () => cancelRef.current,
        params.range,
      );

      // A4: Deduplicate & sort merged pages so overlapping ranges never duplicate pages
      const nextPages = mergeExtractedPages(params.existingPages, extracted.pages);
      const totalPdf = 'totalPdfPages' in extracted ? extracted.totalPdfPages : params.baseProgress.totalPdfPages;
      const nextRanges = params.range
        ? [
            ...params.existingRanges.filter(
              (r) => !(r.startPage === params.range!.startPage && r.endPage === params.range!.endPage),
            ),
            { startPage: params.range.startPage, endPage: params.range.endPage, pageCount: extracted.pages.length },
          ].sort((a, b) => a.startPage - b.startPage)
        : params.existingRanges;

      setPageLimitHit(null);

      // Suggest basics cleanly from the extracted pages (B9: never "Operator"; B10: strip # and Version/Rev/v)
      const fallbackTitle = cleanManualTitle(params.fileName.replace(/\.[^.]+$/, ''));
      let sugTitle = fallbackTitle;
      let sugVersion = '';
      let sugDate = '';
      let sugOperator = '';

      const firstPartPages = nextPages.slice(0, MAX_MANUAL_PAGES);
      try {
        const tempIdx = buildManualAnalysisIndex({
          documentId: params.documentId,
          sourceFileName: params.fileName,
          sourceMimeType: params.mimeType,
          extractionMethod: extracted.extractionMethod,
          metadata: {
            operatorName: '',
            reocLabel: '',
            sourceIssuer: '',
            manualTitle: fallbackTitle,
            manualVersion: 'Unknown',
            country: 'Australia',
            region: 'National',
            effectiveDateNote: '',
            rightsConfirmed: params.rightsConfirmed,
            rightsNote: params.rightsNote,
          },
          pages: firstPartPages,
        });
        const partAnalysis = analyzeManualInParts({
          documentId: params.documentId,
          fileName: params.fileName,
          mimeType: params.mimeType,
          extractionMethod: extracted.extractionMethod,
          metadata: tempIdx.metadata,
          pages: nextPages,
          totalPdfPages: totalPdf,
        });
        sugTitle = cleanManualTitle(partAnalysis.sourceSuggestions?.titles[0]?.value || fallbackTitle);
        sugVersion = cleanManualVersion(partAnalysis.sourceSuggestions?.versions[0]?.value || '');
        sugDate = partAnalysis.sourceSuggestions?.dates[0]?.value?.trim() || '';
        sugOperator = cleanSuggestedOperatorName(
          partAnalysis.reocExtraction?.operatingAgency ||
            partAnalysis.reocExtraction?.identity.tradingName ||
            partAnalysis.reocExtraction?.identity.legalName ||
            '',
        );

        const savedUri = await saveManualAnalysisIndex(tempIdx);
        const existingDoc = localDocuments.find((d) => d.id === params.documentId);
        if (existingDoc) {
          await updateLocalDocument({
            ...existingDoc,
            analysisIndexUri: savedUri,
            analysisStatus: 'ready',
            manualMetadata: tempIdx.metadata,
          });
        }
      } catch {
        // Non-fatal: guided import still holds extractedPages
      }

      const unread = computeUnreadPageRanges(totalPdf ?? null, nextPages);
      const nextStep: GuidedImportStep = totalPdf && unread.length > 0 ? 2 : 3;

      const updated: GuidedImportProgress = {
        ...params.baseProgress,
        step: nextStep,
        extractedPages: nextPages,
        extractionMethod: extracted.extractionMethod,
        pageRangesAdded: nextRanges,
        totalPdfPages: totalPdf ?? null,
        operatorName: params.existingBasics.operatorName || sugOperator,
        manualTitle: params.existingBasics.manualTitle || sugTitle,
        manualVersion: params.existingBasics.manualVersion || sugVersion,
        manualDate: params.existingBasics.manualDate || sugDate,
      };
      persistState(updated);
    } catch (err) {
      if (err instanceof ManualAnalysisCancelledError) {
        setNotice('Reading cancelled. Nothing was saved.');
        persistState({ ...params.baseProgress, step: 1 });
      } else if (err instanceof ManualPageLimitError) {
        setPageLimitHit({ totalPages: err.totalPages, maxPages: err.maxPages });
        setPageRangeStart('1');
        setPageRangeEnd(String(Math.min(err.maxPages, err.totalPages)));
        persistState({ ...params.baseProgress, step: 2, totalPdfPages: err.totalPages });
      } else {
        const msg = err instanceof Error ? err.message : 'Could not read that file on this device.';
        if (/no longer available/i.test(msg) && params.range) {
          setNeedReselectForPart(params.range);
          setError('The original PDF file could not be found after restarting. Choose the same PDF file again to read the next part.');
        } else {
          setError(msg);
        }
      }
    } finally {
      setBusy(false);
      setReadProgress(null);
    }
  }

  function setFigureDecision(field: ProfileLimitField, mode: FigureDecisionMode, value: string) {
    updateProgress({
      figureDecisions: {
        ...state.figureDecisions,
        [field]: { mode, value },
      },
    });
  }

  function changeOperationScope(nextOp: OperationType) {
    if (nextOp === state.operationScope) return;
    const hadDecisions =
      Object.values(state.figureDecisions).some((d) => d !== undefined) || state.selectedAircraftIds.length > 0;
    setEditFieldDraft({});
    updateProgress({
      operationScope: nextOp,
      figureDecisions: {
        maxHeightM: undefined,
        peopleM: undefined,
        verticalFt: undefined,
        horizontalM: undefined,
      },
      selectedAircraftIds: [],
    });
    if (hadDecisions) {
      setNotice(`Operation type changed to ${nextOp}. Previous figure and aircraft choices were cleared so you can review them for ${nextOp}.`);
    }
  }

  function toggleId(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  function getSelectedOpsForProc(procId: string, detectedOp: OperationType | null): OperationType[] {
    if (procOpChoices[procId]) return procOpChoices[procId];
    const saved = state.confirmedProcedures[procId];
    if (saved?.operationTypes && saved.operationTypes.length > 0) return saved.operationTypes;
    if (saved?.operationType) return [saved.operationType];
    return detectedOp ? [detectedOp] : [];
  }

  function toggleProcOp(procId: string, op: OperationType, detectedOp: OperationType | null) {
    const current = getSelectedOpsForProc(procId, detectedOp);
    const next = current.includes(op) ? current.filter((x) => x !== op) : [...current, op];
    setProcOpChoices((prev) => ({ ...prev, [procId]: next }));
    const existing = state.confirmedProcedures[procId];
    if (existing?.confirmed) {
      updateProgress({
        confirmedProcedures: {
          ...state.confirmedProcedures,
          [procId]: {
            ...existing,
            confirmed: next.length > 0,
            operationType: next[0],
            operationTypes: next,
          },
        },
      });
    }
  }

  function getConfirmedProcCount(): number {
    return procSuggestions.filter((p) => state.confirmedProcedures[p.id]?.confirmed).length;
  }

  function areAllFourLimitsValid(): boolean {
    const maxH = state.figureDecisions.maxHeightM?.value ?? '';
    const people = state.figureDecisions.peopleM?.value ?? '';
    const vert = state.figureDecisions.verticalFt?.value ?? '';
    const horiz = state.figureDecisions.horizontalM?.value ?? '';
    return (
      parseDistance(maxH) !== null &&
      parseDistance(people) !== null &&
      parseDistance(vert) !== null &&
      parseDistance(horiz) !== null
    );
  }

  async function saveReviewedImport(allowWithoutProfile = false) {
    if (busy) return;
    setError(null);

    if (canFillOperatorStores(state.ownership)) {
      const opNameCheck = cleanSuggestedOperatorName(state.operatorName);
      if (!opNameCheck) {
        setError('Enter your operator name in Step 3 before saving.');
        return;
      }
      // B7: Confirmed procedures must not vanish when limits are blank — warn before saving and offer to go back
      const confirmedCount = getConfirmedProcCount();
      if (confirmedCount > 0 && !areAllFourLimitsValid() && !allowWithoutProfile) {
        setBlankLimitsWarning(true);
        return;
      }
    }

    setBlankLimitsWarning(false);
    setBusy(true);
    const saved: string[] = [];
    const failedOrMissing: string[] = [];

    try {
      if (!canFillOperatorStores(state.ownership)) {
        updateProgress({
          step: 6,
          savedProfileVersionId: null,
          savedSummary: ['Kept as a reference document only. Nothing was written to your operating profile, ReOC record, or procedures.'],
          missingSummary: unreadPageRanges.length > 0 ? [`Pages not read: ${formatPageRanges(unreadPageRanges)}`] : [],
        });
        return;
      }

      const opName = cleanSuggestedOperatorName(state.operatorName);
      const profName = state.profileName.trim() || `${state.operationScope} Profile`;
      const verLabel = cleanManualVersion(state.manualVersion) || '1.0';
      const cleanTitle = cleanManualTitle(state.manualTitle) || cleanManualTitle(state.fileName);

      // 1. Save operating profile ONLY if all four limits were explicitly reviewed & provided
      const maxH = state.figureDecisions.maxHeightM?.value ?? '';
      const people = state.figureDecisions.peopleM?.value ?? '';
      const vert = state.figureDecisions.verticalFt?.value ?? '';
      const horiz = state.figureDecisions.horizontalM?.value ?? '';

      let savedVersionId: string | null = null;
      let savedProfileId: string | null = null;

      if (
        parseDistance(maxH) !== null &&
        parseDistance(people) !== null &&
        parseDistance(vert) !== null &&
        parseDistance(horiz) !== null
      ) {
        const selectedAircraft: Aircraft[] = (activeDraftProposal?.aircraftCandidates ?? [])
          .filter((a) => state.selectedAircraftIds.includes(a.id) && a.distanceM !== null)
          .map((a) => ({
            id: newAircraftId(),
            name: a.name.slice(0, 48),
            distanceM: a.distanceM as number,
            source: a.distanceNote.slice(0, 120),
          }));

        const res = await profileStore.save({
          reoc: opName,
          name: profName,
          label: verLabel,
          operationType: state.operationScope,
          customOperation: '',
          manual: cleanTitle,
          effectiveNote: state.manualDate.trim(),
          maxHeightM: maxH,
          peopleM: people,
          verticalFt: vert,
          horizontalM: horiz,
          aircraft: selectedAircraft,
        });
        if (res.ok && res.versionId) {
          savedVersionId = res.versionId;
          const updatedDoc = profileStore.get().doc;
          savedProfileId = updatedDoc?.profiles.find((p) => p.versions.some((v) => v.id === res.versionId))?.id ?? null;
          saved.push(`Operating profile saved: ${opName} · ${profName} v${verLabel} (not yet active).`);
        } else if (!res.ok) {
          failedOrMissing.push(`Operating profile failed to save: ${res.error}`);
        }
      } else {
        failedOrMissing.push('Operating profile not created — one or more of the four limits were left blank.');
      }

      // 2. Save reviewed ReOC record items
      const chosenPeople = (reocExtraction?.keyPeople ?? []).filter((p) => state.acceptedPeopleIds.includes(p.id));
      const chosenContacts = (reocExtraction?.contacts ?? []).filter((ct) => state.acceptedContactIds.includes(ct.id));
      const chosenApprovals = allApprovals
        .filter((a) => state.acceptedApprovalIds.includes(a.id))
        .map((a) => ({ ...a, confirmedByUser: false }));
      const chosenReqs = (reocExtraction?.requirements ?? []).filter((r) => state.acceptedRequirementIds.includes(r.id));

      if (chosenPeople.length || chosenContacts.length || chosenApprovals.length || chosenReqs.length) {
        const rec = createBlankReocRecord(opName, reocExtraction?.reocHolder || opName);
        if (reocExtraction) {
          rec.identity = { ...reocExtraction.identity };
          rec.operatingAgency = cleanSuggestedOperatorName(reocExtraction.operatingAgency) || opName;
        }
        rec.keyPeople = chosenPeople;
        rec.contacts = chosenContacts;
        rec.approvals = chosenApprovals;
        rec.requirements = chosenReqs;
        const recRes = await reocStore.saveRecord(rec);
        if (recRes.ok) {
          saved.push(
            `ReOC record saved: ${chosenPeople.length} people, ${chosenContacts.length} contacts, ${chosenApprovals.length} approvals (unconfirmed), ${chosenReqs.length} requirements.`,
          );
        } else {
          failedOrMissing.push(`ReOC record failed to save: ${recRes.error}`);
        }
      } else {
        failedOrMissing.push('No ReOC people, contacts, approvals, or requirements selected.');
      }

      // 3. Save reviewed agency frequencies — name EVERY failure with its reason (B7)
      let freqCount = 0;
      const selectedFreqs = freqSuggestions.filter((f) => state.acceptedFrequencyIds.includes(f.id));
      for (const f of selectedFreqs) {
        const res = await agencyFrequencyStore.add({
          name: f.name,
          type: f.type,
          value: f.value,
          areaOrScope: '',
          whenToUse: f.whenToUse,
          sourceKind: 'manual',
          sourceLabel: cleanTitle,
          sourcePage: f.pageNumber !== null ? String(f.pageNumber) : f.sectionLabel,
          dateChecked: getLocalDateIso(),
          operatorScope: opName,
        });
        if (res.ok) freqCount += 1;
        else failedOrMissing.push(`Frequency "${f.name}" (${f.value}) failed to save: ${res.error}`);
      }
      if (freqCount > 0) saved.push(`Saved ${freqCount} standing agency frequenc${freqCount === 1 ? 'y' : 'ies'}.`);
      else if (selectedFreqs.length === 0) failedOrMissing.push('No agency frequencies selected.');

      // 4. Save confirmed procedures — name EVERY failure, never say "No procedures confirmed" when confirmed ones could not save (B7)
      const confirmedProcs = procSuggestions.filter((p) => state.confirmedProcedures[p.id]?.confirmed);
      let procCount = 0;
      if (confirmedProcs.length === 0) {
        failedOrMissing.push('No manual procedures confirmed.');
      } else if (!savedProfileId || !savedVersionId) {
        failedOrMissing.push(
          `${confirmedProcs.length} confirmed procedure${confirmedProcs.length === 1 ? '' : 's'} could not be saved because no operating profile was created (complete all four limits in Step 4).`,
        );
      } else {
        for (const p of confirmedProcs) {
          const decision = state.confirmedProcedures[p.id];
          const ops =
            decision.operationTypes && decision.operationTypes.length > 0
              ? decision.operationTypes
              : decision.operationType
                ? [decision.operationType]
                : [];
          if (ops.length === 0) {
            failedOrMissing.push(`Procedure "${p.heading}" failed to save: no operation type selected.`);
            continue;
          }
          const wordingToSave = (decision.editedWording ?? p.exactWording).trim();
          const res = await flightProcedureStore.add({
            profileId: savedProfileId,
            versionId: savedVersionId,
            situation: p.situation,
            operationType: ops[0],
            operationTypes: ops,
            heading: p.heading,
            exactWording: wordingToSave,
            document: cleanTitle,
            version: verLabel,
            page: p.pageRangeLabel,
            dateConfirmed: getLocalDateIso(),
            confirmed: true,
          });
          if (res.ok) procCount += 1;
          else failedOrMissing.push(`Procedure "${p.heading}" failed to save: ${res.error}`);
        }
        if (procCount > 0) {
          saved.push(`Saved ${procCount} confirmed procedure${procCount === 1 ? '' : 's'}.`);
        }
      }

      // A4: State any unread page ranges in final summary
      if (unreadPageRanges.length > 0) {
        failedOrMissing.push(`Pages not read: ${formatPageRanges(unreadPageRanges)} (of ${state.totalPdfPages} total pages).`);
      }

      updateProgress({
        step: 6,
        savedProfileVersionId: savedVersionId,
        savedSummary: saved,
        missingSummary: failedOrMissing,
      });
    } finally {
      setBusy(false);
    }
  }

  async function useSavedProfile() {
    if (!state.savedProfileVersionId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await profileStore.select(state.savedProfileVersionId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setUi({ operatingSource: 'reoc', operatingSourceExplicit: true });
      setActivated(true);
    } finally {
      setBusy(false);
    }
  }

  const scrollRef = useRef<any>(null);
  const [highlightRights, setHighlightRights] = useState(false);
  const [highlightOwnership, setHighlightOwnership] = useState(false);
  const [expandedStrippedIds, setExpandedStrippedIds] = useState<Record<string, boolean>>({});
  const rightsRowY = useRef(0);
  const ownershipRowY = useRef(0);

  useEffect(() => {
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
    setHighlightRights(false);
    setHighlightOwnership(false);
  }, [state.step]);

  function handleImportBack() {
    setError(null);
    if (state.step === 3) {
      updateProgress({ step: 1 });
      return;
    }
    if (state.step === 4) {
      updateProgress({ step: 3 });
      return;
    }
    if (state.step === 5) {
      updateProgress({ step: 4 });
      return;
    }
    if (router.canGoBack()) router.back();
    else router.navigate('/');
  }

  function handleStep3Next() {
    if (!state.ownership) {
      setHighlightOwnership(true);
      setError('Choose what this document is before continuing.');
      scrollRef.current?.scrollTo?.({ y: Math.max(0, ownershipRowY.current - 20), animated: true });
      return;
    }
    setHighlightOwnership(false);
    if (!canFillOperatorStores(state.ownership)) {
      void saveReviewedImport();
      return;
    }
    if (!cleanSuggestedOperatorName(state.operatorName)) {
      setError('Enter your operator name before continuing.');
      scrollRef.current?.scrollTo?.({ y: 0, animated: true });
      return;
    }
    setError(null);
    updateProgress({
      step: 4,
      operatorName: cleanSuggestedOperatorName(state.operatorName),
      manualTitle: cleanManualTitle(state.manualTitle),
      manualVersion: cleanManualVersion(state.manualVersion),
    });
  }

  const keptPeopleCount = state.acceptedPeopleIds.length;
  const totalPeopleCount = reocExtraction?.keyPeople.length ?? 0;
  const keptContactsCount = state.acceptedContactIds.length;
  const totalContactsCount = reocExtraction?.contacts.length ?? 0;
  const keptFreqCount = state.acceptedFrequencyIds.length;
  const totalFreqCount = freqSuggestions.length;
  const keptApprovalsCount = state.acceptedApprovalIds.length;
  const totalApprovalsCount = allApprovals.length;
  const keptReqCount = state.acceptedRequirementIds.length;
  const totalReqCount = reocExtraction?.requirements.length ?? 0;
  const confirmedProcCount = getConfirmedProcCount();
  const totalProcCount = procSuggestions.length;
  const likelyProcs = procSuggestions.filter((p) => p.confidence !== 'possible');
  const possibleProcs = procSuggestions.filter((p) => p.confidence === 'possible');

  const importFooter =
    state.step === 3 ? (
      <ActionButton
        label={canFillOperatorStores(state.ownership) ? 'Next' : 'Finish'}
        icon="arrow-right"
        onPress={handleStep3Next}
        testID="import-next-3"
      />
    ) : state.step === 4 ? (
      <ActionButton
        label="Next"
        icon="arrow-right"
        onPress={() => updateProgress({ step: 5 })}
        testID="import-next-4"
      />
    ) : state.step === 5 ? (
      <ActionButton
        label={busy ? 'Saving…' : 'Save'}
        icon="save"
        disabled={busy}
        onPress={() => void saveReviewedImport(false)}
        testID="import-save"
      />
    ) : undefined;

  return (
    <Screen
      eyebrow="Guided import"
      title="Import operations manual"
      subtitle="Offline on this device. Nothing is saved until you review it."
      back
      narrow
      onBack={handleImportBack}
      scrollRef={scrollRef}
      footer={importFooter}
    >
      {/* Progress line */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginBottom: 10 }} testID="import-progress-line">
        {STEPS.map((s) => (
          <View
            key={s.num}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              backgroundColor: state.step === s.num ? c.ink : s.num < state.step ? c.signal : c.card,
              borderWidth: 1,
              borderColor: c.ink,
            }}
          >
            <Text style={{ color: state.step === s.num ? c.background : s.num < state.step ? c.onSignal : c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>
              {s.label}
            </Text>
          </View>
        ))}
      </View>

      {readBlocked || storageError || saveProgressError ? (
        <Callout title="Import progress storage" tone="danger">
          {saveProgressError ?? storageError ?? 'Saved import progress could not be read. Existing data was preserved.'}
        </Callout>
      ) : null}
      {error ? <Callout title="Check this step" tone="danger">{error}</Callout> : null}
      {notice ? <Callout title="Update" tone="good">{notice}</Callout> : null}

      {/* STEP 1: CHOOSE */}
      {state.step === 1 ? (
        <Panel>
          <SectionHeading title="1. Choose a manual file" detail="PDF, Word (.docx), text, or Markdown. Read offline on this device." />
          <Callout title="PDF reading">
            PDF reading needs the installed iPhone or iPad app. Word (.docx), plain text, and Markdown also work in the browser.
          </Callout>
          <View onLayout={(e) => { rightsRowY.current = e.nativeEvent.layout.y; }}>
            <CheckRow
              checked={state.rightsConfirmed}
              highlighted={highlightRights && !state.rightsConfirmed}
              onPress={() => {
                setHighlightRights(false);
                updateProgress({ rightsConfirmed: !state.rightsConfirmed });
              }}
              testID="import-rights-checkbox"
              label="I am permitted to keep this copy on this device"
              detail="Includes keeping its extracted text on this device."
            />
          </View>

          {confirmStartAgain ? (
            <Callout title="Start again with a new manual?" tone="warning">
              <Text style={{ color: c.foreground, fontSize: ui.fs(14) }} testID="import-start-again-prompt">
                {`Start again with a new manual? Your unsaved choices for ${state.fileName || 'the current manual'} will be cleared.`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton secondary label="Cancel" onPress={() => setConfirmStartAgain(false)} testID="import-start-again-cancel" />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Start again" onPress={() => void chooseFile()} testID="import-start-again-confirm" />
                </View>
              </View>
            </Callout>
          ) : (
            <ActionButton
              icon="upload"
              label={busy ? 'Opening…' : 'Choose manual file'}
              disabled={busy}
              onPress={onChooseFilePress}
              testID="import-choose-file"
            />
          )}

          {state.extractedPages.length > 0 ? (
            <ActionButton
              secondary
              icon="play"
              label={`Resume (${state.fileName})`}
              onPress={() => updateProgress({ step: 3 })}
              testID="import-resume"
            />
          ) : null}
        </Panel>
      ) : null}

      {/* STEP 2: READ */}
      {state.step === 2 ? (
        <Panel>
          <SectionHeading title="2. Reading on this device" detail="Extracting text before asking for details." />
          <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{state.fileName}</Text>
          {busy && readProgress ? (
            <>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
                Reading page {readProgress.completed} of {readProgress.total}…
              </Text>
              <ActionButton
                secondary
                icon="x"
                label="Cancel reading"
                onPress={() => { cancelRef.current = true; }}
                testID="import-cancel-read"
              />
            </>
          ) : null}

          {pageLimitHit ? (
            <View style={{ gap: 8 }} testID="import-page-range-panel">
              <Callout title={`File has ${pageLimitHit.totalPages} pages (limit is ${pageLimitHit.maxPages} per part)`} tone="warning">
                Read this PDF in parts of up to {pageLimitHit.maxPages} pages. All parts are merged into one review, and any unread pages are shown in the final summary.
              </Callout>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <TextField label="Start page" value={pageRangeStart} onChangeText={setPageRangeStart} keyboardType="number-pad" testID="import-range-start" />
                </View>
                <View style={{ flex: 1 }}>
                  <TextField label="End page" value={pageRangeEnd} onChangeText={setPageRangeEnd} keyboardType="number-pad" testID="import-range-end" />
                </View>
              </View>
              {localUri ? (
                <ActionButton
                  label={`Read pages ${pageRangeStart}–${pageRangeEnd}`}
                  icon="book-open"
                  disabled={busy}
                  onPress={() => {
                    const s = Math.max(1, Number.parseInt(pageRangeStart, 10) || 1);
                    const e = Math.min(pageLimitHit.totalPages, Number.parseInt(pageRangeEnd, 10) || MAX_MANUAL_PAGES);
                    if (e < s || e - s + 1 > MAX_MANUAL_PAGES) {
                      setError(`Select between 1 and ${MAX_MANUAL_PAGES} pages at a time.`);
                      return;
                    }
                    void runExtraction({
                      documentId: state.documentId ?? 'guided-import-doc',
                      fileName: state.fileName,
                      mimeType: state.mimeType,
                      uri: localUri,
                      fileSize: state.fileSize ?? null,
                      rightsConfirmed: state.rightsConfirmed,
                      rightsNote: state.rightsNote,
                      existingPages: state.extractedPages,
                      existingRanges: state.pageRangesAdded,
                      existingBasics: {
                        operatorName: state.operatorName,
                        manualTitle: state.manualTitle,
                        manualVersion: state.manualVersion,
                        manualDate: state.manualDate,
                      },
                      baseProgress: state,
                      range: { startPage: s, endPage: e },
                    });
                  }}
                  testID="import-read-range"
                />
              ) : null}
              {Platform.OS === 'web' ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
                  On web, split large PDFs in Preview or Acrobat into parts of {MAX_MANUAL_PAGES} pages or fewer, or open ANC UAV on iPhone/iPad.
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* A4: Multi-part progress, Read next part (201-400), and Continue with pages read so far */}
          {state.extractedPages.length > 0 && state.totalPdfPages ? (
            <View style={{ gap: 8 }} testID="import-multipart-panel">
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>
                Pages read: {state.extractedPages.length} of {state.totalPdfPages}
              </Text>
              {state.pageRangesAdded.map((r, i) => (
                <Text key={`${r.startPage}-${r.endPage}-${i}`} style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
                  • Part {i + 1}: pages {r.startPage}–{r.endPage}
                </Text>
              ))}
              {unreadPageRanges.length > 0 ? (
                <Text style={{ color: c.destructive, fontSize: ui.fs(13), fontWeight: '700' }} testID="import-unread-ranges">
                  Pages not yet read: {formatPageRanges(unreadPageRanges)}
                </Text>
              ) : (
                <Text style={{ color: c.foreground, fontSize: ui.fs(13), fontWeight: '700' }}>
                  All pages have been read.
                </Text>
              )}

              {nextPartRange ? (
                needReselectForPart || !localUri ? (
                  <ActionButton
                    label={`Choose ${state.fileName} to read ${nextPartRange.startPage}–${nextPartRange.endPage}`}
                    icon="upload"
                    disabled={busy}
                    onPress={() => void reselectFileForNextPart(nextPartRange)}
                    testID="import-reselect-next-part"
                  />
                ) : (
                  <ActionButton
                    label={`Read next part (${nextPartRange.startPage}–${nextPartRange.endPage})`}
                    icon="book-open"
                    disabled={busy}
                    onPress={() =>
                      void runExtraction({
                        documentId: state.documentId ?? 'guided-import-doc',
                        fileName: state.fileName,
                        mimeType: state.mimeType,
                        uri: localUri,
                        fileSize: state.fileSize ?? null,
                        rightsConfirmed: state.rightsConfirmed,
                        rightsNote: state.rightsNote,
                        existingPages: state.extractedPages,
                        existingRanges: state.pageRangesAdded,
                        existingBasics: {
                          operatorName: state.operatorName,
                          manualTitle: state.manualTitle,
                          manualVersion: state.manualVersion,
                          manualDate: state.manualDate,
                        },
                        baseProgress: state,
                        range: nextPartRange,
                      })
                    }
                    testID="import-read-next-part"
                  />
                )
              ) : null}

              <ActionButton
                secondary={Boolean(nextPartRange)}
                label={nextPartRange ? 'Continue with pages read so far' : 'Next'}
                icon="arrow-right"
                onPress={() => updateProgress({ step: 3 })}
                testID="import-continue-partial"
              />
            </View>
          ) : null}

          <ActionButton secondary label="Choose a different file" onPress={() => updateProgress({ step: 1 })} />
        </Panel>
      ) : null}

      {/* STEP 3: CHECK THE BASICS */}
      {state.step === 3 ? (
        <Panel>
          <SectionHeading title="3. Check the basics" detail="Accept or correct what was found on the opening pages." />
          <TextField
            label={`Operator name${reocExtraction?.identity.sourcePage ? ` (found on p. ${reocExtraction.identity.sourcePage})` : ''}`}
            value={state.operatorName}
            onChangeText={(v) => updateProgress({ operatorName: v })}
            placeholder="Not found, enter your operator name"
            testID="import-operator-name"
          />
          <TextField
            label={`Manual title${sourceSuggestions?.titles[0]?.pageNumber ? ` (found on p. ${sourceSuggestions.titles[0].pageNumber})` : ''}`}
            value={state.manualTitle}
            onChangeText={(v) => updateProgress({ manualTitle: v })}
            testID="import-manual-title"
          />
          <TextField
            label={`Version${sourceSuggestions?.versions[0]?.pageNumber ? ` (found on p. ${sourceSuggestions.versions[0].pageNumber})` : ''}`}
            value={state.manualVersion}
            onChangeText={(v) => updateProgress({ manualVersion: v })}
            placeholder="e.g. 1.0"
            testID="import-manual-version"
          />
          <TextField
            label={`Date${sourceSuggestions?.dates[0]?.pageNumber ? ` (found on p. ${sourceSuggestions.dates[0].pageNumber})` : ''}`}
            value={state.manualDate}
            onChangeText={(v) => updateProgress({ manualDate: v })}
            testID="import-manual-date"
          />

          <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800', marginTop: 6 }}>
            What kind of document is this?
          </Text>
          {profileExtraction?.isTemplateWithPlaceholders ? (
            <Callout title="Template placeholders detected" tone="warning">
              This file contains blank template placeholders ({profileExtraction.placeholderFindings.slice(0, 3).join(', ')}). Only select "My operator's manual" if it is your completed, current manual.
            </Callout>
          ) : null}
          {profileExtraction?.isGuidanceOrReport ? (
            <Callout title="Guidance or report detected" tone="warning">
              {profileExtraction.guidanceOrReportReason}
            </Callout>
          ) : null}

          <View onLayout={(e) => { ownershipRowY.current = e.nativeEvent.layout.y; }} style={{ gap: 8 }}>
            {OWNERSHIP_OPTIONS.map((opt) => {
              const selected = state.ownership === opt.value;
              return (
                <CheckRow
                  key={opt.value}
                  variant="radio"
                  checked={selected}
                  highlighted={highlightOwnership && !state.ownership}
                  onPress={() => {
                    setHighlightOwnership(false);
                    updateProgress({ ownership: opt.value });
                  }}
                  testID={`ownership-${opt.value}`}
                  label={opt.label}
                  detail={opt.detail}
                />
              );
            })}
          </View>

          {state.ownership && !canFillOperatorStores(state.ownership) ? (
            <Callout title="Reference only" tone="warning">
              Only "My operator's manual" can fill a profile, ReOC record, or procedure. You can still browse all extracted passages for reference.
            </Callout>
          ) : null}
        </Panel>
      ) : null}

      {/* STEP 4: CHECK THE FIGURES (one by one, NO bulk accept) */}
      {state.step === 4 ? (
        <Panel>
          <SectionHeading title="4. Check the figures" detail="Review each limit one by one: Use, Edit, or Leave blank. No bulk accept." />
          <Seg
            label="Operation type for this profile"
            value={state.operationScope}
            onChange={changeOperationScope}
            options={[
              ['VLOS', 'VLOS'],
              ['EVLOS', 'EVLOS'],
              ['BVLOS', 'BVLOS'],
            ] as const}
          />
          <TextField
            label="Profile name"
            value={state.profileName}
            onChangeText={(v) => updateProgress({ profileName: v })}
            placeholder={`e.g. ${state.operationScope} Standard`}
            testID="import-profile-name"
          />

          {LIMIT_FIELDS.map(({ field, label, unit }) => {
            const summary = activeDraftProposal?.limitSummaries[field];
            const decision = state.figureDecisions[field];
            const suggested = summary?.suggestedValue ?? '';
            const firstCand = summary?.candidates[0];
            const editVal = editFieldDraft[field] ?? decision?.value ?? suggested;
            // B12: Plain English location + quoted sentence
            const locationText = firstCand
              ? formatPageOrSection(firstCand.pageNumber, firstCand.section)
              : '';
            const quotedSentence = firstCand?.originalWording
              ? `“${firstCand.originalWording.trim().slice(0, 180)}”`
              : '';
            return (
              <View key={field} style={{ borderTopWidth: 2, borderTopColor: c.border, paddingTop: 10, gap: 6 }} testID={`figure-row-${field}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{label} ({unit})</Text>
                  <Badge tone={decision?.mode === 'use' || decision?.mode === 'edit' ? 'good' : 'muted'}>
                    {decision ? `${decision.mode.toUpperCase()}${decision.value ? `: ${decision.value}` : ''}` : 'REVIEW'}
                  </Badge>
                </View>
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
                  {suggested
                    ? `Suggested: ${suggested} ${unit} — Found on ${locationText}${quotedSentence ? `: ${quotedSentence}` : ''}`
                    : summary?.status === 'conflict'
                      ? summary.reason
                      : 'Not found in this manual.'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {suggested ? (
                    <Pressable
                      onPress={() => setFigureDecision(field, 'use', suggested)}
                      testID={`figure-use-${field}`}
                      style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 2, borderColor: c.ink, backgroundColor: decision?.mode === 'use' ? c.signal : c.background }}
                    >
                      <Text style={{ color: c.foreground, fontWeight: '800', fontSize: ui.fs(13) }}>Use {suggested}</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => setFigureDecision(field, 'edit', editVal)}
                    testID={`figure-edit-${field}`}
                    style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 2, borderColor: c.ink, backgroundColor: decision?.mode === 'edit' ? c.signal : c.background }}
                  >
                    <Text style={{ color: c.foreground, fontWeight: '800', fontSize: ui.fs(13) }}>Edit</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setFigureDecision(field, 'blank', '')}
                    testID={`figure-blank-${field}`}
                    style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 2, borderColor: c.ink, backgroundColor: decision?.mode === 'blank' ? c.signal : c.background }}
                  >
                    <Text style={{ color: c.foreground, fontWeight: '800', fontSize: ui.fs(13) }}>Leave blank</Text>
                  </Pressable>
                </View>
                {decision?.mode === 'edit' ? (
                  <TextField
                    label={`Your ${label} (${unit})`}
                    value={editVal}
                    onChangeText={(v) => {
                      setEditFieldDraft((prev) => ({ ...prev, [field]: v }));
                      setFigureDecision(field, 'edit', v);
                    }}
                    keyboardType="decimal-pad"
                    testID={`figure-input-${field}`}
                  />
                ) : null}
              </View>
            );
          })}

          {(activeDraftProposal?.aircraftCandidates.length ?? 0) > 0 ? (
            <View style={{ borderTopWidth: 2, borderTopColor: c.border, paddingTop: 10, gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
                {`Aircraft: ${state.selectedAircraftIds.length} of ${activeDraftProposal?.aircraftCandidates.length ?? 0} kept`}
              </Text>
              {activeDraftProposal?.aircraftCandidates.map((ac) => {
                const kept = state.selectedAircraftIds.includes(ac.id);
                return (
                  <CheckRow
                    key={ac.id}
                    checked={kept}
                    onPress={() => updateProgress({ selectedAircraftIds: toggleId(state.selectedAircraftIds, ac.id) })}
                    label={`Keep ${ac.name} (${ac.distanceM} m)`}
                    detail={ac.distanceNote}
                  />
                );
              })}
            </View>
          ) : null}
        </Panel>
      ) : null}

      {/* STEP 5: CHECK THE REST (one group at a time, each skippable) */}
      {state.step === 5 ? (
        <Panel>
          <SectionHeading title="5. Check the rest" detail="Review one group at a time. Skip any group to finish later." />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {GROUPS.map((g) => (
              <Pressable
                key={g.key}
                onPress={() => updateProgress({ activeGroup: g.key })}
                testID={`import-group-tab-${g.key}`}
                style={{
                  minHeight: 42,
                  paddingHorizontal: 10,
                  justifyContent: 'center',
                  borderWidth: 2,
                  borderColor: c.ink,
                  backgroundColor: state.activeGroup === g.key ? c.ink : c.card,
                }}
              >
                <Text style={{ color: state.activeGroup === g.key ? c.background : c.foreground, fontSize: ui.fs(13), fontWeight: '800' }}>
                  {g.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {state.activeGroup === 'people' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="import-count-people">
                {`People: ${keptPeopleCount} of ${totalPeopleCount} kept`}
              </Text>
              {totalPeopleCount === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No key people found in this manual.</Text>
              ) : (
                reocExtraction?.keyPeople.map((p) => {
                  const kept = state.acceptedPeopleIds.includes(p.id);
                  return (
                    <CheckRow
                      key={p.id}
                      checked={kept}
                      onPress={() => updateProgress({ acceptedPeopleIds: toggleId(state.acceptedPeopleIds, p.id) })}
                      label={`Keep ${p.position}: ${p.name}`}
                      detail={formatPageOrSection(p.sourcePage)}
                    />
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'contacts' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="import-count-contacts">
                {`Contacts: ${keptContactsCount} of ${totalContactsCount} kept`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>000 is always blocked.</Text>
              {totalContactsCount === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No operator contacts found in this manual.</Text>
              ) : (
                reocExtraction?.contacts.map((ct) => {
                  const kept = state.acceptedContactIds.includes(ct.id);
                  return (
                    <CheckRow
                      key={ct.id}
                      checked={kept}
                      onPress={() => updateProgress({ acceptedContactIds: toggleId(state.acceptedContactIds, ct.id) })}
                      label={`Keep this contact: ${ct.nameOrRole}`}
                      detail={`${ct.number} · ${formatPageOrSection(ct.sourcePage)}`}
                    />
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'frequencies' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="import-count-frequencies">
                {`Frequencies: ${keptFreqCount} of ${totalFreqCount} kept`}
              </Text>
              {totalFreqCount === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No agency voice frequencies found in this manual.</Text>
              ) : (
                freqSuggestions.map((f) => {
                  const kept = state.acceptedFrequencyIds.includes(f.id);
                  return (
                    <CheckRow
                      key={f.id}
                      checked={kept}
                      onPress={() => updateProgress({ acceptedFrequencyIds: toggleId(state.acceptedFrequencyIds, f.id) })}
                      label={`Keep ${f.name} · ${f.value}`}
                      detail={`${f.sectionLabel} — ${f.sourceExcerpt}`}
                    />
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'approvals' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="import-count-approvals">
                {`Approvals: ${keptApprovalsCount} of ${totalApprovalsCount} kept`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>CASA approvals are saved unconfirmed until checked on file.</Text>
              {totalApprovalsCount === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No CASA approval instruments found in this file.</Text>
              ) : (
                allApprovals.map((a) => {
                  const kept = state.acceptedApprovalIds.includes(a.id);
                  return (
                    <CheckRow
                      key={a.id}
                      checked={kept}
                      onPress={() => updateProgress({ acceptedApprovalIds: toggleId(state.acceptedApprovalIds, a.id) })}
                      label={`Keep ${a.instrumentNumber} (${a.allows})`}
                      detail={a.expiryDate ? `Expires ${a.expiryDate}` : undefined}
                    />
                  );
                })
              )}
            </View>
          ) : null}

          {/* B8: Requirements show first 30 with "Showing 30 of N" and Show more */}
          {state.activeGroup === 'requirements' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="import-count-requirements">
                {`Requirements: ${keptReqCount} of ${totalReqCount} kept`}
              </Text>
              {totalReqCount === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No requirements extracted from this manual.</Text>
              ) : (
                <>
                  <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '700' }} testID="requirements-showing-count">
                    {`Showing ${Math.min(reqVisibleCount, reocExtraction!.requirements.length)} of ${reocExtraction!.requirements.length}`}
                  </Text>
                  {reocExtraction!.requirements.slice(0, reqVisibleCount).map((r) => {
                    const kept = state.acceptedRequirementIds.includes(r.id);
                    return (
                      <CheckRow
                        key={r.id}
                        checked={kept}
                        onPress={() => updateProgress({ acceptedRequirementIds: toggleId(state.acceptedRequirementIds, r.id) })}
                        label={`Keep ${r.operation} · ${r.group} (${formatPageOrSection(r.sourcePage)})`}
                        detail={r.exactWording}
                      />
                    );
                  })}
                  {reqVisibleCount < reocExtraction!.requirements.length ? (
                    <ActionButton
                      secondary
                      icon="chevron-down"
                      label="Show more"
                      onPress={() => setReqVisibleCount((n) => n + 30)}
                      testID="requirements-show-more"
                    />
                  ) : null}
                </>
              )}
            </View>
          ) : null}

          {state.activeGroup === 'procedures' ? (
            <View style={{ gap: 10 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="import-count-procedures">
                {`Procedures: ${confirmedProcCount} of ${totalProcCount} confirmed`}
              </Text>
              {procSuggestions.length === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }} testID="procedures-not-found">
                  Not found in this manual. Never written or copied from another operator.
                </Text>
              ) : (
                [...likelyProcs, ...possibleProcs].map((p, idx) => {
                  const isFirstPossible = p.confidence === 'possible' && idx === likelyProcs.length;
                  const decision = state.confirmedProcedures[p.id];
                  const selectedOps = getSelectedOpsForProc(p.id, p.operationType);
                  const confirmed = Boolean(decision?.confirmed);
                  const currentWording = decision?.editedWording ?? p.exactWording;
                  const tooLong = currentWording.length > PROCEDURE_SAVE_CHAR_LIMIT;
                  const needsIncompleteAck = p.mayBeIncomplete && !decision?.incompleteChecked;
                  const sourceExpanded = Boolean(expandedSourceIds[p.id]);
                  const strippedExpanded = Boolean(expandedStrippedIds[p.id]);
                  const strippedLines = p.strippedHeaderLines ?? [];
                  const locLabel = p.pageStart !== null ? `p. ${p.pageRangeLabel}` : p.pageRangeLabel;

                  return (
                    <View key={p.id} style={{ gap: 8 }}>
                      {isFirstPossible ? (
                        <View style={{ borderTopWidth: 3, borderTopColor: c.ink, paddingTop: 10 }}>
                          <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="possible-matches-heading">
                            Possible matches
                          </Text>
                          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
                            These passages matched procedure keywords with lower certainty. Check before confirming.
                          </Text>
                        </View>
                      ) : null}
                      <View style={{ borderTopWidth: 2, borderTopColor: c.border, paddingTop: 10, gap: 8 }} testID={`suggested-proc-${p.id}`}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                          <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800', flex: 1 }}>
                            {p.heading} ({PROCEDURE_SITUATION_LABELS[p.situation]} · {locLabel})
                          </Text>
                          {p.mayBeIncomplete ? <Badge tone="warning">Check: may be incomplete</Badge> : null}
                        </View>
                        {p.incompleteReason ? (
                          <Text style={{ color: c.destructive, fontSize: ui.fs(14), fontWeight: '700' }}>{p.incompleteReason}</Text>
                        ) : null}
                        {tooLong ? (
                          <Callout title="Wording exceeds 4,000-character limit" tone="danger">
                            {`This wording is ${currentWording.length.toLocaleString()} characters. Edit it to ${PROCEDURE_SAVE_CHAR_LIMIT.toLocaleString()} characters or fewer after checking your manual before confirming.`}
                          </Callout>
                        ) : null}

                        {procEditingId === p.id ? (
                          <View style={{ gap: 6 }}>
                            <TextField
                              label="Edit procedure wording (leaves unconfirmed)"
                              value={procEditDraft}
                              onChangeText={setProcEditDraft}
                              multiline
                              testID={`edit-proc-input-${p.id}`}
                            />
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <View style={{ flex: 1 }}>
                                <ActionButton secondary label="Cancel" onPress={() => setProcEditingId(null)} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <ActionButton
                                  label="Save edit"
                                  onPress={() => {
                                    updateProgress({
                                      confirmedProcedures: {
                                        ...state.confirmedProcedures,
                                        [p.id]: {
                                          ...decision,
                                          confirmed: false,
                                          editedWording: procEditDraft.trim(),
                                          operationType: selectedOps[0],
                                          operationTypes: selectedOps,
                                        },
                                      },
                                    });
                                    setProcEditingId(null);
                                  }}
                                  testID={`save-proc-edit-${p.id}`}
                                />
                              </View>
                            </View>
                          </View>
                        ) : (
                          <>
                            <Text selectable style={{ color: c.foreground, fontSize: ui.fs(15), lineHeight: 22 }}>
                              {currentWording}
                            </Text>
                            <ActionButton
                              secondary
                              icon="edit-2"
                              label="Edit wording"
                              onPress={() => {
                                setProcEditingId(p.id);
                                setProcEditDraft(currentWording);
                              }}
                              testID={`edit-proc-btn-${p.id}`}
                            />
                          </>
                        )}

                        {/* Full source page text + B1 stripped page headers disclosure */}
                        <View style={{ backgroundColor: c.background, borderLeftWidth: 3, borderLeftColor: c.border, padding: 8, gap: 6 }}>
                          <Pressable
                            onPress={() => setExpandedSourceIds((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}
                            testID={`toggle-source-text-${p.id}`}
                          >
                            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '800' }}>
                              SOURCE PAGE TEXT ({sourceExpanded ? 'HIDE FULL TEXT' : 'SHOW FULL SOURCE'})
                            </Text>
                          </Pressable>
                          {sourceExpanded ? (
                            <ScrollView style={{ maxHeight: 320 }} nestedScrollEnabled>
                              <Text selectable style={{ color: c.mutedForeground, fontSize: ui.fs(12), lineHeight: 18 }}>
                                {p.sourcePageText}
                              </Text>
                            </ScrollView>
                          ) : (
                            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12) }} numberOfLines={4}>
                              {p.sourcePageText}
                            </Text>
                          )}
                          {strippedLines.length > 0 ? (
                            <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6, gap: 4 }}>
                              <Pressable
                                onPress={() => setExpandedStrippedIds((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                                style={{ minHeight: 44, justifyContent: 'center' }}
                                testID={`toggle-stripped-headers-${p.id}`}
                              >
                                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '800' }}>
                                  {`Lines removed as page headers (${strippedLines.length}) — ${strippedExpanded ? 'Hide' : 'Show'}`}
                                </Text>
                              </Pressable>
                              {strippedExpanded ? (
                                <Text selectable style={{ color: c.mutedForeground, fontSize: ui.fs(12), lineHeight: 18 }}>
                                  {strippedLines.join('\n')}
                                </Text>
                              ) : null}
                            </View>
                          ) : null}
                        </View>

                        {/* Operation types as CheckRow controls */}
                        <View style={{ gap: 6 }}>
                          <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>
                            {p.operationType
                              ? `Detected: ${p.operationType}${p.operationTypeReason ? ` (${p.operationTypeReason})` : ''}`
                              : 'Which operations does this apply to? (pick one or more)'}
                          </Text>
                          <View style={{ gap: 6 }}>
                            {OPERATION_TYPES.map((op) => {
                              const active = selectedOps.includes(op);
                              return (
                                <CheckRow
                                  key={op}
                                  checked={active}
                                  onPress={() => toggleProcOp(p.id, op, p.operationType)}
                                  testID={`proc-op-${p.id}-${op}`}
                                  label={op}
                                />
                              );
                            })}
                          </View>
                        </View>

                        {/* Second deliberate step when flagged incomplete */}
                        {p.mayBeIncomplete ? (
                          <CheckRow
                            checked={Boolean(decision?.incompleteChecked)}
                            onPress={() =>
                              updateProgress({
                                confirmedProcedures: {
                                  ...state.confirmedProcedures,
                                  [p.id]: {
                                    ...decision,
                                    confirmed: decision?.incompleteChecked ? false : Boolean(decision?.confirmed),
                                    incompleteChecked: !decision?.incompleteChecked,
                                    operationType: selectedOps[0],
                                    operationTypes: selectedOps,
                                  },
                                },
                              })
                            }
                            testID={`proc-incomplete-ack-${p.id}`}
                            label="I have checked the full wording against my manual"
                          />
                        ) : null}

                        <CheckRow
                          checked={confirmed}
                          disabled={selectedOps.length === 0 || tooLong || (!confirmed && needsIncompleteAck)}
                          onPress={() => {
                            if (selectedOps.length === 0 || tooLong) return;
                            updateProgress({
                              confirmedProcedures: {
                                ...state.confirmedProcedures,
                                [p.id]: {
                                  ...decision,
                                  confirmed: !confirmed,
                                  operationType: selectedOps[0],
                                  operationTypes: selectedOps,
                                },
                              },
                            });
                          }}
                          testID={`confirm-suggested-proc-${p.id}`}
                          label="Confirm this procedure"
                          detail="Matches my manual wording (does not imply regulatory approval)."
                        />
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          ) : null}

          {/* A2: Pre-save summary of what is ticked in each group */}
          <View
            style={{ borderTopWidth: 2, borderTopColor: c.ink, paddingTop: 10, gap: 4 }}
            testID="import-pre-save-summary"
          >
            <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
              Ready to save
            </Text>
            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), lineHeight: 20 }}>
              {`People: ${keptPeopleCount} of ${totalPeopleCount} · Contacts: ${keptContactsCount} of ${totalContactsCount} · Frequencies: ${keptFreqCount} of ${totalFreqCount} · Approvals: ${keptApprovalsCount} of ${totalApprovalsCount} · Requirements: ${keptReqCount} of ${totalReqCount} · Procedures: ${confirmedProcCount} of ${totalProcCount} confirmed`}
            </Text>
          </View>

          {state.documentId ? (
            <ActionButton
              secondary
              icon="list"
              label="All extracted passages"
              onPress={() => router.push({ pathname: '/manual-analysis', params: { documentId: state.documentId ?? '' } })}
              testID="import-all-passages"
            />
          ) : null}

          {/* B7: Warn before saving when confirmed procedures exist but limits are blank */}
          {blankLimitsWarning ? (
            <Callout title="Limits are blank — confirmed procedures cannot be attached yet" tone="warning">
              <Text style={{ color: c.foreground, fontSize: ui.fs(14) }} testID="import-blank-limits-warning">
                {`You confirmed ${getConfirmedProcCount()} procedure(s), but one or more of the four limits in Step 4 are blank. Go back to enter the four limits so your procedures can be saved with your profile.`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    secondary
                    label="Save anyway"
                    onPress={() => void saveReviewedImport(true)}
                    testID="import-blank-limits-anyway"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="Go back"
                    onPress={() => {
                      setBlankLimitsWarning(false);
                      updateProgress({ step: 4 });
                    }}
                    testID="import-blank-limits-back"
                  />
                </View>
              </View>
            </Callout>
          ) : null}
        </Panel>
      ) : null}

      {/* STEP 6: SAVE SUMMARY + SEPARATE "USE THIS PROFILE" */}
      {state.step === 6 ? (
        <Panel>
          <SectionHeading title="6. Saved on this device" detail="Saving never activates a profile automatically." />
          {state.savedSummary.length > 0 ? (
            <Callout title="What was saved" tone="good">
              {state.savedSummary.join('\n')}
            </Callout>
          ) : null}
          {state.missingSummary.length > 0 ? (
            <Callout title="Not saved or still missing" tone="warning">
              {state.missingSummary.join('\n')}
            </Callout>
          ) : null}
          {state.savedProfileVersionId ? (
            activated ? (
              <Callout title="Profile now in use" tone="good">
                Aviate, Comms, and Traffic now use this profile version.
              </Callout>
            ) : (
              <ActionButton
                label="Use this profile"
                icon="check-circle"
                disabled={busy}
                onPress={() => void useSavedProfile()}
                testID="import-use-profile"
              />
            )
          ) : null}
          <ActionButton
            secondary
            label="Start another import"
            onPress={() => {
              clearLocalComponentState();
              const fresh = createInitialGuidedImportProgress();
              setState(fresh);
              setLocalUri(null);
              void guidedImportStore.clear();
            }}
            testID="import-start-another"
          />
          <ActionButton secondary label="Done" onPress={() => router.navigate('/')} testID="import-done" />
        </Panel>
      ) : null}
    </Screen>
  );
}
