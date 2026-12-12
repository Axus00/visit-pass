import { createFileRoute } from '@tanstack/react-router';

import * as AppRouteFeat from './-feat';

export const Route = createFileRoute('/_authenticated/app/')({
  component: () => <AppRouteFeat.UnitAccessScreen />,
});
