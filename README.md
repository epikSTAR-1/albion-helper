# Albion Helper

Free, open-source market helper for **Albion Online** (Europe server, Windows).
It compares market prices and shows what to haul, flip or craft, and how much you can expect to earn.

**[⬇ Download the latest version](https://github.com/epikSTAR-1/albion-helper/releases/latest)** · [Video, 20 seconds](https://youtube.com/shorts/330K6yMPIeg) · [Українською ↓](#українською)

![Transport tab: what to buy in one city and sell in another](docs/transport.png)

## What it does

- **Transport / Trip:** what to buy in one city and sell in another. Takes your budget, bag, mount and pie into account.
- **Black Market:** what to buy in the cities and sell in Caerleon, with a two-week price trend.
- **Crafting:** what is profitable to craft, including quality, focus and your masteries.
- **Cheap gear:** items listed far below their usual price.
- **Watchlist:** a sound and a notification when a price reaches your target.
- **My bank:** what in your bank is worth selling, and where.
- **My orders / Trade journal:** whether you have been outbid, and how much you really earned.

The interface is in English and Ukrainian (⚙ Settings).

<details>
<summary>More screenshots: Black Market and Crafting</summary>

![Black Market tab](docs/black-market.png)

![Crafting tab](docs/crafting.png)

</details>

## Install

1. Download `AlbionHelper.zip` from [Releases](https://github.com/epikSTAR-1/albion-helper/releases/latest) and unpack it anywhere.
2. Run `AlbionHelper.exe`. The file is not code-signed, so Windows SmartScreen may show a warning.
3. If you don't have [Npcap](https://npcap.com/), the app offers to download its official installer from npcap.com and start it.

Then open the Transport tab and press **Search**. To fill "My bank", open your bank in the game. When a new version is out, an "Update" button appears in the app.

## Is it safe?

**What it reads.** Npcap lets the app see network packets on your PC. The app filters for Albion's game ports and reads your bank, orders, trade mails and masteries from them. [Albion Data Client](https://www.albion-online-data.com/) and [Statistics Analysis Tool](https://github.com/Triky313/AlbionOnline-StatisticsAnalysis) work in a similar way.

**What it does not do.** It does not change game files or traffic, does not click or trade for you, and draws nothing over the game.

**Your data.** Bank, orders, journal and settings stay on your PC in `%LOCALAPPDATA%\AlbionHelper`. The app does not upload them.

**What it connects to.** Albion Online Data Project (prices), render.albiononline.com (icons), GitHub (item list and updates) and npcap.com (only if you install Npcap from the app).

**The honest part.** This is an unofficial fan project. Sandbox Interactive has not reviewed or approved it, so nobody can promise you zero risk. The full source is here: read it, or build the app yourself.

## Good to know

- Prices come from players through the Albion Online Data Project, so some are hours old. The table shows how old a price is, or marks it as an average. Check it in the game before you buy a lot.
- Profit is an estimate, not a guarantee.
- Only the Europe server is supported.

Found a bug or have an idea? [Open an issue](https://github.com/epikSTAR-1/albion-helper/issues).

## Build from source

Requirements: Windows, .NET 10 SDK.

1. Download the source of [Statistics Analysis Tool v10.1.0](https://github.com/Triky313/AlbionOnline-StatisticsAnalysis/releases/tag/v10.1.0)
   and unpack it to `src/sat/AlbionOnline-StatisticsAnalysis-10.1.0/`.
2. Run `helper/publish.ps1`. It produces `AlbionHelper/` and `AlbionHelper.zip`.

`market.html` also works in a plain browser (without the bank, orders and game-data features).

## Українською

Безкоштовний помічник для ринку **Albion Online** (сервер Європа, Windows). Порівнює ціни й показує, що вигідно возити, перепродавати чи крафтити.

**Що вміє**

- **Перевезення / Рейс:** що купити в одному місті й продати в іншому. Враховує бюджет, сумку, маунта й пиріг.
- **Чорний ринок:** що купити в містах і здати в Caerleon, з трендом ціни за два тижні.
- **Крафт:** що вигідно крафтити з урахуванням якості, фокусу й мастерок.
- **Дешеві топ-речі:** речі, виставлені набагато дешевше за звичайну ціну.
- **Стеження:** звук і повідомлення, коли ціна стала вигідною.
- **Мій склад:** що з твого банку вигідно продати і де.
- **Мої ордери / Журнал угод:** чи тебе не перебили і скільки ти реально заробив.

**Як встановити**

1. Завантаж `AlbionHelper.zip` з [Releases](https://github.com/epikSTAR-1/albion-helper/releases/latest) і розпакуй будь-куди.
2. Запусти `AlbionHelper.exe`. Файл не має цифрового підпису, тому Windows може показати попередження.
3. Якщо немає Npcap, програма запропонує завантажити офіційний інсталятор з npcap.com.
4. Українська мова вмикається в ⚙ Settings.

**Чи безпечно це**

Програма лише читає мережевий трафік гри. Вона нічого не змінює в грі, не натискає за тебе і нічого не показує поверх гри. Банк, ордери й журнал зберігаються тільки на твоєму ПК у `%LOCALAPPDATA%\AlbionHelper`.
Це неофіційний фанатський проєкт. Sandbox Interactive його не перевіряла й не схвалювала, тому нульового ризику ніхто пообіцяти не може. Увесь код відкритий.

## License

GPL-3.0. See [LICENSE](LICENSE) and [helper/NOTICE.md](helper/NOTICE.md). Packet parsing comes from Statistics Analysis Tool by Triky313.
Albion Online is a trademark of Sandbox Interactive GmbH. This project is not affiliated with or endorsed by Sandbox Interactive.
