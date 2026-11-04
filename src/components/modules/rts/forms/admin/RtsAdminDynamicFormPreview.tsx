'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, FileText, Settings2 } from 'lucide-react';
import { Card, Input, Select, useConfirm } from '@/components/common';
import { Button } from '@/components/common/ActionButton';
import {
  AddButton,
  CancelButton,
  DeleteButton,
  EditButton,
  IconOnlyActionButton,
  RefreshButton,
  SaveButton,
} from '@/components/common/ActionButtons';
import DynamicFieldRenderer from '@/components/modules/rts/forms/DynamicFieldRenderer';
import RtsAdminFieldEditorDrawer from '@/components/modules/rts/forms/admin/RtsAdminFieldEditorDrawer';
import { buildOldServiceFormConfigFromRtsFieldDefinitions } from '@/lib/utils/rts/rts-field-definition-mapper';
import type {
  RtsFieldDefinitionApiItem,
  RtsFieldDefinitionFormField,
  RtsFieldDefinitionFormSection,
  UpdateRtsFieldDefinitionFormPayload,
} from '@/types/rts/field-definition.types';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

type DraftField = RtsFieldDefinitionFormField & { id?: number };
type DraftSection = { key: string; name: string; fields: DraftField[] };

interface RtsAdminDynamicFormPreviewProps {
  serviceId: string;
  serviceName: string;
  fields: RtsFieldDefinitionApiItem[];
  locale: string;
  startInEditMode?: boolean;
  onSave: (
    serviceId: string,
    payload: Omit<UpdateRtsFieldDefinitionFormPayload, 'updatedBy'>
  ) => Promise<{ success: boolean; fields?: RtsFieldDefinitionApiItem[]; error?: string }>;
}

function makeKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toDraftField(field: RtsFieldDefinitionApiItem): DraftField {
  return {
    id: field.id,
    fieldCode: field.fieldCode,
    fieldLabel: field.fieldLabel,
    fieldLabelLocal: field.fieldLabelLocal,
    fieldType: field.fieldType,
    optionsJson: field.optionsJson,
    isRequired: field.isRequired,
    displayOrder: field.displayOrder,
    validationRules: field.validationRules,
    defaultValue: field.defaultValue,
    minValue: field.minValue,
    maxValue: field.maxValue,
    maxLength: field.maxLength,
    isActive: field.isActive,
  };
}

function buildSections(fields: RtsFieldDefinitionApiItem[]): DraftSection[] {
  const groups = new Map<string, DraftSection>();
  [...fields]
    .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
    .forEach((field) => {
      const name = field.fieldGroup?.trim() || 'General';
      const existing = groups.get(name);
      if (existing) {
        existing.fields.push(toDraftField(field));
      } else {
        groups.set(name, { key: makeKey('section'), name, fields: [toDraftField(field)] });
      }
    });
  return [...groups.values()];
}

function makeNewField(): DraftField {
  return {
    fieldCode: '',
    fieldLabel: '',
    fieldLabelLocal: '',
    fieldType: 'text',
    optionsJson: '',
    isRequired: false,
    displayOrder: 0,
    validationRules: '',
    defaultValue: '',
    minValue: null,
    maxValue: null,
    maxLength: null,
    isActive: true,
  };
}

function previewValues(sections: DraftSection[]) {
  return sections
    .flatMap((section) => section.fields)
    .reduce<Record<string, unknown>>((values, field) => {
      if (field.isActive && field.fieldCode) values[field.fieldCode] = field.defaultValue ?? '';
      return values;
    }, {});
}

