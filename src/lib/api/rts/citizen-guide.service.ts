import 'server-only';

import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function getCitizenGuidePdf(): Promise<Buffer> {
  return readFile(
    path.join(process.cwd(), 'public/docs/akola-rts-portal-steps-guide.pdf')
  );
}
