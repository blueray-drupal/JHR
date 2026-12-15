<?php

/**
 * add_news_rss_view.php — JHR news RSS.
 *
 * Updates the existing view jhr_news_rss. The feed display does not inherit
 * the row plugin or the pager from the default display, so an earlier version
 * of this script left the feed on core's empty rss_fields mapping and the
 * "some" pager default of 10 items. Empty link fields are turned into the
 * backend front page by RssFields::getAbsoluteUrl().
 *
 * This version writes those settings onto the feed display itself, renders
 * each item title, summary, RFC 2822 publication date, and a public
 * /news/<UUID> link, and installs a small module that keeps that absolute
 * URL intact and sets the feed language to ar.
 *
 * Dry-run is the default. Nothing is saved until --apply.
 *
 *   cd ~/public_html/backend/install-dir
 *   php -l add_news_rss_view.php
 *   md5sum add_news_rss_view.php
 *   vendor/bin/drush php:script add_news_rss_view.php
 *   vendor/bin/drush php:script add_news_rss_view.php -- --apply --base=http://jhr.com.dedi8785.your-server.de
 *
 * The frontend /rss.xml proxy reads /jhr-news/rss.xml on this site.
 */

use Drupal\views\Entity\View;
use Drupal\views\Views;

$default_base = 'http://jhr.com.dedi8785.your-server.de';
$apply = FALSE;
$base = $default_base;

foreach ($_SERVER['argv'] ?? [] as $arg) {
  if ($arg === '--apply') {
    $apply = TRUE;
  }
  elseif (str_starts_with($arg, '--base=')) {
    $base = substr($arg, 7);
  }
}

$base = rtrim(trim($base), '/');
if (!preg_match('#^https?://[^/]+$#', $base)) {
  throw new \InvalidArgumentException('Pass --base as an origin without a path, for example --base=http://jhr.com.dedi8785.your-server.de');
}

if (!\Drupal::moduleHandler()->moduleExists('views') || !\Drupal::moduleHandler()->moduleExists('node')) {
  throw new \RuntimeException('The views and node modules must be enabled.');
}
if (!\Drupal::moduleHandler()->moduleExists('datetime')) {
  throw new \RuntimeException('The datetime module must be enabled because field_date is the publication date.');
}

$classification = 'field_media_center_classificatio';
$date_field = 'field_date';
$body_field = 'field_body';
foreach ([$classification, $date_field, $body_field] as $field_name) {
  $storage = \Drupal::entityTypeManager()->getStorage('field_storage_config')->load("node.$field_name");
  if (!$storage) {
    throw new \RuntimeException("Missing field storage node.$field_name.");
  }
}

$count = (int) \Drupal::entityQuery('node')
  ->condition('type', 'media_center')
  ->condition('status', 1)
  ->condition('langcode', 'ar')
  ->condition($classification, 'news')
  ->accessCheck(FALSE)
  ->count()
  ->execute();

$sample_ids = \Drupal::entityQuery('node')
  ->condition('type', 'media_center')
  ->condition('status', 1)
  ->condition('langcode', 'ar')
  ->condition($classification, 'news')
  ->sort($date_field, 'DESC')
  ->sort('created', 'DESC')
  ->range(0, 3)
  ->accessCheck(FALSE)
  ->execute();

$expected = min(50, $count);

print "JHR news RSS\n";
print "Mode: " . ($apply ? 'APPLY' : 'DRY-RUN') . "\n";
print "Frontend origin: $base\n";
print "Drupal path: /jhr-news/rss.xml\n";
print "Matching published Arabic news: $count\n";
print "Feed display items: $expected\n";
print "The feed display keeps its own row plugin and pager. Core's feed pager defaults to 10.\n";
print "The news classification filter must use the list_field operator 'or'. Operator '=' is ignored, so conferences and events were included.\n";

$nodes = \Drupal::entityTypeManager()->getStorage('node')->loadMultiple($sample_ids);
foreach ($nodes as $node) {
  if ($node->language()->getId() !== 'ar' && $node->hasTranslation('ar')) {
    $node = $node->getTranslation('ar');
  }
  $uuid = $node->uuid();
  $date = $node->get($date_field)->value ?: '';
  print "- {$node->label()} | $date | $base/news/$uuid\n";
}

if (!$apply) {
  print "Dry-run only. Re-run with --apply to update view jhr_news_rss.\n";
  return;
}

