import { useState } from "react";
import { MessageSquare, Sparkles, Swords, Star } from "lucide-react";
import { abilityIcon, skillBadge } from "./ability-icons";
import {
  skillGroup,
  type Character,
  type Skill,
  type SkillGroup,
} from "./model";

export default function AbilityIcon({
  character,
  skill,
  group,
  rank,
  iconName,
}: {
  character?: Character;
  skill?: Skill;
  group?: SkillGroup;
  rank?: number;
  iconName?: string;
}) {
  const g = group ?? (skill && skillGroup(skill)) ?? "普攻";
  const r = rank ?? skill?.requiredRank;
  const icon = iconName ?? abilityIcon(character, skill, g, r);
  const [failed, setFailed] = useState<string>();
  const Fallback = r
    ? Star
    : skill?.kind === "empty"
      ? MessageSquare
      : skill?.kind === "effect"
        ? Sparkles
        : Swords;
  const label = r ? r + "命" : g;
  return (
    <span
      className={
        "ability-icon skill-kind-icon" +
        (skill ? " skill-kind-" + skill.kind : "")
      }
      role="img"
      aria-label={label + "图标"}
      title={label}
    >
      {icon && failed !== icon ? (
        <img
          loading="lazy"
          alt=""
          referrerPolicy="no-referrer"
          src={"https://enka.network/ui/" + encodeURIComponent(icon) + ".png"}
          onError={() => setFailed(icon)}
        />
      ) : (
        <Fallback size={16} />
      )}
      <b aria-hidden="true">{r ?? skillBadge[g]}</b>
    </span>
  );
}

export function SkillChoicePreview({
  characters,
  skill,
}: {
  characters: Character[];
  skill?: Skill;
}) {
  if (!skill) return null;
  const c = characters.find((c) => c.id === skill.characterId);
  return (
    <div className="ability-preview">
      <AbilityIcon character={c} skill={skill} />
      <span>
        {c?.name && !skill.name.startsWith(c.name)
          ? c.name + " · " + skill.name
          : skill.name}
      </span>
    </div>
  );
}
