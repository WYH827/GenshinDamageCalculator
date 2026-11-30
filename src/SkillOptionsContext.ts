import { createContext } from "react";
import type { Skill } from "./model";
export const SkillOptionsContext = createContext<{
  skills: Skill[];
  durationOptions: { id: string; key: string; name: string; source: string }[];
}>({ skills: [], durationOptions: [] });
