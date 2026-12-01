import { requireVersityDatabase } from './database-safety.js';

it('refuses missing, original, and lookalike database targets', () => {
  for (const value of [undefined, 'postgresql://user:pass@localhost:5433/afia_inventory', 'postgresql://user:pass@example.com/afia_inventory_prod', 'postgresql://user:pass@localhost/versity_business_management_backup', 'https://localhost/versity_business_management'])
    expect(() => requireVersityDatabase(value)).toThrow();
});
it('accepts only the dedicated database, including scoped regression-test schemas', () => {
  const value = 'postgresql://versity:password@localhost:5443/versity_business_management?schema=test_case';
  expect(requireVersityDatabase(value)).toBe(value);
});
