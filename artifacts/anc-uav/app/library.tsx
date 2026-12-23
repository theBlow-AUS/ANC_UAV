import { Feather } from '@expo/vector-icons';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { useAppData } from '@/context/AppDataContext';
import { deleteImportedFile, pickAndImportContent } from '@/lib/imports';
import { isDocxFile } from '@/lib/docx-extractor';
import { deleteManualAnalysisIndex } from '@/lib/manual-analysis-storage';

export default function LibraryScreen() {
  const colors = useColors();
  const ui = useUi();
  const { packs, activePack, localDocuments, selectPack, addPack, addLocalDocument, removeLocalDocument, removePack } = useAppData();
  const [busy, setBusy] = useState(false);

  async function importContent() {
    if (busy) return;
    setBusy(true);
    try {
      const imported = await pickAndImportContent();
      if (!imported) return;
      if (imported.kind === 'pack') {
        const saved = await addPack(imported.pack);
        if (!saved) throw new Error('The pack could not be recorded in local app storage.');
        Alert.alert(
          'Pack imported',
          `${imported.pack.name} is stored locally and remains unverified. It cannot establish operational approval.`,
        );
      } else {
        const saved = await addLocalDocument(imported.document);
        if (!saved) {
          await deleteImportedFile(imported.document.localUri);
          throw new Error('The file could not be recorded in local app storage.');
        }
        Alert.alert('Document imported', 'The file is stored on this device and marked unverified.');
      }
    } catch (error) {
      Alert.alert(
        'Import failed',
        error instanceof Error ? error.message : 'The file could not be imported.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function previewDocument(uri: string) {
    try {
      await new File(uri).preview();
    } catch {
      Alert.alert('Preview unavailable', 'This device could not preview the selected file.');
    }
  }

  function confirmRemoveDocument(document: (typeof localDocuments)[number]) {
    Alert.alert(
      'Remove imported file?',
      'This removes the source and extracted search index. Reviewed packs remain in the library until you remove them separately.',
      [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteImportedFile(document.localUri);
              await deleteManualAnalysisIndex(document.analysisIndexUri);
              const removed = await removeLocalDocument(document.id);
              if (!removed) throw new Error('The library record could not be removed.');
            } catch {
              Alert.alert('Remove failed', 'The library record or local file could not be removed. Try again.');
            }
          })();
        },
      },
      ],
    );
  }

  function confirmRemoveManualPack(packId: string, packName: string) {
    Alert.alert(
      'Remove reviewed manual pack?',
      `This removes only ${packName}. The imported source manual and other pack versions remain.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove pack',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const removed = await removePack(packId);
              if (!removed) {
                Alert.alert(
                  'Pack not removed',
                  activePack.id === packId
                    ? 'Select another content pack first. ANC UAV will not switch packs automatically.'
                    : 'The pack could not be removed from device storage.',
                );
              }
            })();
          },
        },
      ],
    );
  }

  return (
    <Screen
      eyebrow="Local library"
      title="Content & Sources"
      back
      subtitle="Files and packs stay on this device."
    >
      <Callout title="Imported content is never trusted automatically">
        Packs are treated as user-supplied and unverified, even when the file claims to be approved. This app does not merge jurisdictions, apply rules, or activate imported frequencies.
      </Callout>

      <SectionHeading title="Installed agency packs" detail="Choose a pack to set its local context." />
      {packs.map((pack) => {
        const selected = pack.id === activePack.id;
        return (
          <View key={pack.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              testID={`content-pack-${pack.id}`}
              onPress={() => void selectPack(pack.id)}
            >
              <Panel style={selected ? { borderColor: colors.primary, borderWidth: 2 } : undefined}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontSize: ui.fs(16), fontWeight: '700', color: colors.foreground }}>{pack.name}</Text>
                    <Text style={{ fontSize: ui.fs(14), color: colors.mutedForeground }}>
                      {pack.issuer} · {pack.jurisdiction.country} · {pack.jurisdiction.region}
                    </Text>
                  </View>
                  <Badge tone={selected ? 'good' : 'warning'}>{selected ? 'ACTIVE' : pack.isBuiltIn ? 'REVIEW' : 'UNVERIFIED'}</Badge>
                </View>
                <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>
                  Version {pack.version} · {pack.documents.length} source document{pack.documents.length === 1 ? '' : 's'} · {pack.rules.length} reference entr{pack.rules.length === 1 ? 'y' : 'ies'} · {pack.checklists.length} checklist{pack.checklists.length === 1 ? '' : 's'}
                </Text>
              </Panel>
            </Pressable>
            {pack.packId.startsWith('manual-') && !pack.isBuiltIn ? (
              <ActionButton
                label={selected ? 'Select another pack before removal' : 'Remove reviewed manual pack'}
                icon="trash-2"
                secondary
                disabled={selected}
                onPress={() => confirmRemoveManualPack(pack.id, pack.name)}
                testID={`remove-manual-pack-${pack.id}`}
              />
            ) : null}
          </View>
        );
      })}

      <SectionHeading title="Built-in general reference" />
      <Panel>
        <View style={{ gap: 6 }}>
          <Badge tone="muted">GENERAL REFERENCE</Badge>
          <Text style={{ fontSize: ui.fs(15), fontWeight: '700', color: colors.foreground }}>
            Navigation & weather shorthand
          </Text>
          <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>
            Neutral navigation legend, weather abbreviations, and sample radio wording. Import your own operator manuals below for local search and review.
          </Text>
          <ActionButton label="Open Quick Reference" icon="book-open" secondary onPress={() => router.push('/quick-reference')} />
        </View>
      </Panel>

      <SectionHeading title="Import to this device" detail="Supported: schema-v1 JSON packs, PDF, Word (.docx), Markdown, and plain text. Legacy .doc is not supported." />
      <Panel>
        <ActionButton
          label="Import operations manual"
          icon="upload"
          onPress={() => router.push('/import-manual')}
          testID="library-import-operations-manual"
        />
        <ActionButton
          label={busy ? 'Importing…' : 'Choose a local file'}
          icon="folder-plus"
          secondary
          onPress={importContent}
          disabled={busy}
          testID="import-local-content"
        />
        <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>
          No account or cloud service is used. Text content, extracted pages, OCR results, and review records stay in app-local files and may be included in device backups. Password-protected PDFs and files over 30 MB are not supported.
        </Text>
        <ActionButton
          label="Search analyzed manuals"
          icon="search"
          secondary
          onPress={() => router.push('/manual-search')}
          testID="search-offline-manuals"
        />
      </Panel>

      <SectionHeading title="Imported documents" detail={`${localDocuments.length} stored on this device`} />
      {localDocuments.length ? (
        localDocuments.map((document) => (
          <Panel key={document.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Feather name={document.mimeType === 'application/pdf' ? 'file-text' : 'file'} size={19} color={colors.primary} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ fontSize: ui.fs(15), fontWeight: '700', color: colors.foreground }}>{document.title}</Text>
                <Text style={{ fontSize: ui.fs(14), color: colors.mutedForeground }}>{document.fileName}</Text>
              </View>
              <Badge tone="warning">UNVERIFIED</Badge>
            </View>
            <Text style={{ fontSize: ui.fs(14), color: colors.mutedForeground }}>
              {document.issuer} · {document.jurisdiction} · stored locally
            </Text>
            <ActionButton
              label={document.analysisStatus === 'ready' ? 'Review manual analysis' : 'Analyze on device'}
              icon="cpu"
              onPress={() => router.push({ pathname: '/manual-analysis', params: { documentId: document.id } })}
              testID={`analyze-imported-manual-${document.id}`}
            />
            <ActionButton
              label={
                document.mimeType === 'application/pdf'
                  ? 'Open device preview'
                  : isDocxFile(document.fileName, document.mimeType)
                    ? 'View Word document'
                    : 'Read text'
              }
              icon="external-link"
              secondary
              onPress={() => {
                if (document.mimeType === 'application/pdf') {
                  void previewDocument(document.localUri);
                } else {
                  router.push({ pathname: '/imported-document', params: { documentId: document.id } });
                }
              }}
            />
            <ActionButton
              label="Remove local file"
              icon="trash-2"
              secondary
              onPress={() => confirmRemoveDocument(document)}
            />
          </Panel>
        ))
      ) : (
        <Panel>
          <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>
            No local manuals or policy files imported.
          </Text>
        </Panel>
      )}

      {!activePack.isBuiltIn ? (
        <>
          <SectionHeading title="Active pack references" detail="Imported text — unverified and read-only." />
          {activePack.documents.map((document) => (
            <Panel key={document.id}>
              <Badge tone="warning">UNVERIFIED SOURCE</Badge>
              <Text style={{ fontSize: ui.fs(16), fontWeight: '700', color: colors.foreground }}>{document.title}</Text>
              <Text style={{ fontSize: ui.fs(14), color: colors.mutedForeground }}>{document.source} · {document.version}</Text>
              {document.sections.map((section, index) => (
                <View key={`${document.id}-${index}`} style={{ gap: 5 }}>
                  <Text style={{ fontSize: ui.fs(14), fontWeight: '700', color: colors.foreground }}>{section.heading}</Text>
                  <Text selectable style={{ fontSize: ui.fs(14), lineHeight: ui.fs(21), color: colors.foreground }}>{section.body}</Text>
                </View>
              ))}
            </Panel>
          ))}
          {activePack.rules.map((rule) => (
            <Panel key={rule.id}>
              <Text style={{ fontSize: ui.fs(15), fontWeight: '700', color: colors.foreground }}>{rule.title}</Text>
              <Text selectable style={{ fontSize: ui.fs(14), lineHeight: ui.fs(21), color: colors.foreground }}>{rule.statement}</Text>
              <Text style={{ fontSize: ui.fs(14), color: colors.mutedForeground }}>{rule.sourceReference} · unverified</Text>
            </Panel>
          ))}
        </>
      ) : null}

      <SectionHeading title="Pack format" detail="Data only; no scripts, plug-ins, or network endpoints." />
      <Panel>
        <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(20), color: colors.foreground }}>
          A pack includes its issuer, jurisdiction, version, source note, rights summary, attributed documents, plain-text references, and read-only checklists.
        </Text>
        <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>
          The JSON Schema and an example manifest are in the project’s content-packs folder. The app validates the fields and forces every import into an unverified state.
        </Text>
      </Panel>

      <SectionHeading title="Privacy & App Store information" />
      <Panel>
        <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>
          Review what is stored on this device and what still needs testing before any public release.
        </Text>
        <ActionButton label="View privacy details" icon="shield" secondary onPress={() => router.push('/privacy')} />
      </Panel>
    </Screen>
  );
}
