import * as migration_20261212_173631_foundation from './20261212_173631_foundation';
import * as migration_20261212_180524_journal_metadata from './20261212_180524_journal_metadata';
import * as migration_20261212_183310_journal_media from './20261212_183310_journal_media';
import * as migration_20261212_184456_article_workflow from './20261212_184456_article_workflow';
import * as migration_20261213_092305_journal_import from './20261213_092305_journal_import';
import * as migration_20261213_093353_website_images from './20261213_093353_website_images';
import * as migration_20261213_095005_article_seo from './20261213_095005_article_seo';
import * as migration_20261213_164705_editorial_curation from './20261213_164705_editorial_curation';
import * as migration_20261214_102657_acceptance from './20261214_102657_acceptance';
import * as migration_20261214_170000_editorial_cache from './20261214_170000_editorial_cache';
import * as migration_20261216_140000_article_reviews from './20261216_140000_article_reviews';
import * as migration_20261222_103228_staff_names_topic_seo from './20261222_103228_staff_names_topic_seo';

export const migrations = [
  {
    up: migration_20261212_173631_foundation.up,
    down: migration_20261212_173631_foundation.down,
    name: '20261212_173631_foundation',
  },
  {
    up: migration_20261212_180524_journal_metadata.up,
    down: migration_20261212_180524_journal_metadata.down,
    name: '20261212_180524_journal_metadata',
  },
  {
    up: migration_20261212_183310_journal_media.up,
    down: migration_20261212_183310_journal_media.down,
    name: '20261212_183310_journal_media',
  },
  {
    up: migration_20261212_184456_article_workflow.up,
    down: migration_20261212_184456_article_workflow.down,
    name: '20261212_184456_article_workflow',
  },
  {
    up: migration_20261213_092305_journal_import.up,
    down: migration_20261213_092305_journal_import.down,
    name: '20261213_092305_journal_import',
  },
  {
    up: migration_20261213_093353_website_images.up,
    down: migration_20261213_093353_website_images.down,
    name: '20261213_093353_website_images',
  },
  {
    up: migration_20261213_095005_article_seo.up,
    down: migration_20261213_095005_article_seo.down,
    name: '20261213_095005_article_seo',
  },
  {
    up: migration_20261213_164705_editorial_curation.up,
    down: migration_20261213_164705_editorial_curation.down,
    name: '20261213_164705_editorial_curation',
  },
  {
    up: migration_20261214_102657_acceptance.up,
    down: migration_20261214_102657_acceptance.down,
    name: '20261214_102657_acceptance',
  },
  {
    up: migration_20261214_170000_editorial_cache.up,
    down: migration_20261214_170000_editorial_cache.down,
    name: '20261214_170000_editorial_cache',
  },
  {
    up: migration_20261216_140000_article_reviews.up,
    down: migration_20261216_140000_article_reviews.down,
    name: '20261216_140000_article_reviews',
  },
  {
    up: migration_20261222_103228_staff_names_topic_seo.up,
    down: migration_20261222_103228_staff_names_topic_seo.down,
    name: '20261222_103228_staff_names_topic_seo'
  },
];
