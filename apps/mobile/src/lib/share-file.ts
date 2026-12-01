import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import type { ApiClient } from './api';
import { downloadError, safeFileName } from './file-name';

// Downloads an authenticated API file into the cache, then opens the system share sheet,
// where the user can view, save or send it. The cached copy is replaced on each download.
export async function shareApiFile(api: ApiClient, path: string, name: string, extension: string, mimeType: string, title: string) {
  if (!(await isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const source = api.fileSource(path);
  let file: File;
  try {
    file = await File.downloadFileAsync(source.url, new File(Paths.cache, safeFileName(name, extension)), { headers: source.headers, idempotent: true });
  } catch (error) {
    const failure = downloadError(error);
    if (failure.status === 401) source.unauthorized();
    throw new Error(failure.message);
  }
  await shareAsync(file.uri, { mimeType, dialogTitle: title });
}
