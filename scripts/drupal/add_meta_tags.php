<?php
/**
 * add_meta_tags.php — JHR (مؤسسة الخط الحديدي الحجازي الأردني)
 *
 * Creates or reuses the translatable field_meta_tags field on confirmed
 * page bundles, then seeds SEO values only where title and description
 * are both empty. Existing editor values are left unchanged. Saves do
 * not create a new revision.
 *
 * Dry-run (read only) is the default. Apply with --apply.
 *
 *   cd ~/public_html/backend/install-dir
 *   php -l add_meta_tags.php
 *   vendor/bin/drush php:script add_meta_tags.php
 *   vendor/bin/drush php:script add_meta_tags.php -- --apply
 *
 * Requires metatag, metatag_open_graph, metatag_twitter_cards, and token.
 */

use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;

$SITE_AR = 'مؤسسة الخط الحديدي الحجازي الأردني';
$SITE_EN = 'Jordan Hejaz Railway Corporation';

// bundle => [title_ar, title_en, desc_ar, desc_en]
// An empty title means "use the node label".
$PAGES = [
  'about_us' => ['', '',
    'صفحات عن مؤسسة الخط الحديدي الحجازي الأردني: النبذة، الكلمة الترحيبية، مجلس الإدارة، الهيكل التنظيمي، والمدراء العامون.',
    'About the Jordan Hejaz Railway Corporation: overview, welcome message, board, structure, and directors general.'],
  'services' => ['', '',
    'خدمات مؤسسة الخط الحديدي الحجازي الأردني: الرحلات، حجز المواقع، الاستثمار، نقل البضائع، والمتحف.',
    'Services of the Jordan Hejaz Railway Corporation: trips, venue booking, investment, cargo, and the museum.'],
  'media_center' => ['', '',
    'خبر أو فعالية أو مؤتمر من مؤسسة الخط الحديدي الحجازي الأردني.',
    'A news item, event, or conference from the Jordan Hejaz Railway Corporation.'],
  'photo_gallery' => ['', '',
    'ألبوم صور من مؤسسة الخط الحديدي الحجازي الأردني.',
    'A photo album from the Jordan Hejaz Railway Corporation.'],
  'projects' => ['', '',
    'مشروع لدى مؤسسة الخط الحديدي الحجازي الأردني.',
    'A project of the Jordan Hejaz Railway Corporation.'],
  'contact_us' => ['اتصل بنا', 'Contact Us',
    'بيانات الاتصال بمؤسسة الخط الحديدي الحجازي الأردني: العنوان، الهاتف، والبريد الإلكتروني، ونموذج اتصل بنا.',
    'Contact details for the Jordan Hejaz Railway Corporation: address, phone, email, and the contact form.'],
  'tenders' => ['', '',
    'عطاء مطروح لدى مؤسسة الخط الحديدي الحجازي الأردني.',
    'A tender issued by the Jordan Hejaz Railway Corporation.'],
  'almhtat' => ['', '',
    'محطة على الخط الحديدي الحجازي الأردني.',
    'A station on the Jordan Hejaz Railway.'],
  'jobs' => ['', '',
    'وظيفة شاغرة في مؤسسة الخط الحديدي الحجازي الأردني.',
    'A vacancy at the Jordan Hejaz Railway Corporation.'],
  'job_conduct' => ['مدونة السلوك الوظيفي', 'Code of Conduct',
    'مدونة السلوك الوظيفي لمؤسسة الخط الحديدي الحجازي الأردني.',
    'The code of conduct of the Jordan Hejaz Railway Corporation.'],
  'basic_page' => ['', '',
    'صفحة على موقع مؤسسة الخط الحديدي الحجازي الأردني.',
    'A page on the Jordan Hejaz Railway Corporation website.'],
  'complaints' => ['الشكاوى والاقتراحات', 'Complaints and Suggestions',
    'تقديم شكوى أو اقتراح إلى مؤسسة الخط الحديدي الحجازي الأردني.',
    'Submit a complaint or suggestion to the Jordan Hejaz Railway Corporation.'],
];

$apply = in_array('--apply', $_SERVER['argv'] ?? [], TRUE);
echo $apply ? "Mode: APPLY\n" : "Mode: DRY-RUN (no changes). Pass --apply to save.\n";

$etm = \Drupal::entityTypeManager();
$bundles = \Drupal::service('entity_type.bundle.info')->getBundleInfo('node');
echo "Node content types on this site:\n";
foreach ($bundles as $id => $info) {
  $n = $etm->getStorage('node')->getQuery()->accessCheck(FALSE)->condition('type', $id)->count()->execute();
  $mark = isset($PAGES[$id]) ? '  [page bundle]' : '';
  echo "  - $id ($n nodes)$mark\n";
}

$storage = FieldStorageConfig::loadByName('node', 'field_meta_tags');
if (!$storage) {
  echo $apply ? "[NEW] field storage field_meta_tags\n" : "[DRY] would create field storage field_meta_tags\n";
  if ($apply) {
    FieldStorageConfig::create([
      'field_name' => 'field_meta_tags',
      'entity_type' => 'node',
      'type' => 'metatag',
      'cardinality' => 1,
      'translatable' => TRUE,
    ])->save();
  }
} else {
  echo "[REUSE] field storage field_meta_tags\n";
  if (!$storage->isTranslatable()) {
    echo "[WARN] field storage is not translatable. It will be left as-is so existing data is not rebuilt.\n";
  }
}

