const DOCUMENT_TYPE_MAX_LENGTH = 100;

/** Produce a short document type without cutting a word or losing Unicode text. */
export function formatRtsDocumentType(label: string, fieldName: string, fieldDefinitionId: number): string {
  const withoutDetails = (value: string): string => {
    const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
    const stack: string[] = [];
    let result = '';

    for (const character of value) {
      if (pairs[character]) {
        stack.push(pairs[character]);
        if (stack.length === 1) result += ' ';
      } else if (stack.length && character === stack[stack.length - 1]) {
        stack.pop();
      } else if (!stack.length) {
        result += character;
      }
    }
    return result;
  };

  for (const value of [label, fieldName]) {
    const words = withoutDetails(value || '').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
    let documentType = '';
    for (const word of words) {
      const candidate = documentType ? `${documentType}_${word}` : word;
      if (candidate.length > DOCUMENT_TYPE_MAX_LENGTH) break;
      documentType = candidate;
    }
    if (documentType) return documentType;
  }

  return `Document_${Number.isSafeInteger(fieldDefinitionId) && fieldDefinitionId > 0 ? fieldDefinitionId : 'Upload'}`;
}
