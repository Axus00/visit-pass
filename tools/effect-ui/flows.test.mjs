// Interaction flows for the Visit Pass fixture build: real inputs, keyboard,
// confirmations, pending states and typed failures, asserted through roles,
// accessible names, visible Spanish text, URLs and the boundary calls the
// fixture recorded. Nothing here knows which renderer produced the page, so the
// React baseline and the Effect UI candidate must both pass it unchanged.
//
//   VISIT_PASS_FIXTURE_ORIGIN=http://127.0.0.1:4317 node --test tools/effect-ui/flows.test.mjs
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { chromium } from 'playwright';

const origin = process.env.VISIT_PASS_FIXTURE_ORIGIN ?? '';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
  throw new Error(
    'Set VISIT_PASS_FIXTURE_ORIGIN to the loopback origin of a fixture build'
  );

const NOW = new Date('2026-01-15T17:00:00Z');
const WAIT_MS = 30_000;
const DESKTOP = { width: 1440, height: 1000 };
const MOBILE = { width: 390, height: 844 };

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});

/** A fresh page on `world` at `path`, with the capture's clock, locale and zone. */
async function open(t, world, path, { viewport = DESKTOP, permissions } = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    reducedMotion: 'reduce',
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    permissions,
  });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT_MS);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'uncaught browser errors'));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((name) => {
    window.__VISIT_PASS_FIXTURE_WORLD__ = name;
  }, world);
  await page.goto(new URL(path, origin).href, {
    waitUntil: 'load',
    timeout: 2 * WAIT_MS,
  });
  return page;
}

const fixture = {
  calls: (page) => page.evaluate(() => window.__visitPassFixture.calls),
  callsTo: async (page, name) =>
    (await fixture.calls(page)).filter((entry) => entry.name === name),
  hold: (page, name) =>
    page.evaluate((n) => window.__visitPassFixture.hold(n), name),
  release: (page, name) =>
    page.evaluate((n) => window.__visitPassFixture.release(n), name),
  failNext: (page, name) =>
    page.evaluate((n) => window.__visitPassFixture.failNext(n), name),
  waitForPending: (page, count) =>
    page.waitForFunction(
      (n) => window.__visitPassFixture.pendingCount() === n,
      count
    ),
  waitForCall: (page, name) =>
    page.waitForFunction(
      (n) => window.__visitPassFixture.calls.some((c) => c.name === n),
      name
    ),
};

const visible = (locator) =>
  locator.first().waitFor({ state: 'visible', timeout: WAIT_MS });
const hidden = (locator) =>
  locator.waitFor({ state: 'hidden', timeout: WAIT_MS });
/** Waits until no overlay is entering or leaving and every finite transition ended. */
async function settled(page) {
  await page.waitForFunction(
    () =>
      !document.querySelector('[data-starting-style], [data-ending-style]') &&
      document
        .getAnimations()
        .every(
          (animation) =>
            animation.playState !== 'running' ||
            !Number.isFinite(animation.effect?.getComputedTiming().endTime)
        )
  );
}

const toast = (page, text) => visible(page.getByText(text, { exact: true }));

async function adminWorkspace(t, path = '/app', options) {
  const page = await open(t, 'administrator', path, options);
  await visible(
    page.getByRole('heading', { level: 1, name: 'Conjunto Los Almendros' })
  );
  return page;
}

async function goToSection(page, tab, heading = tab) {
  await page
    .getByRole('tablist', { name: 'Navegación principal' })
    .getByRole('tab', { name: tab, exact: true })
    .click();
  await visible(
    page.getByRole('heading', { level: 1, name: heading, exact: true })
  );
}

const membershipRow = (page, name) =>
  page.getByRole('listitem').filter({ hasText: name });

async function chooseOption(page, scope, label, option) {
  await scope.getByRole('combobox', { name: label, exact: true }).click();
  const listbox = page.getByRole('listbox');
  await visible(listbox);
  await listbox.getByRole('option', { name: option, exact: true }).click();
  await hidden(listbox);
}

