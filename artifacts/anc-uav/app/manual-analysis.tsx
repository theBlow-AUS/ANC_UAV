import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import {
  ActionButton,
  Badge,
  Body,
  Callout,
  Panel,
  Screen,
  SectionHeading,
  TextField,
} from '../components/FieldKit';
import { ManualCandidateReviewCard } from '../components/ManualCandidateReviewCard';
import { useAppData } from '../context/AppDataContext';
import { parseAgencyPack } from '../data/pack-validator';
import type {
  ManualAnalysisIndex,
  ManualCandidate,
  ManualSourceMetadata,
} from '../data/types';
import {
  buildManualAnalysisIndex,
  buildManualPackDraft,
  validateManualMetadata,
} from '../lib/manual-analysis-model';
import {
  deleteManualAnalysisIndex,
  extractManualPages,
  loadManualAnalysisIndex,
  ManualAnalysisCancelledError,
  saveManualAnalysisIndex,
} from '../lib/manual-analysis-storage';
import { isNativePdfExtractorAvailable } from '../lib/manual-extractor';
import { useColors } from '../hooks/useColors';

function emptyMetadata(document: {
  title: string;
  issuer: string;
  jurisdiction: string;
}): ManualSourceMetadata {
  const [country = '', ...region] = document.jurisdiction.split(' · ');
  return {
    operatorName: '',
    reocLabel: '',
    sourceIssuer: document.issuer === 'User supplied — not verified' ? '' : document.issuer,
    manualTitle: document.title,
    manualVersion: '',
    country: country === 'Unspecified' ? '' : country,
    region: region.join(' · '),
    effectiveDateNote: '',
    rightsNote: '',
    rightsConfirmed: false,
  };
}

function isPdfDocument(document: { fileName: string; mimeType: string }) {
  return (
    document.mimeType === 'application/pdf' ||
    document.fileName.toLowerCase().endsWith('.pdf')
  );
}

