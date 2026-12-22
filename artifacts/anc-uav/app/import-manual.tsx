import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, Screen, SectionHeading, Seg, TextField } from '@/components/FieldKit';
import { useAppData } from '@/context/AppDataContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { agencyFrequencyStore } from '@/lib/agency-frequencies';
import { newAircraftId, parseDistance, type Aircraft } from '@/lib/aircraft';
import {
  PROCEDURE_SITUATION_LABELS,
  flightProcedureStore,
  type OperationType,
} from '@/lib/flight-procedures';
import {
  canFillOperatorStores,
  createInitialGuidedImportProgress,
  guidedImportStore,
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
  extractProfileCandidatesFromManual,
  extractSourceDetailSuggestions,
  type ProfileLimitField,
} from '@/lib/manual-profile-candidates';
import {
  extractFrequencySuggestions,
  extractProcedureSuggestions,
} from '@/lib/manual-suggestions';
import { profileStore } from '@/lib/profile-store';
import { extractCasaInstrument, extractReocFromManual } from '@/lib/reoc-extractor';
import { createBlankReocRecord } from '@/lib/reoc-records';
import { reocStore } from '@/lib/reoc-store';
import { pickAndImportContent } from '@/lib/imports';
import { setUi } from '@/lib/ui-store';
import type { ExtractedManualPage, ManualAnalysisIndex, ManualSourceMetadata } from '@/data/types';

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
  const [activated, setActivated] = useState(false);
  const [editFieldDraft, setEditFieldDraft] = useState<Record<string, string>>({});
  const [procOpChoices, setProcOpChoices] = useState<Record<string, OperationType>>({});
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
      if (doc?.localUri) setLocalUri(doc.localUri);
    }
  }, [hydrated, initialized, savedProgress, localDocuments]);

  function updateProgress(patch: Partial<GuidedImportProgress>) {
    setState((prev) => {
      const next: GuidedImportProgress = { ...prev, ...patch, updatedAt: new Date().toISOString() };
      void guidedImportStore.save(next);
      return next;
    });
  }

  // Build transient ManualAnalysisIndex from extracted pages for all existing extractors (zero filter loosening!)
  const analysisIndex: ManualAnalysisIndex | null = useMemo(() => {
    if (state.extractedPages.length === 0 || !state.extractionMethod) return null;
    const metadata: ManualSourceMetadata = {
      operatorName: state.operatorName || 'Operator not yet confirmed',
      reocLabel: state.reocLabel || '',
      sourceIssuer: state.operatorName || 'Operator',
      manualTitle: state.manualTitle || state.fileName || 'Imported manual',
      manualVersion: state.manualVersion || 'Unknown',
      country: 'Australia',
      region: 'National',
      effectiveDateNote: state.manualDate || '',
      rightsConfirmed: state.rightsConfirmed,
      rightsNote: state.rightsNote || 'Operator-supplied copy stored offline on this device.',
    };
    try {
      return buildManualAnalysisIndex({
        documentId: state.documentId ?? 'guided-import-doc',
        sourceFileName: state.fileName || 'manual.txt',
        sourceMimeType: state.mimeType || 'text/plain',
        extractionMethod: state.extractionMethod,
        metadata,
        pages: state.extractedPages.slice(0, MAX_MANUAL_PAGES),
      });
    } catch {
      return null;
    }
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
  ]);

  const sourceSuggestions = useMemo(
    () => (analysisIndex ? extractSourceDetailSuggestions(analysisIndex) : null),
    [analysisIndex],
  );
  const profileExtraction = useMemo(
    () => (analysisIndex ? extractProfileCandidatesFromManual(analysisIndex) : null),
    [analysisIndex],
  );
  const reocExtraction = useMemo(
    () => (analysisIndex ? extractReocFromManual(analysisIndex) : null),
    [analysisIndex],
  );
  const instrumentApprovals = useMemo(
    () => (analysisIndex ? extractCasaInstrument(analysisIndex) : []),
    [analysisIndex],
  );
  const allApprovals = useMemo(() => {
    const map = new Map<string, typeof instrumentApprovals[number]>();
    for (const a of instrumentApprovals) map.set(a.id, a);
    for (const a of reocExtraction?.approvals ?? []) map.set(a.id, a);
    return Array.from(map.values());
  }, [instrumentApprovals, reocExtraction]);

  const freqSuggestions = useMemo(
    () => extractFrequencySuggestions(state.extractedPages, state.manualTitle),
    [state.extractedPages, state.manualTitle],
  );
  const procSuggestions = useMemo(
    () => extractProcedureSuggestions(state.extractedPages, state.manualTitle),
    [state.extractedPages, state.manualTitle],
  );

  const activeDraftProposal = useMemo(() => {
    if (!profileExtraction) return null;
    return (
      profileExtraction.drafts.find((d) => d.operationScope === state.operationScope) ??
      profileExtraction.drafts[0] ??
      null
    );
  }, [profileExtraction, state.operationScope]);

  async function chooseFile() {
    if (busy) return;
    if (!state.rightsConfirmed) {
      setError('Confirm that you are permitted to keep this copy on this device before choosing a file.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const picked = await pickAndImportContent();
      if (!picked) return;
      if (picked.kind !== 'document') {
        setError('That file is a JSON content pack, not a PDF, Word (.docx), text, or Markdown manual.');
        return;
      }
      await addLocalDocument(picked.document);
      setLocalUri(picked.document.localUri);
      setPageLimitHit(null);
      updateProgress({
        step: 2,
        documentId: picked.document.id,
        fileName: picked.document.fileName,
        mimeType: picked.document.mimeType,
        extractedPages: [],
        extractionMethod: null,
        pageRangesAdded: [],
        totalPdfPages: null,
        savedProfileVersionId: null,
      });
      await runExtraction(picked.document.fileName, picked.document.mimeType, picked.document.localUri);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that file.');
    } finally {
      setBusy(false);
    }
  }

  async function runExtraction(
    fileName: string,
    mimeType: string,
    uri: string,
    range?: { startPage: number; endPage: number },
    appendToSet = false,
  ) {
    cancelRef.current = false;
    setBusy(true);
    setError(null);
    setReadProgress({ completed: 0, total: 1 });
    try {
      const extracted = await extractManualPages(
        { fileName, mimeType, localUri: uri },
        (p) => setReadProgress({ completed: p.completedPages, total: p.totalPages }),
        () => cancelRef.current,
        range,
      );
      const nextPages: ExtractedManualPage[] = appendToSet
        ? [...state.extractedPages, ...extracted.pages]
        : extracted.pages;
      const totalPdf = 'totalPdfPages' in extracted ? extracted.totalPdfPages : null;
      const nextRanges = range
        ? [
            ...(appendToSet ? state.pageRangesAdded : []),
            { startPage: range.startPage, endPage: range.endPage, pageCount: extracted.pages.length },
          ]
        : state.pageRangesAdded;

      setPageLimitHit(null);

      // Build transient index to get suggested title, version, date, and operator from opening pages
      let sugTitle = fileName.replace(/\.[^.]+$/, '');
      let sugVersion = '';
      let sugDate = '';
      let sugOperator = '';
      const docId = state.documentId;
      if (nextPages.length <= MAX_MANUAL_PAGES) {
        try {
          const tempIdx = buildManualAnalysisIndex({
            documentId: docId ?? 'guided-import-doc',
            sourceFileName: fileName,
            sourceMimeType: mimeType,
            extractionMethod: extracted.extractionMethod,
            metadata: {
              operatorName: 'Operator',
              reocLabel: '',
              sourceIssuer: 'Operator',
              manualTitle: sugTitle,
              manualVersion: 'Unknown',
              country: 'Australia',
              region: 'National',
              effectiveDateNote: '',
              rightsConfirmed: state.rightsConfirmed,
              rightsNote: state.rightsNote,
            },
            pages: nextPages,
          });
          const sug = extractSourceDetailSuggestions(tempIdx);
          const reocSug = extractReocFromManual(tempIdx);
          sugTitle = sug.titles[0]?.value || sugTitle;
          sugVersion = sug.versions[0]?.value || '';
          sugDate = sug.dates[0]?.value || '';
          sugOperator = reocSug.operatingAgency || reocSug.identity.tradingName || reocSug.identity.legalName || '';

          if (docId) {
            const savedUri = await saveManualAnalysisIndex(tempIdx);
            const existingDoc = localDocuments.find((d) => d.id === docId);
            if (existingDoc) {
              await updateLocalDocument({
                ...existingDoc,
                analysisIndexUri: savedUri,
                analysisStatus: 'ready',
                manualMetadata: tempIdx.metadata,
              });
            }
          }
        } catch {
          // Non-fatal: guided import still holds extractedPages
        }
      }

      updateProgress({
        step: totalPdf && nextRanges.length > 0 && range && range.endPage < totalPdf ? 2 : 3,
        extractedPages: nextPages,
        extractionMethod: extracted.extractionMethod,
        pageRangesAdded: nextRanges,
        totalPdfPages: totalPdf,
        operatorName: state.operatorName || sugOperator,
        manualTitle: state.manualTitle || sugTitle,
        manualVersion: state.manualVersion || sugVersion,
        manualDate: state.manualDate || sugDate,
      });
    } catch (err) {
      if (err instanceof ManualAnalysisCancelledError) {
        setNotice('Reading cancelled. Nothing was saved.');
        updateProgress({ step: 1 });
      } else if (err instanceof ManualPageLimitError) {
        setPageLimitHit({ totalPages: err.totalPages, maxPages: err.maxPages });
        setPageRangeStart('1');
        setPageRangeEnd(String(Math.min(err.maxPages, err.totalPages)));
        updateProgress({ totalPdfPages: err.totalPages });
      } else {
        setError(err instanceof Error ? err.message : 'Could not read that file on this device.');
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

  function toggleId(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function saveReviewedImport() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const saved: string[] = [];
    const missing: string[] = [];

    try {
      if (!canFillOperatorStores(state.ownership)) {
        updateProgress({
          step: 6,
          savedProfileVersionId: null,
          savedSummary: ['Kept as a reference document only. Nothing was written to your operating profile, ReOC record, or procedures.'],
          missingSummary: [],
        });
        return;
      }

      const opName = state.operatorName.trim();
      const profName = state.profileName.trim() || `${state.operationScope} Profile`;
      const verLabel = state.manualVersion.trim() || '1.0';

      // 1. Save operating profile ONLY if all four limits were explicitly reviewed & provided
      const maxH = state.figureDecisions.maxHeightM?.value ?? '';
      const people = state.figureDecisions.peopleM?.value ?? '';
      const vert = state.figureDecisions.verticalFt?.value ?? '';
      const horiz = state.figureDecisions.horizontalM?.value ?? '';

      let savedVersionId: string | null = null;
      let savedProfileId: string | null = null;

      if (
        opName &&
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
          manual: state.manualTitle.trim(),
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
          missing.push(`Operating profile not saved: ${res.error}`);
        }
      } else {
        missing.push('Operating profile not created — one or more of the four limits were left blank.');
      }

      // 2. Save reviewed ReOC record items (people, contacts, approvals, requirements)
      const chosenPeople = (reocExtraction?.keyPeople ?? []).filter((p) => state.acceptedPeopleIds.includes(p.id));
      const chosenContacts = (reocExtraction?.contacts ?? []).filter((ct) => state.acceptedContactIds.includes(ct.id));
      const chosenApprovals = allApprovals
        .filter((a) => state.acceptedApprovalIds.includes(a.id))
        .map((a) => ({ ...a, confirmedByUser: false }));
      const chosenReqs = (reocExtraction?.requirements ?? []).filter((r) => state.acceptedRequirementIds.includes(r.id));

      if (opName && (chosenPeople.length || chosenContacts.length || chosenApprovals.length || chosenReqs.length)) {
        const rec = createBlankReocRecord(opName, reocExtraction?.reocHolder || opName);
        if (reocExtraction) {
          rec.identity = { ...reocExtraction.identity };
          rec.operatingAgency = reocExtraction.operatingAgency || opName;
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
          missing.push(`ReOC record not saved: ${recRes.error}`);
        }
      } else {
        missing.push('No ReOC people, contacts, approvals, or requirements selected.');
      }

      // 3. Save reviewed agency frequencies
      let freqCount = 0;
      for (const f of freqSuggestions) {
        if (!state.acceptedFrequencyIds.includes(f.id)) continue;
        const res = await agencyFrequencyStore.add({
          name: f.name,
          type: f.type,
          value: f.value,
          areaOrScope: '',
          whenToUse: f.whenToUse,
          sourceKind: 'manual',
          sourceLabel: state.manualTitle.trim(),
          sourcePage: f.pageNumber !== null ? `p. ${f.pageNumber}` : '',
          dateChecked: new Date().toISOString().slice(0, 10),
          operatorScope: opName,
        });
        if (res.ok) freqCount += 1;
      }
      if (freqCount > 0) saved.push(`Saved ${freqCount} standing agency frequenc${freqCount === 1 ? 'y' : 'ies'}.`);
      else missing.push('No agency frequencies selected.');

      // 4. Save confirmed procedures (one at a time)
      let procCount = 0;
      if (savedProfileId && savedVersionId) {
        for (const p of procSuggestions) {
          const decision = state.confirmedProcedures[p.id];
          if (!decision?.confirmed) continue;
          const res = await flightProcedureStore.add({
            profileId: savedProfileId,
            versionId: savedVersionId,
            situation: p.situation,
            operationType: decision.operationType,
            exactWording: `${p.heading}\n${p.exactWording}`,
            document: state.manualTitle.trim() || state.fileName,
            version: verLabel,
            page: p.pageRangeLabel,
            dateConfirmed: new Date().toISOString().slice(0, 10),
            confirmed: true,
          });
          if (res.ok) procCount += 1;
        }
      }
      if (procCount > 0) saved.push(`Saved ${procCount} confirmed procedure${procCount === 1 ? '' : 's'}.`);
      else missing.push('No manual procedures confirmed.');

      updateProgress({
        step: 6,
        savedProfileVersionId: savedVersionId,
        savedSummary: saved,
        missingSummary: missing,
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

  return (
    <Screen eyebrow="Guided import" title="Import operations manual" subtitle="Offline on this device. Nothing is saved until you review it." back>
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
            <Text style={{ color: state.step === s.num ? c.background : c.foreground, fontSize: ui.fs(12), fontWeight: '800' }}>
              {s.label}
            </Text>
          </View>
        ))}
      </View>

      {readBlocked || storageError ? (
        <Callout title="Import progress storage" tone="danger">
          {storageError ?? 'Saved import progress could not be read. Existing data was preserved.'}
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
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: state.rightsConfirmed }}
            onPress={() => updateProgress({ rightsConfirmed: !state.rightsConfirmed })}
            testID="import-rights-checkbox"
            style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}
          >
            <Badge tone={state.rightsConfirmed ? 'good' : 'warning'}>
              {state.rightsConfirmed ? 'CONFIRMED' : 'REQUIRED'}
            </Badge>
            <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
              I am permitted to keep this copy and its extracted text on this device.
            </Text>
          </Pressable>
          <ActionButton
            icon="upload"
            label={busy ? 'Opening…' : 'Choose manual file'}
            disabled={busy}
            onPress={() => void chooseFile()}
            testID="import-choose-file"
          />
          {state.extractedPages.length > 0 ? (
            <ActionButton
              secondary
              icon="play"
              label={`Resume previous import (${state.fileName})`}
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
              <Callout title={`File has ${pageLimitHit.totalPages} pages (limit is ${pageLimitHit.maxPages} per pass)`} tone="warning">
                Choose a page range of up to {pageLimitHit.maxPages} pages to add as part of one document set, or split the PDF into smaller files before importing. Reading never stops silently part-way.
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
                    if (e - s + 1 > MAX_MANUAL_PAGES) {
                      setError(`Select at most ${MAX_MANUAL_PAGES} pages at a time.`);
                      return;
                    }
                    void runExtraction(state.fileName, state.mimeType, localUri, { startPage: s, endPage: e }, state.extractedPages.length > 0);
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

          {state.pageRangesAdded.length > 0 && state.totalPdfPages ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>
                Parts read so far ({state.extractedPages.length} of {state.totalPdfPages} pages):
              </Text>
              {state.pageRangesAdded.map((r, i) => (
                <Text key={i} style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
                  • Part {i + 1}: pages {r.startPage}–{r.endPage}
                </Text>
              ))}
              <ActionButton label="Continue to Step 3: Check basics" icon="arrow-right" onPress={() => updateProgress({ step: 3 })} />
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
            label={`Operator name${reocExtraction?.identity.sourcePage ? ` (suggested from p. ${reocExtraction.identity.sourcePage})` : ''}`}
            value={state.operatorName}
            onChangeText={(v) => updateProgress({ operatorName: v })}
            testID="import-operator-name"
          />
          <TextField
            label={`Manual title${sourceSuggestions?.titles[0]?.pageNumber ? ` (suggested from p. ${sourceSuggestions.titles[0].pageNumber})` : ''}`}
            value={state.manualTitle}
            onChangeText={(v) => updateProgress({ manualTitle: v })}
            testID="import-manual-title"
          />
          <TextField
            label={`Version${sourceSuggestions?.versions[0]?.pageNumber ? ` (suggested from p. ${sourceSuggestions.versions[0].pageNumber})` : ''}`}
            value={state.manualVersion}
            onChangeText={(v) => updateProgress({ manualVersion: v })}
            testID="import-manual-version"
          />
          <TextField
            label={`Date${sourceSuggestions?.dates[0]?.pageNumber ? ` (suggested from p. ${sourceSuggestions.dates[0].pageNumber})` : ''}`}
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

          {OWNERSHIP_OPTIONS.map((opt) => {
            const selected = state.ownership === opt.value;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => updateProgress({ ownership: opt.value })}
                testID={`ownership-${opt.value}`}
                style={{
                  minHeight: 54,
                  padding: 10,
                  borderWidth: selected ? 3 : 1,
                  borderColor: selected ? c.ink : c.border,
                  backgroundColor: selected ? c.background : c.card,
                  gap: 4,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{opt.label}</Text>
                  {selected ? <Badge tone={opt.value === 'own_operator' ? 'good' : 'warning'}>SELECTED</Badge> : null}
                </View>
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>{opt.detail}</Text>
              </Pressable>
            );
          })}

          {state.ownership && !canFillOperatorStores(state.ownership) ? (
            <Callout title="Reference only" tone="warning">
              Only "My operator's manual" can fill a profile, ReOC record, or procedure. You can still browse all extracted passages for reference.
            </Callout>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <ActionButton secondary label="Back" onPress={() => updateProgress({ step: 1 })} />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label={canFillOperatorStores(state.ownership) ? 'Next: Figures' : 'Finish (reference only)'}
                icon="arrow-right"
                disabled={!state.ownership}
                onPress={() => {
                  if (!state.ownership) return;
                  if (!canFillOperatorStores(state.ownership)) {
                    void saveReviewedImport();
                  } else {
                    updateProgress({ step: 4 });
                  }
                }}
                testID="import-next-3"
              />
            </View>
          </View>
        </Panel>
      ) : null}

      {/* STEP 4: CHECK THE FIGURES (one by one, NO bulk accept) */}
      {state.step === 4 ? (
        <Panel>
          <SectionHeading title="4. Check the figures" detail="Review each limit one by one: Use, Edit, or Leave blank. No bulk accept." />
          <Seg
            label="Operation type for this profile"
            value={state.operationScope}
            onChange={(v: OperationType) => updateProgress({ operationScope: v })}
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
                    ? `Suggested: ${suggested} ${unit}${firstCand?.pageNumber ? ` (p. ${firstCand.pageNumber})` : ''} — ${summary?.reason ?? ''}`
                    : summary?.reason ?? 'Not found in this manual.'}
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
            <View style={{ borderTopWidth: 2, borderTopColor: c.border, paddingTop: 10, gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>Aircraft distances found</Text>
              {activeDraftProposal?.aircraftCandidates.map((ac) => {
                const kept = state.selectedAircraftIds.includes(ac.id);
                return (
                  <Pressable
                    key={ac.id}
                    onPress={() => updateProgress({ selectedAircraftIds: toggleId(state.selectedAircraftIds, ac.id) })}
                    style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                  >
                    <Badge tone={kept ? 'good' : 'muted'}>{kept ? 'KEEP' : 'SKIP'}</Badge>
                    <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                      {ac.name} · {ac.distanceM} m ({ac.distanceNote})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => updateProgress({ step: 3 })} /></View>
            <View style={{ flex: 1 }}><ActionButton label="Next: Check the rest" icon="arrow-right" onPress={() => updateProgress({ step: 5 })} testID="import-next-4" /></View>
          </View>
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
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>Key people</Text>
              {(reocExtraction?.keyPeople.length ?? 0) === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No key people found in this manual.</Text>
              ) : (
                reocExtraction?.keyPeople.map((p) => {
                  const kept = state.acceptedPeopleIds.includes(p.id);
                  return (
                    <Pressable key={p.id} onPress={() => updateProgress({ acceptedPeopleIds: toggleId(state.acceptedPeopleIds, p.id) })} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6 }}>
                      <Badge tone={kept ? 'good' : 'muted'}>{kept ? 'KEEP' : 'SKIP'}</Badge>
                      <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                        {p.position}: {p.name}{p.sourcePage ? ` (p. ${p.sourcePage})` : ''}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'contacts' ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>Contacts (000 is always blocked)</Text>
              {(reocExtraction?.contacts.length ?? 0) === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No operator contacts found in this manual.</Text>
              ) : (
                reocExtraction?.contacts.map((ct) => {
                  const kept = state.acceptedContactIds.includes(ct.id);
                  return (
                    <Pressable key={ct.id} onPress={() => updateProgress({ acceptedContactIds: toggleId(state.acceptedContactIds, ct.id) })} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6 }}>
                      <Badge tone={kept ? 'good' : 'muted'}>{kept ? 'KEEP' : 'SKIP'}</Badge>
                      <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                        {ct.nameOrRole}: {ct.number}{ct.sourcePage ? ` (p. ${ct.sourcePage})` : ''}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'frequencies' ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>Standing agency frequencies</Text>
              {freqSuggestions.length === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No agency voice frequencies found in this manual.</Text>
              ) : (
                freqSuggestions.map((f) => {
                  const kept = state.acceptedFrequencyIds.includes(f.id);
                  return (
                    <Pressable key={f.id} onPress={() => updateProgress({ acceptedFrequencyIds: toggleId(state.acceptedFrequencyIds, f.id) })} style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Badge tone={kept ? 'good' : 'muted'}>{kept ? 'KEEP' : 'SKIP'}</Badge>
                        <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '800', flex: 1 }}>
                          {f.name} · {f.value}{f.pageNumber ? ` (p. ${f.pageNumber})` : ''}
                        </Text>
                      </View>
                      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12) }}>{f.sourceExcerpt}</Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'approvals' ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>CASA approvals (saved unconfirmed)</Text>
              {allApprovals.length === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No CASA approval instruments found in this file.</Text>
              ) : (
                allApprovals.map((a) => {
                  const kept = state.acceptedApprovalIds.includes(a.id);
                  return (
                    <Pressable key={a.id} onPress={() => updateProgress({ acceptedApprovalIds: toggleId(state.acceptedApprovalIds, a.id) })} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6 }}>
                      <Badge tone={kept ? 'good' : 'muted'}>{kept ? 'KEEP' : 'SKIP'}</Badge>
                      <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }}>
                        {a.instrumentNumber} ({a.allows}){a.expiryDate ? ` · Expires ${a.expiryDate}` : ''}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'requirements' ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>Requirements</Text>
              {(reocExtraction?.requirements.length ?? 0) === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>No requirements extracted from this manual.</Text>
              ) : (
                reocExtraction?.requirements.slice(0, 30).map((r) => {
                  const kept = state.acceptedRequirementIds.includes(r.id);
                  return (
                    <Pressable key={r.id} onPress={() => updateProgress({ acceptedRequirementIds: toggleId(state.acceptedRequirementIds, r.id) })} style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 6, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Badge tone={kept ? 'good' : 'muted'}>{kept ? 'KEEP' : 'SKIP'}</Badge>
                        <Text style={{ color: c.foreground, fontSize: ui.fs(13), fontWeight: '800', flex: 1 }}>
                          {r.operation} · {r.group}{r.sourcePage ? ` (p. ${r.sourcePage})` : ''}
                        </Text>
                      </View>
                      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>{r.exactWording}</Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          ) : null}

          {state.activeGroup === 'procedures' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>Procedures & radio scripts</Text>
              {procSuggestions.length === 0 ? (
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }} testID="procedures-not-found">
                  Not found in this manual. Never written or copied from another operator.
                </Text>
              ) : (
                procSuggestions.map((p) => {
                  const chosenOp = procOpChoices[p.id] ?? p.operationType;
                  const confirmed = Boolean(state.confirmedProcedures[p.id]?.confirmed);
                  return (
                    <View key={p.id} style={{ borderTopWidth: 2, borderTopColor: c.border, paddingTop: 10, gap: 6 }} testID={`suggested-proc-${p.id}`}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800', flex: 1 }}>
                          {p.heading} ({PROCEDURE_SITUATION_LABELS[p.situation]} · p. {p.pageRangeLabel})
                        </Text>
                        {p.mayBeIncomplete ? <Badge tone="warning">Check: may be incomplete</Badge> : null}
                      </View>
                      {p.incompleteReason ? (
                        <Text style={{ color: c.destructive, fontSize: ui.fs(13), fontWeight: '700' }}>{p.incompleteReason}</Text>
                      ) : null}
                      <Text selectable style={{ color: c.foreground, fontSize: ui.fs(14), lineHeight: 20 }}>
                        {p.exactWording}
                      </Text>
                      <View style={{ backgroundColor: c.background, borderLeftWidth: 3, borderLeftColor: c.border, padding: 8 }}>
                        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12), fontWeight: '800' }}>SOURCE PAGE TEXT</Text>
                        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12) }} numberOfLines={8}>
                          {p.sourcePageText}
                        </Text>
                      </View>
                      <View style={{ gap: 4 }}>
                        <Text style={{ color: c.foreground, fontSize: ui.fs(13), fontWeight: '800' }}>
                          {p.operationType
                            ? `Detected operation type: ${p.operationType}`
                            : 'Operation type not stated in section — choose which operation this applies to:'}
                        </Text>
                        <Seg
                          label="Operation type"
                          value={chosenOp ?? ''}
                          onChange={(v: string) => {
                            const op = v as OperationType;
                            setProcOpChoices((prev) => ({ ...prev, [p.id]: op }));
                            if (confirmed) {
                              updateProgress({
                                confirmedProcedures: {
                                  ...state.confirmedProcedures,
                                  [p.id]: { confirmed: true, operationType: op },
                                },
                              });
                            }
                          }}
                          options={[
                            ['VLOS', 'VLOS'],
                            ['EVLOS', 'EVLOS'],
                            ['BVLOS', 'BVLOS'],
                          ] as const}
                        />
                      </View>
                      <ActionButton
                        secondary={confirmed}
                        icon={confirmed ? 'check-circle' : 'check'}
                        label={confirmed ? 'Confirmed (tap to undo)' : 'Confirm this procedure'}
                        disabled={!chosenOp}
                        onPress={() => {
                          if (!chosenOp) return;
                          updateProgress({
                            confirmedProcedures: {
                              ...state.confirmedProcedures,
                              [p.id]: { confirmed: !confirmed, operationType: chosenOp },
                            },
                          });
                        }}
                        testID={`confirm-suggested-proc-${p.id}`}
                      />
                    </View>
                  );
                })
              )}
            </View>
          ) : null}

          {state.documentId ? (
            <ActionButton
              secondary
              icon="list"
              label="All extracted passages"
              onPress={() => router.push({ pathname: '/manual-analysis', params: { documentId: state.documentId ?? '' } })}
              testID="import-all-passages"
            />
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <View style={{ flex: 1 }}><ActionButton secondary label="Back" onPress={() => updateProgress({ step: 4 })} /></View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label={busy ? 'Saving…' : 'Save reviewed items'}
                icon="save"
                disabled={busy}
                onPress={() => void saveReviewedImport()}
                testID="import-save"
              />
            </View>
          </View>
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
            <Callout title="What is still missing" tone="warning">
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
              const fresh = createInitialGuidedImportProgress();
              setState(fresh);
              setActivated(false);
              void guidedImportStore.clear();
            }}
          />
          <ActionButton secondary label="Done" onPress={() => router.navigate('/')} testID="import-done" />
        </Panel>
      ) : null}
    </Screen>
  );
}
