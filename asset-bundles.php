<?php
/**
 * AVESTA — asset-bundles.php
 *
 * Which stylesheets and scripts each page needs, and in what order.
 *
 * The reason this file exists, measured on the live site on 29 November 2026,
 * loading the home page on a cold cache at phone width:
 *
 *     cold    ttfb 547ms   first paint 1284ms   load 1523ms   22 requests
 *     warm    ttfb 194ms   first paint  252ms   load  249ms   21 cached
 *
 * Six times faster once the files are cached, on the same connection and the
 * same markup. So almost none of that 1284ms was bandwidth — the page weighs
 * 134KB — and almost all of it was the cost of asking for 22 separate files.
 * The slowest were the smallest: responsive.css took 1160ms to deliver 2KB,
 * artwork.js 1042ms to deliver 1KB. A round trip costs the same whether it
 * carries one kilobyte or thirty.
 *
 * So the files are concatenated, in the order listed here, into one stylesheet
 * and one script per page. scripts/build-bundles.mjs writes them, and
 * scripts/check-bundles.mjs fails the build if a bundle no longer matches its
 * parts — the bundle is committed to the repository, because Hostinger deploys
 * by pulling the repository and runs no build of its own.
 *
 * ORDER IS THE CONTRACT. CSS here is a cascade: moving responsive.css above
 * styles.css silently changes the page. Add a file where it belongs in the
 * sequence, not at the end.
 *
 * ONLY CLASSIC SCRIPTS GO IN A JS BUNDLE. app.js and assistant.js are ES
 * modules with their own imports and must stay as separate <script type=
 * "module"> tags; concatenating a module with an IIFE produces neither.
 */
declare(strict_types=1);

require_once __DIR__ . '/asset-version.php';

/**
 * The bundles, by name. Each page asks for its own.
 *
 * A file may appear in several bundles: it is cached per bundle, and one
 * request for a page that needs it beats four requests for pages that do not.
 */
function av_bundles(): array
{
    return [
        // The public landing page: the worst offender at 22 requests.
        'home' => [
            'css' => [
                'device-base.css',      // element baseline, must come first
                'stack-table.css',      // phone table layout
                'styles.css',           // the site
                'responsive.css',
                'motion-safe.css',
                'backdrop.css',
                'showcase.css',
                'artwork.css',
            ],
            'js' => [
                'device-layout.js',
                'motion-safe.js',
                'showcase.js',
                'artwork.js',
            ],
        ],

        /* Five pages load some stylesheets BEFORE their own big inline
         * <style> block and the rest AFTER it, and the ones after are there
         * to win the cascade — responsive.css exists to override what the
         * page just declared. Collapsing both halves into one tag at the top
         * silently inverts that, which is a change you cannot see in a diff
         * and can only see on the page. So those pages take two bundles, one
         * on each side of their inline styles, and the order survives.
         *
         * The script bundle is deferred and can sit anywhere. */
        'portal-head' => [
            'css' => ['device-base.css', 'stack-table.css'],
            'js'  => ['device-layout.js', 'tour.js'],
        ],
        'portal-tail' => [
            'css' => ['responsive.css', 'tour.css'],
        ],

        'admin-head' => [
            'css' => ['device-base.css', 'stack-table.css'],
            'js'  => ['device-layout.js'],
        ],
        'admin-tail' => [
            'css' => ['responsive.css', 'sitewide-motion.css'],
        ],

        // The software hub. software-hub.css opens with an @import, which is
        // only valid at the top of a stylesheet; the builder hoists it.
        'downloads' => [
            'css' => ['device-base.css', 'stack-table.css', 'software-hub.css', 'sitewide-motion.css', 'backdrop.css'],
            'js'  => ['device-layout.js', 'software-tabs.js'],
        ],

        // Sign-in and password recovery.
        'account-head' => [
            'css' => ['device-base.css', 'stack-table.css'],
            'js'  => ['device-layout.js'],
        ],
        'account-tail' => [
            'css' => ['responsive.css', 'sitewide-motion.css'],
        ],

        // The legal and rates documents, which carry their own <style>.
        'legal-head' => [
            'css' => ['device-base.css', 'stack-table.css'],
            'js'  => ['device-layout.js'],
        ],
        'legal-tail' => [
            'css' => ['responsive.css'],
        ],
    ];
}

/** The bundle file's own path, e.g. /assets/avesta/b-home.css */
function av_bundle_path(string $name, string $kind): string
{
    return '/assets/avesta/b-' . $name . '.' . $kind;
}

/**
 * The <link> tag for a bundle, cache-busted by the bundle's own contents.
 *
 * Falls back to the individual files when the bundle has not been built, so a
 * working tree without a build step still renders a correct page rather than
 * an unstyled one.
 */
function av_bundle_css(string $name): string
{
    $bundles = av_bundles();
    $path = av_bundle_path($name, 'css');
    if (is_file(__DIR__ . $path)) {
        return '<link rel="stylesheet" href="' . av_asset($path) . '">';
    }
    $out = '';
    foreach (($bundles[$name]['css'] ?? []) as $file) {
        $out .= '<link rel="stylesheet" href="' . av_asset('/assets/avesta/' . $file) . '">' . "\n";
    }
    return $out;
}

/** The <script> tag for a bundle. Deferred, as every part of it was. */
function av_bundle_js(string $name): string
{
    $bundles = av_bundles();
    $path = av_bundle_path($name, 'js');
    if (is_file(__DIR__ . $path)) {
        return '<script src="' . av_asset($path) . '" defer></script>';
    }
    $out = '';
    foreach (($bundles[$name]['js'] ?? []) as $file) {
        $out .= '<script src="' . av_asset('/assets/avesta/' . $file) . '" defer></script>' . "\n";
    }
    return $out;
}
