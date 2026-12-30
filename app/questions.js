// Questions for the hydrant game, asked in this order.
// Edit freely: the game code never needs to change.
//
// type:  "binary"   = choose the left or right half
//        "spectrum" = anywhere between the two ends
// turns: valve turns needed to confirm (more turns for heavier questions)
// en:    left empty for now. Fill it in to translate.
//
// Placeholders for playtesting: fire-rescue dilemmas, getting heavier.
// Keep the text short: the near player has to read it aloud.

const QUESTIONS = [
  {
    id: "q01",
    type: "binary",
    text:  { zh: "火场里只能先抢出一样：", en: "" },
    left:  { zh: "一只猫", en: "" },
    right: { zh: "一幅名画", en: "" },
    turns: 1,
  },
  {
    id: "q02",
    type: "binary",
    text:  { zh: "楼里还有人，火越来越大：", en: "" },
    left:  { zh: "冲进去", en: "" },
    right: { zh: "等消防车", en: "" },
    turns: 1,
  },
  {
    id: "q03",
    type: "binary",
    text:  { zh: "水只够浇灭一边：", en: "" },
    left:  { zh: "养老院", en: "" },
    right: { zh: "幼儿园", en: "" },
    turns: 2,
  },
  {
    id: "q04",
    type: "binary",
    text:  { zh: "关防火门：救五个人，困住一个人", en: "" },
    left:  { zh: "关", en: "" },
    right: { zh: "不关", en: "" },
    turns: 2,
  },
  {
    id: "q05",
    type: "spectrum",
    text:  { zh: "为了救一个陌生人，你们愿意冒多大的险？", en: "" },
    left:  { zh: "不冒险", en: "" },
    right: { zh: "赌上性命", en: "" },
    turns: 3,
  },
  {
    id: "q06",
    type: "binary",
    text:  { zh: "只能救一边：", en: "" },
    left:  { zh: "家人", en: "" },
    right: { zh: "五个陌生人", en: "" },
    turns: 3,
  },
  {
    id: "q07",
    type: "binary",
    text:  { zh: "浓烟里只剩一个面罩：", en: "" },
    left:  { zh: "拿水管的人", en: "" },
    right: { zh: "转阀门的人", en: "" },
    turns: 5,
  },
];
