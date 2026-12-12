// Each case is a user-visible state, reached through the real views with fixed service responses.
export const scenes = [
  'landing',
  'auth-loading',
  'signout-failure',
  'route-error',
  'access-loading',
  'access-error',
  'no-units',
  'pending-invite',
  'expired-invite',
  'choose-unit',
  'resident',
  'gatekeeper',
  'dashboard',
  'switch-unit',
  'account-menu',
  'profile',
  'memberships',
  'filtered-memberships',
  'empty-filter',
  'invite-resident',
  'invite-validation',
  'withdraw',
  'revoke',
  'apartments',
  'new-apartment',
  'rename-apartment',
  'remove-apartment',
  'settings',
  'toast',
];

export const matrix = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'mobile', width: 390, height: 844 },
].flatMap(({ name, width, height }) =>
  ['light', 'dark'].flatMap((theme) =>
    scenes.map((scene) => ({
      scene,
      theme,
      width,
      height,
      file: `${name}-${theme}-${scene}.png`,
    }))
  )
);