export default function ManualAnalysisScreen() {
  const { documentId: rawDocumentId } = useLocalSearchParams<{ documentId?: string }>();
  const documentId = typeof rawDocumentId === 'string' ? rawDocumentId : '';
  const {
    hydrated,
    localDocuments,
    packs,
    activePack,
    addPack,
    removePack,
    updateLocalDocument,
  } = useAppData();
  const colors = useColors();
  const document = localDocuments.find((item) => item.id === documentId);
  const [draftState, setDraftState] = useState<{
    documentId: string;
    value: ManualSourceMetadata;
  } | null>(null);
  const [analysis, setAnalysis] = useState<ManualAnalysisIndex | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ completedPages: 0, totalPages: 0 });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewDirty, setReviewDirty] = useState(false);
  const cancelRequested = useRef(false);
  const metadata = draftState?.documentId === documentId
    ? draftState.value
    : document
      ? document.manualMetadata ?? emptyMetadata(document)
      : null;

  useEffect(() => {
    if (!document || draftState?.documentId === document.id) return;
    setDraftState({
      documentId: document.id,
      value: document.manualMetadata ?? emptyMetadata(document),
    });
  }, [document, draftState?.documentId]);

  useEffect(() => {
    let current = true;
    setAnalysis(null);
    if (!document?.analysisIndexUri) {
      setAnalysisLoading(false);
      return () => {
        current = false;
      };
    }

    setAnalysisLoading(true);
    loadManualAnalysisIndex(document.analysisIndexUri, document.id)
      .then((index) => {
        if (current) {
          setAnalysis(index);
          setReviewDirty(false);
        }
      })
      .catch((loadError) => {
        if (current) {
          setError(loadError instanceof Error ? loadError.message : 'The local analysis index could not be opened.');
        }
      })
      .finally(() => {
        if (current) setAnalysisLoading(false);
      });

    return () => {
      current = false;
    };
  }, [document?.id, document?.analysisIndexUri]);

  const manualPacks = useMemo(
    () =>
      document
        ? packs.filter(
            (pack) =>
              pack.sourceFileUri === document.localUri &&
              pack.packId.startsWith('manual-'),
          )
        : [],
    [document, packs],
  );

  function updateMetadata<K extends keyof ManualSourceMetadata>(
    key: K,
    value: ManualSourceMetadata[K],
  ) {
    if (!document || !metadata) return;
    setDraftState({
      documentId: document.id,
      value: { ...metadata, [key]: value },
    });
    if (analysis) setReviewDirty(true);
  }

  function validateDraft() {
    if (!metadata) return 'Manual details are still loading.';
    return validateManualMetadata(metadata);
  }

  async function persistIndex(nextIndex: ManualAnalysisIndex) {
    if (!document) throw new Error('The imported manual is no longer available.');
    const fileUri = await saveManualAnalysisIndex(nextIndex);
    const updatedDocument = {
      ...document,
      title: nextIndex.metadata.manualTitle,
      issuer: nextIndex.metadata.sourceIssuer,
      jurisdiction: `${nextIndex.metadata.country} · ${nextIndex.metadata.region}`,
      manualMetadata: nextIndex.metadata,
      analysisIndexUri: fileUri,
      analysisStatus: 'ready' as const,
      analysisError: undefined,
    };
    const saved = await updateLocalDocument(updatedDocument);
    if (!saved) {
      await deleteManualAnalysisIndex(fileUri);
      throw new Error('The analysis could not be saved to device storage. The previous result was kept.');
    }

    const oldIndexUri = document.analysisIndexUri;
    if (oldIndexUri && oldIndexUri !== fileUri) {
      try {
        await deleteManualAnalysisIndex(oldIndexUri);
      } catch {
        setNotice('The new result was saved. An older local index copy could not be removed.');
      }
    }
    setAnalysis(nextIndex);
    setReviewDirty(false);
    return nextIndex;
  }

  async function analyzeManual() {
    if (!document || !metadata || processing) return;
    const validationError = validateDraft();
    if (validationError) {
      setError(validationError);
      return;
    }

    setProcessing(true);
    cancelRequested.current = false;
    setProgress({ completedPages: 0, totalPages: 0 });
    setError('');
    setNotice('');
    const metadataSaved = await updateLocalDocument({
      ...document,
      title: metadata.manualTitle,
      issuer: metadata.sourceIssuer,
      jurisdiction: `${metadata.country} · ${metadata.region}`,
      manualMetadata: metadata,
      analysisStatus: document.analysisIndexUri ? 'ready' : 'not-analyzed',
      analysisError: undefined,
    });
    if (!metadataSaved) {
      setError('Manual details could not be saved to device storage.');
      setProcessing(false);
      return;
    }

    try {
      const extracted = await extractManualPages(
        document,
        setProgress,
        () => cancelRequested.current,
      );
      const nextIndex = buildManualAnalysisIndex({
        documentId: document.id,
        sourceFileName: document.fileName,
        sourceMimeType: document.mimeType,
        extractionMethod: extracted.extractionMethod,
        metadata,
        pages: extracted.pages,
      });
      await persistIndex(nextIndex);
      setNotice(
        `${nextIndex.pages.length} source page${nextIndex.pages.length === 1 ? '' : 's'} indexed · ${nextIndex.candidates.length} suggestions need review.`,
      );
    } catch (analysisError) {
      if (analysisError instanceof ManualAnalysisCancelledError) {
        setNotice(analysisError.message);
      } else {
        const message =
          analysisError instanceof Error
            ? analysisError.message
            : 'This document could not be analyzed locally.';
        setError(message);
        if (!document.analysisIndexUri) {
          await updateLocalDocument({
            ...document,
            manualMetadata: metadata,
            analysisStatus: 'failed',
            analysisError: message,
          });
        }
      }
    } finally {
      setProcessing(false);
    }
  }

  function updateCandidate(candidateId: string, patch: Partial<ManualCandidate>) {
    setAnalysis((current) => {
      if (!current) return current;
      return {
        ...current,
        candidates: current.candidates.map((candidate) =>
          candidate.id === candidateId ? { ...candidate, ...patch } : candidate,
        ),
      };
    });
    setReviewDirty(true);
    setNotice('');
  }

  async function saveReviewChanges() {
    if (!analysis || !metadata) return;
    const validationError = validateDraft();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    try {
      await persistIndex({ ...analysis, metadata });
      setNotice('Review decisions and manual details are saved on this device.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Review decisions could not be saved.');
    }
  }

  async function saveReviewedPack() {
    if (!analysis || !document || !metadata) return;
    const validationError = validateDraft();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    try {
      const currentIndex = { ...analysis, metadata };
      const reviewNumber = Math.max(currentIndex.reviewCount, manualPacks.length) + 1;
      const draft = buildManualPackDraft(currentIndex, reviewNumber);
      const parsedPack = parseAgencyPack(draft, document.localUri);
      const saved = await addPack(parsedPack, false);
      if (!saved) {
        throw new Error('The reviewed pack could not be saved to device storage.');
      }

      const nextIndex = {
        ...currentIndex,
        reviewCount: reviewNumber,
      };
      try {
        await persistIndex(nextIndex);
      } catch {
        setNotice('The reviewed pack was saved, but its local link could not be updated.');
      }
      Alert.alert(
        'Local pack saved',
        'The new version is stored on this device and remains unverified. Your active content pack and operating profile were not changed.',
      );
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The reviewed pack could not be saved.');
    }
  }

  async function removeReviewedPack(packId: string) {
    const removed = await removePack(packId);
    if (!removed) {
      setError(
        activePack.id === packId
          ? 'Select another content pack before removing this version.'
          : 'The saved pack could not be removed from device storage.',
      );
      return;
    }
    setNotice('The selected reviewed pack version was removed. Other versions and the source manual remain.');
  }

  if (!hydrated || !document || !metadata) {
    return (
      <Screen title="Manual analysis" subtitle="Local source review" back>
        <Panel>
          <Body>
            {!hydrated ? 'Opening the local library…' : 'This imported file is no longer in the library.'}
          </Body>
        </Panel>
      </Screen>
    );
  }

  const acceptedCount = analysis?.candidates.filter((candidate) => candidate.status === 'accepted').length ?? 0;
  const reviewCount = analysis?.candidates.filter((candidate) => candidate.status === 'review-required').length ?? 0;
  const nativePdfAvailable = isNativePdfExtractorAvailable();

  return (
    <Screen
      eyebrow="On-device only"
      title="Manual analysis"
      subtitle={document.fileName}
      back
    >
      <Callout title="Suggestions are not operational approval">
        Source details and storage rights are declarations you provide. The app does not verify the issuer, ReOC, manual revision, legal rights, or whether any extracted figure applies to an operation.
      </Callout>

      <SectionHeading title="Source details" detail="Keep each operator and manual revision separate." />
      <Panel>
        <TextField
          label="Operator name"
          value={metadata.operatorName}
          maxLength={160}
          editable={!processing}
          onChangeText={(value) => updateMetadata('operatorName', value)}
          placeholder="Enter the operator"
        />
        <TextField
          label="ReOC or operator reference"
          value={metadata.reocLabel}
          maxLength={160}
          editable={!processing}
          onChangeText={(value) => updateMetadata('reocLabel', value)}
          placeholder="Enter the applicable ReOC, or leave blank"
        />
        <TextField
          label="Manual title"
          value={metadata.manualTitle}
          maxLength={200}
          editable={!processing}
          onChangeText={(value) => updateMetadata('manualTitle', value)}
        />
        <TextField
          label="Manual revision or Unknown"
          value={metadata.manualVersion}
          maxLength={100}
          editable={!processing}
          onChangeText={(value) => updateMetadata('manualVersion', value)}
          placeholder="For example, revision 4.2 or Unknown"
        />
        <TextField
          label="Source issuer"
          value={metadata.sourceIssuer}
          maxLength={300}
          editable={!processing}
          onChangeText={(value) => updateMetadata('sourceIssuer', value)}
          placeholder="Enter the issuing organization"
        />
        <TextField
          label="Country"
          value={metadata.country}
          maxLength={100}
          editable={!processing}
          onChangeText={(value) => updateMetadata('country', value)}
          placeholder="For example, Australia"
        />
        <TextField
          label="State or region"
          value={metadata.region}
          maxLength={150}
          editable={!processing}
          onChangeText={(value) => updateMetadata('region', value)}
          placeholder="Enter the jurisdiction or Unknown"
        />
        <TextField
          label="Effective-date note"
          value={metadata.effectiveDateNote}
          maxLength={500}
          editable={!processing}
          onChangeText={(value) => updateMetadata('effectiveDateNote', value)}
          placeholder="Enter the manual's declared date, or Unknown"
        />
        <TextField
          label="Why may this file be stored offline?"
          value={metadata.rightsNote}
          multiline
          maxLength={500}
          editable={!processing}
          onChangeText={(value) => updateMetadata('rightsNote', value)}
          placeholder="Record the permission or licence basis"
          style={{ minHeight: 84, paddingTop: 10, textAlignVertical: 'top', fontSize: 16 }}
        />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: metadata.rightsConfirmed }}
          disabled={processing}
          testID="manual-rights-confirmation"
          onPress={() => updateMetadata('rightsConfirmed', !metadata.rightsConfirmed)}
          style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          <Feather
            name={metadata.rightsConfirmed ? 'check-square' : 'square'}
            size={22}
            color={colors.foreground}
          />
          <Text style={{ flex: 1, color: colors.foreground, fontSize: 14, lineHeight: 20, fontWeight: '700' }}>
            I am permitted to keep this copy and its extracted text on this device.
          </Text>
        </Pressable>
      </Panel>

      <Panel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Badge tone="warning">LOCAL FILE · DEVICE BACKUP MAY INCLUDE IT</Badge>
          {analysis ? <Badge tone="good">INDEXED</Badge> : null}
        </View>
        <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19 }}>
          PDF text extraction and scanned-page OCR run on the iOS device using PDFKit and Apple Vision. Analysis is limited to 30 MB, 200 PDF pages and 900,000 extracted characters. Text and review records are stored as ordinary app files, not encrypted credentials; they may be included in device backups.
        </Text>
        {isPdfDocument(document) && !nativePdfAvailable ? (
          <Callout title={Platform.OS === 'android' ? 'PDF extraction is not available on Android' : 'Native iOS build required'}>
            PDF text and scanned-page OCR require the compiled ANC UAV iOS app. Expo Go, Android, and browser preview do not upload the file or use a remote fallback.
          </Callout>
        ) : null}
        {Platform.OS === 'android' ? (
          <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 18 }}>
            Android OCR is not part of this first implementation.
          </Text>
        ) : null}
        <ActionButton
          label={processing ? 'Extracting locally…' : analysis ? 'Re-extract from source' : 'Extract and analyze'}
          icon="file-text"
          onPress={() => void analyzeManual()}
          disabled={processing}
          testID="analyze-manual"
        />
        {processing ? (
          <>
            <Text accessibilityLiveRegion="polite" style={{ color: colors.mutedForeground, fontSize: 13, fontWeight: '700' }}>
              {progress.totalPages
                ? `Page ${progress.completedPages} of ${progress.totalPages}`
                : 'Preparing local extraction…'}
            </Text>
            <ActionButton
              label={cancelRequested.current ? 'Stopping after this page…' : 'Cancel analysis'}
              icon="x"
              secondary
              disabled={cancelRequested.current}
              onPress={() => {
                cancelRequested.current = true;
                setNotice('Stopping after the current page. No partial index will be saved.');
              }}
              testID="cancel-manual-analysis"
            />
          </>
        ) : null}
      </Panel>

      {error ? (
        <Callout title="Manual analysis" tone="danger">{error}</Callout>
      ) : null}
      {notice ? (
        <Callout title="Saved locally" tone="good">{notice}</Callout>
      ) : null}
      {document.analysisError && !analysis ? (
        <Callout title="Previous analysis attempt failed" tone="warning">
          {document.analysisError}
        </Callout>
      ) : null}

      {analysisLoading ? (
        <Panel><Body>Opening the saved local search index…</Body></Panel>
      ) : null}

      {analysis ? (
        <>
          <SectionHeading
            title="Review suggestions"
            detail={`${reviewCount} to review · ${acceptedCount} selected for a pack`}
          />
          <Callout title="Check every passage against its source">
            Local pattern matching suggests possible rules, procedures, checklists, communications references, and figures. It can miss content or classify it incorrectly. OCR can misread words, numbers, units, and tables.
          </Callout>
          {analysis.warnings.map((warning, index) => (
            <Callout key={`${index}-${warning}`} title="Extraction note">
              {warning}
            </Callout>
          ))}
          {analysis.candidates.length ? (
            analysis.candidates.map((candidate) => (
              <ManualCandidateReviewCard
                key={candidate.id}
                candidate={candidate}
                onChange={updateCandidate}
                disabled={processing}
              />
            ))
          ) : (
            <Panel>
              <Body>No candidate suggestions were found. The full extracted text remains available in offline search.</Body>
            </Panel>
          )}
          {reviewDirty ? (
            <ActionButton
              label="Save review decisions"
              icon="save"
              disabled={processing}
              onPress={() => void saveReviewChanges()}
              testID="save-manual-review"
            />
          ) : null}
          <ActionButton
            label="Save accepted entries as a local pack"
            icon="layers"
            disabled={acceptedCount === 0 || processing}
            onPress={() => void saveReviewedPack()}
            testID="save-reviewed-manual-pack"
          />

          <SectionHeading title="Saved local pack versions" detail="Not active unless you select one separately." />
          {manualPacks.length ? (
            manualPacks.map((pack) => (
              <Panel key={pack.id}>
                <Badge tone={activePack.id === pack.id ? 'good' : 'warning'}>
                  {activePack.id === pack.id ? 'ACTIVE CONTENT PACK' : 'UNVERIFIED LOCAL PACK'}
                </Badge>
                <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: '800' }}>
                  {pack.name}
                </Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                  {pack.version} · {pack.rules.length} reference entries · {pack.checklists.length} checklists
                </Text>
                <ActionButton
                  label={activePack.id === pack.id ? 'Select another pack before removal' : 'Remove local pack version'}
                  icon="trash-2"
                  secondary
                  disabled={activePack.id === pack.id}
                  onPress={() => {
                    Alert.alert(
                      'Remove this local pack?',
                      'This removes only the selected reviewed pack version. The imported manual and other versions remain.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Remove pack',
                          style: 'destructive',
                          onPress: () => void removeReviewedPack(pack.id),
                        },
                      ],
                    );
                  }}
                />
              </Panel>
            ))
          ) : (
            <Panel><Body>No reviewed pack version has been saved for this manual.</Body></Panel>
          )}
        </>
      ) : null}

      <SectionHeading title="Offline search" />
      <Panel>
        <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19 }}>
          Search the extracted text from this manual or search all analyzed manuals. Search matches are excerpts, not answers or operational guidance.
        </Text>
        <ActionButton
          label="Search all analyzed manuals"
          icon="search"
          secondary
          onPress={() => router.push('/manual-search')}
          testID="open-manual-search"
        />
      </Panel>
    </Screen>
  );
}

