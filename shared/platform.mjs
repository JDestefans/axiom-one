export const publicBackend = Object.freeze({
  url: 'https://bwkutvqrkyfbwjbycmcg.supabase.co',
  publishableKey: 'sb_publishable_FqI1GWyLfeFi6Yk0_PTbeA_hBS3vynN',
  portal: 'https://axiom-one-sable-nine.vercel.app',
});

export function validatePassword(value, confirmation) {
  let bytes = 0;
  if (typeof value === 'string') {
    for (const character of value) {
      const point = character.codePointAt(0);
      bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    }
  }
  if (typeof value !== 'string' || value.length < 12 || bytes > 72 || value !== confirmation) {
    throw new Error('Use matching passwords with at least 12 characters and at most 72 bytes.');
  }
  return value;
}

export function scopedConsentPatch(current, column, granted) {
  if (!['granted', 'guide_enabled', 'core_enabled'].includes(column) || typeof granted !== 'boolean') {
    throw new Error('Choose a valid consent setting.');
  }
  return { action: current ? 'update' : 'insert', values: { [column]: granted } };
}
