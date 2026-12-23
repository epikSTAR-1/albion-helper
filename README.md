# Albion Helper

Free, open-source market helper for **Albion Online** (Europe, Americas and Asia servers, Windows).
It compares market prices and shows what to haul, flip or craft, and how much you can expect to earn.

**[⬇ Download the latest version](https://github.com/epikSTAR-1/albion-helper/releases/latest)** · [Video, 20 seconds](https://youtube.com/shorts/330K6yMPIeg) · [Українською ↓](#українською)

> This page is the only official download. Albion Helper has no radar, no bot and no overlay; "Albion helper" projects that promise those are cheats and have nothing to do with it.

![Transport tab: what to buy in one city and sell in another](docs/transport.png)

## What it does

- **Transport / Trip:** what to buy in one city and sell in another. Takes your budget, bag, mount and pie into account.
- **Round trip:** goods for the way there and for the way back, with silver per hour and a shopping checklist.
- **My trips:** what the plan promised and what really came out.
- **Reliability score:** every deal is marked reliable, medium or risky by price age, sales volume and distance from the usual price, with the reasons on hover.
- **Price chart:** four weeks of real sale prices in every city, and the weekdays when the item is usually dearer.
- **Black Market:** what to buy in the cities and sell in Caerleon, with a two-week price trend.
- **Crafting:** what is profitable to craft, including quality, focus and your masteries. Tells whether a salad pays off, and what you can make from your own bank.
- **Refining:** what to refine and in which city, with or without focus, or whether to sell the raw material as it is.
- **Artifacts:** whether melding 50 fragments into a random artifact pays off, with the real odds.
- **Enchanting:** buy a plain item, add runes, souls or relics, sell it for more. Finds the city where you can buy all of it at once.
- **Island:** what to plant and breed, in silver per day.
- **Cheap gear:** items listed far below their usual price.
- **Watchlist:** a sound and a notification when a price reaches your target, also on your phone through your own Telegram bot or Discord webhook.
- **My bank:** what in your bank is worth selling, and where.
- **My orders / Trade journal:** whether you have been outbid, whether relisting is worth its fee, and how much you really earned.
- **Capital:** silver in orders, bank value and cash, with a daily graph.
- **Servers:** how lively Europe, Americas and Asia are right now.
- **Share a trip:** a picture of your route and profit for your friends.
- **Ready when you are:** prices load in the background right after the start, so the tabs open with results.

The interface is in English, Spanish, Polish, Portuguese and Ukrainian (⚙ Settings).

<details>
<summary>More screenshots: Black Market, Crafting and Enchanting</summary>

![Black Market tab](docs/black-market.png)

![Crafting tab](docs/crafting.png)

![Enchanting tab](docs/enchanting.png)

</details>

## Install

1. Download `AlbionHelper.zip` from [Releases](https://github.com/epikSTAR-1/albion-helper/releases/latest) and unpack it anywhere.
2. Run `AlbionHelper.exe`. The file is not code-signed, so Windows SmartScreen may show a warning.
3. If you don't have [Npcap](https://npcap.com/), the app offers to download its official installer from npcap.com and start it.

Then open the Transport tab: the first results appear by themselves in a few seconds. Change the filters and press **Search** for your own. To fill "My bank", open your bank in the game. When a new version is out, an "Update" button appears in the app.

## Is it safe?

**What it reads.** Npcap lets the app see network packets on your PC. The app filters for Albion's game ports and reads your bank, orders, trade mails and masteries from them. [Albion Data Client](https://www.albion-online-data.com/) and [Statistics Analysis Tool](https://github.com/Triky313/AlbionOnline-StatisticsAnalysis) work in a similar way.

**What it does not do.** It does not change game files or traffic, does not click or trade for you, and draws nothing over the game.

**Your data.** Bank, orders, journal and settings stay on your PC in `%LOCALAPPDATA%\AlbionHelper`. The app does not upload them.

**What it connects to.** Albion Online Data Project (prices), render.albiononline.com (icons), gameinfo.albiononline.com and Steam (server activity, only when you open that tab), Telegram or Discord (only if you connect them, to send your own alerts), GitHub (item list and updates) and npcap.com (only if you install Npcap from the app).

**The honest part.** This is an unofficial fan project. Sandbox Interactive has not reviewed or approved it, so nobody can promise you zero risk. The full source is here: read it, or build the app yourself.

## Good to know

- Prices come from players through the Albion Online Data Project, so some are hours old. The table shows how old a price is, or marks it as an average. Check it in the game before you buy a lot.
- Profit is an estimate, not a guarantee.
- Pick your server at the top left. Each server has its own prices, bank, orders and journal in the app.

Found a bug or have an idea? [Open an issue](https://github.com/epikSTAR-1/albion-helper/issues).

## Build from source

Requirements: Windows, .NET 10 SDK.

1. Download the source of [Statistics Analysis Tool v10.1.0](https://github.com/Triky313/AlbionOnline-StatisticsAnalysis/releases/tag/v10.1.0)
   and unpack it to `src/sat/AlbionOnline-StatisticsAnalysis-10.1.0/`.
2. Run `helper/publish.ps1`. It produces `AlbionHelper/` and `AlbionHelper.zip`.

`market.html` also works in a plain browser (without the bank, orders and game-data features).

## Українською

Безкоштовний помічник для ринку **Albion Online** (сервери Європа, Америка й Азія, Windows). Порівнює ціни й показує, що вигідно возити, перепродавати чи крафтити.

**Що вміє**

- **Перевезення / План рейсу:** що купити в одному місті й продати в іншому. Враховує бюджет, сумку, маунта й пиріг.
- **Рейс туди й назад:** товар на обидві дороги, срібло за годину і список покупок з галочками.
- **Мої рейси:** що обіцяв план і що вийшло насправді.
- **Надійність:** кожна угода має позначку «надійна», «середня» або «ризик» за свіжістю цін, кількістю продажів і відхиленням від звичайної ціни; причини видно при наведенні.
- **Графік ціни:** чотири тижні реальних продажів у кожному місті й дні тижня, коли річ зазвичай дорожча.
- **Чорний ринок:** що купити в містах і здати в Caerleon, з трендом ціни за два тижні.
- **Крафт:** що вигідно крафтити з урахуванням якості, фокусу й мастерок. Підкаже, чи окупиться салат і що можна зробити з власного банку.
- **Рафінування:** що і в якому місті переробити, з фокусом чи без, або чи краще продати сировину.
- **Зачарування:** купи звичайну річ, додай руни, душі чи релікти й продай дорожче. Програма знайде місто, де все це можна купити разом.
- **Артефакти:** чи варто плавити 50 уламків на випадковий артефакт, зі справжніми шансами.
- **Острів:** що садити й кого вирощувати, у сріблі на день.
- **Дешеві топ-речі:** речі, виставлені набагато дешевше за звичайну ціну.
- **Стеження:** звук і повідомлення, коли ціна стала вигідною, також на телефон через власного бота Telegram або вебхук Discord.
- **Мій склад:** що з твого банку вигідно продати і де.
- **Мої ордери / Журнал угод:** чи тебе не перебили, чи варто переставляти ордер і скільки ти реально заробив.
- **Капітал:** срібло в ордерах, вартість складу й готівка, графік по днях.
- **Сервери:** де зараз жвавіше: у Європі, Америці чи Азії.
- **Поділитися рейсом:** картинка з маршрутом і прибутком для друзів.
- **Усе готове одразу:** ціни завантажуються у фоні після запуску, тож вкладки відкриваються вже з результатами.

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