$module_dir = DRUPAL_ROOT . '/modules/custom/jhr_news_rss';
if (!is_dir($module_dir . '/src/Plugin/views/row') && !mkdir($module_dir . '/src/Plugin/views/row', 0755, TRUE) && !is_dir($module_dir . '/src/Plugin/views/row')) {
  throw new \RuntimeException("Cannot create $module_dir.");
}

$module_file = $module_dir . '/jhr_news_rss.module';
$info_file = $module_dir . '/jhr_news_rss.info.yml';
$class_file = $module_dir . '/src/Plugin/views/row/JhrRssFields.php';

file_put_contents($info_file, <<<'YAML'
name: 'JHR news RSS'
type: module
description: 'Keeps news RSS links on the public site and sets the feed language to Arabic.'
core_version_requirement: ^11
package: JHR
YAML);

file_put_contents($module_file, <<<'PHP'
<?php

/**
 * @file
 * Public links and Arabic language for the JHR news RSS feed.
 */

/**
 * Returns the public site origin used in RSS item links.
 */
function jhr_news_rss_frontend_base(): string {
  $base = \Drupal::state()->get('jhr_news_rss.frontend_base', 'http://jhr.com.dedi8785.your-server.de');
  return rtrim((string) $base, '/');
}

/**
 * Rewrites a rendered news path to the public /news/<UUID> URL.
 */
function jhr_news_rss_public_item_url(string $value): string {
  $value = html_entity_decode(trim(strip_tags($value)), ENT_QUOTES | ENT_HTML5, 'UTF-8');
  if (preg_match('#/news/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})#', $value, $matches)) {
    return jhr_news_rss_frontend_base() . '/news/' . $matches[1];
  }
  return $value;
}

/**
 * Implements hook_preprocess_views_view_rss().
 */
function jhr_news_rss_preprocess_views_view_rss(array &$variables): void {
  $view = $variables['view'] ?? NULL;
  if (!$view || $view->id() !== 'jhr_news_rss') {
    return;
  }
  $variables['langcode'] = 'ar';
  $variables['link'] = jhr_news_rss_frontend_base() . '/news';
}

/**
 * Implements hook_preprocess_views_view_row_rss().
 */
function jhr_news_rss_preprocess_views_view_row_rss(array &$variables): void {
  $view = $variables['view'] ?? NULL;
  if (!$view || $view->id() !== 'jhr_news_rss') {
    return;
  }
  if (isset($variables['link'])) {
    $variables['link'] = jhr_news_rss_public_item_url((string) $variables['link']);
  }
  if (!empty($variables['item_elements']) && is_array($variables['item_elements'])) {
    foreach ($variables['item_elements'] as &$element) {
      if (($element['key'] ?? '') === 'guid' && isset($element['value'])) {
        $element['value'] = jhr_news_rss_public_item_url((string) $element['value']);
      }
    }
    unset($element);
  }
}
PHP);

file_put_contents($class_file, <<<'PHP'
<?php

namespace Drupal\jhr_news_rss\Plugin\views\row;

use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\views\Attribute\ViewsRow;
use Drupal\views\Plugin\views\row\RssFields;

/**
 * RSS item fields that keep an absolute public URL.
 *
 * Core turns any value that does not start with "/" into an internal path,
 * so an absolute frontend link would be rewritten to the backend front page.
 */
#[ViewsRow(
  id: 'jhr_rss_fields',
  title: new TranslatableMarkup('JHR RSS fields'),
  help: new TranslatableMarkup('RSS items with public frontend links.'),
  theme: 'views_view_row_rss',
  display_types: ['feed']
)]
class JhrRssFields extends RssFields {

  /**
   * {@inheritdoc}
   */
  public function render($row) {
    $build = parent::render($row);
    $published = $this->rssPublicationDate($row);
    if (isset($build['#row']->elements) && is_array($build['#row']->elements)) {
      foreach ($build['#row']->elements as &$element) {
        if (($element['key'] ?? '') === 'pubDate') {
          $element['value'] = $published;
        }
      }
      unset($element);
    }
    return $build;
  }

