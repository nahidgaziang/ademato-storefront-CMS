import * as migration_20261212_173631_foundation from './20261212_173631_foundation';
import * as migration_20261212_180524_journal_metadata from './20261212_180524_journal_metadata';

export const migrations = [
  {
    up: migration_20261212_173631_foundation.up,
    down: migration_20261212_173631_foundation.down,
    name: '20261212_173631_foundation',
  },
  {
    up: migration_20261212_180524_journal_metadata.up,
    down: migration_20261212_180524_journal_metadata.down,
    name: '20261212_180524_journal_metadata'
  },
];