async function openInvite(t, options) {
  const page = await adminWorkspace(t, '/app', options);
  await goToSection(page, 'Membresías');
  await page
    .getByRole('button', { name: 'Invitar persona', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Invitar persona' });
  await visible(dialog);
  return { page, dialog };
}

async function apartmentsSection(t) {
  const page = await adminWorkspace(t);
  await goToSection(page, 'Apartamentos');
  await visible(page.getByRole('list', { name: 'Torre 1' }));
  return page;
}

async function apartmentAction(page, tile, item) {
  await page.getByRole('button', { name: tile, exact: true }).click();
  const menu = page.getByRole('menu');
  await visible(menu);
  await menu.getByRole('menuitem', { name: item, exact: true }).click();
}

// -*******************************************************************************-

describe('session and URLs', () => {
  test('landing links carry the default return path', async (t) => {
    const page = await open(t, 'signedOut', '/');
    const signIn = page.getByRole('link', {
      name: 'Iniciar sesión',
      exact: true,
    });
    await visible(signIn);
    for (const link of await signIn.all())
      assert.equal(await link.getAttribute('href'), '/signin?returnTo=%2Fapp');
    assert.equal(
      await page
        .getByRole('link', { name: 'Crear cuenta' })
        .getAttribute('href'),
      '/signup?returnTo=%2Fapp'
    );
  });

  test('a signed-out visitor is sent to sign-in with the protected path', async (t) => {
    const page = await open(t, 'signedOut', '/app/perfil');
    await page.waitForURL(
      (url) =>
        url.pathname === '/signin' &&
        url.searchParams.get('returnTo') === '/app/perfil'
    );
    await visible(page.getByText('Te estamos llevando al inicio de sesión'));
    await fixture.waitForCall(page, 'signIn');
    const [signIn] = await fixture.callsTo(page, 'signIn');
    assert.deepEqual(signIn.args, { state: { returnTo: '/app/perfil' } });
  });

  test('sign-in ignores an unsafe return path', async (t) => {
    const page = await open(
      t,
      'signedOut',
      '/signin?returnTo=%2F%2Fevil.example%2Fapp'
    );
    await fixture.waitForCall(page, 'signIn');
    const [signIn] = await fixture.callsTo(page, 'signIn');
    assert.deepEqual(signIn.args, { state: { returnTo: '/app' } });
  });

  test('sign-up hands off to WorkOS sign-up with the return path', async (t) => {
    const page = await open(t, 'signedOut', '/signup?returnTo=%2Fapp%2Fperfil');
    await fixture.waitForCall(page, 'signUp');
    const [signUp] = await fixture.callsTo(page, 'signUp');
    assert.deepEqual(signUp.args, { state: { returnTo: '/app/perfil' } });
  });

  test('the callback lands a signed-in session on its state target', async (t) => {
    const state = encodeURIComponent(
      JSON.stringify({ returnTo: '/app/perfil' })
    );
    const page = await open(t, 'administrator', `/callback?state=${state}`);
    await page.waitForURL((url) => url.pathname === '/app/perfil');
    await visible(page.getByRole('heading', { level: 1, name: 'Mi perfil' }));
  });

  test('sign-out starts once with the absolute callback URL', async (t) => {
    const page = await open(t, 'administrator', '/signout');
    await visible(page.getByText('Cerrando sesión'));
    await fixture.waitForCall(page, 'signOut');
    await page.waitForTimeout(500);
    const signOuts = await fixture.callsTo(page, 'signOut');
    assert.equal(signOuts.length, 1);
    assert.deepEqual(signOuts[0].args, {
      returnTo: `${origin}/signout-callback`,
    });
  });

  test('the sign-out callback goes home once signed out', async (t) => {
    const page = await open(t, 'signedOut', '/signout-callback');
    await page.waitForURL((url) => url.pathname === '/');
    await visible(page.getByRole('link', { name: 'Crear cuenta' }));
  });

  test('a failed sign-out offers a retry that signs out again', async (t) => {
    const page = await open(t, 'signOutFailed', '/signout-callback');
    await page.getByRole('link', { name: 'Volver a cerrar sesión' }).click();
    await page.waitForURL((url) => url.pathname === '/signout');
    await fixture.waitForCall(page, 'signOut');
  });

  test('an untyped server error shows the route error and can retry', async (t) => {
    const page = await open(t, 'accessDefect', '/app');
    await visible(page.getByRole('heading', { name: 'Algo salió mal' }));
    await visible(page.getByRole('button', { name: 'Intentar de nuevo' }));
  });
});

describe('unit access', () => {
  test('entering a unit syncs access before switching the session', async (t) => {
    const page = await open(t, 'chooseUnit', '/app');
    await visible(
      page.getByRole('heading', {
        level: 1,
        name: 'Tus Unidades residenciales',
      })
    );
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Conjunto Los Almendros' })
      .getByRole('button', { name: 'Entrar', exact: true })
      .click();
    await visible(page.getByRole('tablist', { name: 'Navegación principal' }));
    const calls = (await fixture.calls(page)).filter((entry) =>
      ['memberships:ensureUnitAccess', 'switchToOrganization'].includes(
        entry.name
      )
    );
    assert.deepEqual(calls, [
      {
        kind: 'call',
        name: 'memberships:ensureUnitAccess',
        args: { residentialUnitId: 'unit_almendros' },
      },
      {
        kind: 'auth',
        name: 'switchToOrganization',
        args: { organizationId: 'org_almendros' },
      },
    ]);
  });

  test('a refused unit entry keeps the session where it is', async (t) => {
    const page = await open(t, 'chooseUnit', '/app');
    await fixture.failNext(page, 'memberships:ensureUnitAccess');
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Conjunto Los Almendros' })
      .getByRole('button', { name: 'Entrar', exact: true })
      .click();
    await toast(
      page,
      'No tienes una Membresía activa en esta Unidad residencial.'
    );
    assert.deepEqual(await fixture.callsTo(page, 'switchToOrganization'), []);
    await visible(
      page.getByRole('heading', {
        level: 1,
        name: 'Tus Unidades residenciales',
      })
    );
  });

  test('the unit switcher moves the session to another unit', async (t) => {
    const page = await adminWorkspace(t);
    await page
      .getByRole('button', { name: 'Cambiar de Unidad residencial' })
      .click();
    await page
      .getByRole('menu')
      .getByRole('menuitem', { name: /Edificio El Mirador/ })
      .click();
    await visible(
      page.getByRole('heading', { level: 1, name: 'Edificio El Mirador' })
    );
    const [ensure] = await fixture.callsTo(
      page,
      'memberships:ensureUnitAccess'
    );
    assert.deepEqual(ensure.args, { residentialUnitId: 'unit_mirador' });
    const [switched] = await fixture.callsTo(page, 'switchToOrganization');
    assert.deepEqual(switched.args, { organizationId: 'org_mirador' });
  });

  test('accepting an Invitación waits for the backend', async (t) => {
    const page = await open(t, 'pendingInvitations', '/app');
    const card = page
      .getByRole('region', { name: 'Invitaciones' })
      .locator('*')
      .filter({
        has: page.getByRole('heading', { name: /Conjunto Los Almendros/ }),
      })
      .filter({ has: page.getByRole('button', { name: 'Aceptar' }) })
      .last();
    await fixture.hold(page, 'memberships:accept');
    await card.getByRole('button', { name: 'Aceptar' }).click();
    await fixture.waitForPending(page, 1);
    assert.equal(
      await card.getByRole('button', { name: 'Aceptar' }).isDisabled(),
      true
    );
    assert.equal(
      await card.getByRole('button', { name: 'No soy yo' }).isDisabled(),
      true
    );
    await fixture.release(page, 'memberships:accept');
    await toast(page, 'Aceptaste la Invitación a Conjunto Los Almendros.');
    const accepts = await fixture.callsTo(page, 'memberships:accept');
    assert.deepEqual(
      accepts.map((entry) => entry.args),
      [{ membershipId: 'm_valentina' }]
    );
  });

  test('an Invitación that expired meanwhile reports it', async (t) => {
    const page = await open(t, 'pendingInvitations', '/app');
    await fixture.failNext(page, 'memberships:accept');
    await page.getByRole('button', { name: 'Aceptar' }).first().click();
    await toast(
      page,
      'La Invitación caducó. Pide a la administración de la unidad que la reenvíe.'
    );
  });

  test('No soy yo rejects the Invitación', async (t) => {
    const page = await open(t, 'pendingInvitations', '/app');
    await page.getByRole('button', { name: 'No soy yo' }).first().click();
    await toast(page, 'Rechazaste la Invitación.');
    const [reject] = await fixture.callsTo(page, 'memberships:reject');
    assert.deepEqual(reject.args, { membershipId: 'm_valentina' });
  });

  test('an expired Invitación can only be rejected', async (t) => {
    const page = await open(t, 'expiredInvitation', '/app');
    await visible(page.getByText('Caducada', { exact: true }));
    assert.equal(
      await page.getByRole('button', { name: 'Aceptar' }).count(),
      0
    );
    await page.getByRole('button', { name: 'No soy yo' }).click();
    await toast(page, 'Rechazaste la Invitación.');
  });

  test('loading and failure of the access query stay distinct', async (t) => {
    const loading = await open(t, 'accessLoading', '/app');
    await visible(loading.locator('[aria-busy="true"]'));
    assert.equal(await loading.getByRole('alert').count(), 0);
    const failed = await open(t, 'accessFailure', '/app');
    await visible(
      failed
        .getByRole('alert')
        .getByText('Tu sesión terminó. Vuelve a iniciar sesión.')
    );
    assert.equal(await failed.locator('[aria-busy="true"]').count(), 0);
  });
});

describe('Membresías', () => {
  test('inviting a Residente from the keyboard waits for the backend', async (t) => {
    const { page, dialog } = await openInvite(t);
    const email = dialog.getByRole('textbox', { name: 'Correo' });
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('type') === 'email'
    );
    await page.keyboard.type('martina.lopez@example.org');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Martina López');
    assert.equal(await email.inputValue(), 'martina.lopez@example.org');
    await chooseOption(page, dialog, 'Apartamento', 'Torre 2 · Apto 101');
    await chooseOption(page, dialog, 'Tipo de ocupación', 'Arrendatario');
    await fixture.hold(page, 'memberships:invite');
    await dialog.getByRole('textbox', { name: 'Nombre' }).focus();
    await page.keyboard.press('Control+Enter');
    await fixture.waitForPending(page, 1);
    assert.equal(
      await dialog
        .getByRole('button', { name: 'Invitar', exact: true })
        .isDisabled(),
      true
    );
    assert.equal(
      await dialog.getByRole('button', { name: 'Cancelar' }).isDisabled(),
      true
    );
    await fixture.release(page, 'memberships:invite');
    await hidden(dialog);
    await toast(page, 'Invitaste a Martina López.');
    const invites = await fixture.callsTo(page, 'memberships:invite');
    assert.deepEqual(
      invites.map((entry) => entry.args),
      [
        {
          name: 'Martina López',
          email: 'martina.lopez@example.org',
          role: 'resident',
          apartmentId: 'a_t2_101',
          occupancyType: 'tenant',
        },
      ]
    );
  });

  test('a Portero takes no Apartamento', async (t) => {
    const { page, dialog } = await openInvite(t);
    await dialog
      .getByRole('textbox', { name: 'Correo' })
      .fill('  nuevo.portero@example.org ');
    await dialog
      .getByRole('textbox', { name: 'Nombre' })
      .fill(' Nuevo Portero ');
    await chooseOption(page, dialog, 'Rol', 'Portero');
    await visible(
      dialog.getByText(
        'El Portero pertenece a la Unidad residencial y no necesita un Apartamento.'
      )
    );
    assert.equal(
      await dialog.getByRole('combobox', { name: 'Apartamento' }).count(),
      0
    );
    await dialog.getByRole('button', { name: 'Invitar', exact: true }).click();
    await toast(page, 'Invitaste a Nuevo Portero.');
    const [invite] = await fixture.callsTo(page, 'memberships:invite');
    assert.deepEqual(invite.args, {
      name: 'Nuevo Portero',
      email: 'nuevo.portero@example.org',
      role: 'gatekeeper',
    });
  });

  test('an invalid Invitación never reaches the backend', async (t) => {
    const { page, dialog } = await openInvite(t);
    await dialog.getByRole('button', { name: 'Invitar', exact: true }).click();
    await visible(dialog.getByText('Escribe un correo válido.'));
    await visible(dialog.getByText('Escribe el nombre.'));
    await visible(dialog.getByText('Elige un Apartamento.'));
    const email = dialog.getByRole('textbox', { name: 'Correo' });
    assert.equal(await email.getAttribute('aria-invalid'), 'true');

    // A malformed address is refused before the form's own checks run.
    await email.fill('no-es-correo');
    await dialog.getByRole('textbox', { name: 'Nombre' }).fill('Sin Correo');
    await chooseOption(page, dialog, 'Apartamento', 'Torre 2 · Apto 101');
    await dialog.getByRole('button', { name: 'Invitar', exact: true }).click();
    assert.equal(
      await email.evaluate((input) => input.validity.typeMismatch),
      true
    );
    await visible(dialog);
    assert.deepEqual(await fixture.callsTo(page, 'memberships:invite'), []);
  });

  test('a duplicate Invitación keeps the form open with the reason', async (t) => {
    const { page, dialog } = await openInvite(t);
    await dialog
      .getByRole('textbox', { name: 'Correo' })
      .fill('carlos.perez@example.org');
    await dialog.getByRole('textbox', { name: 'Nombre' }).fill('Carlos Pérez');
    await chooseOption(page, dialog, 'Apartamento', 'Torre 1 · Apto 101');
    await fixture.failNext(page, 'memberships:invite');
    await dialog.getByRole('button', { name: 'Invitar', exact: true }).click();
    await toast(
      page,
      'Ese correo ya tiene una Membresía pendiente o activa con ese Rol y Apartamento.'
    );
    await visible(dialog);
    assert.equal(
      await dialog.getByRole('textbox', { name: 'Nombre' }).inputValue(),
      'Carlos Pérez'
    );
  });

  test('Escape closes the form and discards what was typed', async (t) => {
    const { page, dialog } = await openInvite(t);
    await dialog
      .getByRole('textbox', { name: 'Correo' })
      .fill('borrador@example.org');
    await page.keyboard.press('Escape');
    await hidden(dialog);
    await page
      .getByRole('button', { name: 'Invitar persona', exact: true })
      .click();
    await visible(dialog);
    assert.equal(
      await dialog.getByRole('textbox', { name: 'Correo' }).inputValue(),
      ''
    );
    assert.deepEqual(await fixture.callsTo(page, 'memberships:invite'), []);
  });

  test('the mobile form is a sheet whose actions stay reachable', async (t) => {
    const { page, dialog } = await openInvite(t, { viewport: MOBILE });
    await settled(page);
    const box = await dialog
      .getByRole('button', { name: 'Invitar', exact: true })
      .boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= MOBILE.height);
    const sheet = await dialog.boundingBox();
    assert.equal(Math.round(sheet.x), 0);
    assert.equal(Math.round(sheet.width), MOBILE.width);
    assert.equal(Math.round(sheet.y + sheet.height), MOBILE.height);
  });

  test('withdrawing needs confirmation and submits once', async (t) => {
    const page = await adminWorkspace(t);
    await goToSection(page, 'Membresías');
    const row = membershipRow(page, 'Valentina Torres');
    await row.getByRole('button', { name: 'Retirar' }).click();
    const dialog = page.getByRole('dialog', { name: 'Retirar Invitación' });
    await visible(dialog);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await hidden(dialog);
    assert.deepEqual(
      await fixture.callsTo(page, 'memberships:withdrawInvitation'),
      []
    );

    await row.getByRole('button', { name: 'Retirar' }).click();
    await visible(dialog);
    await fixture.hold(page, 'memberships:withdrawInvitation');
    const confirm = dialog.getByRole('button', { name: 'Retirar' });
    await confirm.click();
    await fixture.waitForPending(page, 1);
    assert.equal(await confirm.isDisabled(), true);
    await page.keyboard.press('Control+Enter');
    await fixture.release(page, 'memberships:withdrawInvitation');
    await hidden(dialog);
    await toast(page, 'Invitación retirada.');
    const calls = await fixture.callsTo(page, 'memberships:withdrawInvitation');
    assert.deepEqual(
      calls.map((entry) => entry.args),
      [{ membershipId: 'm_valentina' }]
    );
  });

  test('revoking confirms first and never offers the own Administrador Membresía', async (t) => {
    const page = await adminWorkspace(t);
    await goToSection(page, 'Membresías');
    await visible(membershipRow(page, 'Ana María Rojas').getByText('Tú'));
    assert.equal(
      await membershipRow(page, 'Ana María Rojas')
        .getByRole('button', { name: 'Revocar' })
        .count(),
      0
    );
    await membershipRow(page, 'Carlos Pérez')
      .getByRole('button', { name: 'Revocar' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Revocar Membresía' });
    await dialog.getByRole('button', { name: 'Revocar' }).click();
    await hidden(dialog);
    await toast(page, 'Membresía revocada.');
    const [revoke] = await fixture.callsTo(page, 'memberships:revoke');
    assert.deepEqual(revoke.args, { membershipId: 'm_carlos' });
  });

  test('resending and copying the app link report what happened', async (t) => {
    const page = await adminWorkspace(t, '/app', {
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    await goToSection(page, 'Membresías');
    await membershipRow(page, 'Valentina Torres')
      .getByRole('button', { name: 'Reenviar' })
      .click();
    await toast(page, 'Solicitud de reenvío registrada.');
    const [resend] = await fixture.callsTo(
      page,
      'memberships:resendInvitation'
    );
    assert.deepEqual(resend.args, { membershipId: 'm_valentina' });

    await membershipRow(page, 'Andrés Castro')
      .getByRole('button', { name: 'Copiar enlace' })
      .click();
    await toast(page, 'Enlace de la app copiado.');
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      `${origin}/app`
    );
    const older = page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Solicitud de reenvío registrada.' });

    const newer = page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Enlace de la app copiado.' });

    await settled(page);
    const collapsed = await older.boundingBox();
    const front = await newer.boundingBox();
    await newer.hover();
    await settled(page);
    const expanded = await older.boundingBox();
    assert.ok(collapsed.y < front.y);
    assert.ok(
      expanded.y + expanded.height < front.y,
      'hover separates the stacked notifications'
    );
  });

  test('swipe up dismisses a mobile notification', async (t) => {
    const page = await adminWorkspace(t, '/app', { viewport: MOBILE });
    await goToSection(page, 'Membresías');
    await membershipRow(page, 'Valentina Torres')
      .getByRole('button', { name: 'Reenviar' })
      .click();
    const notice = page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Solicitud de reenvío registrada.' });
    await visible(notice);
    await settled(page);
    const box = await notice.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const client = await page.context().newCDPSession(page);
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    for (const distance of [10, 25, 40, 60]) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y - distance }],
      });
    }
    const dragged = await notice.boundingBox();
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await notice.waitFor({ state: 'hidden', timeout: 1000 });
    assert.ok(dragged.y < box.y - 30);
  });

  test('role and status filters combine and reset together', async (t) => {
    const page = await adminWorkspace(t);
    await goToSection(page, 'Membresías');
    const roles = page.getByRole('tablist', { name: 'Filtrar por Rol' });
    await roles.getByRole('tab', { name: 'Porteros', exact: true }).click();
    await chooseOption(page, page, 'Estado', 'Rechazadas');
    await visible(page.getByText('No hay Membresías con estos filtros'));
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    assert.equal(
      await roles
        .getByRole('tab', { name: 'Todas', exact: true })
        .getAttribute('aria-selected'),
      'true'
    );
    await visible(membershipRow(page, 'Valentina Torres'));
    const status = page.getByRole('combobox', { name: 'Estado', exact: true });
    assert.match((await status.textContent()) ?? '', /Todos los estados/);
  });

  test('the main navigation follows the arrow keys and Enter', async (t) => {
    const page = await adminWorkspace(t);
    const navigation = page.getByRole('tablist', {
      name: 'Navegación principal',
    });
    await navigation.getByRole('tab', { name: 'Inicio', exact: true }).focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await visible(
      page.getByRole('heading', { level: 1, name: 'Membresías', exact: true })
    );
    assert.equal(
      await navigation
        .getByRole('tab', { name: 'Membresías', exact: true })
        .getAttribute('aria-selected'),
      'true'
    );
  });
});