  /**
   * {@inheritdoc}
   */
  protected function getAbsoluteUrl($url_string) {
    $url_string = html_entity_decode(trim(strip_tags((string) $url_string)), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    if (preg_match('#^https?://#i', $url_string)) {
      return $url_string;
    }
    return parent::getAbsoluteUrl($url_string);
  }

  /**
   * Builds an RFC 822 publication date from the news node's raw field.
   */
  protected function rssPublicationDate($row): string {
    $node = $row->_entity ?? NULL;
    if (!$node && !empty($row->nid)) {
      $node = \Drupal\node\Entity\Node::load($row->nid);
    }
    if ($node && $node->hasTranslation('ar')) {
      $node = $node->getTranslation('ar');
    }

    $timestamp = 0;
    if ($node && $node->hasField('field_date') && !$node->get('field_date')->isEmpty()) {
      $raw = trim((string) $node->get('field_date')->value);
      if (preg_match('/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}):(\d{2}))?/', $raw, $matches)) {
        $year = (int) $matches[1];
        $month = (int) $matches[2];
        $day = (int) $matches[3];
        $hour = isset($matches[4]) ? (int) $matches[4] : 12;
        $minute = isset($matches[5]) ? (int) $matches[5] : 0;
        $second = isset($matches[6]) ? (int) $matches[6] : 0;
        if (checkdate($month, $day, $year)) {
          $timestamp = gmmktime($hour, $minute, $second, $month, $day, $year);
        }
      }
    }
    if ($timestamp <= 0 && $node && method_exists($node, 'getCreatedTime')) {
      $timestamp = (int) $node->getCreatedTime();
    }
    if ($timestamp <= 0) {
      return '';
    }
    return gmdate('D, d M Y H:i:s', $timestamp) . ' +0000';
  }

}
PHP);

if (function_exists('opcache_invalidate')) {
  opcache_invalidate($module_file, TRUE);
  opcache_invalidate($class_file, TRUE);
}

if (!\Drupal::moduleHandler()->moduleExists('jhr_news_rss')) {
  \Drupal::service('module_installer')->install(['jhr_news_rss']);
  print "Installed module jhr_news_rss.\n";
}
else {
  print "Module jhr_news_rss is already installed.\n";
}

\Drupal::state()->set('jhr_news_rss.frontend_base', $base);
\Drupal::service('plugin.manager.views.row')->clearCachedDefinitions();

if (!\Drupal::service('plugin.manager.views.row')->hasDefinition('jhr_rss_fields')) {
  drupal_flush_all_caches();
}

if (!\Drupal::service('plugin.manager.views.row')->hasDefinition('jhr_rss_fields')) {
  throw new \RuntimeException('The jhr_rss_fields row plugin is not visible in this process yet. Run the same --apply command once more.');
}

$plain = [
  'element_type' => '',
  'element_class' => '',
  'element_label_type' => '',
  'element_label_class' => '',
  'element_label_colon' => FALSE,
  'element_wrapper_type' => '',
  'element_wrapper_class' => '',
  'element_default_classes' => FALSE,
];

$link_text = $base . '/news/{{ uuid }}';
$fields = [
  'uuid' => [
    'id' => 'uuid',
    'table' => 'node',
    'field' => 'uuid',
    'plugin_id' => 'field',
    'entity_type' => 'node',
    'entity_field' => 'uuid',
    'label' => '',
    'exclude' => TRUE,
    'alter' => [],
  ] + $plain,
  'nothing' => [
    'id' => 'nothing',
    'table' => 'views',
    'field' => 'nothing',
    'plugin_id' => 'custom',
    'label' => '',
    'exclude' => TRUE,
    'alter' => [
      'alter_text' => TRUE,
      'text' => $link_text,
      'trim_whitespace' => TRUE,
    ],
  ] + $plain,
  'title' => [
    'id' => 'title',
    'table' => 'node_field_data',
    'field' => 'title',
    'plugin_id' => 'field',
    'entity_type' => 'node',
    'entity_field' => 'title',
    'label' => '',
    'exclude' => FALSE,
    'type' => 'string',
    'settings' => [
      'link_to_entity' => FALSE,
    ],
    'alter' => [
      'trim_whitespace' => TRUE,
    ],
  ] + $plain,
  $body_field => [
    'id' => $body_field,
    'table' => 'node__' . $body_field,
    'field' => $body_field,
    'plugin_id' => 'field',
    'entity_type' => 'node',
    'entity_field' => $body_field,
    'label' => '',
    'exclude' => FALSE,
    'type' => 'text_summary_or_trimmed',
    'settings' => [
      'trim_length' => 300,
    ],
    'alter' => [
      'strip_tags' => TRUE,
      'trim' => TRUE,
      'max_length' => 300,
      'word_boundary' => TRUE,
      'ellipsis' => TRUE,
      'trim_whitespace' => TRUE,
    ],
  ] + $plain,
  $date_field => [
    'id' => $date_field,
    'table' => 'node__' . $date_field,
    'field' => $date_field,
    'plugin_id' => 'field',
    'entity_type' => 'node',
    'entity_field' => $date_field,
    'label' => '',
    'exclude' => FALSE,
    'type' => 'datetime_custom',
    'settings' => [
      'timezone_override' => '',
      'date_format' => 'r',
    ],
    'alter' => [
      'trim_whitespace' => TRUE,
      'strip_tags' => TRUE,
    ],
  ] + $plain,
];

