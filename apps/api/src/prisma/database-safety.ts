export function requireVersityDatabase(value: string | undefined): string {
  if (!value) throw new Error('DATABASE_URL is required for the university project.');
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || decodeURIComponent(url.pathname) !== '/versity_business_management')
    throw new Error('This copy can only use the separate versity_business_management database.');
  return value;
}
