import raw from "./data/ability-icons.json";
import index from "./data/skill-db-index.json";
import {
  skillGroup,
  type Character,
  type Skill,
  type SkillGroup,
} from "./model";

const icons: Record<
  string,
  { skills: Record<string, string>; ranks: string[] }
> = raw;
const byName = new Map(index.map((entry) => [entry.name, entry.key]));
export const skillBadge: Record<SkillGroup, string> = {
  普攻: "A",
  战技: "E",
  大招: "Q",
};
const slotByGroup: Record<SkillGroup, string> = {
  普攻: "combat1",
  战技: "combat2",
  大招: "combat3",
};
const elements: Record<string, string> = {
  anemo: "风",
  geo: "岩",
  electro: "雷",
  dendro: "草",
  hydro: "水",
  pyro: "火",
  cryo: "冰",
};
export function iconKeyByName(name: string, element?: string) {
  const trimmed = name.trim();
  return (
    byName.get(trimmed) ??
    byName.get(
      trimmed +
        " (" +
        (elements[element?.toLowerCase() ?? ""] ?? element) +
        "元素)",
    )
  );
}
export function databaseSkillIcon(key: string, slot: string) {
  return icons[key]?.skills?.[slot];
}
export function abilityIcon(
  character?: Character,
  skill?: Skill,
  group?: SkillGroup,
  rank?: number,
) {
  const key =
    character?.abilityIconKey ??
    (character && iconKeyByName(character.name, character.element));
  const data = key ? icons[key] : undefined;
  const required = rank ?? skill?.requiredRank;
  return required
    ? data?.ranks?.[required - 1]
    : (skill?.iconName ??
        data?.skills?.[
          slotByGroup[group ?? (skill && skillGroup(skill)) ?? "普攻"]
        ]);
}
