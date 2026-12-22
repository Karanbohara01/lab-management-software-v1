import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ToastProvider } from '@/components/ui/toast';
import { OrganizationDetailModal } from './OrganizationDetailModal';
import { platformApi } from './api';
import { MODULE_LABEL, type ModuleName, type OrganizationDetail, type OrganizationModules } from './types';

// Copied independently from `OrganizationType.presetModules()`
// (backend/src/main/java/np/com/lims/platform/entity/OrganizationType.java) rather than imported
// from `./types`, so these actually cross-check the preset the backend re-applies.
const HOSPITAL_PRESET: ModuleName[] = [
  'PATHOLOGY', 'PHARMACY', 'RADIOLOGY', 'OPD', 'IPD', 'DENTAL', 'DERMATOLOGY',
  'BILLING', 'ACCOUNTING', 'INVENTORY', 'HR', 'COMMISSION', 'COMMUNICATION', 'APPOINTMENTS',
];
const PATHOLOGY_LAB_PRESET: ModuleName[] = [
  'PATHOLOGY', 'BILLING', 'ACCOUNTING', 'INVENTORY', 'COMMISSION', 'COMMUNICATION', 'APPOINTMENTS', 'HR',
];
const CATALOGUE: ModuleName[] = HOSPITAL_PRESET;

const ORG: OrganizationDetail = {
  id: 7,
  slug: 'chitwan-sajha-hospital',
  name: 'Chitwan Sajha Hospital',
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  city: 'Bharatpur',
  pan: null,
  status: 'ACTIVE',
  organizationType: 'HOSPITAL',
  notes: null,
  createdAt: '2026-01-05T00:00:00Z',
  subscriptionHistory: [],
};

const modulesOf = (type: OrganizationModules['type'], enabled: ModuleName[]): OrganizationModules => ({
  type,
  enabled,
  catalogue: CATALOGUE,
});

function renderModal() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <OrganizationDetailModal open onClose={vi.fn()} organizationId={ORG.id} plans={[]} onChanged={vi.fn()} />
        ),
      },
    ],
    { initialEntries: ['/'] },
  );
  return render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
}

const saveButton = () => screen.getByRole('button', { name: 'Save modules' });

