// Stable IDs for the web editor, CLI, MCP and local importer.
// deskY is the rear edge at the horizontal center of the finished 4:3 plate.
export const BACKDROPS = Object.freeze([
  ["study","明亮书房","Bright study","柔和木色，适合知识分享与读书笔记。","Light wood for explainers and book reviews."],
  ["tech","极简科技棚","Minimal tech studio","冷调柔光，适合产品演示与科技解读。","Cool, soft light for product demos and tech updates."],
  ["news","新闻演播室","Newsroom","蓝色演播室，适合资讯播报与行业速览。","Broadcast blues for news and industry updates."],
  ["desk","办公桌","Office desk","坐姿半身，电脑在左下方，适合商务汇报。","A seated, waist-up shot with a laptop at lower left for business updates.",{framing:'desk',deskY:.948}],
  ["reading","阅读书桌","Reading desk","坐姿半身，右侧书本与斜桌沿入镜，适合知识分享。","A seated, waist-up shot with books and an angled desk for explainers.",{framing:'reading',deskY:.897}],
  ["creator","创作者电脑桌","Creator desk","坐姿半身，近景配独立悬臂麦克风，适合个人 Vlog。","A tighter seated shot with a separate boom mic for personal vlogs.",{framing:'creator',mic:true}],
].map(([id, zh, en, zhHint, enHint, geometry]) => Object.freeze({
  id, zh, en, zhHint, enHint, src: '/backdrops/' + id + '.webp',
  ...geometry,
})));

export const backdropById = id => BACKDROPS.find(scene => scene.id === id);
