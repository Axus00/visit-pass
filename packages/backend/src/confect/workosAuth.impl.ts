import * as Layer from 'effect/Layer';

import { FunctionImpl, GroupImpl } from './_generated/server';
import { authKitEvent } from './workosAuth';
import workosAuth from './workosAuth.spec';

// -*******************************************************************************-
// Public
// -*******************************************************************************-

const authKitEventImpl = FunctionImpl.make(
  workosAuth,
  'authKitEvent',
  authKitEvent
);

// -*******************************************************************************-
// API
// -*******************************************************************************-

export default GroupImpl.make(workosAuth).pipe(
  Layer.provide(authKitEventImpl),
  GroupImpl.finalize
);
