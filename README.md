# Travinki

Travinki is a fibre-optic light installation for outdoor spaces. Each fibre rises from the ground like a blade of grass. As light moves from one blade to the next, a path or a patch of open ground comes into view.

This interactive demo shows one way to plant a clearing with these fibres. Follow a pulse through the grass, switch on snow to see how the same lights read in winter, or change the music and watch a different pattern emerge.

**[Русский](https://2fairy.github.io/travinki/ru/?lang=ru) · [English](https://2fairy.github.io/travinki/ru/?lang=en)**

[Короткая ссылка на ту же демку](https://travinki-demo.pages.dev/)

## Run locally

From the repository root, run `python3 -m http.server 8767` and open [the demo](http://localhost:8767/music.html). Press Play to start the music.

## Publishing

Push updates to `main` to publish the demo on GitHub Pages. The former Cloudflare address redirects visitors to the live demo.

## Стабильная демка v1.0.0

Десять полян, генеративный стереоэмбиент, снег и независимая смена камеры, музыки и светового рисунка. В этой версии восстановлена тёмная ночная подсветка грунта и крон. Каталог проверенных траекторий пересчитан для текущего леса. Интерфейс отслеживает изменения текста для перевода только при включённом английском языке.

![Ночная поляна в работающей демке](docs/clearing.jpg)

![Зимняя версия инсталляции](docs/winter.jpg)

[Какие данные использует демка и что видит хостинг](docs/privacy.md) · [Релиз и известные ограничения](https://github.com/2fairy/travinki/releases/tag/v1.0.0)
