import { iconKeyByName } from "./ability-icons";
import AbilityIcon, { SkillChoicePreview } from "./AbilityIcon";
import { useEffect, useRef, useState } from "react";
import { Modal, Field, CharacterSelect } from "./components";
import { SKILL_GROUPS, type Project } from "./model";
import {
  SKILL_DATABASE,
  readSkillData,
  importSkillParameters,
  newMapping,
  type SkillParameter,
  type SkillMapping,
} from "./skill-data";

export default function SkillDataImport({
  project: p,
  initialId,
  onApply,
  onClose,
}: {
  project: Project;
  initialId: string;
  onApply: (p: Project, id: string) => void;
  onClose: () => void;
}) {
  const [target, setTarget] = useState(initialId);
  const preferred = (id: string) => {
    const c = p.characters.find((c) => c.id === id);
    return c
      ? (iconKeyByName(c.name, c.element) ?? c.abilityIconKey ?? "")
      : "";
  };
  const [source, setSource] = useState(() => preferred(target));
  const [rows, setRows] = useState<SkillParameter[]>([]),
    [mode, setMode] = useState<"single" | "batch">("single"),
    [selection, setSelection] = useState<SkillMapping[]>([]);
  const [group, setGroup] = useState("全部"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function reset() {
    request.current?.abort();
    setRows([]);
    setSelection([]);
    setError("");
    setBusy(false);
    setGroup("全部");
  }
  async function read() {
    reset();
    const ctrl = new AbortController();
    request.current = ctrl;
    setBusy(true);
    try {
      const data = await readSkillData(source, ctrl.signal);
      if (!ctrl.signal.aborted) {
        setRows(data);
        if (!data.length) setError("该角色暂无可导入参数");
      }
    } catch (e) {
      if (!ctrl.signal.aborted) setError((e as Error).message);
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }
  const visible = rows.filter((r) => group === "全部" || r.group === group);
  function patch(id: string, next: Partial<SkillMapping>) {
    setError("");
    setSelection((old) =>
      old.map((m) => (m.rowId === id ? { ...m, ...next } : m)),
    );
  }
  function select(row: SkillParameter, checked: boolean) {
    setError("");
    setSelection((old) =>
      checked
        ? mode === "single"
          ? [newMapping(row)]
          : [...old, newMapping(row)]
        : old.filter((m) => m.rowId !== row.id),
    );
  }
  return (
    <Modal
      wide
      title="技能快速导入"
      subtitle="选择资料角色，读取各段参数，再映射到队伍技能。"
      onClose={onClose}
    >
      <div className="form-grid two">
        <Field label="导入到队伍角色">
          <CharacterSelect
            characters={p.characters}
            value={target}
            onChange={(id) => {
              reset();
              setTarget(id);
              setSource(preferred(id));
            }}
          />
        </Field>
        <Field label="资料角色">
          <select
            aria-label="资料角色"
            value={source}
            onChange={(e) => {
              reset();
              setSource(e.target.value);
            }}
          >
            <option value="">选择角色或旅行者元素形态</option>
            {SKILL_DATABASE.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <button className="btn" disabled={!source || busy} onClick={read}>
        {busy ? "读取中…" : "读取技能资料"}
      </button>
      {rows.length > 0 && (
        <>
          <div className="segmented" role="tablist" aria-label="技能导入方式">
            {(["single", "batch"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                className={mode === m ? "active" : ""}
                onClick={() => {
                  setMode(m);
                  setError("");
                  if (m === "single") setSelection((old) => old.slice(0, 1));
                }}
              >
                {m === "single" ? "单技能导入" : "批量导入"}
              </button>
            ))}
          </div>
          <div className="subheading">
            <Field label="筛选技能类别">
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                {["全部", ...SKILL_GROUPS].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </Field>
            {mode === "batch" && (
              <button
                className="text-btn"
                onClick={() =>
                  setSelection((old) => [
                    ...old,
                    ...visible
                      .filter((r) => !old.some((m) => m.rowId === r.id))
                      .map(newMapping),
                  ])
                }
              >
                选中当前分类
              </button>
            )}
          </div>
          <p className="input-note">
            复合公式的 [1]、[2]
            分别表示独立参数。按一次命中选择分项，导入后请核对属性和乘区，并在时间轴按命中次数编排。新建效果默认关闭，配置效果类型后可开启。
          </p>
          <div className="skill-import-rows">
            {visible.map((r) => {
              const m = selection.find((m) => m.rowId === r.id);
              const owner = p.skills.find((s) => s.id === m?.skillId);
              return (
                <section className="skill-import-row" key={r.id}>
                  <label>
                    <input
                      type={mode === "single" ? "radio" : "checkbox"}
                      name={mode === "single" ? "skill-parameter" : undefined}
                      checked={!!m}
                      onChange={(e) => select(r, e.target.checked)}
                    />{" "}
                    <AbilityIcon group={r.group} iconName={r.iconName} />
                    <b>{r.label}</b>{" "}
                    <small>
                      {r.group} · {r.talent}
                    </small>
                  </label>
                  <p>
                    {r.pattern}　·　Lv.1 {r.values[0]}
                    {r.unit === "percent" ? "%" : ""} → Lv.15 {r.values[14]}
                    {r.unit === "percent" ? "%" : ""}
                  </p>
                  {m && (
                    <>
                      <details>
                        <summary>查看 1～15 级数值</summary>
                        <div className="skill-import-levels">
                          {r.values.map((v, i) => (
                            <span key={i}>
                              Lv.{i + 1}　{v}
                              {r.unit === "percent" ? "%" : ""}
                            </span>
                          ))}
                        </div>
                        {r.constant && (
                          <small>资料为固定值，各等级沿用。</small>
                        )}
                      </details>
                      <div className="form-grid two">
                        <Field label="导入类型">
                          <select
                            aria-label="导入类型"
                            value={m.kind}
                            onChange={(e) =>
                              patch(r.id, {
                                kind: e.target.value as SkillMapping["kind"],
                                skillId: "",
                                effectId: "",
                              })
                            }
                          >
                            <option
                              value="damage"
                              disabled={r.unit !== "percent"}
                            >
                              伤害
                            </option>
                            <option value="effect">效果</option>
                          </select>
                        </Field>
                        <Field label="目标技能">
                          {owner && (
                            <SkillChoicePreview
                              characters={p.characters}
                              skill={owner}
                            />
                          )}
                          <select
                            aria-label="目标技能"
                            value={m.skillId}
                            onChange={(e) =>
                              patch(r.id, {
                                skillId: e.target.value,
                                effectId: "",
                              })
                            }
                          >
                            <option value="">新建技能</option>
                            {p.skills
                              .filter(
                                (s) =>
                                  s.characterId === target && s.kind === m.kind,
                              )
                              .map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                          </select>
                        </Field>
                        {m.kind === "effect" && (
                          <>
                            <Field label="目标效果">
                              <select
                                aria-label="目标效果"
                                value={m.effectId}
                                onChange={(e) =>
                                  patch(r.id, { effectId: e.target.value })
                                }
                              >
                                <option value="">新建效果</option>
                                {owner?.effects.map((e) => (
                                  <option value={e.id} key={e.id}>
                                    {e.name}
                                  </option>
                                ))}
                              </select>
                            </Field>
                            <Field label="写入字段">
                              <select
                                aria-label="写入字段"
                                value={m.field}
                                onChange={(e) =>
                                  patch(r.id, {
                                    field: e.target
                                      .value as SkillMapping["field"],
                                  })
                                }
                              >
                                <option value="value">效果数值</option>
                                {r.unit === "flat" && (
                                  <option value="duration">
                                    默认持续时间（秒）
                                  </option>
                                )}
                              </select>
                            </Field>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="validation">
          {error}
        </p>
      )}
      <div className="form-actions">
        <a
          href="https://github.com/theBowja/genshin-db"
          target="_blank"
          rel="noreferrer"
        >
          资料来源 · genshin-db
        </a>
        <button className="btn" onClick={onClose}>
          取消
        </button>
        <button
          className="btn primary"
          disabled={!selection.length || busy}
          onClick={() => {
            try {
              onApply(
                importSkillParameters(p, target, rows, selection),
                target,
              );
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          确认导入（{selection.length}）
        </button>
      </div>
    </Modal>
  );
}
