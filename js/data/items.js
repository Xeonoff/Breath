export const lore = [
  "Дыши. Чаще — дальше видно. Чаще — громче.",
  "Оно щёлкает. Замри. Даже если между вами дверь.",
  "Вода смывает запах. Мы шли по щиколотку в ледяной жиже, а оно всё кружило на берегу.",
  "Не тряси снимок. Отсчитай двадцать секунд. На моём за спиной кто-то стоял.",
  "Холодный свет не греет. Сломай ампулу и уходи.",
  "Если услышишь собственную зажигалку в дальнем конце цеха, не отвечай.",
  "Скотч на язычок. Масло на петли. Эту дверь больше никто не услышит.",
  "В машинном зале ещё шумит турбина. Под её гул можно идти во весь рост.",
  "Лампы не было. Я включил экран на две секунды. Из щитка полезли провода.",
  "За решёткой есть проход. На корточках пролезешь.",
  "Ты можешь не дышать, но попробуй остановить сердце.",
  "Ультрафиолет показывает следы за последние две минуты. Следов обратно я не видел.",
  "Мелкие боятся грохота. Если соберутся вместе, брось им банку с гайками.",
  "Не трогай кучу железа на складе. У неё есть хозяин.",
  "Кровь пахнет пять минут. Бинт уже не отмоет пол.",
  "Наверху есть рубка. Удерживай кнопку передатчика пять секунд и отходи. Он созовёт всех.",
];
export const flashCharge = 1;
export const matchSeconds = 30;
// ID = row index from zero. Name | sound | loudness | initial capacity | hint.
export const catalog = `Зажигалка|spring|45|200|Тёплый свет · Газ
Спички|box|50|12|${matchSeconds} с огня · G бросить спичку
Свеча|wax|50|150|E / F поставить · ПКМ задуть
Химсвет|chem|35|300|Холодный свет без тепла
Фонарь|click|35|300|Луч 11 м · AA
Динамо|spring|45|100|Заводка 8 секунд
Факел|fire|65|100|Жар и дым
Бензин|drink|25|1|Заправить огонь
Телефон|plastic|20|800|R запись · T повтор
Повербанк|plastic|8|1|Зарядить телефон
Батарейка AA|ring|8|1|Зарядить фонарь
УФ-фонарь|click|30|400|Проявляет следы
УФ-маркер|plastic|10|12|Метка под УФ
Полароид|spring|40|6|Заряд ${flashCharge} с · Вспышка работает без плёнки
Мел|stone|6|12|Нарисовать крест
Бинт|film|30|1|Остановить кровь
Антисептик|plastic|20|1|Ускорить заживление
Обезболивающее|foil|30|1|Снизить пульс
Адреналин|click|35|1|Вернуть силы
Маска|cloth|15|1|Тише дышать
Вода|plastic|40|1|Утолить жажду
Термос|tin|30|1|Согреться
Тушёнка|tin|50|1|Долгое вскрытие
Крекер|film|60|1|Громкий хруст
Шоколад|foil|40|1|Тихая еда
Яблоко|chew|50|1|Сочная мякоть
Энергетик|foil|55|1|Кофеин на минуту
Монтировка|tin|70|1|Вскрыть дверь
Ключ-карта|beep|15|1|Служебный доступ
Смазка|plastic|12|3|Обработать петли
Скотч|film|55|4|Заглушить замок
Нитка|cloth|2|30|Привязать или оборвать
Растяжка|tin|10|1|Сигнал при касании
Игрушка|spring|20|8|Стук на 8 секунд
Банка с гайками|ring|60|1|G бросить
Хлопушка|paper|95|1|G бросить
Рюкзак|cloth|15|1|16 ячеек · 4 × 4
Записка|paper|20|1|Прочитать`
  .split("\n")
  .map((s) => {
    let [name, mat, loud, max, hint] = s.split("|");
    return { name, mat, loud: +loud, max: +max, hint };
  });
export const lights = [0, 1, 2, 3, 4, 5, 6, 8, 11];
export function item(id, place = {}) {
  let info = catalog[id];
  return {
    ...place,
    id,
    q: id === 5 ? 0 : info.max,
    metal: [0, 4, 5, 7, 10, 21, 22, 26, 27, 32, 33, 34].includes(id),
  };
}
export function populate(g) {
  let { w, floor, seed, roof } = g,
    r = random(seed + floor * 3431),
    schedule = random(seed + 23452);
  if (w.top) return;
  let a = w.point(w.start);
  if (floor === 1)
    for (let [j, id] of [37, 0, 20, 24].entries())
      w.items.push(
        item(id, { x: a.x + 0.69, z: a.z - 1.1 - j * 0.58, y: 0.784, note: 0 }),
      );
  let ids = [
    1, 20, 23, 15, 24, 14, 34, 2, 3, 22, 25, 10, 0, 23, 20, 1, 15, 24, 34, 20,
    23, 2, 25, 30, 19, 32, 12, 29, 31, 37, 37, 37,
  ];
  for (let j = 0; j < 30; j++)
    ids.push(
      [5, 6, 9, 11, 13, 16, 17, 18, 21, 26, 28, 33, 35, 36][
        Math.floor(r() * 14)
      ],
    );
  let special = [];
  for (let [id, min, chance] of [
    [4, 5, 0.3],
    [8, 1, 1],
    [27, 1, 1],
    [7, 1, 1],
    [7, 2, 0.5],
  ]) {
    let when = min + Math.floor(schedule() * (roof - min));
    if (schedule() < chance && when === floor) special.push(id);
  }
  const used = new Set(),
    rooms = w.rooms.slice();
  for (let j = 0; j < 34 + special.length; j++) {
    const id =
      special[j] ??
      (j < special.length + 3
        ? 37
        : j < special.length + 6
          ? [20, 23, 1][j - special.length - 3]
          : ids[Math.floor(r() * ids.length)]);
    // Reserve the locked room for the next ordinary find instead of
    // putting a card or crowbar behind the very lock it opens.
    const tool = id === 27 || id === 28;
    const slot = tool ? rooms.findIndex((i) => w.free.includes(i)) : 0;
    let i;
    if (rooms.length && slot >= 0) i = rooms.splice(slot, 1)[0];
    else {
      do {
        i = w.free[Math.floor(r() * w.free.length)];
      } while (used.has(i));
    }
    used.add(i);
    const b = w.point(i),
      offset = (r() - 0.5) * 0.9;
    w.items.push(
      item(id, {
        ...b,
        x: w.support(b.x + offset, b.z) ? b.x + 0.14 : b.x + offset,
        note: 1 + (((floor - 1) * 3 + j + seed) % 15),
        cassette: id === 37 && r() < 0.27,
      }),
    );
  }
}
import { random } from "../core/base.js";
