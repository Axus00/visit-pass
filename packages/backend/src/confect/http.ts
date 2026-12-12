import { HttpRouter as ConfectHttpRouter } from '@confect/server';

import { signInSessionRoutes } from './signInSessionRoutes';
import { authKit } from './workosAuth';

const http = ConfectHttpRouter.make(signInSessionRoutes);

authKit.registerRoutes(http);

export default http;
