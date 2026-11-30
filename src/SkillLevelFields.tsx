import { useState } from "react";
import {
  LEVELS,
  levelEffectRow,
  levelEffectUnit,
  usesDirectVariableValue,
  isIndependentEffect,
  type Effect,
  type LevelEffectValue,
} from "./model";
import { Num } from "./components";
import FormulaEditor from "./FormulaEditor";

export function SkillEffectTable({
  effect: e,
  global,
  onChange,
}: {
  effect: Effect;
  global: boolean;
  onChange: (rows: LevelEffectValue[]) => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const rows = LEVELS.map((n) => levelEffectRow(e, n));
  const variableUnit =
    !usesDirectVariableValue(e) &&
    !isIndependentEffect(e.type) &&
    !["改变技能等级", "改变效果默认持续时间", "擢升"].includes(e.type);
  const patch = (level: number, change: Partial<LevelEffectValue>) =>
    onChange(rows.map((r, i) => (i === level - 1 ? { ...r, ...change } : r)));
  return (
    <div className="skill-level-table">
      <table>
        <caption>各等级效果</caption>
        <thead>
          <tr>
            <th>等级</th>
            <th>
              {e.valueMode === "number"
                ? "效果数值"
                : e.advanced
                  ? "高级公式"
                  : "变量系数"}
            </th>
            {variableUnit && <th>单位</th>}
            {!global && <th>默认持续时间</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <th>{i + 1}</th>
              <td>
                {e.valueMode !== "number" && e.advanced ? (
                  <button
                    className="btn small-btn"
                    onClick={() => setEditing(editing === i ? null : i)}
                  >
                    编辑 {i + 1} 级公式
                  </button>
                ) : (
                  <Num
                    label={`${i + 1}级效果数值`}
                    value={
                      e.valueMode === "number" ? row.value : row.coefficient
                    }
                    unit={
                      e.valueMode === "number"
                        ? levelEffectUnit(e, row) === "percent"
                          ? "%"
                          : ""
                        : "×"
                    }
                    onChange={(n) =>
                      patch(
                        i + 1,
                        e.valueMode === "number"
                          ? { value: n }
                          : { coefficient: n },
                      )
                    }
                  />
                )}
                {editing === i && e.advanced && e.valueMode !== "number" && (
                  <FormulaEditor
                    key={i}
                    value={row.formulas}
                    preset={row.formulaPreset}
                    onChange={(formulas, formulaPreset) =>
                      patch(i + 1, {
                        formulas,
                        formulaPreset: formulaPreset ?? row.formulaPreset,
                      })
                    }
                    onPresetChange={(formulaPreset) =>
                      patch(i + 1, { formulaPreset })
                    }
                    effectLabel={e.type}
                  />
                )}
              </td>
              {variableUnit && (
                <td>
                  <select
                    aria-label={`${i + 1}级效果单位`}
                    value={row.unit ?? ""}
                    onChange={(event) =>
                      patch(i + 1, {
                        unit: (event.target.value ||
                          undefined) as LevelEffectValue["unit"],
                      })
                    }
                  >
                    <option value="">
                      默认（{e.unit === "percent" ? "%" : "数值"}）
                    </option>
                    <option value="flat">固定数值</option>
                    <option value="percent">百分比</option>
                  </select>
                </td>
              )}
              {!global && (
                <td>
                  <Num
                    label={`${i + 1}级默认持续时间`}
                    min={0}
                    value={row.duration ?? 0}
                    disabled={row.duration === null}
                    unit="s"
                    onChange={(duration) => patch(i + 1, { duration })}
                  />
                  <label>
                    <input
                      type="checkbox"
                      checked={row.duration === null}
                      onChange={(event) =>
                        patch(i + 1, {
                          duration: event.target.checked ? null : 10,
                        })
                      }
                    />
                    永久
                  </label>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
