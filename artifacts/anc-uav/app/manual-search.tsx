import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge, Body, Callout, Panel, Screen, SectionHeading, TextField } from '../components/FieldKit';
import { useAppData } from '../context/AppDataContext';
import { loadManualAnalysisIndex } from '../lib/manual-analysis-storage';
import { searchManualIndex } from '../lib/manual-analysis-model';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';

type SearchResult = ReturnType<typeof searchManualIndex>[number] & {
  documentId: string;
};

export default function ManualSearchScreen() {
  const { hydrated, localDocuments } = useAppData();
  const colors = useColors();
  const ui = useUi();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [indexErrors, setIndexErrors] = useState<Array<{ documentId: string; error: string }>>([]);
  const [indexCount, setIndexCount] = useState(0);
  const [scannedCount, setScannedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    let current = true;
    const indexedDocuments = localDocuments.filter((document) => document.analysisIndexUri);
    const terms = query.trim();
    setIndexCount(indexedDocuments.length);
    setScannedCount(0);
    setResults([]);
    setIndexErrors([]);
    setHasMore(false);

    if (!terms) {
      setLoading(false);
      return () => {
        current = false;
      };
    }

    const timeout = setTimeout(() => {
      setLoading(true);
      void (async () => {
        const matches: SearchResult[] = [];
        const errors: Array<{ documentId: string; error: string }> = [];
        let scanned = 0;
        let moreResults = false;
        for (const [index, document] of indexedDocuments.entries()) {
          if (!current) return;
          try {
            const manualIndex = await loadManualAnalysisIndex(
              document.analysisIndexUri!,
              document.id,
            );
            const found = searchManualIndex(manualIndex, terms);
            const remaining = Math.max(0, 101 - matches.length);
            if (found.length > remaining) moreResults = true;
            matches.push(
              ...found.slice(0, remaining).map((result) => ({
                ...result,
                documentId: document.id,
              })),
            );
          } catch (error) {
            errors.push({
              documentId: document.id,
              error: error instanceof Error ? error.message : 'The local index could not be opened.',
            });
          }
          scanned = index + 1;
          setScannedCount(scanned);
        }
        if (current) {
          setResults(matches.slice(0, 100));
          setIndexErrors(errors);
          setHasMore(moreResults || matches.length > 100);
          setLoading(false);
          setScannedCount(scanned);
        }
      })().catch(() => {
        if (current) {
          setLoading(false);
          setIndexErrors([{ documentId: '', error: 'Local manual search could not be completed.' }]);
        }
      });
    }, 250);

    return () => {
      current = false;
      clearTimeout(timeout);
    };
  }, [hydrated, localDocuments, query]);

  return (
    <Screen
      eyebrow="Offline manual text"
      title="Search manuals"
      subtitle="Local word matching · no network"
      back
    >
      <Callout title="Search excerpts are not operational guidance">
        Search checks the extracted text stored on this device. It does not interpret the document, confirm current rules, or replace reading the original page.
      </Callout>

      <Panel>
        <TextField
          label="Search phrase or terms"
          value={query}
          onChangeText={setQuery}
          placeholder="Try: maximum wind"
          autoCapitalize="none"
          autoCorrect={false}
          testID="manual-search-query"
        />
        <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14), lineHeight: ui.fs(19) }}>
          A result must contain every search term on the same extracted page.
        </Text>
      </Panel>

      <SectionHeading
        title="Results"
        detail={
          loading
            ? `Searching local files · ${scannedCount} of ${indexCount}`
            : `${results.length}${hasMore ? '+' : ''} matching page${results.length === 1 ? '' : 's'}`
        }
      />
      {!loading && indexCount === 0 ? (
        <Panel>
          <Body>No analyzed manuals are available. Import a PDF, Markdown, or text file and run local analysis first.</Body>
        </Panel>
      ) : null}
      {query.trim() && results.length === 0 && !loading && indexCount > 0 && indexErrors.length === 0 ? (
        <Panel><Body>No page contains all of those terms.</Body></Panel>
      ) : null}
      {results.map((result, index) => (
        <Pressable
          key={`${result.documentId}-${result.sourceReference}-${index}`}
          accessibilityRole="button"
          accessibilityLabel={`Open ${result.documentTitle}, ${result.sourceReference}`}
          onPress={() =>
            router.push({ pathname: '/manual-analysis', params: { documentId: result.documentId } })
          }
        >
          <Panel>
            <View style={{ gap: 5 }}>
              <Badge tone="warning">UNVERIFIED SOURCE</Badge>
              <Text style={{ color: colors.foreground, fontWeight: '800', fontSize: ui.fs(15) }}>
                {result.documentTitle}
              </Text>
              <Text style={{ color: colors.mutedForeground, fontWeight: '700', fontSize: ui.fs(14) }}>
                {result.operatorName}{result.reocLabel ? ` · ${result.reocLabel}` : ''} · {result.sourceReference}
              </Text>
              <Text selectable style={{ color: colors.foreground, fontSize: ui.fs(14), lineHeight: ui.fs(21) }}>
                {result.excerpt}
              </Text>
            </View>
          </Panel>
        </Pressable>
      ))}
      {indexErrors.map((item, index) => {
        const title = localDocuments.find((document) => document.id === item.documentId)?.title ?? 'Imported manual';
        return (
          <Callout key={`${item.documentId}-${index}`} title={`${title} index unavailable`} tone="danger">
            {item.error}
          </Callout>
        );
      })}
      {hasMore ? (
        <Callout title="Result display limit">
          Showing the first 100 matching pages. Narrow your search for a shorter result list.
        </Callout>
      ) : null}
      <Panel>
        <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14), lineHeight: ui.fs(19) }}>
          Extracted text and indexes are ordinary app-local files. They may be included in device backups and are removed with the source file from the Library.
        </Text>
      </Panel>
    </Screen>
  );
}

