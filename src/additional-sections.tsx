import AbilityIcon from "./AbilityIcon";
import { DamageActions, PasteDamage } from "./DamageClipboard";
import { useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  Sparkles,
  Check,
} from "lucide-react";
import { defaultSkillName, uniqueName } from "./effect-names";
import EnableToggle from "./EnableToggle";
import {
  SkillForm,
  CharacterPicker,
  RankSelect,
  Avatar,
  SectionTitle,
  type Update,
} from "./sections";
import { CharacterSelect, EffectsList, Field, Num } from "./components";
import {
  skill,
  type Skill,
  CONSTELLATIONS,
  constellationRank,
  rankTalent,
  toggleTalent,
  ELEMENTS,
  charName,
  uid,
  type Project,
  type Talent,
} from "./model";

export function Talents({
  project: p,
  update,
  remove,
}: {
  project: Project;
  update: Update;
  remove: (t: Talent) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Talent | null>(null);
  const talentName = (characterId: string, except?: string) => {
    const i = p.characters.findIndex((c) => c.id === characterId);
    return uniqueName(
      charName(p.characters[i], i) + "天赋",
      p.talents.filter((t) => t.id !== except).map((t) => t.name),
    );
  };
  const form = (t: Talent, patch: (v: Partial<Talent>) => void) => (
    <>
      <div className="form-grid two">
        <Field label="天赋名称">
          <input
            value={t.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </Field>
        <Field label="所属角色">
          <CharacterSelect
            value={t.characterId}
            characters={p.characters}
            onChange={(characterId) =>
              patch({
                characterId,
                ...(draft?.id === t.id &&
                t.name === talentName(t.characterId, t.id)
                  ? { name: talentName(characterId, t.id) }
                  : {}),
                effects: t.effects.map((e) => ({
                  ...e,
                  sourceId: characterId,
                })),
              })
            }
          />
        </Field>
      </div>
      <EffectsList
        location={{ kind: "talent", ownerId: t.id }}
        parentOff={t.enabled === false}
        allowGlobal
        title="天赋效果"
        sourceType="天赋"
        ownerName={t.name}
        value={t.effects}
        onChange={(effects) => patch({ effects })}
        sourceId={t.characterId}
        characters={p.characters}
      />
    </>
  );
  const move = (id: string, neighbor: string) =>
    update((p) => {
      const talents = [...p.talents],
        a = talents.findIndex((t) => t.id === id),
        b = talents.findIndex((t) => t.id === neighbor);
      [talents[a], talents[b]] = [talents[b], talents[a]];
      return { ...p, talents };
    });
  return (
    <>
      <SectionTitle
        eyebrow="05 / TALENTS"
        title="角色天赋"
        description="按角色分组，展开编辑；新增天赋完成后归入对应角色。"
      >
        <button
          className="btn primary"
          disabled={!!draft}
          onClick={() =>
            setDraft({
              id: uid(),
              name: talentName(p.characters[0].id),
              characterId: p.characters[0].id,
              effects: [],
            })
          }
        >
          <Plus size={16} />
          添加天赋
        </button>
      </SectionTitle>
      {p.characters.map((c, index) => {
        const items = p.talents.filter(
          (t) => !t.rank && t.characterId === c.id,
        );
        if (!items.length) return null;
        return (
          <div className="skill-group talent-group" key={c.id}>
            <div className="group-header">
              <Avatar small character={c} index={index} />
              <h3>{charName(c, index)}</h3>
              <span>{items.length} 个天赋</span>
              <div />
            </div>
            {items.map((t, i) => (
              <div
                className={
                  "panel skill-card talent-panel " +
                  (t.enabled === false ? "is-disabled" : "")
                }
                key={t.id}
              >
                <div className="skill-card-header">
                  <button
                    className="skill-label"
                    onClick={() => setEditing(editing === t.id ? null : t.id)}
                  >
                    <strong>{t.name || "未命名天赋"}</strong>
                    <span>提供效果 · {t.effects.length} 条</span>
                  </button>
                  <div className="button-group">
                    <button
                      className="icon-btn"
                      aria-label="天赋上移"
                      disabled={i === 0}
                      onClick={() => move(t.id, items[i - 1].id)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="天赋下移"
                      disabled={i === items.length - 1}
                      onClick={() => move(t.id, items[i + 1].id)}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      className="icon-btn danger"
                      aria-label={`删除天赋 ${t.name || "未命名"}`}
                      onClick={() => remove(t)}
                    >
                      <Trash2 size={15} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label={`编辑天赋 ${t.name || "未命名"}`}
                      onClick={() => setEditing(editing === t.id ? null : t.id)}
                    >
                      <ChevronDown size={17} />
                    </button>
                    <EnableToggle
                      enabled={t.enabled}
                      label={"天赋 " + t.name}
                      onChange={(enabled) =>
                        update((p) => ({
                          ...p,
                          talents: p.talents.map((x) =>
                            x.id === t.id ? toggleTalent(x, enabled) : x,
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
                {editing === t.id && (
                  <div className="panel-body">
                    {form(t, (patch) =>
                      update((p) => ({
                        ...p,
                        talents: p.talents.map((x) =>
                          x.id === t.id ? { ...x, ...patch } : x,
                        ),
                      })),
                    )}
                    <div className="form-actions">
                      <button
                        className="btn primary small-btn"
                        onClick={() => setEditing(null)}
                      >
                        <Check size={15} />
                        完成编辑
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      })}
      {!p.talents.length && !draft && (
        <p className="info-strip">暂无天赋，点击添加后配置效果。</p>
      )}
      {draft && (
        <div className="panel draft-card talent-draft">
          <div className="panel-header">
            <h3>新增天赋</h3>
            <span className="soft-badge">草稿</span>
          </div>
          <div className="panel-body">
            {form(draft, (patch) => setDraft({ ...draft, ...patch }))}
            <div className="form-actions">
              <button className="btn" onClick={() => setDraft(null)}>
                取消
              </button>
              <button
                className="btn primary"
                disabled={!draft.name.trim()}
                onClick={() => {
                  update((p) => ({ ...p, talents: [...p.talents, draft] }));
                  setDraft(null);
                }}
              >
                完成编辑
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function Constellations({
  project: p,
  update,
  remove,
}: {
  project: Project;
  update: Update;
  remove: (s: Skill) => void;
}) {
  const [active, setActive] = useState(p.characters[0].id);
  const [openSkill, setOpenSkill] = useState<string | null>(null);
  const c = p.characters.find((c) => c.id === active) ?? p.characters[0];
  const templates = useMemo(
    () => CONSTELLATIONS.map((rank) => rankTalent(c, rank)),
    [c.id],
  );
  return (
    <>
      <SectionTitle
        eyebrow="CONSTELLATIONS"
        title="角色命座"
        description="按角色命座解锁对应效果。"
      />
      <CharacterPicker
        characters={p.characters}
        active={c.id}
        onChange={setActive}
        card={(c) => ({
          detail: constellationRank(c) + "命",
          summary:
            p.talents
              .filter((t) => t.characterId === c.id && t.rank)
              .reduce((n, t) => n + t.effects.length, 0) + " 条命座效果",
          icon: (
            <span className="equipment-visual" aria-hidden="true">
              <Sparkles size={21} />
            </span>
          ),
        })}
      />
      <div className="panel panel-body">
        <RankSelect
          character={c}
          onChange={(constellation) =>
            update((p) => ({
              ...p,
              characters: p.characters.map((x) =>
                x.id === c.id ? { ...x, constellation } : x,
              ),
            }))
          }
        />
      </div>
      {CONSTELLATIONS.map((rank) => {
        const saved = p.talents.find(
          (t) => t.characterId === c.id && t.rank === rank,
        );
        const t = saved ?? templates[rank - 1];
        const unlocked = rank <= constellationRank(c);
        const set = (next: Talent) =>
          update((p) => ({
            ...p,
            talents: saved
              ? p.talents.map((x) => (x.id === saved.id ? next : x))
              : [...p.talents, next],
          }));
        return (
          <section
            className={
              "panel panel-body rank-panel " +
              (unlocked && t.enabled !== false ? "unlocked" : "rank-inactive")
            }
            key={c.id + rank}
          >
            <div className="subheading">
              <h3 className="ability-heading">
                <AbilityIcon character={c} rank={rank} />
                {rank}命
              </h3>
              <span>
                {unlocked ? "已解锁" : "未解锁"}
                {t.enabled === false && " · 已关闭"}
              </span>
              <EnableToggle
                enabled={t.enabled}
                label={rank + "命"}
                onChange={(enabled) => set(toggleTalent(t, enabled))}
              />
            </div>
            <EffectsList
              location={{
                kind: "constellation",
                ownerId: t.id,
                seed: saved ? undefined : t,
              }}
              sourceIcon={<AbilityIcon character={c} rank={rank} />}
              sourceType="命座"
              ownerName={t.name}
              title="命座效果"
              value={t.effects}
              sourceId={c.id}
              characters={p.characters}
              parentOff={t.enabled === false}
              locked={!unlocked}
              onChange={(effects) => set({ ...t, effects })}
            />
            <div className="subheading">
              <h4>命座伤害事件</h4>
              <PasteDamage dest={{ characterId: c.id, group: "战技", rank }} />
              <button
                className="text-btn"
                onClick={() => {
                  const base = skill(c.id);
                  const s = {
                    ...base,
                    requiredRank: rank,
                    nameMode: "auto" as const,
                    damage: { ...base.damage, element: c.element },
                  };
                  s.name = defaultSkillName(p.characters, s, p.skills);
                  update((p) => ({ ...p, skills: [...p.skills, s] }));
                  setOpenSkill(s.id);
                }}
              >
                <Plus size={14} />
                添加伤害事件
              </button>
            </div>
            {p.skills
              .filter((s) => s.characterId === c.id && s.requiredRank === rank)
              .map((s) => (
                <div key={s.id}>
                  <div className="subheading">
                    <button
                      className="btn rank-damage-label"
                      onClick={() =>
                        setOpenSkill(openSkill === s.id ? null : s.id)
                      }
                    >
                      <AbilityIcon character={c} skill={s} />
                      {s.name || "命座伤害"} · {s.damage.element} ·{" "}
                      {s.damage.attack}
                    </button>
                    <DamageActions skill={s} />
                    <button
                      className="icon-btn danger"
                      aria-label={"删除技能 " + s.name}
                      onClick={() => remove(s)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {openSkill === s.id && (
                    <SkillForm
                      value={s}
                      characters={p.characters}
                      onChange={(next) =>
                        update((p) => ({
                          ...p,
                          skills: p.skills.map((item) =>
                            item.id === s.id ? next : item,
                          ),
                        }))
                      }
                    />
                  )}
                </div>
              ))}
          </section>
        );
      })}
    </>
  );
}
export function EnemySection({
  project: p,
  update,
}: {
  project: Project;
  update: Update;
}) {
  return (
    <>
      <SectionTitle
        eyebrow="07 / ENEMY"
        title="敌方属性"
        description="配置直伤计算使用的目标等级与各元素、物理抗性。"
      />
      <div className="panel enemy-panel">
        <div className="panel-body">
          <div className="form-grid three">
            <Field label="怪物等级" hint="非负数">
              <Num
                min={0}
                value={p.enemy.level}
                onChange={(level) =>
                  update((p) => ({ ...p, enemy: { ...p.enemy, level } }))
                }
              />
            </Field>
          </div>
          <div className="form-section-title separated">
            <span>伤害抗性</span>
            <span>RESISTANCE</span>
          </div>
          <div className="form-grid four">
            {ELEMENTS.map((el) => (
              <Field
                key={el}
                label={`${el}${el === "物理" ? "伤害" : "元素"}抗性`}
              >
                <Num
                  unit="%"
                  value={p.enemy.resistance[el]}
                  onChange={(value) =>
                    update((p) => ({
                      ...p,
                      enemy: {
                        ...p.enemy,
                        resistance: { ...p.enemy.resistance, [el]: value },
                      },
                    }))
                  }
                />
              </Field>
            ))}
          </div>
          <p className="input-note">
            抗性默认均为
            10%，支持负值。怪物等级与抗性独立保存；改变等级不会自动改写抗性。
          </p>
        </div>
      </div>
    </>
  );
}