$filters = [
  'status' => [
    'id' => 'status',
    'table' => 'node_field_data',
    'field' => 'status',
    'plugin_id' => 'boolean',
    'entity_type' => 'node',
    'entity_field' => 'status',
    'value' => '1',
    'operator' => '=',
    'group' => 1,
  ],
  'type' => [
    'id' => 'type',
    'table' => 'node_field_data',
    'field' => 'type',
    'plugin_id' => 'bundle',
    'entity_type' => 'node',
    'entity_field' => 'type',
    'operator' => 'in',
    'value' => ['media_center' => 'media_center'],
    'group' => 1,
  ],
  'langcode' => [
    'id' => 'langcode',
    'table' => 'node_field_data',
    'field' => 'langcode',
    'plugin_id' => 'language',
    'entity_type' => 'node',
    'entity_field' => 'langcode',
    'operator' => 'in',
    'value' => ['ar' => 'ar'],
    'group' => 1,
  ],
  $classification . '_value' => [
    'id' => $classification . '_value',
    'table' => 'node__' . $classification,
    'field' => $classification . '_value',
    'plugin_id' => 'list_field',
    'operator' => 'or',
    'value' => ['news' => 'news'],
    'group' => 1,
    'reduce_duplicates' => TRUE,
  ],
];

$sorts = [
  $date_field . '_value' => [
    'id' => $date_field . '_value',
    'table' => 'node__' . $date_field,
    'field' => $date_field . '_value',
    'plugin_id' => 'datetime',
    'order' => 'DESC',
    'exposed' => FALSE,
    'granularity' => 'day',
  ],
  'created' => [
    'id' => 'created',
    'table' => 'node_field_data',
    'field' => 'created',
    'plugin_id' => 'date',
    'entity_type' => 'node',
    'entity_field' => 'created',
    'order' => 'DESC',
    'exposed' => FALSE,
    'granularity' => 'second',
  ],
];

$filter_groups = [
  'operator' => 'AND',
  'groups' => [1 => 'AND'],
];

$row_options = [
  'type' => 'jhr_rss_fields',
  'options' => [
    'title_field' => 'title',
    'link_field' => 'nothing',
    'description_field' => $body_field,
    'creator_field' => '',
    'date_field' => $date_field,
    'guid_field_options' => [
      'guid_field' => 'nothing',
      'guid_field_is_permalink' => TRUE,
    ],
  ],
];

$shared = [
  'title' => 'أخبار مؤسسة الخط الحديدي الحجازي الأردني',
  'rendering_language' => 'ar',
  'access' => [
    'type' => 'perm',
    'options' => ['perm' => 'access content'],
  ],
  'cache' => [
    'type' => 'tag',
    'options' => [],
  ],
  'query' => [
    'type' => 'views_query',
    'options' => ['disable_sql_rewrite' => FALSE],
  ],
  'exposed_form' => [
    'type' => 'basic',
    'options' => [],
  ],
  'pager' => [
    'type' => 'some',
    'options' => [
      'items_per_page' => 50,
      'offset' => 0,
    ],
  ],
  'fields' => $fields,
  'filters' => $filters,
  'filter_groups' => $filter_groups,
  'sorts' => $sorts,
  'header' => [],
  'footer' => [],
  'empty' => [],
  'relationships' => [],
  'arguments' => [],
  'display_extenders' => [],
];

$feed_defaults = [
  'title' => FALSE,
  'rendering_language' => FALSE,
  'access' => FALSE,
  'pager' => FALSE,
  'style' => FALSE,
  'row' => FALSE,
  'fields' => FALSE,
  'filters' => FALSE,
  'filter_groups' => FALSE,
  'sorts' => FALSE,
  'header' => FALSE,
  'footer' => FALSE,
  'empty' => FALSE,
  'relationships' => FALSE,
  'arguments' => FALSE,
];