describe('OrganizationDetailModal — clinic type & modules', () => {
  beforeEach(() => {
    vi.spyOn(platformApi, 'organization').mockResolvedValue(ORG);
    vi.spyOn(platformApi, 'modules').mockResolvedValue(modulesOf('HOSPITAL', HOSPITAL_PRESET));
    vi.spyOn(platformApi, 'tenantHealth').mockResolvedValue(null as never);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the clinic's current type and exactly the modules that are on", async () => {
    vi.spyOn(platformApi, 'modules').mockResolvedValue(modulesOf('HOSPITAL', ['PATHOLOGY', 'PHARMACY', 'BILLING']));
    renderModal();

    await waitFor(() => {
      expect(screen.getByLabelText('Clinic type')).toHaveValue('HOSPITAL');
    });
    expect(screen.getByLabelText(MODULE_LABEL.PHARMACY)).toBeChecked();
    expect(screen.getByLabelText(MODULE_LABEL.BILLING)).toBeChecked();
    expect(screen.getByLabelText(MODULE_LABEL.RADIOLOGY)).not.toBeChecked();
    // Nothing edited yet, so there is nothing to save.
    expect(saveButton()).toBeDisabled();
  });

  it('saves a module-only change straight away, without asking and without touching the type', async () => {
    const setModules = vi
      .spyOn(platformApi, 'setModules')
      .mockResolvedValue(modulesOf('HOSPITAL', HOSPITAL_PRESET.filter((m) => m !== 'PHARMACY')));
    const setType = vi.spyOn(platformApi, 'setOrganizationType');
    renderModal();

    await userEvent.click(await screen.findByLabelText(MODULE_LABEL.PHARMACY));
    await userEvent.click(saveButton());

    await waitFor(() => expect(setModules).toHaveBeenCalledTimes(1));
    const [sentId, sentModules] = setModules.mock.calls[0] ?? [];
    expect(sentId).toBe(ORG.id);
    expect([...(sentModules ?? [])].sort()).toEqual([...HOSPITAL_PRESET.filter((m) => m !== 'PHARMACY')].sort());
    expect(setType).not.toHaveBeenCalled();
    // No confirmation for a module-only edit — it does not overwrite anything.
    expect(screen.queryByRole('button', { name: 'Change type & save' })).toBeNull();
  });

  // Unticking everything lands on exactly the end state a type change to Custom produces — core
  // access only — so the module path must not be the quiet way to do the loud thing.
  it('asks before a module-only save that leaves nothing ticked', async () => {
    vi.spyOn(platformApi, 'modules').mockResolvedValue(modulesOf('CUSTOM', ['PATHOLOGY']));
    const setModules = vi.spyOn(platformApi, 'setModules').mockResolvedValue(modulesOf('CUSTOM', []));
    const setType = vi.spyOn(platformApi, 'setOrganizationType');
    renderModal();

    // The clinic's last remaining module, switched off.
    await userEvent.click(await screen.findByLabelText(MODULE_LABEL.PATHOLOGY));
    await userEvent.click(saveButton());

    // Nothing is written until the operator confirms — and it is NOT the type-change wording,
    // because the type is untouched here.
    expect(setModules).not.toHaveBeenCalled();
    expect(screen.getByText(/core access only/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change type & save' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Switch everything off' }));

    await waitFor(() => expect(setModules).toHaveBeenCalledWith(ORG.id, []));
    expect(setType).not.toHaveBeenCalled();
  });

  it('asks before a type change and says, for Custom, that every optional module will be switched off', async () => {
    const setType = vi.spyOn(platformApi, 'setOrganizationType').mockResolvedValue(modulesOf('CUSTOM', []));
    renderModal();

    fireEvent.change(await screen.findByLabelText('Clinic type'), { target: { value: 'CUSTOM' } });
    await userEvent.click(saveButton());

    // Nothing is sent until the operator confirms.
    expect(setType).not.toHaveBeenCalled();
    expect(screen.getByText(/every optional module will be switched off/i)).toBeInTheDocument();
    // And it must not promise the change lands everywhere at once — entitlement is cached per
    // instance with a 60-second TTL.
    expect(screen.getByText(/within a minute/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Change type & save' }));

    await waitFor(() => expect(setType).toHaveBeenCalledWith(ORG.id, 'CUSTOM'));
  });

  it('sends the type BEFORE the modules when both changed, so the preset cannot overwrite the ticks', async () => {
    const setType = vi
      .spyOn(platformApi, 'setOrganizationType')
      .mockResolvedValue(modulesOf('PATHOLOGY_LAB', PATHOLOGY_LAB_PRESET));
    const setModules = vi
      .spyOn(platformApi, 'setModules')
      .mockResolvedValue(modulesOf('PATHOLOGY_LAB', PATHOLOGY_LAB_PRESET.filter((m) => m !== 'HR')));
    renderModal();

    fireEvent.change(await screen.findByLabelText('Clinic type'), { target: { value: 'PATHOLOGY_LAB' } });
    // Diverge from the preset the type change will re-apply.
    await userEvent.click(screen.getByLabelText(MODULE_LABEL.HR));
    await userEvent.click(saveButton());
    await userEvent.click(screen.getByRole('button', { name: 'Change type & save' }));

    await waitFor(() => expect(setModules).toHaveBeenCalledTimes(1));
    expect(setType).toHaveBeenCalledWith(ORG.id, 'PATHOLOGY_LAB');
    const [, sentModules] = setModules.mock.calls[0] ?? [];
    expect([...(sentModules ?? [])].sort()).toEqual([...PATHOLOGY_LAB_PRESET.filter((m) => m !== 'HR')].sort());
    const typeOrder = setType.mock.invocationCallOrder[0] ?? 0;
    const modulesOrder = setModules.mock.invocationCallOrder[0] ?? 0;
    expect(typeOrder).toBeGreaterThan(0);
    expect(typeOrder).toBeLessThan(modulesOrder);
  });

  it("sends no module PUT when the type change alone already leaves the clinic with what's ticked", async () => {
    const setType = vi
      .spyOn(platformApi, 'setOrganizationType')
      .mockResolvedValue(modulesOf('PATHOLOGY_LAB', PATHOLOGY_LAB_PRESET));
    const setModules = vi.spyOn(platformApi, 'setModules');
    renderModal();

    fireEvent.change(await screen.findByLabelText('Clinic type'), { target: { value: 'PATHOLOGY_LAB' } });
    await userEvent.click(saveButton());
    await userEvent.click(screen.getByRole('button', { name: 'Change type & save' }));

    await waitFor(() => expect(setType).toHaveBeenCalledTimes(1));
    // The committed set that came back already matches the ticks, so a second write would only be
    // a no-op round trip — and a second audit entry.
    expect(setModules).not.toHaveBeenCalled();
  });

  it('keeps Save dead until the post-save refetch lands, so a type change cannot be submitted twice', async () => {
    const setType = vi
      .spyOn(platformApi, 'setOrganizationType')
      .mockResolvedValue(modulesOf('PATHOLOGY_LAB', PATHOLOGY_LAB_PRESET));
    // The refetch that follows the save is held open — that is the window in which `useQuery` is
    // still serving the PREVIOUS entitlement, so `entitlementDirty` is still true.
    let landRefetch: (committed: OrganizationModules) => void = () => undefined;
    vi.spyOn(platformApi, 'modules')
      .mockResolvedValueOnce(modulesOf('HOSPITAL', HOSPITAL_PRESET))
      .mockImplementationOnce(
        () =>
          new Promise<OrganizationModules>((resolve) => {
            landRefetch = resolve;
          }),
      );
    renderModal();

    fireEvent.change(await screen.findByLabelText('Clinic type'), { target: { value: 'PATHOLOGY_LAB' } });
    await userEvent.click(saveButton());
    await userEvent.click(screen.getByRole('button', { name: 'Change type & save' }));
    await waitFor(() => expect(setType).toHaveBeenCalledTimes(1));

    // The write has committed but the refetch has not come back, so the picker is still showing the
    // old entitlement as its baseline. Save must stay dead here: a second click would re-PUT the
    // type, re-apply the preset, and write a duplicate ORGANIZATION_TYPE_CHANGE audit entry for a
    // change that already happened — and re-open a confirmation describing it in the future tense.
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Change type & save' })).toBeNull();

    landRefetch(modulesOf('PATHOLOGY_LAB', PATHOLOGY_LAB_PRESET));
    await waitFor(() => expect(screen.getByLabelText(MODULE_LABEL.PHARMACY)).not.toBeChecked());
    expect(setType).toHaveBeenCalledTimes(1);

    // …and the gate lifts once it lands, rather than leaving the section permanently dead.
    await userEvent.click(screen.getByLabelText(MODULE_LABEL.HR));
    expect(saveButton()).toBeEnabled();
  });

  it('reverts the draft to the saved entitlement when Reset is pressed', async () => {
    renderModal();

    fireEvent.change(await screen.findByLabelText('Clinic type'), { target: { value: 'CUSTOM' } });
    expect(screen.getByLabelText(MODULE_LABEL.PHARMACY)).not.toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));

    expect(screen.getByLabelText('Clinic type')).toHaveValue('HOSPITAL');
    expect(screen.getByLabelText(MODULE_LABEL.PHARMACY)).toBeChecked();
    expect(saveButton()).toBeDisabled();
  });
});
