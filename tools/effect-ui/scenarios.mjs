// Drives a fixture build of Visit Pass to each scene in `matrix.mjs` through the
// rendered UI only: accessible roles, names and visible Spanish text. Nothing
// here knows which renderer produced the page, so the React baseline and the
// Effect UI candidate run the exact same steps and assertions.
import * as Predicate from 'effect/Predicate';

/** The fixture world global read by `tools/effect-ui/fixture/runtime.ts`. */
const WORLD_GLOBAL = '__VISIT_PASS_FIXTURE_WORLD__';

/**
 * How long any expected state may take to appear. Generous because captures
 * share the machine with other work; it never changes what is captured.
 */
const WAIT_MS = 30_000;

class SceneAssertionError extends Error {}

const fail = (scene, message) => {
  throw new SceneAssertionError(`[${scene}] ${message}`);
};

async function visible(scene, locator, what) {
  await locator
    .first()
    .waitFor({ state: 'visible', timeout: WAIT_MS })
    .catch(() => fail(scene, `expected ${what} to be visible`));
  return locator;
}

async function count(scene, locator, expected, what) {
  const deadline = Date.now() + WAIT_MS;
  let actual = await locator.count();
  while (actual !== expected && Date.now() < deadline) {
    await new Promise((resume) => setTimeout(resume, 50));
    actual = await locator.count();
  }
  if (actual !== expected)
    fail(scene, `expected ${expected} ${what}, found ${actual}`);
}

async function absent(scene, locator, what) {
  if ((await locator.count()) > 0) fail(scene, `expected no ${what}`);
}

async function attribute(scene, locator, name, expected, what) {
  const actual = await locator.getAttribute(name);
  if (actual !== expected)
    fail(scene, `expected ${what} ${name}=${expected}, found ${actual}`);
}

async function inputValue(scene, locator, expected, what) {
  const actual = await locator.inputValue();
  if (actual !== expected)
    fail(scene, `expected ${what} to hold "${expected}", found "${actual}"`);
}

/** Boundary calls the fixture recorded, as `group:function` or auth hand-offs. */
const callsOf = (page) =>
  page.evaluate(() => window.__visitPassFixture.calls.map((c) => c.name));

/**
 * Waits until the page stops moving: no Base UI starting or ending styles and
 * every finite animation and transition finished, then two painted frames.
 * Infinite animations (spinners, skeleton pulses) are left to the screenshot's
 * `animations: 'disabled'`, which pins them to their first frame. Steps wait
 * for this before the next input, so later repaints never land on layers
 * Chromium rasterized mid-animation.
 */
async function quiesce(page) {
  await page.waitForFunction(
    () => !document.querySelector('[data-starting-style], [data-ending-style]'),
    undefined,
    { timeout: WAIT_MS }
  );
  await page.evaluate(async () => {
    const isFinite = (animation) => {
      const timing = animation.effect?.getComputedTiming();
      return Number.isFinite(timing?.endTime);
    };
    for (let round = 0; round < 3; round++) {
      await Promise.all(
        document
          .getAnimations()
          .filter(isFinite)
          .map((animation) => animation.finished.catch(() => undefined))
      );
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done))
      );
    }
  });
}

async function click(page, locator) {
  await locator.click();
  await quiesce(page);
}

async function fill(page, locator, value) {
  await locator.fill(value);
  await quiesce(page);
}

/**
 * The terminal frame: pointer parked off every control, motion finished, a
 * short real-time pause so the compositor drops finished animation layers,
 * and fonts loaded.
 */
async function settle(page) {
  await page.mouse.move(0, 0);
  await quiesce(page);
  await page.waitForTimeout(300);
  await quiesce(page);
  await page.evaluate(() => document.fonts.ready);
}

async function boot(page, origin, world, path) {
  await page.addInitScript(
    ([key, value]) => {
      window[key] = value;
    },
    [WORLD_GLOBAL, world]
  );
  await page.goto(new URL(path, origin).href, {
    waitUntil: 'load',
    timeout: 2 * WAIT_MS,
  });
}

