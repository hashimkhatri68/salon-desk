#!/usr/bin/env node
// Turns the Expo web export into an installable iPhone web app (PWA).
// Usage: node scripts/pwa.js <distDir> <baseUrl> <version>
const fs = require('fs');
const path = require('path');
const [dist, base = '', version = ''] = process.argv.slice(2);
if (!dist) { console.error('usage: pwa.js <distDir> <baseUrl> <version>'); process.exit(1); }

const manifest = {
  name: 'Salon24/7',
  short_name: 'Salon24/7',
  description: 'Ladies & gents salon management',
  id: `${base}/`,
  start_url: `${base}/`,
  scope: `${base}/`,
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#01072F',
  theme_color: '#0A1E52',
  icons: [
    { src: `${base}/pwa/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `${base}/pwa/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
};
fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(dist, 'version.txt'), version + '\n');

const SPLASH = `<link rel="apple-touch-startup-image" media="(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1320x2868.png">\n<link rel="apple-touch-startup-image" media="(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1206x2622.png">\n<link rel="apple-touch-startup-image" media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1290x2796.png">\n<link rel="apple-touch-startup-image" media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1179x2556.png">\n<link rel="apple-touch-startup-image" media="(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1284x2778.png">\n<link rel="apple-touch-startup-image" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1170x2532.png">\n<link rel="apple-touch-startup-image" media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1125x2436.png">\n<link rel="apple-touch-startup-image" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1242x2688.png">\n<link rel="apple-touch-startup-image" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="__BASE__/pwa/splash-828x1792.png">\n<link rel="apple-touch-startup-image" media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="__BASE__/pwa/splash-750x1334.png">\n<link rel="apple-touch-startup-image" media="(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="__BASE__/pwa/splash-1242x2208.png">\n<link rel="apple-touch-startup-image" media="(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="__BASE__/pwa/splash-640x1136.png">`;

const head = `
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Salon24/7">
<meta name="application-name" content="Salon24/7">
<meta name="theme-color" content="#F7F5EF">
<meta name="format-detection" content="telephone=no">
<meta name="salonqa-version" content="${version}">
<link rel="manifest" href="${base}/manifest.webmanifest">
<link rel="apple-touch-icon" href="${base}/pwa/icon-180.png">
<link rel="icon" type="image/png" sizes="32x32" href="${base}/pwa/favicon-32.png">
__SPLASH__
<style>html,body{background:#F7F5EF;overscroll-behavior:none}</style>
`.replace('__SPLASH__', SPLASH.replace(/__BASE__/g, base));

const file = path.join(dist, 'index.html');
let html = fs.readFileSync(file, 'utf8');
html = html.replace(/<title>[^<]*<\/title>/, '<title>Salon24/7</title>');
html = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">');
html = html.replace(/<link rel="icon"[^>]*>/g, '');
html = html.replace('</head>', head + '</head>');
fs.writeFileSync(file, html);
// GitHub Pages serves 404.html for unknown paths, so deep links still open the app.
fs.writeFileSync(path.join(dist, '404.html'), html);
console.log('PWA ready:', dist, base, version);