describe('Apartamentos and Ajustes', () => {
  test('an empty number never reaches the backend', async (t) => {
    const page = await apartmentsSection(t);
    await page
      .getByRole('button', { name: 'Agregar a Torre 2', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Agregar Apartamento' });
    assert.equal(
      await dialog.getByRole('textbox', { name: 'Torre' }).inputValue(),
      '2'
    );
    await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
    await visible(dialog.getByText('Escribe el número del Apartamento.'));
    assert.deepEqual(await fixture.callsTo(page, 'apartments:create'), []);
    const number = dialog.getByRole('textbox', { name: 'Número' });
    await number.fill('102');
    await page.keyboard.press('Escape');
    await hidden(dialog);
    await settled(page);
    await page
      .getByRole('button', { name: 'Agregar a Torre 2', exact: true })
      .click();
    await visible(dialog);
    assert.equal(await number.inputValue(), '');
    assert.equal(
      await dialog.getByRole('textbox', { name: 'Torre' }).inputValue(),
      '2'
    );
  });

  test('adding from a Torre submits with Enter and waits for the backend', async (t) => {
    const page = await apartmentsSection(t);
    await page
      .getByRole('button', { name: 'Agregar a Torre 1', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Agregar Apartamento' });
    await dialog.getByRole('textbox', { name: 'Número' }).fill('101');
    await fixture.hold(page, 'apartments:create');
    await dialog.getByRole('textbox', { name: 'Número' }).press('Enter');
    await fixture.waitForPending(page, 1);
    assert.equal(
      await dialog
        .getByRole('button', { name: 'Agregar', exact: true })
        .isDisabled(),
      true
    );
    await fixture.release(page, 'apartments:create');
    await hidden(dialog);
    await toast(page, 'Apartamento creado.');
    const [create] = await fixture.callsTo(page, 'apartments:create');
    assert.deepEqual(create.args, { grouping: '1', number: '101' });
  });

  test('renaming submits with Enter', async (t) => {
    const page = await apartmentsSection(t);
    await apartmentAction(
      page,
      'Torre 1 · Apto 101, 2 Residentes activos',
      'Editar'
    );
    const dialog = page.getByRole('dialog', { name: 'Editar Apartamento' });
    const number = dialog.getByRole('textbox', { name: 'Número' });
    await number.fill('101A');
    await number.press('Enter');
    await hidden(dialog);
    await toast(page, 'Apartamento actualizado.');
    const [rename] = await fixture.callsTo(page, 'apartments:rename');
    assert.deepEqual(rename.args, {
      apartmentId: 'a_t1_101',
      grouping: '1',
      number: '101A',
    });
  });

  test('removing confirms first and waits for the backend', async (t) => {
    const page = await apartmentsSection(t);
    await apartmentAction(
      page,
      'Torre 2 · Apto 201, 0 Residentes activos',
      'Eliminar'
    );
    const dialog = page.getByRole('dialog', { name: 'Eliminar Apartamento' });
    await visible(dialog.getByText(/^Vas a eliminar Torre 2 · Apto 201\./));
    await fixture.hold(page, 'apartments:remove');
    const confirm = dialog.getByRole('button', { name: 'Eliminar' });
    await confirm.click();
    await fixture.waitForPending(page, 1);
    assert.equal(await confirm.isDisabled(), true);
    await fixture.release(page, 'apartments:remove');
    await toast(page, 'Apartamento eliminado.');
    const calls = await fixture.callsTo(page, 'apartments:remove');
    assert.deepEqual(
      calls.map((entry) => entry.args),
      [{ apartmentId: 'a_t2_201' }]
    );
  });

  test('the Agrupación saves when an option is chosen', async (t) => {
    const page = await adminWorkspace(t);
    await goToSection(page, 'Ajustes');
    await chooseOption(
      page,
      page,
      'Agrupación de la Unidad residencial',
      'Bloque'
    );
    await toast(page, 'Agrupación actualizada.');
    const [update] = await fixture.callsTo(
      page,
      'residentialUnits:updateGroupingWord'
    );
    assert.deepEqual(update.args, { groupingWord: 'bloque' });
  });
});

describe('profile and appearance', () => {
  test('the chosen appearance applies at once and survives a reload', async (t) => {
    const page = await open(t, 'administrator', '/app/perfil');
    const appearance = page.getByRole('group', { name: 'Apariencia' });
    await visible(appearance);
    await appearance.getByRole('button', { name: 'Oscuro' }).click();
    await page.waitForFunction(() =>
      document.documentElement.classList.contains('dark')
    );
    await page.reload({ waitUntil: 'load' });
    await visible(page.getByRole('heading', { level: 1, name: 'Mi perfil' }));
    assert.equal(
      await page.evaluate(() =>
        document.documentElement.classList.contains('dark')
      ),
      true
    );
    assert.equal(
      await page
        .getByRole('group', { name: 'Apariencia' })
        .getByRole('button', { name: 'Oscuro' })
        .getAttribute('aria-pressed'),
      'true'
    );
  });

  test('the account menu leads to the profile and to sign-out', async (t) => {
    const page = await adminWorkspace(t);
    await page.getByRole('button', { name: 'Abrir menú de usuario' }).click();
    await page.getByRole('menuitem', { name: 'Mi perfil' }).click();
    await page.waitForURL((url) => url.pathname === '/app/perfil');
    await page.getByRole('link', { name: 'Cerrar sesión' }).click();
    await page.waitForURL((url) => url.pathname === '/signout');
    await fixture.waitForCall(page, 'signOut');
  });
});
