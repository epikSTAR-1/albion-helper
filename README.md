# Albion Helper

Free market helper for **Albion Online** (Europe server). Desktop app with a built-in market tool.

**Download:** [Releases](https://github.com/epikSTAR-1/albion-helper/releases) → `AlbionHelper.zip`, unpack anywhere, run `AlbionHelper.exe`.
Needs [Npcap](https://npcap.com/#download): if it is missing, the app downloads the official installer from npcap.com and starts it (Npcap's license does not allow bundling it). The app updates itself.

## Що вміє

- **Перевезення / Рейс:** що купити в одному місті й продати в іншому. Враховує бюджет, вагу, сумку, маунта й пиріг.
- **Чорний ринок:** що купити на ринку й здати на чорний ринок у Caerleon.
- **Дешеві топ-речі:** речі, виставлені набагато дешевше за звичайну ціну.
- **Мій склад:** що з твого банку вигідно продати і де. Склад записується сам, коли відкриваєш банк у грі.
- **Крафт:** що вигідно крафтити з урахуванням якості, фокусу й мастерок. Мастерки програма читає з гри сама.
- **Стеження:** звук і повідомлення, коли ціна стала вигідною.
- **Мої ордери / Журнал угод:** чи тебе не перебили і скільки ти реально заробив.

Програма тільки **читає** мережевий трафік гри (як Albion Data Client і Statistics Analysis Tool). Вона нічого не змінює в грі, нічого не натискає за тебе і нічого не показує поверх гри.
Особисті дані зберігаються тільки в `%LOCALAPPDATA%\AlbionHelper`.

## Build

Requirements: Windows, .NET 10 SDK.

1. Download the source of [Statistics Analysis Tool v10.1.0](https://github.com/Triky313/AlbionOnline-StatisticsAnalysis/releases/tag/v10.1.0)
   and unpack it to `src/sat/AlbionOnline-StatisticsAnalysis-10.1.0/`.
2. Run `helper/publish.ps1`. It produces `AlbionHelper/` and `AlbionHelper.zip`.

`market.html` also works in a plain browser (without the bank, orders and game-data features).

## License

GPL-3.0. See [LICENSE](LICENSE) and [helper/NOTICE.md](helper/NOTICE.md).