$view = View::load('jhr_news_rss');
if (!$view) {
  $view = View::create([
    'id' => 'jhr_news_rss',
    'label' => 'JHR news RSS',
    'base_table' => 'node_field_data',
    'base_field' => 'nid',
    'status' => TRUE,
  ]);
  print "Creating view jhr_news_rss.\n";
}
else {
  print "Updating view jhr_news_rss.\n";
}

$view->set('base_table', 'node_field_data');
$view->set('base_field', 'nid');
$view->set('status', TRUE);
$view->set('display', [
  'default' => [
    'id' => 'default',
    'display_title' => 'Default',
    'display_plugin' => 'default',
    'position' => 0,
    'display_options' => $shared + [
      'style' => [
        'type' => 'default',
        'options' => [],
      ],
      'row' => [
        'type' => 'fields',
        'options' => [],
      ],
    ],
  ],
  'feed_1' => [
    'id' => 'feed_1',
    'display_title' => 'Feed',
    'display_plugin' => 'feed',
    'position' => 1,
    'display_options' => $shared + [
      'defaults' => $feed_defaults,
      'path' => 'jhr-news/rss.xml',
      'displays' => [],
      'sitename_title' => FALSE,
      'style' => [
        'type' => 'rss',
        'options' => [
          'description' => 'أخبار مؤسسة الخط الحديدي الحجازي الأردني',
        ],
      ],
      'row' => $row_options,
    ],
  ],
]);
$view->save();

$saved = View::load('jhr_news_rss');
$saved_feed = $saved->getDisplay('feed_1')['display_options'] ?? [];
$saved_row = $saved_feed['row']['type'] ?? '';
$saved_limit = $saved_feed['pager']['options']['items_per_page'] ?? '';
$saved_link_field = $saved_feed['row']['options']['link_field'] ?? '';
print "Saved feed row plugin: $saved_row\n";
print "Saved feed link field: $saved_link_field\n";
print "Saved feed items per page: $saved_limit\n";
if ($saved_row !== 'jhr_rss_fields' || (int) $saved_limit !== 50 || $saved_link_field !== 'nothing') {
  throw new \RuntimeException('The feed display did not keep the row plugin, link field, or 50-item limit.');
}
$saved_filters = $saved_feed['filters'] ?? [];
foreach (['status', 'type', 'langcode', $classification . '_value'] as $filter_id) {
  $filter = $saved_filters[$filter_id] ?? [];
  $saved_operator = $filter['operator'] ?? '';
  $saved_value = json_encode($filter['value'] ?? NULL, JSON_UNESCAPED_UNICODE);
  print "Saved filter $filter_id operator=$saved_operator value=$saved_value\n";
}
$saved_news = $saved_filters[$classification . '_value'] ?? [];
$news_operator = $saved_news['operator'] ?? 'or';
if ($news_operator !== 'or' || ($saved_news['value']['news'] ?? NULL) !== 'news') {
  throw new \RuntimeException('feed_1 did not keep the news classification filter.');
}
$bundle_operator = $saved_filters['type']['operator'] ?? 'in';
if ($bundle_operator !== 'in' || !isset($saved_filters['type']['value']['media_center'])) {
  throw new \RuntimeException('feed_1 did not keep the media_center bundle filter.');
}
$language_operator = $saved_filters['langcode']['operator'] ?? 'in';
if ($language_operator !== 'in' || !isset($saved_filters['langcode']['value']['ar'])) {
  throw new \RuntimeException('feed_1 did not keep the Arabic language filter.');
}
if ((string) ($saved_filters['status']['value'] ?? '') !== '1') {
  throw new \RuntimeException('feed_1 did not keep the published-status filter.');
}

Views::viewsData()->clear();
\Drupal::service('router.builder')->rebuild();
drupal_flush_all_caches();

if (!\Drupal::moduleHandler()->hasImplementations('preprocess_views_view_rss', 'jhr_news_rss')) {
  throw new \RuntimeException('The RSS language hook is not registered in this process yet. Run the same --apply command once more.');
}