$clean = function ($html) {
  $text = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags((string) $html), ENT_QUOTES, 'UTF-8')));
  if ($text === '') {
    return '';
  }
  if (mb_strlen($text) > 155) {
    return rtrim(mb_substr($text, 0, 152), " ,.;:-") . '…';
  }
  return $text;
};

$firstText = function ($node) use ($clean) {
  foreach (['field_brief', 'field_summary', 'field_body', 'field_body1', 'body', 'field_description'] as $field_name) {
    if ($node->hasField($field_name) && !$node->get($field_name)->isEmpty()) {
      $value = $node->get($field_name)->value ?? '';
      $text = $clean($value);
      if ($text !== '') {
        return $text;
      }
    }
  }
  return '';
};

$mode = NULL;
$setMeta = function ($entity, array $tags) use (&$mode, $apply) {
  $try = $mode ? [$mode] : ['json', 'serialize'];
  foreach ($try as $format) {
    $stored = $format === 'serialize'
      ? serialize($tags)
      : json_encode($tags, JSON_UNESCAPED_UNICODE);
    $entity->set('field_meta_tags', $stored);
    try {
      $read = \Drupal::service('metatag.manager')->tagsFromEntity($entity);
      if (!empty($read['title']) && $read['title'] === $tags['title']) {
        $mode = $format;
        return TRUE;
      }
    } catch (\Throwable $e) {
      // Try the other storage format.
    }
  }
  if (!$apply) {
    $entity->set('field_meta_tags', NULL);
  }
  return FALSE;
};

$hasEditorValue = function ($entity) {
  if (!$entity->hasField('field_meta_tags') || $entity->get('field_meta_tags')->isEmpty()) {
    return FALSE;
  }
  try {
    $read = \Drupal::service('metatag.manager')->tagsFromEntity($entity);
  } catch (\Throwable $e) {
    return FALSE;
  }
  return trim((string) ($read['title'] ?? '')) !== '' || trim((string) ($read['description'] ?? '')) !== '';
};

$seeded = 0;
$kept = 0;
$skipped_unpublished = 0;
$failed = 0;

foreach ($PAGES as $bundle => $copy) {
  if (!isset($bundles[$bundle])) {
    echo "[SKIP] $bundle (no such content type)\n";
    continue;
  }
  [$title_ar, $title_en, $desc_ar, $desc_en] = $copy;

  $instance = FieldConfig::loadByName('node', $bundle, 'field_meta_tags');
  if (!$instance) {
    echo $apply ? "[NEW] field on $bundle\n" : "[DRY] would add field on $bundle\n";
    if ($apply) {
      FieldConfig::create([
        'field_name' => 'field_meta_tags',
        'entity_type' => 'node',
        'bundle' => $bundle,
        'label' => 'Meta tags',
        'translatable' => TRUE,
      ])->save();
    }
  } else {
    echo "[REUSE] field on $bundle\n";
  }

  if ($apply) {
    $form = \Drupal::service('entity_display.repository')->getFormDisplay('node', $bundle);
    if ($form && !$form->getComponent('field_meta_tags')) {
      $form->setComponent('field_meta_tags', [
        'type' => 'metatag_firehose',
        'weight' => 99,
      ])->save();
      echo "[NEW] widget on $bundle\n";
    }
  }

  $ids = $etm->getStorage('node')->getQuery()
    ->accessCheck(FALSE)
    ->condition('type', $bundle)
    ->execute();
  $nodes = $etm->getStorage('node')->loadMultiple($ids);

  foreach ($nodes as $node) {
    if (!$node->isPublished()) {
      $skipped_unpublished++;
      continue;
    }
    foreach (array_keys($node->getTranslationLanguages()) as $langcode) {
      $entity = $node->getTranslation($langcode);
      if ($hasEditorValue($entity)) {
        $kept++;
        echo "  [KEEP] node {$node->id()} ($langcode)\n";
        continue;
      }
      if (!$apply && !$entity->hasField('field_meta_tags')) {
        $seeded++;
        echo "  [DRY] would seed node {$node->id()} ($langcode)\n";
        continue;
      }

      $arabic = $langcode !== 'en';
      $site = $arabic ? $SITE_AR : $SITE_EN;
      $page = $arabic ? $title_ar : $title_en;
      if ($page === '') {
        $page = $entity->label();
      }
      $title = $page . ' | ' . $site;
      $description = $firstText($entity) ?: ($arabic ? $desc_ar : $desc_en);
      $tags = [
        'title' => $title,
        'description' => $description,
        'canonical_url' => '[node:url]',
        'og_type' => ($bundle === 'media_center') ? 'article' : 'website',
        'og_site_name' => $site,
        'og_title' => $title,
        'og_description' => $description,
        'og_url' => '[node:url]',
        'og_locale' => $arabic ? 'ar_JO' : 'en_US',
        'twitter_cards_type' => 'summary_large_image',
        'twitter_cards_title' => $title,
        'twitter_cards_description' => $description,
      ];

      if (!$apply) {
        $seeded++;
        echo "  [DRY] would seed node {$node->id()} ($langcode)\n";
        continue;
      }

      if ($setMeta($entity, $tags)) {
        $entity->setNewRevision(FALSE);
        $entity->save();
        $seeded++;
        echo "  [SEED] node {$node->id()} ($langcode)\n";
      } else {
        $failed++;
        echo "  [FAIL] node {$node->id()} ($langcode)\n";
      }
    }
  }
}

if ($apply) {
  drupal_flush_all_caches();
}

echo "Done. seeded=$seeded kept=$kept unpublished_nodes=$skipped_unpublished failed=$failed format=" . ($mode ?: 'n/a') . "\n";
