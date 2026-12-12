import type { ReactNode } from 'react';

import { useAuth } from '@workos-inc/authkit-react';

import * as Authentication from '#modules/authentication';
import * as VisitPass from '#modules/visit-pass';

import { BrandMark } from './brand.components';

export function AccessHub({
  title = 'Tu acceso',
  description,
  actions,
  children,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user } = useAuth();

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="bg-navy text-navy-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-4 py-4 sm:px-6">
          <BrandMark />
          <Authentication.UserAvatarMenu user={user} />
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
        <VisitPass.PageHeader
          eyebrow="Bienvenido"
          title={title}
          description={description}
          actions={actions}
        />
        {children}
      </main>
    </div>
  );
}
