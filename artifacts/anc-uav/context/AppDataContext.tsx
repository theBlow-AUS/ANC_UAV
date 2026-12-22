import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { GENERAL_REFERENCE_PACK } from '../data/general-reference';
import type {
  AgencyContentPack,
  AppData,
  IncidentFrequency,
  LocalDocument,
  VaultProvider,
} from '../data/types';

const STORAGE_KEY = 'anc-uav.app-data.v1';

const initialData: AppData = {
  packs: [GENERAL_REFERENCE_PACK],
  activePackId: GENERAL_REFERENCE_PACK.id,
  localDocuments: [],
  incidentFrequencies: [],
  savedVaultProviders: [],
};

type AppDataContextValue = AppData & {
  hydrated: boolean;
  storageError: string | null;
  activePack: AgencyContentPack;
  selectPack: (packId: string) => Promise<boolean>;
  addPack: (pack: AgencyContentPack, activate?: boolean) => Promise<boolean>;
  removePack: (packId: string) => Promise<boolean>;
  addLocalDocument: (document: LocalDocument) => Promise<boolean>;
  updateLocalDocument: (document: LocalDocument) => Promise<boolean>;
  removeLocalDocument: (id: string) => Promise<boolean>;
  addIncidentFrequency: (frequency: IncidentFrequency) => Promise<void>;
  removeIncidentFrequency: (id: string) => Promise<void>;
  setVaultProviderSaved: (provider: VaultProvider, saved: boolean) => Promise<void>;
};

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(initialData);
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const dataRef = useRef<AppData>(initialData);
  const commitQueue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then(async (raw) => {
        if (!mounted) return;
        if (raw) {
          const saved = JSON.parse(raw) as Partial<AppData>;
          const savedPacks = Array.isArray(saved.packs) ? saved.packs : [];
          const packs = [
            GENERAL_REFERENCE_PACK,
            ...savedPacks.filter(
              (pack): pack is AgencyContentPack =>
                Boolean(pack?.id) && pack.id !== GENERAL_REFERENCE_PACK.id && !pack.isBuiltIn,
            ),
          ];
          let hasLegacyText = false;
          const localDocuments = Array.isArray(saved.localDocuments)
            ? saved.localDocuments.map((document) => {
                const legacy = document as typeof document & { textContent?: unknown };
                if (typeof legacy.textContent === 'string') hasLegacyText = true;
                const withoutLegacyText = { ...legacy };
                delete withoutLegacyText.textContent;
                return withoutLegacyText;
              })
            : [];
          const nextActivePackId = packs.some((pack) => pack.id === saved.activePackId)
            ? (saved.activePackId as string)
            : GENERAL_REFERENCE_PACK.id;
          const packMigrated = saved.activePackId !== nextActivePackId;
          const candidate: AppData = {
            packs,
            activePackId: nextActivePackId,
            localDocuments,
            incidentFrequencies: Array.isArray(saved.incidentFrequencies)
              ? saved.incidentFrequencies
              : [],
            savedVaultProviders: Array.isArray(saved.savedVaultProviders)
              ? saved.savedVaultProviders
              : [],
          };
          dataRef.current = candidate;
          setData(candidate);
          if (hasLegacyText || packMigrated) {
            try {
              await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(candidate));
            } catch {
              if (mounted && hasLegacyText) {
                setStorageError('Older imported text was removed from the app state but could not be cleared from saved preferences.');
              }
            }
          }
        }
      })
      .catch(() => {
        if (mounted) setStorageError('Local saved data could not be opened.');
      })
      .finally(() => {
        if (mounted) setHydrated(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const commit = useCallback((update: (current: AppData) => AppData) => {
    const write = commitQueue.current.then(async () => {
      const next = update(dataRef.current);
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        dataRef.current = next;
        setData(next);
        setStorageError(null);
        return true;
      } catch {
        setStorageError('This change could not be saved to device storage.');
        return false;
      }
    });
    commitQueue.current = write.then(() => undefined, () => undefined);
    return write;
  }, []);

  const selectPack = useCallback(
    (packId: string) =>
      commit((current) =>
        current.packs.some((pack) => pack.id === packId)
          ? { ...current, activePackId: packId }
          : current,
      ),
    [commit],
  );

  const addPack = useCallback(
    (pack: AgencyContentPack, activate = true) =>
      commit((current) => ({
        ...current,
        packs: [...current.packs.filter((item) => item.id !== pack.id), pack],
        activePackId: activate ? pack.id : current.activePackId,
      })),
    [commit],
  );

  const removePack = useCallback(
    (packId: string) => {
      const pack = dataRef.current.packs.find((item) => item.id === packId);
      if (!pack || pack.isBuiltIn || dataRef.current.activePackId === packId) {
        return Promise.resolve(false);
      }
      let removed = false;
      return commit((current) => {
        const currentPack = current.packs.find((item) => item.id === packId);
        if (!currentPack || currentPack.isBuiltIn || current.activePackId === packId) {
          return current;
        }
        removed = true;
        return { ...current, packs: current.packs.filter((item) => item.id !== packId) };
      }).then((saved) => saved && removed);
    },
    [commit],
  );

  const addLocalDocument = useCallback(
    (document: LocalDocument) =>
      commit((current) => ({
        ...current,
        localDocuments: [
          document,
          ...current.localDocuments.filter((item) => item.id !== document.id),
        ],
      })),
    [commit],
  );

  const updateLocalDocument = useCallback(
    (document: LocalDocument) =>
      commit((current) => ({
        ...current,
        localDocuments: current.localDocuments.map((item) =>
          item.id === document.id ? document : item,
        ),
      })),
    [commit],
  );

  const removeLocalDocument = useCallback(
    (id: string) =>
      commit((current) => ({
        ...current,
        localDocuments: current.localDocuments.filter((item) => item.id !== id),
      })),
    [commit],
  );

  const addIncidentFrequency = useCallback(
    async (frequency: IncidentFrequency) => {
      await commit((current) => ({
        ...current,
        incidentFrequencies: [frequency, ...current.incidentFrequencies],
      }));
    },
    [commit],
  );

  const removeIncidentFrequency = useCallback(
    async (id: string) => {
      await commit((current) => ({
        ...current,
        incidentFrequencies: current.incidentFrequencies.filter((item) => item.id !== id),
      }));
    },
    [commit],
  );

  const setVaultProviderSaved = useCallback(
    async (provider: VaultProvider, saved: boolean) => {
      await commit((current) => ({
        ...current,
        savedVaultProviders: saved
          ? Array.from(new Set([...current.savedVaultProviders, provider]))
          : current.savedVaultProviders.filter((item) => item !== provider),
      }));
    },
    [commit],
  );

  const activePack =
    data.packs.find((pack) => pack.id === data.activePackId) ?? GENERAL_REFERENCE_PACK;
  const value = useMemo<AppDataContextValue>(
    () => ({
      ...data,
      activePack,
      hydrated,
      storageError,
      selectPack,
      addPack,
      removePack,
      addLocalDocument,
      updateLocalDocument,
      removeLocalDocument,
      addIncidentFrequency,
      removeIncidentFrequency,
      setVaultProviderSaved,
    }),
    [
      data,
      activePack,
      hydrated,
      storageError,
      selectPack,
      addPack,
      removePack,
      addLocalDocument,
      updateLocalDocument,
      removeLocalDocument,
      addIncidentFrequency,
      removeIncidentFrequency,
      setVaultProviderSaved,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error('useAppData must be used inside AppDataProvider.');
  return context;
}
