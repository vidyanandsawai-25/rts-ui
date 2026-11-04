'use client';

import { ChevronDown, ChevronUp, FilePlus2, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Drawer, Input, Label, Select, ToggleSwitch } from '@/components/common';
import { CancelButton, SaveButton } from '@/components/common/ActionButtons';
import type { RtsFieldDefinitionFormField } from '@/types/rts/field-definition.types';
import { useTranslations } from 'next-intl';

type OptionLabel = { en: string; hi: string; mr: string };
type ChoiceOption = { value: string; label: OptionLabel };
type ValidationRules = Record<string, unknown>;
type FieldValidationPreset = {
  label: string;
  rules: ValidationRules;
  maxLength?: number;
};

const FIELD_TYPES = [
  ['text', 'Text'],
  ['textarea', 'Textarea'],
  ['number', 'Number'],
  ['decimal', 'Decimal'],
  ['amount', 'Amount'],
  ['year', 'Year'],
  ['email', 'Email'],
  ['tel', 'Telephone'],
  ['mobile', 'Mobile number'],
  ['url', 'URL'],
  ['password', 'Password'],
  ['aadhaar', 'Aadhaar number'],
  ['pan', 'PAN'],
  ['pincode', 'PIN code'],
  ['date', 'Date'],
  ['time', 'Time'],
  ['datetime', 'Date and time'],
  ['month', 'Month'],
  ['select', 'Dropdown'],
  ['radio', 'Radio buttons'],
  ['checkbox', 'Checkbox'],
  ['map', 'Map location'],
  ['file', 'File upload'],
  ['fileLatLog', 'File with location'],
] as const;

const NORMALIZE_OPTIONS = ['trim', 'uppercase', 'removeSpaces', 'removeCommas'] as const;
const INPUT_MODES = ['text', 'numeric', 'decimal', 'tel', 'search', 'email', 'url'] as const;

const FIELD_VALIDATION_PRESETS: Record<string, FieldValidationPreset> = {
  aadhaar: {
    label: 'Aadhaar number',
    maxLength: 12,
    rules: {
      minLength: 12,
      maxLength: 12,
      exactLength: 12,
      pattern: '^[2-9][0-9]{11}$',
      allow: 'numeric',
      inputMode: 'numeric',
      message: 'Enter a valid 12-digit Aadhaar number.',
    },
  },
  aadhar: {
    label: 'Aadhaar number',
    maxLength: 12,
    rules: {
      minLength: 12,
      maxLength: 12,
      exactLength: 12,
      pattern: '^[2-9][0-9]{11}$',
      allow: 'numeric',
      inputMode: 'numeric',
      message: 'Enter a valid 12-digit Aadhaar number.',
    },
  },
  pan: {
    label: 'PAN',
    maxLength: 10,
    rules: {
      minLength: 10,
      maxLength: 10,
      exactLength: 10,
      pattern: '^[A-Z]{5}[0-9]{4}[A-Z]$',
      allow: 'alphanumeric',
      inputMode: 'text',
      normalize: ['uppercase'],
      message: 'Enter a valid 10-character PAN.',
    },
  },
  pincode: {
    label: 'PIN code',
    maxLength: 6,
    rules: {
      minLength: 6,
      maxLength: 6,
      exactLength: 6,
      pattern: '^[1-9][0-9]{5}$',
      allow: 'numeric',
      inputMode: 'numeric',
      message: 'Enter a valid 6-digit PIN code.',
    },
  },
  mobile: {
    label: 'mobile number',
    maxLength: 10,
    rules: {
      minLength: 10,
      maxLength: 10,
      exactLength: 10,
      pattern: '^[7-9][0-9]{9}$',
      allow: 'numeric',
      inputMode: 'numeric',
      message: 'Enter a valid 10-digit mobile number starting with 7, 8, or 9.',
    },
  },
  email: {
    label: 'email address',
    rules: {
      pattern: '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$',
      inputMode: 'email',
      message: 'Enter a valid email address.',
    },
  },
};

