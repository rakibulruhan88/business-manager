// Cache file names come from store and invoice text, so keep them to safe, short characters.
export function safeFileName(value: string, extension: string) {
  const ext = extension.replace(/^\.+/, '').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const base = value.normalize('NFKD').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[^a-z0-9._-]+/gi, '-').replace(/-+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 80);
  return `${base || 'document'}.${ext}`;
}
export function fileExtension(name: string, mimeType: string) {
  const fromName = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1];
  if (fromName) return fromName.toLowerCase();
  return mimeType === 'application/pdf' ? 'pdf' : mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : 'bin';
}
// The download rejects with the HTTP status in its message; map it to the app's wording.
export function downloadError(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  const status = Number(/\b(401|403|404|413|5\d\d)\b/.exec(text)?.[1]);
  if (status === 401) return { status, message: 'Your session has expired. Please sign in again.' };
  if (status === 403) return { status, message: 'Your account does not have access to this file.' };
  if (status === 404) return { status, message: 'This file is no longer available.' };
  if (status >= 500) return { status, message: 'The store could not prepare this file. Please retry.' };
  return { status: 0, message: 'Could not download the file. Check the connection and retry.' };
}