$executable = Views::getView('jhr_news_rss');
if (!$executable || !$executable->setDisplay('feed_1')) {
  throw new \RuntimeException('The updated view could not be displayed.');
}
$executable->execute();
$result_count = count($executable->result);
print "Query rows: $result_count\n";
$query_problems = [];
foreach ($executable->result as $index => $row) {
  $node = $row->_entity ?? NULL;
  if (!$node && !empty($row->nid)) {
    $node = \Drupal\node\Entity\Node::load($row->nid);
  }
  if ($node && $node->hasTranslation('ar')) {
    $node = $node->getTranslation('ar');
  }
  $nid = $node ? $node->id() : '?';
  $bundle = $node ? $node->bundle() : '';
  $langcode = $node ? $node->language()->getId() : '';
  $published = $node ? $node->isPublished() : FALSE;
  $class_value = ($node && $node->hasField($classification)) ? (string) $node->get($classification)->value : '';
  $raw_date = ($node && $node->hasField($date_field) && !$node->get($date_field)->isEmpty()) ? (string) $node->get($date_field)->value : '';
  if ($index < 5) {
    print 'query ' . ($index + 1) . ": nid=$nid bundle=$bundle class=$class_value lang=$langcode published=" . ($published ? 'yes' : 'no') . " field_date=$raw_date\n";
  }
  if ($bundle !== 'media_center' || $class_value !== 'news' || $langcode !== 'ar' || !$published) {
    $query_problems[] = "nid $nid is bundle=$bundle class=$class_value lang=$langcode published=" . ($published ? 'yes' : 'no');
  }
}
if ($result_count !== $expected) {
  $query_problems[] = "query returned $result_count rows, expected $expected";
}
if ($query_problems) {
  throw new \RuntimeException("feed_1 query is not limited to published Arabic news:\n- " . implode("\n- ", $query_problems));
}

$build = $executable->render();
$xml = (string) \Drupal::service('renderer')->renderRoot($build);

$dom = new \DOMDocument();
if (!$dom->loadXML($xml)) {
  throw new \RuntimeException('The feed did not render as XML.');
}
$xpath = new \DOMXPath($dom);
$language = $xpath->evaluate('string(/rss/channel/language)');
$channel_link = $xpath->evaluate('string(/rss/channel/link)');
$items = $xpath->query('/rss/channel/item');
$item_count = $items instanceof \DOMNodeList ? $items->length : 0;

$problems = [];
if ($result_count !== $expected) {
  $problems[] = "query returned $result_count rows, expected $expected";
}
if ($item_count !== $expected) {
  $problems[] = "XML contains $item_count items, expected $expected";
}
if ($language !== 'ar') {
  $problems[] = "channel language is '$language', expected ar";
}
if ($channel_link !== $base . '/news') {
  $problems[] = "channel link is '$channel_link'";
}

$links = [];
$described = 0;
for ($i = 0; $i < $item_count; $i++) {
  $item = $items->item($i);
  $title = trim($xpath->evaluate('string(title)', $item));
  $link = trim($xpath->evaluate('string(link)', $item));
  $description = trim($xpath->evaluate('string(description)', $item));
  $pub_date = trim($xpath->evaluate('string(pubDate)', $item));
  $guid = trim($xpath->evaluate('string(guid)', $item));
  if ($i < 3) {
    print ($i + 1) . ". $title\n   $link\n   $pub_date\n";
  }
  if ($title === '') {
    $problems[] = 'item ' . ($i + 1) . ' has an empty title';
  }
  if (!preg_match('#^' . preg_quote($base, '#') . '/news/[0-9a-fA-F-]{36}$#', $link)) {
    $problems[] = 'item ' . ($i + 1) . " link is '$link'";
  }
  if ($guid !== $link) {
    $problems[] = 'item ' . ($i + 1) . ' guid does not match its link';
  }
  if (!preg_match('/^[A-Za-z]{3}, [0-9]{2} [A-Za-z]{3} [0-9]{4} [0-9]{2}:[0-9]{2}:[0-9]{2} [+-][0-9]{4}$/', $pub_date)) {
    $problems[] = 'item ' . ($i + 1) . " pubDate is '$pub_date'";
  }
  if ($description !== '') {
    $described++;
  }
  elseif ($i === 0) {
    $problems[] = 'the first item has an empty description';
  }
  $links[$link] = TRUE;
}
if ($item_count > 0 && count($links) !== $item_count) {
  $problems[] = 'item links are not unique';
}
if ($item_count > 0 && $described < $item_count) {
  print "Items with a description: $described of $item_count\n";
}

if ($problems) {
  print "RSS check failed:\n- " . implode("\n- ", $problems) . "\n";
  throw new \RuntimeException('The rendered feed does not match the required news RSS.');
}

print "RSS check passed: $item_count Arabic items, with title, description, date, and a unique public /news/<UUID> link.\n";
print "Confirm over HTTP:\n";
print "curl -sI http://backend.jhr.com.dedi8785.your-server.de/jhr-news/rss.xml\n";