function normalizedType(fieldType: string) {
  const type = fieldType.trim().toLowerCase();
  if (type === 'dropdown') return 'select';
  if (['datetime-local', 'date_time', 'date-time'].includes(type)) return 'datetime';
  if (type === 'upload') return 'file';
  if (type === 'file_lat_log') return 'filelatlog';
  if (['location', 'locationpicker', 'location_picker'].includes(type)) return 'map';
  return type;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseRules(value?: string | null): { rules: ValidationRules; legacy: boolean } {
  const raw = value?.trim();
  if (!raw) return { rules: {}, legacy: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    return isObject(parsed) ? { rules: parsed, legacy: false } : { rules: {}, legacy: true };
  } catch {
    return { rules: {}, legacy: true };
  }
}

function parseChoiceOptions(value?: string | null): ChoiceOption[] {
  if (!value?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): ChoiceOption[] => {
      if (!isObject(item) || typeof item.value !== 'string') return [];
      const label = isObject(item.label) ? item.label : {};
      return [
        {
          value: item.value,
          label: {
            en: String(label.en ?? ''),
            hi: String(label.hi ?? ''),
            mr: String(label.mr ?? ''),
          },
        },
      ];
    });
  } catch {
    return [];
  }
}

function parseFormats(rules: ValidationRules) {
  const formats = rules.acceptedFormats;
  if (Array.isArray(formats))
    return formats
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.replace(/^\./, '').trim())
      .filter(Boolean);
  if (typeof formats === 'string')
    return formats
      .split(',')
      .map((item) => item.replace(/^\./, '').trim())
      .filter(Boolean);
  if (typeof rules.accept === 'string')
    return rules.accept
      .split(',')
      .map((item) => item.replace(/^\./, '').trim())
      .filter((item) => item && !item.includes('/'));
  return [];
}

function stringValue(value: unknown) {
  return value == null ? '' : String(value);
}
function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function isMissingRuleValue(value: unknown) {
  return value === undefined || value === null || value === '';
}