/** The dialog or bottom sheet with this title, after its focus has settled inside. */
async function openDialog(scene, page, name) {
  const dialog = page.getByRole('dialog', { name, exact: true });
  await visible(scene, dialog, `dialog "${name}"`);
  await page
    .waitForFunction(
      (title) =>
        [...document.querySelectorAll('[role="dialog"]')].some(
          (element) =>
            element.textContent?.includes(title) &&
            element.contains(document.activeElement)
        ),
      name,
      { timeout: WAIT_MS }
    )
    .catch(() => fail(scene, `expected focus inside dialog "${name}"`));
  return dialog;
}

async function chooseOption(scene, page, scope, label, option) {
  await click(page, scope.getByRole('combobox', { name: label, exact: true }));
  const listbox = page.getByRole('listbox');
  await visible(scene, listbox, `${label} options`);
  await click(page, listbox.getByRole('option', { name: option, exact: true }));
  await listbox
    .waitFor({ state: 'hidden', timeout: WAIT_MS })
    .catch(() => fail(scene, `expected ${label} options to close`));
  const trigger = scope.getByRole('combobox', { name: label, exact: true });
  const shown = (await trigger.textContent()) ?? '';
  if (!shown.includes(option))
    fail(scene, `expected ${label} to show "${option}", found "${shown}"`);
}

// -*******************************************************************************-
// Shared journeys
// -*******************************************************************************-

async function adminWorkspace(scene, page, origin) {
  await boot(page, origin, 'administrator', '/app');
  const navigation = page.getByRole('tablist', {
    name: 'Navegación principal',
  });
  await visible(scene, navigation, 'the main navigation');
  await visible(
    scene,
    page.getByRole('heading', {
      level: 1,
      name: 'Conjunto Los Almendros',
      exact: true,
    }),
    'the unit heading'
  );
  return navigation;
}

async function section(scene, page, origin, tab, heading) {
  const navigation = await adminWorkspace(scene, page, origin);
  const trigger = navigation.getByRole('tab', { name: tab, exact: true });
  await click(page, trigger);
  await attribute(scene, trigger, 'aria-selected', 'true', `tab ${tab}`);
  await visible(
    scene,
    page.getByRole('heading', { level: 1, name: heading, exact: true }),
    `heading ${heading}`
  );
}

const membershipRow = (page, name) =>
  page.getByRole('listitem').filter({ hasText: name });

async function membershipsSection(scene, page, origin) {
  await section(scene, page, origin, 'Membresías', 'Membresías');
  await visible(scene, membershipRow(page, 'Valentina Torres'), 'Valentina');
}

async function filterMemberships(scene, page, role, status) {
  const roles = page.getByRole('tablist', { name: 'Filtrar por Rol' });
  const roleTab = roles.getByRole('tab', { name: role, exact: true });
  await click(page, roleTab);
  await attribute(scene, roleTab, 'aria-selected', 'true', `filter ${role}`);
  await chooseOption(scene, page, page, 'Estado', status);
}

async function inviteDialog(scene, page, origin) {
  await membershipsSection(scene, page, origin);
  await click(
    page,
    page.getByRole('button', { name: 'Invitar persona', exact: true })
  );
  const dialog = await openDialog(scene, page, 'Invitar persona');
  const email = dialog.getByRole('textbox', { name: 'Correo' });
  await page
    .waitForFunction(
      () => document.activeElement?.getAttribute('type') === 'email'
    )
    .catch(() => fail(scene, 'expected focus on Correo'));
  await visible(scene, email, 'the Correo field');
  return dialog;
}

async function apartmentsSection(scene, page, origin) {
  await section(scene, page, origin, 'Apartamentos', 'Apartamentos');
  await visible(scene, page.getByRole('list', { name: 'Torre 1' }), 'Torre 1');
}

