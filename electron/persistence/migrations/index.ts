/**
 * Migration registry.
 * Add new migrations here in version order.
 */

import type { Migration } from './types.js';
import { migration001 } from './001_initial.js';

export const migrations: Migration[] = [
  migration001,
];
