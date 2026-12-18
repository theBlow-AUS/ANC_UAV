import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { ActionButton, Callout, Panel, Screen } from '../components/FieldKit';
import { useColors } from '../hooks/useColors';
import { useAppData } from '../context/AppDataContext';

export default function ImportedDocumentScreen() {
  const { documentId: rawDocumentId } = useLocalSearchParams<{ documentId?: string }>();
  const documentId = typeof rawDocumentId === 'string' ? rawDocumentId : '';
  const { localDocuments, hydrated } = useAppData();
  const colors = useColors();
  const document = localDocuments.find((item) => item.id === documentId);
  const [text, setText] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let current = true;
    setText('');
    setLoadError('');
    if (!document || document.mimeType === 'application/pdf') return () => { current = false; };
    FileSystem.readAsStringAsync(document.localUri)
      .then((value) => {
        if (current) setText(value);
      })
      .catch(() => {
        if (current) setLoadError('This local text file is no longer available.');
      });
    return () => {
      current = false;
    };
  }, [document?.id, document?.localUri, document?.mimeType]);

  return (
    <Screen title={document?.title ?? 'Imported document'} subtitle="Local file · user supplied · unverified" back>
      <Callout title="Unverified content">
        Confirm the issuing body, revision, jurisdiction, effective date, and rights before relying on this text.
      </Callout>
      {document && document.mimeType === 'application/pdf' ? (
        <Panel>
          <Text style={{ fontSize: 14, lineHeight: 21, color: colors.mutedForeground }}>
            PDF pages open in the device preview. Use the local manual engine to extract searchable text and review suggested references.
          </Text>
          <ActionButton
            label="Analyze this manual locally"
            icon="file-text"
            onPress={() => router.push({ pathname: '/manual-analysis', params: { documentId: document.id } })}
          />
        </Panel>
      ) : document && text ? (
        <Panel>
          <Text selectable style={{ fontSize: 14, lineHeight: 22, color: colors.foreground }}>
            {text}
          </Text>
          <ActionButton
            label="Analyze this manual locally"
            icon="file-text"
            onPress={() => router.push({ pathname: '/manual-analysis', params: { documentId: document.id } })}
          />
        </Panel>
      ) : loadError ? (
        <Panel>
          <Text style={{ fontSize: 14, lineHeight: 21, color: colors.mutedForeground }}>
            {loadError}
          </Text>
        </Panel>
      ) : !hydrated ? (
        <Panel>
          <Text style={{ fontSize: 14, lineHeight: 21, color: colors.mutedForeground }}>
            Opening the local text file…
          </Text>
        </Panel>
      ) : (
        <Panel>
          <Text style={{ fontSize: 14, lineHeight: 21, color: colors.mutedForeground }}>
            This local file is no longer available in app storage.
          </Text>
        </Panel>
      )}
    </Screen>
  );
}
