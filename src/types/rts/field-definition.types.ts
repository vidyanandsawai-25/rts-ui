export interface RtsFieldDefinitionQueryParams {
  DepartmentId?: number;
  ServiceId?: number;
  FieldCode?: string;
  // FieldName removed — FieldCode is the unique identifier
  PageNumber?: number;
  PageSize?: number;
  SearchTerm?: string;
}

export interface RtsFieldDefinitionServiceCardQueryParams {
  DepartmentId?: number;
  ServiceId?: number;
  IsActive?: boolean;
  SearchTerm?: string;
  SortBy?: string;
  SortOrder?: "asc" | "desc";
  PageNumber?: number;
  PageSize?: number;
}

/** A service that has at least one configured RTS form field. */
export interface RtsFieldDefinitionServiceCard {
  serviceId: number;
  serviceName: string;
  departmentId: number;
  departmentName: string;
  fieldCount: number;
  activeFieldCount: number;
  sectionCount: number;
}

export interface RtsFieldDefinitionFormField {
  id?: number;
  fieldCode: string;
  fieldLabel: string;
  fieldLabelLocal?: string | null;
  fieldType: string;
  optionsJson?: string | null;
  isRequired: boolean;
  displayOrder: number;
  validationRules?: string | null;
  defaultValue?: string | number | boolean | null;
  minValue?: number | null;
  maxValue?: number | null;
  maxLength?: number | null;
  isActive: boolean;
}

export interface RtsFieldDefinitionFormSection {
  name: string;
  fields: RtsFieldDefinitionFormField[];
}

export interface UpdateRtsFieldDefinitionFormPayload {
  updatedBy?: number;
  sections: RtsFieldDefinitionFormSection[];
}

export interface RtsFieldDefinitionApiItem {
  departmentId: number;
  serviceId: number;
  fieldCode: string;
  // fieldName removed — fieldCode is the unique identifier (was always identical to fieldCode)
  fieldLabel: string;
  fieldLabelLocal: string | null;
  fieldType: string;
  fieldGroup: string | null;
  isRequired: boolean;
  displayOrder: number;
  validationRules: string | null;
  defaultValue: string | number | boolean | null;
  minValue: number | null;
  maxValue: number | null;
  maxLength: number | null;
  optionsJson: string | null;
  id: number;
  isActive: boolean;
  createdDate: string;
  updatedDate: string | null;
  [key: string]: unknown;
}

export type DynamicRenderFieldType =
  | "text"
  | "number"
  | "decimal"
  | "amount"
  | "email"
  | "mobile"
  | "aadhaar"
  | "pan"
  | "pincode"
  | "url"
  | "password"
  | "date"
  | "time"
  | "datetime"
  | "month"
  | "year"
  | "textarea"
  | "select"
  | "radio"
  | "checkbox"
  | "map"
  | "file"
  | "fileLatLog"
  | "hidden"
  | "label";

export interface DynamicFieldOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface DynamicFormField {
  id: string;
  fieldDefinitionId: number;
  departmentId: number;
  serviceId: number;

  fieldCode: string;
  // fieldName removed — use fieldCode as the unique field identifier
  label: string;

  type: DynamicRenderFieldType;
  rawFieldType: string;

  group: string;
  required: boolean;
  displayOrder: number;

  validationRules: string | null;
  defaultValue: string | number | boolean | null;
  minValue: number | null;
  maxValue: number | null;
  maxLength: number | null;

  options: DynamicFieldOption[];

  colSpan: 1 | 2 | 4;
  disabled?: boolean;
  readOnly?: boolean;
}

export interface DynamicFormSection {
  id: string;
  title: {
    en: string;
    hi: string;
    mr: string;
  };
  description?: {
    en: string;
    hi: string;
    mr: string;
  };
  fields: DynamicFormField[];
}
