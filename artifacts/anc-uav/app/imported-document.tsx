import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { ActionButton, Callout, Panel, Screen } from '../components/FieldKit';
import { useAppData } from '../context/AppDataContext';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';
import { isDocxFile } from '../lib/docx-extractor';
import {
  DOCX_VIEWER_NOTICE,
  loadLocalDocumentForViewing,
  type LoadedLocalDocument,
} from '../lib/local-document-reader';

export default function ImportedDocumentScreen() {
  const { documentId: rawDocumentId } = useLocalSearchParams<{ documentId?: string }>();
  const documentId = typeof rawDocumentId === 'string' ? rawDocumentId : '';
  const { localDocuments, hydrated } = useAppData();
  const colors = useColors();
  const ui = useUi();
  const document = localDocuments.find((item) => item.id === documentId);
  const [loaded, setLoaded] = useState<LoadedLocalDocument | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);

  const isDocx = document ? isDocxFile(document.fileName, document.mimeType) : false;

  useEffect(() => {
    let current = true;
    setLoaded(null);
    setLoadError('');
    if (!document || document.mimeType === 'application/pdf') {
      setLoading(false);
      return () => {
        current = false;
      };
    }
    setLoading(true);
    loadLocalDocumentForViewing(
      {
        fileName: document.fileName,
        mimeType: document.mimeType,
        localUri: document.localUri,
      },
      {
        platformOs: Platform.OS,
        readNativeText: (uri) => FileSystem.readAsStringAsync(uri),
        readNativeBase64: (uri) =>
          FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 }),
      },
    )
      .then((value) => {
        if (current) {
          setLoaded(value);
          setLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (current) {
          setLoadError(
            error instanceof Error && error.message
              ? error.message
              : 'This local file is no longer available.',
          );
          setLoading(false);
        }
      });
    return () => {
      current = false;
    };
  }, [document?.id, document?.fileName, document?.localUri, document?.mimeType]);

  return (
    <Screen title={document?.title ?? 'Imported document'} subtitle="Local file · user supplied · unverified" back>
      <Callout title="Unverified content">
        Confirm the issuing body, revision, jurisdiction, effective date, and rights before relying on this text.
      </Callout>
      {isDocx ? (
        <Callout title="Word document view" tone="warning">
          {DOCX_VIEWER_NOTICE}
        </Callout>
      ) : null}
      {document && document.mimeType === 'application/pdf' ? (
        <Panel>
          <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(21), color: colors.mutedForeground }}>
            PDF pages open in the device preview. Use the local manual engine to extract searchable text and review suggested references.
          </Text>
          <ActionButton
            label="Analyze this manual locally"
            icon="file-text"
            onPress={() => router.push({ pathname: '/manual-analysis', params: { documentId: document.id } })}
          />
        </Panel>
      ) : document && loaded ? (
        <Panel>
          {loaded.kind === 'docx' ? (
            <View style={{ gap: 10 }}>
              {loaded.blocks.map((block, index) => {
                if (block.kind === 'heading') {
                  const fontSize = block.level === 1 ? 18 : block.level === 2 ? 16 : 15;
                  return (
                    <Text
                      key={`h-${index}`}
                      selectable
                      style={{
                        fontSize,
                        lineHeight: fontSize + 7,
                        fontWeight: '800',
                        color: colors.foreground,
                        marginTop: index === 0 ? 0 : 6,
                      }}
                    >
                      {block.text}
                    </Text>
                  );
                }
                if (block.kind === 'list-item') {
                  return (
                    <View key={`li-${index}`} style={{ flexDirection: 'row', gap: 8, paddingLeft: 6 }}>
                      <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(22), color: colors.mutedForeground }}>•</Text>
                      <Text selectable style={{ flex: 1, fontSize: ui.fs(14), lineHeight: ui.fs(22), color: colors.foreground }}>
                        {block.text}
                      </Text>
                    </View>
                  );
                }
                if (block.kind === 'table-row') {
                  return (
                    <View
                      key={`tr-${index}`}
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: 8,
                        borderWidth: 1,
                        borderColor: colors.border,
                        padding: 8,
                      }}
                    >
                      {block.cells.map((cell, cellIndex) => (
                        <Text
                          key={`tc-${index}-${cellIndex}`}
                          selectable
                          style={{
                            flexGrow: 1,
                            minWidth: 96,
                            fontSize: ui.fs(14),
                            lineHeight: 19,
                            color: colors.foreground,
                          }}
                        >
                          {cell}
                        </Text>
                      ))}
                    </View>
                  );
                }
                return (
                  <Text
                    key={`p-${index}`}
                    selectable
                    style={{ fontSize: ui.fs(14), lineHeight: ui.fs(22), color: colors.foreground }}
                  >
                    {block.text}
                  </Text>
                );
              })}
            </View>
          ) : (
            <Text selectable style={{ fontSize: ui.fs(14), lineHeight: ui.fs(22), color: colors.foreground }}>
              {loaded.text}
            </Text>
          )}
          <ActionButton
            label="Analyze this manual locally"
            icon="file-text"
            onPress={() => router.push({ pathname: '/manual-analysis', params: { documentId: document.id } })}
          />
        </Panel>
      ) : loadError ? (
        <Panel>
          <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(21), color: colors.mutedForeground }}>
            {loadError}
          </Text>
        </Panel>
      ) : !hydrated || loading ? (
        <Panel>
          <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(21), color: colors.mutedForeground }}>
            {isDocx ? 'Opening the local Word document…' : 'Opening the local text file…'}
          </Text>
        </Panel>
      ) : (
        <Panel>
          <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(21), color: colors.mutedForeground }}>
            This local file is no longer available in app storage.
          </Text>
        </Panel>
      )}
    </Screen>
  );
}
