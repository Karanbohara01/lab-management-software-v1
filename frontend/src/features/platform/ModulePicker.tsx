import { Checkbox } from '@/components/ui/Checkbox';
import { Select } from '@/components/ui/Select';
import { useT } from '@/i18n';
import {
  MODULE_LABEL,
  ORGANIZATION_TYPE_LABEL,
  TYPE_MODULE_PRESET,
  type ModuleName,
  type OrganizationType,
} from './types';

/** Every `OrganizationType`, in the order offered on the `<Select>`. Built from
 * `ORGANIZATION_TYPE_LABEL`'s own keys (rather than a second hardcoded list) so adding a type
 * without extending that record — and so without giving it a label — is a compile error here too. */
const TYPE_VALUES = Object.keys(ORGANIZATION_TYPE_LABEL) as OrganizationType[];

/** Every module a platform operator can switch on or off, i.e. every `ModuleName` but `CORE` —
 * which is always on for every clinic and is never offered as a toggle (see `ModuleName` in
 * `./types`). Built from `MODULE_LABEL`'s own keys rather than a second hardcoded list, so a
 * checkbox for `CORE` is impossible to render by construction, not just by convention. */
const OPTIONAL_MODULES = (Object.keys(MODULE_LABEL) as ModuleName[]).filter((module) => module !== 'CORE');

/**
 * Type-and-module picker for onboarding a clinic: a `<Select>` for its {@link OrganizationType}
 * plus one checkbox per optional module. Changing the type replaces the current selection
 * outright with that type's preset — including `CUSTOM`, whose preset clears every box. Unticking
 * a single module afterwards only ever edits the selection; it never changes `type` back, because
 * a clinic diverging from its type's preset is the normal, expected case (see `OrganizationType`'s
 * own doc comment on the backend) rather than something to silently reclassify.
 */
export function ModulePicker({
  type,
  value,
  onTypeChange,
  onChange,
}: {
  type: OrganizationType;
  value: ModuleName[];
  onTypeChange: (type: OrganizationType) => void;
  onChange: (modules: ModuleName[]) => void;
}) {
  const t = useT();

  const handleTypeChange = (next: OrganizationType) => {
    onTypeChange(next);
    // Copy, not the shared constant array itself — toggle() below never mutates in place, but a
    // future caller holding onto this reference should not be able to corrupt the preset for
    // every other clinic that picks the same type afterwards.
    onChange([...TYPE_MODULE_PRESET[next]]);
  };

  const toggle = (module: ModuleName, checked: boolean) => {
    onChange(checked ? [...value, module] : value.filter((m) => m !== module));
  };

  return (
    <div className="space-y-3">
      <Select
        label={t('Clinic type')}
        value={type}
        onChange={(e) => handleTypeChange(e.target.value as OrganizationType)}
        options={TYPE_VALUES.map((v) => ({ value: v, label: t(ORGANIZATION_TYPE_LABEL[v]) }))}
      />
      <div>
        <p className="mb-1.5 text-[13px] font-medium leading-tight text-foreground/90">{t('Modules')}</p>
        <p className="mb-2 text-xs text-muted">
          {type === 'CUSTOM'
            ? t('Custom starts with every module off — tick the ones this clinic needs.')
            : t("Starting point for {type}'s preset — untick anything this clinic shouldn't have.", {
                type: t(ORGANIZATION_TYPE_LABEL[type]),
              })}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {OPTIONAL_MODULES.map((module) => (
            <Checkbox
              key={module}
              label={t(MODULE_LABEL[module])}
              checked={value.includes(module)}
              onChange={(e) => toggle(module, e.target.checked)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
