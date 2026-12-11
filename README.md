# Travinki · Травинки

Travinki is an interactive audiovisual forest inspired by fibre-optic light ribbons. In this browser demo, each fibre looks like a blade of grass. Music sends patches of light across ten virtual clearings. The scene lets light artists and creative coders explore how a pattern might feel outdoors, from a single glowing tip to a wave moving between the trees.

**[Play the demo in English](https://2fairy.github.io/travinki/ru/?lang=en) · [Открыть демо на русском](https://2fairy.github.io/travinki/ru/?lang=ru)**

![A night clearing lit by fibre-optic grass in the Travinki browser demo](docs/clearing.jpg)

## Explore the forest

Press **Play** to start the generative ambient soundtrack. Follow one pulse from the foreground to the trees. Try another light pattern with the same music, switch clearings, or turn on snow to see how a brighter ground changes the shape of the light.

## TouchDesigner preview

For artists working with TouchDesigner, the repository includes a local preview toolkit. The [TouchDesigner ZIP](https://github.com/2fairy/travinki/raw/refs/heads/main/touchdesigner.zip) contains two Python scripts. In a new TouchDesigner project, follow the Textport example at the top of `build_project.py` and use the folder containing both extracted scripts. The builder creates a Web Server DAT and its callbacks at `ws://127.0.0.1:9980`. This setup is for previewing data locally. Physical LED output requires a separate hardware setup.

## Run locally

From the repository root, run `python3 -m http.server 8767 --bind 127.0.0.1`, then open [the local forest](http://127.0.0.1:8767/music.html) and press **Play**.

## О проекте

«Травинки» — интерактивный лес в браузере. В его основе — настоящие оптоволоконные ленты, похожие на траву. В цифровой сцене можно попробовать, как свет пройдёт через поляну под музыку и как изменится рисунок, если включить снег или выбрать другой ракурс. Для экспериментов с TouchDesigner выше есть архив со скриптами локального предпросмотра.

![The same lighting material against snow in the winter scene](docs/winter.jpg)

[Release notes and known limitations (v1.0.0)](https://github.com/2fairy/travinki/releases/tag/v1.0.0) · [Privacy](docs/privacy.md)