export default function RtsAdminDynamicFormPreview({
  serviceId,
  serviceName,
  fields,
  locale,
  onSave,
  startInEditMode = false,
}: RtsAdminDynamicFormPreviewProps) {
  const t = useTranslations('rts');
  const { confirm } = useConfirm();
  const lang = locale === 'hi' || locale === 'mr' ? locale : 'en';
  const initialSections = useMemo(() => buildSections(fields), [fields]);
  const [sections, setSections] = useState<DraftSection[]>(initialSections);
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    previewValues(initialSections)
  );
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(initialSections.map((section) => section.key))
  );
  const [editMode, setEditMode] = useState(startInEditMode);
  const [isSaving, setIsSaving] = useState(false);
  const [editingField, setEditingField] = useState<{
    sectionKey: string;
    fieldIndex: number;
    value: DraftField;
  } | null>(null);

  const previewFields = useMemo(
    () =>
      sections
        .flatMap((section) => section.fields)
        .map((field, displayOrder) => ({
          id: field.id ?? -(displayOrder + 1),
          departmentId: 0,
          serviceId: Number(serviceId),
          fieldCode: field.fieldCode,
          fieldLabel: field.fieldLabel,
          fieldLabelLocal: field.fieldLabelLocal ?? null,
          fieldType: field.fieldType,
          fieldGroup: sections.find((section) => section.fields.includes(field))?.name ?? 'General',
          isRequired: field.isRequired,
          displayOrder: displayOrder + 1,
          validationRules: field.validationRules ?? null,
          defaultValue: field.defaultValue ?? null,
          minValue: field.minValue ?? null,
          maxValue: field.maxValue ?? null,
          maxLength: field.maxLength ?? null,
          optionsJson: field.optionsJson ?? null,
          isActive: field.isActive,
          createdDate: '',
          updatedDate: null,
        })),
    [sections, serviceId]
  );
  const previewConfig = useMemo(
    () => buildOldServiceFormConfigFromRtsFieldDefinitions(serviceId, previewFields),
    [previewFields, serviceId]
  );
  const previewSections = new Map(
    (previewConfig?.steps ?? []).map((section) => [section.id, section])
  );

  const resetDraft = () => {
    const next = buildSections(fields);
    setSections(next);
    setValues(previewValues(next));
    setExpanded(new Set(next.map((section) => section.key)));
    setEditMode(false);
  };

  const toggleSection = (key: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const updateSectionName = (key: string, name: string) => {
    setSections((current) =>
      current.map((section) => (section.key === key ? { ...section, name } : section))
    );
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    setSections((current) => {
      const destination = index + direction;
      if (destination < 0 || destination >= current.length) return current;
      const next = [...current];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  };

  const moveField = (sectionKey: string, index: number, direction: -1 | 1) => {
    setSections((current) =>
      current.map((section) => {
        if (section.key !== sectionKey) return section;
        const destination = index + direction;
        if (destination < 0 || destination >= section.fields.length) return section;
        const fields = [...section.fields];
        [fields[index], fields[destination]] = [fields[destination], fields[index]];
        return { ...section, fields };
      })
    );
  };

  const moveFieldToSection = (
    sourceSectionKey: string,
    fieldIndex: number,
    targetSectionKey: string
  ) => {
    if (sourceSectionKey === targetSectionKey) return;
    setSections((current) => {
      const sourceSection = current.find((section) => section.key === sourceSectionKey);
      const field = sourceSection?.fields[fieldIndex];
      if (!sourceSection || !field || !current.some((section) => section.key === targetSectionKey))
        return current;

      return current.map((section) => {
        if (section.key === sourceSectionKey) {
          return { ...section, fields: section.fields.filter((_, index) => index !== fieldIndex) };
        }
        if (section.key === targetSectionKey) {
          return { ...section, fields: [...section.fields, field] };
        }
        return section;
      });
    });
  };

  const addSection = () => {
    const section = { key: makeKey('section'), name: '', fields: [] as DraftField[] };
    setSections((current) => [...current, section]);
    setExpanded((current) => new Set([...current, section.key]));
  };

  const removeSection = (section: DraftSection) => {
    if (section.fields.length > 0) {
      toast.error(t('fields.removeSectionFieldsFirst'));
      return;
    }
    setSections((current) => current.filter((item) => item.key !== section.key));
  };

  const openNewField = (sectionKey: string) =>
    setEditingField({ sectionKey, fieldIndex: -1, value: makeNewField() });

  const saveFieldDraft = () => {
    if (!editingField) return;
    const field = editingField.value;
    if (!field.fieldCode.trim() || !field.fieldLabel.trim() || !field.fieldType) {
      toast.error(t('fields.fillMandatoryFields'));
      return;
    }

    setSections((current) =>
      current.map((section) => {
        if (section.key !== editingField.sectionKey) return section;
        const fields =
          editingField.fieldIndex === -1
            ? [
                ...section.fields,
                {
                  ...field,
                  fieldCode: field.fieldCode.trim(),
                  fieldLabel: field.fieldLabel.trim(),
                },
              ]
            : section.fields.map((item, index) =>
                index === editingField.fieldIndex
                  ? {
                      ...field,
                      fieldCode: field.fieldCode.trim(),
                      fieldLabel: field.fieldLabel.trim(),
                    }
                  : item
              );
        return { ...section, fields };
      })
    );
    setEditingField(null);
  };

  const deleteField = (sectionKey: string, fieldIndex: number, fieldName: string) => {
    confirm({
      variant: 'delete',
      title: t('fields.deleteFieldTitle'),
      description: t('fields.confirmDeleteField', { name: fieldName || t('fields.newField') }),
      onConfirm: () =>
        setSections((current) =>
          current.map((section) =>
            section.key === sectionKey
              ? { ...section, fields: section.fields.filter((_, index) => index !== fieldIndex) }
              : section
          )
        ),
    });
  };

  const saveAll = async () => {
    const duplicateNames = sections
      .map((section) => section.name.trim().toLocaleLowerCase())
      .filter((name, index, names) => !name || names.indexOf(name) !== index);
    if (duplicateNames.length > 0 || sections.some((section) => section.fields.length === 0)) {
      toast.error(t('fields.completeSectionsBeforeSave'));
      return;
    }

    let displayOrder = 1;
    const payload: Omit<UpdateRtsFieldDefinitionFormPayload, 'updatedBy'> = {
      sections: sections.map<RtsFieldDefinitionFormSection>((section) => ({
        name: section.name.trim(),
        fields: section.fields.map((field) => ({ ...field, displayOrder: displayOrder++ })),
      })),
    };

    setIsSaving(true);
    const result = await onSave(serviceId, payload);
    setIsSaving(false);
    if (!result.success || !Array.isArray(result.fields)) {
      toast.error(result.error || t('fields.fieldSaveFailed'));
      return;
    }

    const savedSections = buildSections(result.fields);
    setSections(savedSections);
    setValues(previewValues(savedSections));
    setExpanded(new Set(savedSections.map((section) => section.key)));
    setEditMode(false);
    toast.success(t('fields.formUpdatedSuccessfully'));
  };

  const confirmDiscardDraft = () => {
    confirm({
      variant: 'warning',
      title: t('fields.confirmDiscardFormTitle'),
      description: t('fields.confirmDiscardFormDescription'),
      confirmText: t('fields.discardChanges'),
      onConfirm: resetDraft,
    });
  };

  const confirmSaveAll = () => {
    confirm({
      variant: 'update',
      title: t('fields.confirmSaveFormTitle'),
      description: t('fields.confirmSaveFormDescription'),
      confirmText: t('fields.confirmSaveChanges'),
      onConfirm: saveAll,
    });
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Eye className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-bold text-slate-800">
              {editMode ? t('fields.editForm') : t('fields.previewTitle')}
            </h2>
            <p className="truncate text-sm text-slate-600">{serviceName}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {editMode ? t('fields.editFormDescription') : t('fields.previewDescription')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {editMode ? (
            <>
              <CancelButton
                label={t('fields.cancel')}
                onClick={confirmDiscardDraft}
                disabled={isSaving}
              />
              <SaveButton
                label={isSaving ? t('fields.saving') : t('fields.saveAll')}
                onClick={confirmSaveAll}
                isLoading={isSaving}
                disabled={isSaving}
              />
            </>
          ) : (
            <>
              <RefreshButton
                label={t('fields.resetPreview')}
                onClick={() => setValues(previewValues(sections))}
              />
              <Button actionType="edit" icon={Settings2} onClick={() => setEditMode(true)}>
                {t('fields.editForm')}
              </Button>
            </>
          )}
        </div>
      </Card>

      {editMode && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => setExpanded(new Set(sections.map((section) => section.key)))}
          >
            {t('fields.expandAll')}
          </Button>
          <Button variant="secondary" onClick={() => setExpanded(new Set())}>
            {t('fields.collapseAll')}
          </Button>
          <AddButton label={t('fields.addSection')} onClick={addSection} />
        </div>
      )}

      {sections.map((section, sectionIndex) => {
        const previewSection = previewSections.get(
          section.name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '')
        );
        const isOpen = expanded.has(section.key);
        return (
          <section
            key={section.key}
            className="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-4">
              <FileText className="h-4 w-4 shrink-0 text-blue-600" />
              {editMode ? (
                <Input
                  value={section.name}
                  onChange={(event) => updateSectionName(section.key, event.target.value)}
                  placeholder={t('fields.sectionName')}
                  className="min-w-[180px] flex-1"
                />
              ) : (
                <h3 className="min-w-0 flex-1 truncate font-bold text-slate-800">
                  {section.name || t('fields.untitledSection')}
                </h3>
              )}
              {editMode && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1">
                    <IconOnlyActionButton
                      icon={ChevronUp}
                      size="sm"
                      aria-label={t('fields.moveSectionUp')}
                      onClick={() => moveSection(sectionIndex, -1)}
                      disabled={sectionIndex === 0}
                      title={t('fields.moveSectionUp')}
                    />
                    <IconOnlyActionButton
                      icon={ChevronDown}
                      size="sm"
                      aria-label={t('fields.moveSectionDown')}
                      onClick={() => moveSection(sectionIndex, 1)}
                      disabled={sectionIndex === sections.length - 1}
                      title={t('fields.moveSectionDown')}
                    />
                  </div>
                  <span className="h-6 w-px bg-slate-200" aria-hidden="true" />
                  <AddButton
                    size="sm"
                    label={t('fields.addField')}
                    onClick={() => openNewField(section.key)}
                  />
                  <span className="h-6 w-px bg-slate-200" aria-hidden="true" />
                  <DeleteButton
                    onClick={() => removeSection(section)}
                    disabled={section.fields.length > 0}
                    title={t('fields.removeSection')}
                    aria-label={t('fields.removeSection')}
                  />
                </div>
              )}
              <IconOnlyActionButton
                className="ml-auto"
                icon={isOpen ? ChevronUp : ChevronDown}
                size="sm"
                aria-label={isOpen ? t('fields.collapseSection') : t('fields.expandSection')}
                onClick={() => toggleSection(section.key)}
              />
            </header>
            {isOpen && (
              <div className="p-4 sm:p-5">
                {previewSection ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {previewSection.fields.map((field, index) => (
                      <DynamicFieldRenderer
                        key={`${section.key}-${field.id}-${index}`}
                        field={field}
                        lang={lang}
                        values={values}
                        gridColumns={4}
                        onChange={(fieldId, value) =>
                          setValues((current) => ({ ...current, [fieldId]: value }))
                        }
                      />
                    ))}
                  </div>
                ) : !editMode ? (
                  <p className="text-sm text-slate-500">{t('fields.noPreviewFields')}</p>
                ) : null}

                {editMode && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                      {t('fields.configuredFields')}
                    </p>
                    {section.fields.length ? (
                      <div className="space-y-2">
                        {section.fields.map((field, fieldIndex) => (
                          <div
                            key={`${field.id ?? 'new'}-${fieldIndex}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-800">
                                {field.fieldLabel || t('fields.newField')}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {field.fieldCode || '—'} · {field.fieldType}{' '}
                                {!field.isActive ? `· ${t('fields.inactive')}` : ''}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-3">
                              <div className="flex items-center gap-1">
                                <Select
                                  value={section.key}
                                  options={sections.map((item) => ({
                                    value: item.key,
                                    label: item.name || t('fields.untitledSection'),
                                  }))}
                                  onChange={(_, value) =>
                                    moveFieldToSection(section.key, fieldIndex, value)
                                  }
                                  ariaLabel={t('fields.moveToSection')}
                                  selectSize="sm"
                                  className="w-44"
                                />
                                <IconOnlyActionButton
                                  icon={ChevronUp}
                                  size="sm"
                                  aria-label={t('fields.moveFieldUp')}
                                  title={t('fields.moveFieldUp')}
                                  onClick={() => moveField(section.key, fieldIndex, -1)}
                                  disabled={fieldIndex === 0}
                                />
                                <IconOnlyActionButton
                                  icon={ChevronDown}
                                  size="sm"
                                  aria-label={t('fields.moveFieldDown')}
                                  title={t('fields.moveFieldDown')}
                                  onClick={() => moveField(section.key, fieldIndex, 1)}
                                  disabled={fieldIndex === section.fields.length - 1}
                                />
                              </div>
                              <div className="flex gap-1 border-l border-slate-200 pl-3">
                                <EditButton
                                  onClick={() =>
                                    setEditingField({
                                      sectionKey: section.key,
                                      fieldIndex,
                                      value: { ...field },
                                    })
                                  }
                                  aria-label={t('fields.editField')}
                                />
                                <DeleteButton
                                  onClick={() =>
                                    deleteField(section.key, fieldIndex, field.fieldLabel)
                                  }
                                  aria-label={t('fields.delete')}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-amber-700">{t('fields.sectionNeedsField')}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}

      {sections.length === 0 && (
        <Card className="border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          {t('fields.noPreviewFields')}
        </Card>
      )}

      <RtsAdminFieldEditorDrawer
        field={editingField?.value ?? null}
        isNew={editingField?.fieldIndex === -1}
        onChange={(field) =>
          setEditingField((current) => (current ? { ...current, value: field } : current))
        }
        onClose={() => setEditingField(null)}
        onSave={saveFieldDraft}
      />
    </div>
  );
}
