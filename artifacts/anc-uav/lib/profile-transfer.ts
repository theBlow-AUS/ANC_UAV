import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';
import { getLocalDateIso } from './local-date';
import type { AgencyFrequency } from './agency-frequencies';
import {
  TRANSFER_MAX_CHARS,
  exportProfilesWithFrequencies,
  parseTransferBundle,
  type ProfilesDoc,
  type TransferProfile,
} from './operating-profiles';

/** Writes a temporary JSON file (format v2: profiles + standing agency frequencies) and opens the system share sheet. Local only; no network call. */
export async function shareProfileBackup(
  doc: ProfilesDoc,
  agencyFrequencies: AgencyFrequency[] = [],
): Promise<'shared' | 'dismissed'> {
  const text = exportProfilesWithFrequencies(doc, agencyFrequencies);
  if (!FileSystem.cacheDirectory) throw new Error('Device storage is not available for the backup file.');
  const uri = `${FileSystem.cacheDirectory}anc-uav-reoc-profiles-${getLocalDateIso()}.json`;
  await FileSystem.writeAsStringAsync(uri, text);
  try {
    const result = await Share.share(Platform.OS === 'ios' ? { url: uri } : { message: text, title: 'ANC UAV profiles and frequencies' });
    return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
  } finally {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  }
}

/** Opens the system Files picker and validates a v1 or v2 backup file. Returns null if the user cancels. Nothing is saved here. */
export async function pickProfileBackup(): Promise<{
  name: string;
  formatVersion: 1 | 2;
  profiles: TransferProfile[];
  agencyFrequencies: AgencyFrequency[];
} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', 'public.json'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  try {
    if (asset.size && asset.size > TRANSFER_MAX_CHARS) throw new Error('This file is larger than the supported profile size.');
    const raw = await FileSystem.readAsStringAsync(asset.uri);
    const bundle = parseTransferBundle(raw);
    return {
      name: asset.name,
      formatVersion: bundle.formatVersion,
      profiles: bundle.profiles,
      agencyFrequencies: bundle.agencyFrequencies,
    };
  } finally {
    await FileSystem.deleteAsync(asset.uri, { idempotent: true }).catch(() => undefined);
  }
}
