"use client";
import { useState } from "react";
import { Gauge, Presentation, Users, type LucideIcon } from "lucide-react";
import { Stat } from "@/components/ui/Stat";
import { CHAMPION_REQUIRED, competenceSummary } from "@/lib/competence";
import { useCompetenceRecords } from "@/store/competence";
import { useGrc } from "@/store/grc";
import type { Navigate } from "@/types/domain";
import { CompetencyGuide } from "./champions/parts";
import { RolesView } from "./champions/RolesView";
import { TrackerView } from "./champions/TrackerView";
import { TrainingView } from "./champions/TrainingView";

export type ChampionsView = "roles" | "training" | "tracker";

const VIEWS: { id: ChampionsView; label: string; icon: LucideIcon; about: string }[] = [
  { id: "roles", label: "Who holds each role", icon: Users, about: "The Department Head, primary champion and backup champion of every department. The Department Head or the Risk Specialist nominates; the Risk Specialist confirms." },
  { id: "training", label: "Training and quizzes", icon: Presentation, about: "Training sessions and who attended them, and the quizzes assigned after training. The Risk Specialist schedules sessions, records attendance and assigns quizzes." },
  { id: "tracker", label: "Competence tracker", icon: Gauge, about: "Each champion's progress from the initial assessment to the latest one, against the level their role requires. Only the Risk Specialist records an assessment." },
];

/**
 * Champions & competence: who holds the champion roles in each department,
 * the training they attend and the quizzes they take, and how each person
 * stands against the competency their role requires.
 *
 * `view` chooses the view it opens on, and `focus` the record opened inside it:
 * a department, a session or quiz assignment, or a person. The ids that
 * `competenceTasks` returns can be passed straight in.
 */
export const Champions = ({ navigate, view: initial, focus }: { navigate: Navigate; view?: ChampionsView; focus?: string }) => {
  const state = useCompetenceRecords();
  const user = useGrc((s) => s.user);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [view, setView] = useState<ChampionsView>(initial ?? "roles");
  const m = competenceSummary(state, today);
  const notAssessed = m.champions - m.assessed;
  const active = VIEWS.find((v) => v.id === view) ?? VIEWS[0];

  return (
    <div className="space-y-4" data-champions>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-competence-tiles>
        <Stat label="Champions meeting the required level" value={`${m.meeting} of ${m.champions}`} sub={`Required: ${CHAMPION_REQUIRED} in every area`} tone={m.champions > 0 && m.meeting === m.champions ? "#156446" : undefined} onClick={() => setView("tracker")} hint="Open the competence tracker" />
        <Stat label="Champions with a gap" value={`${m.gaps} of ${m.champions}`} sub={`${notAssessed} ${notAssessed === 1 ? "champion is" : "champions are"} not assessed yet`} tone={m.gaps ? "#7a5510" : undefined} onClick={() => setView("tracker")} hint="Open the competence tracker" />
        <Stat label="Quizzes still to complete" value={m.quizzesOpen} sub={`${m.quizzesOverdue} ${m.quizzesOverdue === 1 ? "quiz is" : "quizzes are"} overdue`} tone={m.quizzesOverdue ? "#852535" : undefined} onClick={() => setView("training")} hint="Open training and quizzes" />
        <Stat label="Champion roles to fill" value={m.rolesToFill} sub={`${m.nominationsWaiting} ${m.nominationsWaiting === 1 ? "nomination is" : "nominations are"} awaiting confirmation`} tone={m.rolesToFill ? "#7a5510" : undefined} onClick={() => setView("roles")} hint="Open who holds each role" />
      </div>

      <CompetencyGuide />

      <div>
        <div role="group" aria-label="Choose a view" className="inline-flex flex-wrap rounded-2xl bg-inset-2 p-1 gap-1">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" aria-pressed={view === v.id} data-view={v.id} onClick={() => setView(v.id)}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-medium inline-flex items-center gap-2 transition-colors ${view === v.id ? "bg-white text-slate-50 shadow-sm" : "text-slate-400 hover:text-slate-100"}`}>
              <v.icon size={14} /> {v.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-2 max-w-4xl leading-relaxed">{active.about}</p>
      </div>

      {view === "roles" && <RolesView state={state} actor={user} focus={focus} />}
      {view === "training" && <TrainingView state={state} actor={user} today={today} navigate={navigate} focus={focus} />}
      {view === "tracker" && <TrackerView state={state} actor={user} today={today} focus={focus} />}
    </div>
  );
};