function ruleValuesMatch(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function suggestedChoiceValue(label: string) {
  return label
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

interface RtsAdminFieldEditorDrawerProps {
  field: RtsFieldDefinitionFormField | null;
  isNew: boolean;
  onChange: (field: RtsFieldDefinitionFormField) => void;
  onClose: () => void;
  onSave: () => void;
}

export default function RtsAdminFieldEditorDrawer({
  field,
  isNew,
  onChange,
  onClose,
  onSave,
}: RtsAdminFieldEditorDrawerProps) {
  const t = useTranslations('rts');
  const [formatEntry, setFormatEntry] = useState('');
  const [error, setError] = useState('');
  const [presetNotice, setPresetNotice] = useState('');
  const [appliedPresetType, setAppliedPresetType] = useState<string | null>(null);
  const type = normalizedType(field?.fieldType ?? 'text');
  const parsedRules = useMemo(() => parseRules(field?.validationRules), [field?.validationRules]);
  const rules = parsedRules.rules;
  const choices = useMemo(() => parseChoiceOptions(field?.optionsJson), [field?.optionsJson]);
  const isChoice = type === 'select' || type === 'radio' || type === 'checkbox';
  const isMultipleCheckbox = type === 'checkbox' && choices.length > 0;
  const isTextLike = [
    'text',
    'textarea',
    'email',
    'tel',
    'mobile',
    'url',
    'password',
    'aadhaar',
    'aadhar',
    'pan',
    'pincode',
  ].includes(type);
  const isNumeric = ['number', 'decimal', 'amount', 'year'].includes(type);
  const isDateLike = ['date', 'datetime', 'month'].includes(type);
  const isFile = type === 'file' || type === 'filelatlog';

  const update = (changes: Partial<RtsFieldDefinitionFormField>) => {
    if (field) onChange({ ...field, ...changes });
  };
  const updateRules = (changes: ValidationRules) => {
    const next = { ...rules, ...changes };
    Object.entries(next).forEach(([key, value]) => {
      if (
        value === undefined ||
        value === '' ||
        value === null ||
        (Array.isArray(value) && value.length === 0)
      )
        delete next[key];
    });
    update({ validationRules: Object.keys(next).length ? JSON.stringify(next) : null });
  };
  const updateChoices = (next: ChoiceOption[]) =>
    update({ optionsJson: next.length ? JSON.stringify(next) : null });
  const moveChoice = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= choices.length) return;
    const next = [...choices];
    [next[index], next[target]] = [next[target], next[index]];
    updateChoices(next);
  };
  const changeChoice = (
    index: number,
    patch: Partial<ChoiceOption> | { label: Partial<OptionLabel> }
  ) => {
    updateChoices(
      choices.map((choice, currentIndex) =>
        currentIndex === index
          ? {
              ...choice,
              ...patch,
              label: { ...choice.label, ...('label' in patch ? patch.label : {}) },
            }
          : choice
      )
    );
  };
  const choiceIssues = (choice: ChoiceOption, index: number) => {
    const issues: string[] = [];
    if (!choice.value.trim()) issues.push('Saved code is required.');
    if (!choice.label.en.trim()) issues.push('English label is required.');
    if (!choice.label.hi.trim()) issues.push('Hindi label is required.');
    if (!choice.label.mr.trim()) issues.push('Marathi label is required.');
    if (
      choice.value.trim() &&
      choices.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          other.value.trim().toLowerCase() === choice.value.trim().toLowerCase()
      )
    ) {
      issues.push('Saved code must be unique.');
    }
    return issues;
  };
  const validate = () => {
    if (!field?.fieldCode.trim() || !field.fieldLabel.trim())
      return 'Field code and English label are required.';
    if ((type === 'select' || type === 'radio' || isMultipleCheckbox) && choices.length === 0)
      return 'Add at least one option.';
    if (
      isChoice &&
      choices.some(
        (choice, index) =>
          !choice.value.trim() ||
          !choice.label.en.trim() ||
          !choice.label.hi.trim() ||
          !choice.label.mr.trim() ||
          choices.some(
            (other, otherIndex) =>
              otherIndex !== index &&
              other.value.trim().toLowerCase() === choice.value.trim().toLowerCase()
          )
      )
    )
      return 'Every option needs a unique value and English, Hindi, and Marathi labels.';
    if (isFile) {
      const formats = parseFormats(rules);
      const maxSize = numberValue(rules.maxFileSizeMb);
      if (!formats.length || !maxSize || maxSize <= 0)
        return 'File fields need at least one extension and a positive maximum file size.';
    }
    return '';
  };
  const save = () => {
    const nextError = validate();
    setError(nextError);
    if (!nextError) onSave();
  };
  const closeDrawer = () => {
    setPresetNotice('');
    setAppliedPresetType(null);
    onClose();
  };

  const setMaxLength = (value: string) => {
    const length = value === '' ? undefined : Number(value);
    update({ maxLength: length ?? null });
    updateRules({ maxLength: length });
  };
  const setNumericRule = (key: 'min' | 'max', value: string) => {
    const number = value === '' ? undefined : Number(value);
    update({ [key === 'min' ? 'minValue' : 'maxValue']: number ?? null });
    updateRules({ [key]: number });
  };
  const changeType = (nextType: string) => {
    const normalizedNextType = normalizedType(nextType);
    const preset = FIELD_VALIDATION_PRESETS[normalizedNextType];
    const previousPreset = appliedPresetType
      ? FIELD_VALIDATION_PRESETS[appliedPresetType]
      : undefined;

    if (!field) {
      setPresetNotice('');
      update({ fieldType: nextType });
      return;
    }

    let nextRules = { ...rules };
    let nextMaxLength = field.maxLength;

    // Clear only values the active preset added. Values changed by an
    // administrator do not match the preset and are intentionally retained.
    if (previousPreset && appliedPresetType !== normalizedNextType) {
      Object.entries(previousPreset.rules).forEach(([key, value]) => {
        if (ruleValuesMatch(nextRules[key], value)) delete nextRules[key];
      });
      if (nextMaxLength === previousPreset.maxLength) nextMaxLength = null;
    }

    if (!preset) {
      onChange({
        ...field,
        fieldType: nextType,
        maxLength: nextMaxLength,
        validationRules: Object.keys(nextRules).length ? JSON.stringify(nextRules) : null,
      });
      setAppliedPresetType(null);
      setPresetNotice(
        previousPreset ? `Recommended ${previousPreset.label} validation was cleared.` : ''
      );
      return;
    }

    // Legacy rule strings cannot be merged reliably. Preserve them until an
    // administrator deliberately replaces them through the supported controls.
    if (parsedRules.legacy && field.validationRules?.trim()) {
      setPresetNotice(
        `Existing legacy validation was kept. Configure ${preset.label} using the supported validation controls.`
      );
      update({ fieldType: nextType });
      setAppliedPresetType(null);
      return;
    }

    Object.entries(preset.rules).forEach(([key, value]) => {
      if (isMissingRuleValue(nextRules[key])) nextRules[key] = value;
    });

    onChange({
      ...field,
      fieldType: nextType,
      maxLength: nextMaxLength ?? preset.maxLength ?? null,
      validationRules: Object.keys(nextRules).length ? JSON.stringify(nextRules) : null,
    });
    setAppliedPresetType(normalizedNextType);
    setPresetNotice(
      `Recommended ${preset.label} validation was applied. Existing validation values were kept.`
    );
  };

  return (
    <Drawer
      open={Boolean(field)}
      onClose={closeDrawer}
      width="lg"
      className="max-w-[96vw]"
      hideHeader
      bodyClassName="relative overflow-hidden"
      footer={
        <>
          <CancelButton label={t('fields.cancel')} onClick={closeDrawer} />
          <SaveButton label={t('fields.saveField')} onClick={save} />
        </>
      }
    >
      {field && (
        <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-slate-50/60">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-blue-200 bg-[#143d7d] px-5 py-3 text-white shadow-sm">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/30 bg-white/10">
                <FilePlus2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold tracking-tight">
                  {isNew ? t('fields.addField') : t('fields.editField')}
                </h2>
                <p className="truncate text-[11px] font-medium text-blue-100">
                  Configure the citizen-facing field and its validation.
                </p>
              </div>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            <div className="space-y-4">
              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}
              {presetNotice && (
                <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                  {presetNotice}
                </p>
              )}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-4 border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-extrabold text-blue-950">Field details</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Set the identity, citizen label, and field type.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label required>{t('fields.fieldCode')}</Label>
                    <Input
                      value={field.fieldCode}
                      onChange={(event) => update({ fieldCode: event.target.value })}
                      fullWidth
                    />
                  </div>
                  <div>
                    <Label required>{t('fields.fieldLabel')}</Label>
                    <Input
                      value={field.fieldLabel}
                      onChange={(event) => update({ fieldLabel: event.target.value })}
                      fullWidth
                    />
                  </div>
                  <div>
                    <Label>Hindi / Marathi field label</Label>
                    <Input
                      value={field.fieldLabelLocal ?? ''}
                      onChange={(event) => update({ fieldLabelLocal: event.target.value })}
                      fullWidth
                    />
                  </div>
                  <div>
                    <Label required>{t('fields.fieldType')}</Label>
                    <Select
                      value={type}
                      options={FIELD_TYPES.map(([value, label]) => ({ value, label }))}
                      onChange={(_, value) => changeType(value)}
                    />
                  </div>
                </div>
              </section>

              {(isTextLike ||
                isNumeric ||
                isDateLike ||
                type === 'time' ||
                isFile ||
                isChoice ||
                type === 'map') && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="mb-4 border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-extrabold text-blue-950">
                      {isChoice
                        ? 'Choice settings'
                        : isFile
                          ? 'File validation'
                          : isDateLike || type === 'time'
                            ? 'Date and time validation'
                            : isNumeric
                              ? 'Numeric validation'
                              : type === 'map'
                                ? 'Map field settings'
                                : 'Input validation'}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Only settings relevant to this field type are shown.
                    </p>
                  </div>
                  {isTextLike && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <Label>Minimum length</Label>
                          <Input
                            type="number"
                            value={stringValue(rules.minLength)}
                            onChange={(event) =>
                              updateRules({
                                minLength:
                                  event.target.value === ''
                                    ? undefined
                                    : Number(event.target.value),
                              })
                            }
                            fullWidth
                          />
                        </div>
                        <div>
                          <Label>{t('fields.maxLength')}</Label>
                          <Input
                            type="number"
                            value={stringValue(rules.maxLength ?? field.maxLength)}
                            onChange={(event) => setMaxLength(event.target.value)}
                            fullWidth
                          />
                        </div>
                        <div>
                          <Label>Exact length</Label>
                          <Input
                            type="number"
                            value={stringValue(rules.exactLength)}
                            onChange={(event) =>
                              updateRules({
                                exactLength:
                                  event.target.value === ''
                                    ? undefined
                                    : Number(event.target.value),
                              })
                            }
                            fullWidth
                          />
                        </div>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label>Pattern (regular expression)</Label>
                          <Input
                            value={stringValue(rules.pattern)}
                            onChange={(event) => updateRules({ pattern: event.target.value })}
                            fullWidth
                          />
                        </div>
                        <div>
                          <Label>Allowed characters</Label>
                          <Select
                            value={stringValue(rules.allow)}
                            options={[
                              { value: '', label: 'No character filter' },
                              ...['numeric', 'decimal', 'letters', 'alpha', 'alphanumeric'].map(
                                (value) => ({ value, label: value })
                              ),
                            ]}
                            onChange={(_, value) => updateRules({ allow: value || undefined })}
                          />
                        </div>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label>Mobile keyboard layout</Label>
                          <p className="mb-1 text-xs text-slate-500">
                            Suggests the most suitable keyboard on phones; it does not validate
                            input.
                          </p>
                          <Select
                            value={stringValue(rules.inputMode)}
                            options={[
                              { value: '', label: 'Automatic' },
                              ...INPUT_MODES.map((value) => ({ value, label: value })),
                            ]}
                            onChange={(_, value) => updateRules({ inputMode: value || undefined })}
                          />
                        </div>
                        <div>
                          <Label>Normalise input</Label>
                          <div className="grid gap-2 pt-2 sm:grid-cols-2">
                            {NORMALIZE_OPTIONS.map((option) => {
                              const active = Array.isArray(rules.normalize)
                                ? rules.normalize.includes(option)
                                : rules.normalize === option;
                              return (
                                <div
                                  key={option}
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 [&>div]:justify-between [&_span]:!text-xs"
                                >
                                  <ToggleSwitch
                                    checked={active}
                                    onChange={(checked) => {
                                      const current = Array.isArray(rules.normalize)
                                        ? rules.normalize.filter(
                                            (item): item is string => typeof item === 'string'
                                          )
                                        : typeof rules.normalize === 'string'
                                          ? [rules.normalize]
                                          : [];
                                      updateRules({
                                        normalize: checked
                                          ? [...new Set([...current, option])]
                                          : current.filter((item) => item !== option),
                                      });
                                    }}
                                    label={option}
                                    showPopup={false}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                  {isNumeric && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label>{t('fields.minValue')}</Label>
                        <Input
                          type="number"
                          value={stringValue(rules.min ?? field.minValue)}
                          onChange={(event) => setNumericRule('min', event.target.value)}
                          fullWidth
                        />
                      </div>
                      <div>
                        <Label>{t('fields.maxValue')}</Label>
                        <Input
                          type="number"
                          value={stringValue(rules.max ?? field.maxValue)}
                          onChange={(event) => setNumericRule('max', event.target.value)}
                          fullWidth
                        />
                      </div>
                    </div>
                  )}
                  {isDateLike && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label>Minimum {type === 'month' ? 'month' : 'date'}</Label>
                        <Input
                          type={
                            type === 'date' ? 'text' : type === 'month' ? 'month' : 'datetime-local'
                          }
                          placeholder={
                            type === 'date' ? 'YYYY-MM-DD, today, or yesterday' : undefined
                          }
                          value={stringValue(rules.minDate)}
                          onChange={(event) => updateRules({ minDate: event.target.value })}
                          fullWidth
                        />
                      </div>
                      <div>
                        <Label>Maximum {type === 'month' ? 'month' : 'date'}</Label>
                        <Input
                          type={
                            type === 'date' ? 'text' : type === 'month' ? 'month' : 'datetime-local'
                          }
                          placeholder={
                            type === 'date' ? 'YYYY-MM-DD, today, or yesterday' : undefined
                          }
                          value={stringValue(rules.maxDate)}
                          onChange={(event) => updateRules({ maxDate: event.target.value })}
                          fullWidth
                        />
                      </div>
                    </div>
                  )}
                  {type === 'time' && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label>Earliest time</Label>
                        <Input
                          type="time"
                          value={stringValue(rules.minTime)}
                          onChange={(event) => updateRules({ minTime: event.target.value })}
                          fullWidth
                        />
                      </div>
                      <div>
                        <Label>Latest time</Label>
                        <Input
                          type="time"
                          value={stringValue(rules.maxTime)}
                          onChange={(event) => updateRules({ maxTime: event.target.value })}
                          fullWidth
                        />
                      </div>
                    </div>
                  )}
                  {isFile && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {parseFormats(rules).map((format) => (
                          <span
                            key={format}
                            className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-1 text-sm text-blue-800"
                          >
                            .{format}
                            <button
                              type="button"
                              onClick={() => {
                                const formats = parseFormats(rules).filter(
                                  (item) => item !== format
                                );
                                updateRules({
                                  acceptedFormats: formats,
                                  accept: formats.map((item) => `.${item}`).join(','),
                                });
                              }}
                              aria-label={`Remove ${format}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={formatEntry}
                          placeholder="pdf or .pdf"
                          onChange={(event) => setFormatEntry(event.target.value)}
                          fullWidth
                        />
                        <button
                          type="button"
                          className="inline-flex items-center rounded-md border border-blue-600 px-3 text-blue-700"
                          onClick={() => {
                            const format = formatEntry.replace(/^\./, '').trim().toLowerCase();
                            if (!format) return;
                            const formats = [...new Set([...parseFormats(rules), format])];
                            updateRules({
                              acceptedFormats: formats,
                              accept: formats.map((item) => `.${item}`).join(','),
                            });
                            setFormatEntry('');
                          }}
                        >
                          <Plus className="h-4 w-4" /> Add
                        </button>
                      </div>
                      <div className="max-w-xs">
                        <Label>Maximum file size (MB)</Label>
                        <Input
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={stringValue(rules.maxFileSizeMb)}
                          onChange={(event) =>
                            updateRules({
                              maxFileSizeMb:
                                event.target.value === '' ? undefined : Number(event.target.value),
                            })
                          }
                          fullWidth
                        />
                      </div>
                    </div>
                  )}
                  {isChoice && (
                    <div className="space-y-3">
                      {type === 'checkbox' && (
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={isMultipleCheckbox}
                            onChange={(event) =>
                              updateChoices(
                                event.target.checked
                                  ? [{ value: '', label: { en: '', hi: '', mr: '' } }]
                                  : []
                              )
                            }
                          />
                          Use multiple checkbox choices
                        </label>
                      )}
                      {(type !== 'checkbox' || isMultipleCheckbox) && (
                        <>
                          <div className="flex flex-col gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="text-sm font-bold text-blue-950">Option list</p>
                              <p className="mt-0.5 text-xs leading-5 text-slate-600">
                                Give every option a unique saved code and a citizen-facing label in
                                all three languages.
                              </p>
                            </div>
                            <button
                              type="button"
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                              onClick={() =>
                                updateChoices([
                                  ...choices,
                                  { value: '', label: { en: '', hi: '', mr: '' } },
                                ])
                              }
                            >
                              <Plus className="h-4 w-4" />
                              Add option
                            </button>
                          </div>
                          <div className="space-y-2">
                            {choices.map((choice, index) => {
                              const issues = choiceIssues(choice, index);
                              return (
                                <div
                                  key={index}
                                  className={`rounded-xl border bg-white p-3 ${
                                    issues.length ? 'border-amber-300' : 'border-slate-200'
                                  }`}
                                >
                                  <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-100 pb-2.5">
                                    <div>
                                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                                        Option {index + 1}
                                      </span>
                                      <p className="mt-1 text-xs text-slate-500">
                                        The saved code is used internally; labels are shown to
                                        citizens.
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        className="rounded p-1.5 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                                        disabled={index === 0}
                                        onClick={() => moveChoice(index, -1)}
                                        aria-label={`Move option ${index + 1} up`}
                                      >
                                        <ChevronUp className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        className="rounded p-1.5 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                                        disabled={index === choices.length - 1}
                                        onClick={() => moveChoice(index, 1)}
                                        aria-label={`Move option ${index + 1} down`}
                                      >
                                        <ChevronDown className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        className="rounded p-1.5 text-red-600 hover:bg-red-50"
                                        onClick={() =>
                                          updateChoices(
                                            choices.filter(
                                              (_, currentIndex) => currentIndex !== index
                                            )
                                          )
                                        }
                                        aria-label={`Delete option ${index + 1}`}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="grid gap-3">
                                    <div>
                                      <Label required>Saved code</Label>
                                      <div className="flex gap-2">
                                        <Input
                                          value={choice.value}
                                          placeholder="e.g. RESIDENTIAL"
                                          onChange={(event) =>
                                            changeChoice(index, { value: event.target.value })
                                          }
                                          fullWidth
                                        />
                                        <button
                                          type="button"
                                          className="shrink-0 rounded-md border border-blue-200 px-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                                          disabled={!suggestedChoiceValue(choice.label.en)}
                                          onClick={() =>
                                            changeChoice(index, {
                                              value: suggestedChoiceValue(choice.label.en),
                                            })
                                          }
                                        >
                                          Generate
                                        </button>
                                      </div>
                                      <p className="mt-1 text-xs text-slate-500">
                                        A stable internal value, not shown to citizens.
                                      </p>
                                    </div>
                                    <div>
                                      <Label required>English label</Label>
                                      <Input
                                        value={choice.label.en}
                                        placeholder="e.g. Residential"
                                        onChange={(event) =>
                                          changeChoice(index, { label: { en: event.target.value } })
                                        }
                                        fullWidth
                                      />
                                    </div>
                                    <div>
                                      <Label required>Hindi label</Label>
                                      <Input
                                        value={choice.label.hi}
                                        placeholder="नागरिकों को दिखाया जाएगा"
                                        onChange={(event) =>
                                          changeChoice(index, { label: { hi: event.target.value } })
                                        }
                                        fullWidth
                                      />
                                    </div>
                                    <div>
                                      <Label required>Marathi label</Label>
                                      <Input
                                        value={choice.label.mr}
                                        placeholder="नागरिकांना दिसेल"
                                        onChange={(event) =>
                                          changeChoice(index, { label: { mr: event.target.value } })
                                        }
                                        fullWidth
                                      />
                                    </div>
                                  </div>
                                  {issues.length > 0 && (
                                    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                                      {issues.join(' ')}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {type !== 'map' && (
                    <div className="mt-3">
                      <Label>Validation message</Label>
                      <Input
                        value={stringValue(rules.message)}
                        onChange={(event) => updateRules({ message: event.target.value })}
                        fullWidth
                      />
                    </div>
                  )}
                </section>
              )}
              {(!isFile || isChoice) && type !== 'map' && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h3 className="mb-3 text-sm font-extrabold text-blue-950">Default value</h3>
                  <div>
                    {!isFile && !isChoice && (
                      <div>
                        <Label>{t('fields.defaultValue')}</Label>
                        <Input
                          type={
                            isNumeric
                              ? 'number'
                              : type === 'date'
                                ? 'date'
                                : type === 'time'
                                  ? 'time'
                                  : type === 'month'
                                    ? 'month'
                                    : type === 'datetime'
                                      ? 'datetime-local'
                                      : 'text'
                          }
                          value={stringValue(field.defaultValue)}
                          onChange={(event) => update({ defaultValue: event.target.value })}
                          fullWidth
                        />
                      </div>
                    )}
                    {isChoice && (
                      <div>
                        <Label>{t('fields.defaultValue')}</Label>
                        {type === 'checkbox' && !isMultipleCheckbox ? (
                          <label className="mt-2 flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={field.defaultValue === true || field.defaultValue === 'true'}
                              onChange={(event) =>
                                update({ defaultValue: event.target.checked ? 'true' : 'false' })
                              }
                            />
                            Checked by default
                          </label>
                        ) : (
                          <Select
                            value={stringValue(field.defaultValue)}
                            options={[
                              { value: '', label: 'No default selection' },
                              ...choices.map((choice) => ({
                                value: choice.value,
                                label: choice.label.en,
                              })),
                            ]}
                            onChange={(_, value) => update({ defaultValue: value || null })}
                          />
                        )}
                      </div>
                    )}
                  </div>
                </section>
              )}
              {parsedRules.legacy && field.validationRules && (
                <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
                  <h3 className="text-sm font-extrabold text-amber-950">
                    Legacy validation detected
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-amber-800">
                    This field uses an older validation rule format. It remains unchanged unless you
                    update one of the supported validation controls above; then it is saved using
                    the current structured rule format.
                  </p>
                </section>
              )}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="mb-3 text-sm font-extrabold text-blue-950">Field availability</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 [&>div]:justify-between">
                    <ToggleSwitch
                      checked={field.isRequired}
                      onChange={(checked) => update({ isRequired: checked })}
                      label={t('fields.isRequired')}
                      showPopup={false}
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 [&>div]:justify-between">
                    <ToggleSwitch
                      checked={field.isActive}
                      onChange={(checked) => update({ isActive: checked })}
                      label={t('fields.isActive')}
                      showPopup={false}
                    />
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}
