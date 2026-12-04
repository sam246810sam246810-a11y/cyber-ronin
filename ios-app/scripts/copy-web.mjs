// 把 prototype/ 的遊戲複製到 www/（App 內建的網頁）。ui/src 是打包圖包用的原始圖，不放進 App。
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', '..', 'prototype'), out = join(here, '..', 'www');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
cpSync(src, out, { recursive: true, filter: p => !relative(src, p).split(sep).join('/').startsWith('ui/src') });
console.log('copied game to', out);
// 遊戲檔在 claude.ai 會被自動包上 <!doctype>、編碼和 viewport；App 裡要自己補上，不然會變成怪異模式、字會亂碼、畫面縮成桌機寬
import { readFileSync, writeFileSync } from 'node:fs';
const page = join(out, 'index.html');
writeFileSync(page, '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">' +
  '<meta name="format-detection" content="telephone=no">\n' + readFileSync(page, 'utf8'));
console.log('added page head');
