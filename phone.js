// Settings: watchlist alerts on the phone. The key of the player's own bot or channel goes straight to the app, which keeps it
// encrypted for this Windows user; the page only ever learns whether a channel is connected.
const PHONE_MSG = {
  telegram: 'Telegram підключено, я надіслав тобі перше повідомлення.', discord: 'Discord підключено, я надіслав перше повідомлення.',
  badtoken: 'Це не схоже на ключ бота. Скопіюй його повністю з повідомлення BotFather.', refused: 'Telegram не прийняв цей ключ. Перевір, чи скопіював його повністю.',
  nomessage: 'Ключ правильний. Тепер відкрий свого бота в Telegram, напиши йому будь-що й натисни «Підключити» ще раз.',
  badurl: 'Це не схоже на адресу вебхука Discord. Вона починається з https://discord.com/api/webhooks/', failed: 'Не вдалося надіслати. Перевір інтернет або підключи ще раз.',
  sent: 'Надіслано. Глянь на телефон.', off: 'Відключено, ключ видалено з комп\'ютера.'
};
function showPhone(p) {
  for (const [k, id] of [['Telegram', 'tg'], ['Discord', 'dc']]) {
    $(id + 'On').hidden = !p[k]; $(id + 'Form').hidden = !!p[k];
  }
  $('phoneTest').hidden = !p.Telegram && !p.Discord;
}
function onPhone(p) {
  showPhone(p);
  $('phoneMsg').textContent = PHONE_MSG[p.msg] || '';
  $('phoneMsg').className = ['telegram', 'discord', 'sent', 'off'].includes(p.msg) ? 'good' : 'warn';
}
function initPhone() {
  $('setPhone').hidden = !HOST;
  const ask = (action, value) => { $('phoneMsg').className = 'dim'; $('phoneMsg').textContent = 'Перевіряю…'; toHost('phone:' + JSON.stringify({ action, value })) };
  for (const [id, action] of [['tg', 'telegram'], ['dc', 'discord']]) {
    $(id + 'Go').onclick = () => { const v = $(id + 'Key').value.trim(); if (v) ask(action, v) };
    $(id + 'Off').onclick = () => { $(id + 'Key').value = ''; ask('off', action) };
  }
  $('phoneTest').onclick = () => ask('test', tr('Перевірка: сюди приходитимуть ціни зі стеження.'));
}