async function apartmentMenu(scene, page, tile, item) {
  await click(page, page.getByRole('button', { name: tile, exact: true }));
  const menu = page.getByRole('menu');
  await visible(scene, menu, `the menu of ${tile}`);
  await click(page, menu.getByRole('menuitem', { name: item, exact: true }));
}

async function newApartmentDialog(scene, page, origin) {
  await apartmentsSection(scene, page, origin);
  await click(
    page,
    page.getByRole('button', { name: 'Agregar a Torre 1', exact: true })
  );
  const dialog = await openDialog(scene, page, 'Agregar Apartamento');
  await inputValue(
    scene,
    dialog.getByRole('textbox', { name: 'Torre' }),
    '1',
    'Torre'
  );
  const number = dialog.getByRole('textbox', { name: 'Número' });
  await fill(page, number, '103');
  await number.focus();
  await quiesce(page);
  return dialog;
}

// -*******************************************************************************-
// Scenes
// -*******************************************************************************-

const scenes = {
  async landing(scene, page, origin) {
    await boot(page, origin, 'signedOut', '/');
    await visible(
      scene,
      page.getByRole('heading', {
        level: 1,
        name: 'El control de acceso de tu Unidad residencial, en un solo lugar.',
      }),
      'the landing heading'
    );
    await count(
      scene,
      page.getByRole('link', { name: 'Iniciar sesión', exact: true }),
      2,
      'sign-in links'
    );
    await visible(
      scene,
      page.getByRole('link', { name: 'Crear cuenta' }),
      'sign-up'
    );
    await count(
      scene,
      page.getByRole('main').getByRole('listitem'),
      3,
      'Roles'
    );
  },

  async 'auth-loading'(scene, page, origin) {
    await boot(page, origin, 'authLoading', '/app');
    await visible(
      scene,
      page
        .getByRole('main')
        .getByText('Preparando tu espacio', { exact: true }),
      'the session spinner'
    );
    await absent(
      scene,
      page.getByRole('heading'),
      'page heading while loading'
    );
  },

  async 'signout-failure'(scene, page, origin) {
    await boot(page, origin, 'signOutFailed', '/signout-callback');
    await visible(
      scene,
      page.getByRole('heading', { name: 'No se pudo cerrar la sesión' }),
      'the sign-out failure'
    );
    await attribute(
      scene,
      page.getByRole('link', { name: 'Volver a cerrar sesión' }),
      'href',
      '/signout',
      'the retry link'
    );
  },

  async 'route-error'(scene, page, origin) {
    await boot(page, origin, 'accessDefect', '/app');
    await visible(
      scene,
      page.getByRole('heading', { name: 'Algo salió mal', exact: true }),
      'the route error'
    );
    await visible(
      scene,
      page.getByRole('button', { name: 'Intentar de nuevo' }),
      'the retry button'
    );
    await absent(
      scene,
      page.getByText('Detalles para desarrollo'),
      'debug details'
    );
  },

  async 'access-loading'(scene, page, origin) {
    await boot(page, origin, 'accessLoading', '/app');
    await visible(
      scene,
      page.getByRole('heading', { level: 1, name: 'Tu acceso' }),
      'the access heading'
    );
    await visible(
      scene,
      page.locator('[aria-busy="true"]'),
      'the busy placeholder'
    );
    await absent(scene, page.getByRole('alert'), 'alert while loading');
  },

  async 'access-error'(scene, page, origin) {
    await boot(page, origin, 'accessFailure', '/app');
    const alert = page.getByRole('alert');
    await visible(scene, alert, 'the access alert');
    await visible(
      scene,
      alert.getByText('No pudimos consultar tus accesos'),
      'the access failure title'
    );
    await visible(
      scene,
      alert.getByText('Tu sesión terminó. Vuelve a iniciar sesión.'),
      'the typed error message'
    );
    await absent(scene, page.locator('[aria-busy="true"]'), 'busy placeholder');
  },

  async 'no-units'(scene, page, origin) {
    await boot(page, origin, 'noUnits', '/app');
    await visible(
      scene,
      page.getByRole('heading', { level: 1, name: 'Tu acceso' }),
      'heading'
    );
    await visible(
      scene,
      page.getByText('Sin Unidades residenciales'),
      'the empty state'
    );
    await visible(
      scene,
      page.getByText('pedro.navarro@example.org'),
      'the signed-in email'
    );
  },

  async 'pending-invite'(scene, page, origin) {
    await boot(page, origin, 'pendingInvitations', '/app');
    await visible(
      scene,
      page.getByRole('heading', { level: 1, name: 'Tus Invitaciones' }),
      'heading'
    );
    const invitations = page.getByRole('region', { name: 'Invitaciones' });
    await visible(
      scene,
      invitations.getByRole('heading', {
        name: 'Te invitaron a Conjunto Los Almendros como Residente · Torre 2 · Apto 201',
      }),
      'the Residente invitation'
    );
    await visible(
      scene,
      invitations.getByRole('heading', {
        name: 'Te invitaron a Edificio El Mirador como Portero',
      }),
      'the Portero invitation'
    );
    await count(
      scene,
      invitations.getByRole('button', { name: 'Aceptar' }),
      2,
      'Aceptar'
    );
    await count(
      scene,
      invitations.getByRole('button', { name: 'No soy yo' }),
      2,
      'No soy yo'
    );
  },

  async 'expired-invite'(scene, page, origin) {
    await boot(page, origin, 'expiredInvitation', '/app');
    const invitations = page.getByRole('region', { name: 'Invitaciones' });
    await visible(
      scene,
      invitations.getByText('Caducada', { exact: true }),
      'Caducada'
    );
    await visible(
      scene,
      invitations.getByText(
        'Pide a la administración de la unidad que reenvíe esta Invitación.'
      ),
      'the resend hint'
    );
    await absent(
      scene,
      invitations.getByRole('button', { name: 'Aceptar' }),
      'Aceptar'
    );
    await visible(
      scene,
      invitations.getByRole('button', { name: 'No soy yo' }),
      'No soy yo'
    );
  },

  async 'choose-unit'(scene, page, origin) {
    await boot(page, origin, 'chooseUnit', '/app');
    await visible(
      scene,
      page.getByRole('heading', {
        level: 1,
        name: 'Tus Unidades residenciales',
      }),
      'heading'
    );
    await count(
      scene,
      page.getByRole('button', { name: 'Entrar', exact: true }),
      3,
      'Entrar'
    );
    await visible(
      scene,
      page.getByText('Varios accesos'),
      'the multi-Rol unit'
    );
    const calls = await callsOf(page);
    if (calls.includes('memberships:ensureUnitAccess'))
      fail(scene, 'expected no automatic unit entry with several units');
  },

  async resident(scene, page, origin) {
    await boot(page, origin, 'resident', '/app');
    await visible(
      scene,
      page.getByRole('heading', { level: 1, name: 'Conjunto Los Almendros' }),
      'heading'
    );
    await visible(
      scene,
      page.getByText('Residente · Torre 1 · Apto 101'),
      'the Membresía'
    );
    await visible(scene, page.getByText('Membresía activa'), 'the status');
    await visible(
      scene,
      page.getByRole('button', { name: 'Cambiar de Unidad residencial' }),
      'the unit switcher'
    );
    await absent(scene, page.getByRole('tab'), 'Administrador tabs');
  },

  async gatekeeper(scene, page, origin) {
    await boot(page, origin, 'gatekeeper', '/app');
    await visible(
      scene,
      page.getByRole('heading', { level: 1, name: 'Conjunto Los Almendros' }),
      'heading'
    );
    await visible(
      scene,
      page.getByText('Portero', { exact: true }),
      'the Portero Membresía'
    );
    await absent(
      scene,
      page.getByRole('button', { name: 'Cambiar de Unidad residencial' }),
      'unit switcher'
    );
    await absent(scene, page.getByRole('tab'), 'Administrador tabs');
  },

  async dashboard(scene, page, origin) {
    const navigation = await adminWorkspace(scene, page, origin);
    await attribute(
      scene,
      navigation.getByRole('tab', { name: 'Inicio', exact: true }),
      'aria-selected',
      'true',
      'tab Inicio'
    );
    const summary = page.getByRole('region', { name: 'Resumen de la unidad' });
    await visible(scene, summary, 'the unit summary');
    // Four active Membresías, seven usable Apartamentos, two active Residentes
    // and two unexpired Invitaciones; expired and deactivated rows stay out.
    const stats = (await summary.textContent()) ?? '';
    const expectedStats =
      'Membresías activas4Apartamentos7Membresías de Residente2Invitaciones pendientes2';
    if (stats !== expectedStats)
      fail(scene, `expected stats "${expectedStats}", found "${stats}"`);
    await visible(
      scene,
      page.getByText('Membresías recientes'),
      'recent Membresías'
    );
    await count(
      scene,
      page.getByRole('button', { name: 'Invitar persona', exact: true }),
      1,
      'invite buttons'
    );
  },

  async 'switch-unit'(scene, page, origin) {
    await adminWorkspace(scene, page, origin);
    await click(
      page,
      page.getByRole('button', { name: 'Cambiar de Unidad residencial' })
    );
    const menu = page.getByRole('menu');
    await visible(
      scene,
      menu.getByText('Mis Unidades residenciales'),
      'the unit menu'
    );
    await count(scene, menu.getByRole('menuitem'), 3, 'units');
    await attribute(
      scene,
      menu.getByRole('menuitem', { name: /Conjunto Los Almendros/ }),
      'aria-disabled',
      'true',
      'the current unit'
    );
  },

  async 'account-menu'(scene, page, origin) {
    await adminWorkspace(scene, page, origin);
    await click(
      page,
      page.getByRole('button', { name: 'Abrir menú de usuario' })
    );
    const menu = page.getByRole('menu');
    await visible(scene, menu.getByText('Ana María Rojas'), 'the account name');
    await visible(
      scene,
      menu.getByRole('menuitem', { name: 'Mi perfil' }),
      'Mi perfil'
    );
    await visible(
      scene,
      menu.getByRole('menuitem', { name: 'Cerrar sesión' }),
      'Cerrar sesión'
    );
    const theme = await page.evaluate(() =>
      document.documentElement.classList.contains('dark') ? 'Oscuro' : 'Claro'
    );
    await attribute(
      scene,
      menu.getByRole('menuitemradio', { name: theme }),
      'aria-checked',
      'true',
      `appearance ${theme}`
    );
  },

  async profile(scene, page, origin) {
    await boot(page, origin, 'administrator', '/app/perfil');
    await visible(
      scene,
      page.getByRole('heading', { level: 1, name: 'Mi perfil' }),
      'heading'
    );
    await visible(
      scene,
      page.getByText('Ana María Rojas', { exact: true }),
      'the name'
    );
    await visible(
      scene,
      page.getByText(/^Último inicio de sesión: /),
      'the last sign-in'
    );
    await count(
      scene,
      page.getByRole('button', { name: 'Entrar', exact: true }),
      3,
      'units'
    );
    const theme = await page.evaluate(() =>
      document.documentElement.classList.contains('dark') ? 'Oscuro' : 'Claro'
    );
    const appearance = page.getByRole('group', { name: 'Apariencia' });
    await attribute(
      scene,
      appearance.getByRole('button', { name: theme }),
      'aria-pressed',
      'true',
      `appearance ${theme}`
    );
    await visible(
      scene,
      page.getByRole('link', { name: 'Cerrar sesión' }),
      'sign-out'
    );
  },

  async memberships(scene, page, origin) {
    await membershipsSection(scene, page, origin);
    await attribute(
      scene,
      page
        .getByRole('tablist', { name: 'Filtrar por Rol' })
        .getByRole('tab', { name: 'Todas' }),
      'aria-selected',
      'true',
      'filter Todas'
    );
    await visible(
      scene,
      page.getByText('Mateo Díaz (revocada)'),
      'the revoked Membresía'
    );
    await visible(
      scene,
      membershipRow(page, 'Ana María Rojas').getByText('Tú'),
      'own badge'
    );
    await visible(
      scene,
      membershipRow(page, 'Andrés Castro').getByRole('button', {
        name: 'Copiar enlace',
      }),
      'the copy link for an Invitación without email'
    );
  },

  async 'filtered-memberships'(scene, page, origin) {
    await membershipsSection(scene, page, origin);
    await filterMemberships(scene, page, 'Residentes', 'Activas');
    await visible(scene, membershipRow(page, 'Carlos Pérez'), 'Carlos');
    await visible(scene, membershipRow(page, 'Lucía Gómez'), 'Lucía');
    await count(
      scene,
      page.getByRole('main').getByRole('listitem'),
      2,
      'Membresías'
    );
  },

  async 'empty-filter'(scene, page, origin) {
    await membershipsSection(scene, page, origin);
    await filterMemberships(scene, page, 'Porteros', 'Rechazadas');
    await visible(
      scene,
      page.getByText('No hay Membresías con estos filtros'),
      'empty state'
    );
    await visible(
      scene,
      page.getByRole('button', { name: 'Limpiar filtros' }),
      'reset'
    );
  },

  async 'invite-resident'(scene, page, origin) {
    const dialog = await inviteDialog(scene, page, origin);
    await fill(
      page,
      dialog.getByRole('textbox', { name: 'Correo' }),
      'martina.lopez@example.org'
    );
    await fill(
      page,
      dialog.getByRole('textbox', { name: 'Nombre' }),
      'Martina López'
    );
    await chooseOption(
      scene,
      page,
      dialog,
      'Apartamento',
      'Torre 2 · Apto 101'
    );
    await chooseOption(
      scene,
      page,
      dialog,
      'Tipo de ocupación',
      'Arrendatario'
    );
    await visible(
      scene,
      dialog.getByText(
        'Elige el Apartamento del Residente. El Tipo de ocupación no cambia sus permisos.'
      ),
      'the Residente hint'
    );
  },

  async 'invite-validation'(scene, page, origin) {
    const dialog = await inviteDialog(scene, page, origin);
    await click(
      page,
      dialog.getByRole('button', { name: 'Invitar', exact: true })
    );
    for (const message of [
      'Escribe un correo válido.',
      'Escribe el nombre.',
      'Elige un Apartamento.',
    ])
      await visible(scene, dialog.getByText(message), `"${message}"`);
    await attribute(
      scene,
      dialog.getByRole('textbox', { name: 'Correo' }),
      'aria-invalid',
      'true',
      'Correo'
    );
    if ((await callsOf(page)).includes('memberships:invite'))
      fail(scene, 'expected an invalid form not to invite');
  },

  async withdraw(scene, page, origin) {
    await membershipsSection(scene, page, origin);
    await click(
      page,
      membershipRow(page, 'Valentina Torres').getByRole('button', {
        name: 'Retirar',
      })
    );
    const dialog = await openDialog(scene, page, 'Retirar Invitación');
    await visible(
      scene,
      dialog.getByText(
        'Si retiras la Invitación, valentina.torres@example.org ya no podrá aceptarla.'
      ),
      'the withdrawal description'
    );
    await visible(
      scene,
      dialog.getByRole('button', { name: 'Retirar' }),
      'confirm'
    );
  },

  async revoke(scene, page, origin) {
    await membershipsSection(scene, page, origin);
    await click(
      page,
      membershipRow(page, 'Carlos Pérez').getByRole('button', {
        name: 'Revocar',
      })
    );
    const dialog = await openDialog(scene, page, 'Revocar Membresía');
    await visible(
      scene,
      dialog.getByText(/La Membresía de Carlos Pérez se revoca de inmediato/),
      'the revocation description'
    );
    await visible(
      scene,
      dialog.getByRole('button', { name: 'Revocar' }),
      'confirm'
    );
  },

  async apartments(scene, page, origin) {
    await apartmentsSection(scene, page, origin);
    await visible(
      scene,
      page.getByText('2 Torres · 8 Apartamentos · 2 Residentes activos'),
      'the unit totals'
    );
    await count(
      scene,
      page.getByRole('list', { name: 'Torre 1' }).getByRole('listitem'),
      4,
      'Torre 1'
    );
    await count(
      scene,
      page.getByRole('list', { name: 'Torre 2' }).getByRole('listitem'),
      4,
      'Torre 2'
    );
    await visible(
      scene,
      page.getByText('Desactivado'),
      'the deactivated Apartamento'
    );
  },

  async 'new-apartment'(scene, page, origin) {
    await newApartmentDialog(scene, page, origin);
  },

  async 'rename-apartment'(scene, page, origin) {
    await apartmentsSection(scene, page, origin);
    await apartmentMenu(
      scene,
      page,
      'Torre 1 · Apto 101, 2 Residentes activos',
      'Editar'
    );
    const dialog = await openDialog(scene, page, 'Editar Apartamento');
    const number = dialog.getByRole('textbox', { name: 'Número' });
    await inputValue(scene, number, '101', 'Número');
    await fill(page, number, '101A');
    await visible(
      scene,
      dialog.getByRole('button', { name: 'Guardar cambios' }),
      'save'
    );
  },

  async 'remove-apartment'(scene, page, origin) {
    await apartmentsSection(scene, page, origin);
    await apartmentMenu(
      scene,
      page,
      'Torre 2 · Apto 201, 0 Residentes activos',
      'Eliminar'
    );
    const dialog = await openDialog(scene, page, 'Eliminar Apartamento');
    await visible(
      scene,
      dialog.getByText(/^Vas a eliminar Torre 2 · Apto 201\./),
      'the removal description'
    );
    await visible(
      scene,
      dialog.getByRole('button', { name: 'Eliminar' }),
      'confirm'
    );
  },

  async settings(scene, page, origin) {
    await section(scene, page, origin, 'Ajustes', 'Ajustes');
    const select = page.getByRole('combobox', {
      name: 'Agrupación de la Unidad residencial',
    });
    await visible(scene, select, 'the Agrupación select');
    if (!((await select.textContent()) ?? '').includes('Torre'))
      fail(scene, 'expected the Agrupación to read Torre');
  },

  async toast(scene, page, origin) {
    const dialog = await newApartmentDialog(scene, page, origin);
    await click(
      page,
      dialog.getByRole('button', { name: 'Agregar', exact: true })
    );
    await dialog
      .waitFor({ state: 'hidden', timeout: WAIT_MS })
      .catch(() => fail(scene, 'expected the dialog to close'));
    await visible(
      scene,
      page.getByText('Apartamento creado.', { exact: true }),
      'toast'
    );
    const calls = await page.evaluate(() => window.__visitPassFixture.calls);
    const created = calls.find((entry) => entry.name === 'apartments:create');
    if (
      JSON.stringify(created?.args) !==
      JSON.stringify({ grouping: '1', number: '103' })
    )
      fail(
        scene,
        `expected apartments:create with Torre 1 / 103, got ${JSON.stringify(created?.args)}`
      );
  },
};

/** Opens `scene` on the fixture server at `origin` and leaves its terminal frame on screen. */
export async function openScene(page, origin, scene) {
  const open = scenes[scene];
  if (Predicate.isUndefined(open)) throw new Error(`Unknown scene ${scene}`);
  await open(scene, page, origin);
  await settle(page);
}

export const sceneNames = Object.keys(scenes);
