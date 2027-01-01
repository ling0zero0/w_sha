import type { Role } from "@werewolf/shared";

export type RoleGuideEntry = {
  category: "狼人" | "神职" | "村民";
  ability: string;
  timing: string;
  rules: readonly string[];
};

const wolfVotingRule = "在线存活狼人全部确认后若票型平票，会清空选择并要求重新协商；超时平票时视为空刀。";

export const roleGuides: Record<Role, RoleGuideEntry> = {
  wolf: {
    category: "狼人",
    ability: "与存活狼人共同讨论并投票选择夜间袭击目标。",
    timing: "每晚狼人行动阶段",
    rules: ["可以选择自己、狼人队友或空刀。", wolfVotingRule]
  },
  "wolf-king": {
    category: "狼人",
    ability: "参与狼人夜间行动。符合条件死亡时，可以开枪带走一名其他存活玩家，也可以放弃。",
    timing: "每晚参与狼刀；死亡结算时响应开枪",
    rules: [wolfVotingRule, "狼刀、白天放逐或猎人开枪造成的死亡可以触发。", "女巫毒药参与死亡结算时不能开枪。", "被带走的玩家不会继续触发死亡技能。"]
  },
  "white-wolf-king": {
    category: "狼人",
    ability: "白天发动一次自爆，选择一名其他存活玩家一起死亡。",
    timing: "day-speech 阶段任意时刻，不要求轮到自己发言",
    rules: [
      wolfVotingRule,
      "目标可以是狼人队友。最后一名存活狼人不能发动。",
      "自爆结束当前白天并跳过放逐遗言，之后进入下一夜再判定胜负。",
      "双方都没有遗言，也不会触发猎人或狼王的死亡技能。"
    ]
  },
  villager: {
    category: "村民",
    ability: "没有夜间主动技能。通过白天发言和投票帮助好人阵营找出狼人。",
    timing: "白天发言与放逐投票",
    rules: ["预言家查验结果为好人。"]
  },
  seer: {
    category: "神职",
    ability: "查验一名其他存活玩家，得知其属于狼人阵营还是好人阵营。",
    timing: "每晚预言家行动阶段",
    rules: ["可以重复查验同一名玩家。", "结果只显示狼人或好人，不显示具体角色。"]
  },
  witch: {
    category: "神职",
    ability: "拥有一瓶解药和一瓶毒药，可以选择使用其中一瓶或都不使用。",
    timing: "每晚女巫行动阶段",
    rules: ["同一夜不能同时使用解药和毒药。第一夜可以用解药救自己，不能用毒药毒自己。", "始终可以看到当晚狼人袭击目标。被毒死时不能发动猎人或狼王技能。"]
  },
  guard: {
    category: "神职",
    ability: "每晚守护一名存活玩家，也可以选择空守。",
    timing: "每晚守卫行动阶段",
    rules: ["可以守护自己，不能连续两晚守护同一人。", "守护抵消狼人袭击，不抵消女巫毒药、放逐或猎人开枪。", "同一晚守护和解药都作用于狼刀目标时，该玩家存活。"]
  },
  hunter: {
    category: "神职",
    ability: "因狼人袭击或白天放逐死亡时，可以开枪带走一名其他存活玩家，也可以放弃。",
    timing: "符合条件的死亡结算时",
    rules: ["被女巫毒死不能开枪。同一夜同时被狼刀和毒药命中也不能开枪。", "被猎人带走的玩家不会继续触发死亡技能。"]
  },
  idiot: {
    category: "神职",
    ability: "首次成为白天放逐结果时翻牌并免于死亡。",
    timing: "首次被放逐时",
    rules: ["翻牌后仍存活，可以发言，但永久失去投票权，也不会再次成为放逐候选人。", "被狼人袭击、女巫毒药或猎人开枪命中时正常死亡。"]
  },
  gravekeeper: {
    category: "神职",
    ability: "私下得知上一白天实际被放逐玩家属于狼人还是好人阵营。",
    timing: "每晚获得上一白天的放逐阵营信息",
    rules: ["只获知阵营，不获知具体角色。", "没有放逐记录时会显示尚无记录或上一白天无人被放逐。"]
  },
  knight: {
    category: "神职",
    ability: "发动一次决斗，选择一名其他存活玩家。",
    timing: "day-speech 阶段任意时刻，不要求轮到自己发言",
    rules: [
      "目标属于狼人阵营时，目标死亡，当前白天结束并进入下一夜。",
      "目标属于好人阵营时，骑士死亡，当前白天继续。",
      "死者没有遗言，也不会触发猎人或狼王的死亡技能。双方不会公开具体角色。"
    ]
  }
};
