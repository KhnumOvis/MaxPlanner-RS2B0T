// src/planner/skills/taskManager.js: Task capture, locking & Quartermaster suspend/resume lifecycle
import { Skills } from "@rs2b0t/api";
import { MELEE_SKILLS } from "../../data/combat.js";
import { MAX_XP } from "../../data/items.js";
import { SKILLS } from "../engine.js";

export const taskManagerMethods = {
  captureCurrentTaskState() {
    // Training for a quest is planned afresh and stops at its own level: only the task it put aside is resumed.
    // The same for a fight on order: the order itself brings the bot back to it.
    if (this.activeJob?.questGoal || this.activeJob?.hunt)
      return this.lockedTask ? { ...this.lockedTask } : null;
    if (this.mode === "pvm_camp" && this.activeJob) {
      const j = this.activeJob;
      return {
        kind: "activity",
        activityId: "native_pvm_camp",
        mode: "pvm_camp",
        skill: "combat",
        skillGoal: j.skillGoal ?? this.computeMeleeStopTarget(j.meleeStyle),
        label: j.reason || `PvM (${j.campKey})`
      };
    }
    if (this.mode === "alch" && this.activeJob) {
      return {
        kind: "activity",
        activityId: "native_alch",
        mode: "alch",
        skill: "magic",
        skillGoal: this.activeJob.skillGoal ?? this.computeSkillStopTarget("magic"),
        label: `${this.activeJob.spell || "High"} Alchemy`
      };
    }
    if (this.mode === "potion_maker" && this.activeJob) {
      return {
        kind: "activity",
        activityId: "native_potion_maker",
        mode: "potion_maker",
        skill: "herblore",
        skillGoal: this.activeJob.skillGoal ?? this.computeSkillStopTarget("herblore"),
        label: `Potion Maker (${this.activeJob.pair?.herbName || "herbs"})`
      };
    }
    if (this.mode === "gnome_magic" && this.activeJob) {
      return {
        kind: "activity",
        activityId: "native_gnome_magic",
        mode: "gnome_magic",
        skill: "woodcutting",
        skillGoal: this.activeJob.skillGoal ?? this.computeSkillStopTarget("woodcutting"),
        label: "Gnome Magic Trees"
      };
    }
    if (this.mode === "delegate" && this.delegate) {
      const nm = this.delegate.scriptName;
      if (nm === "RangingGuild") {
        return {
          kind: "activity",
          activityId: "ranging_guild",
          mode: "delegate",
          skill: "ranged",
          skillGoal: this.delegate.skillGoal ?? this.computeSkillStopTarget("ranged"),
          label: "RangingGuild"
        };
      }
      if (nm === "JiveDragons") {
        return {
          kind: "activity",
          activityId: "jive_dragons",
          mode: "delegate",
          skill: "combat",
          skillGoal: this.delegate.skillGoal ?? this.computeMeleeStopTarget(),
          label: "JiveDragons"
        };
      }
    }
    if (this.focus && !this.focus.foodRun && this.focus.mode !== "coal_resupply" && this.focus.mode !== "tan") {
      const f = this.focus;
      const goal = f.skillGoal ?? this.activeJob?.skillGoal ?? (f.mode === "combat" ? this.computeMeleeStopTarget() : this.computeSkillStopTarget(f.skill));
      return {
        kind: "focus",
        activityId: "train_focus",
        mode: f.mode,
        skill: f.mode === "combat" ? "combat" : f.skill,
        focus: { ...f, skillGoal: goal },
        skillGoal: goal,
        label: f.mode === "combat" ? "melee combat" : `${f.skill} (${f.mode})`
      };
    }
    if (this.lockedTask)
      return { ...this.lockedTask };
    return null;
  },

  lockSkillTask(task) {
    if (!task)
      return;
    this.lockedTask = task;
    this.saveState(true);
  },

  clearLockedTask() {
    this.lockedTask = null;
    this.saveState(true);
  },

  suspendTaskForQuartermaster(reason = "qm") {
    // Preserve the original pre-QM task across back-to-back QM_SYNC_BANKS -> QM_PING sequences!
    if (this.suspendedTask)
      return;
    const snapTask = this.captureCurrentTaskState();
    if (!snapTask)
      return;
    this.suspendedTask = snapTask;
    this.lockedTask = snapTask;
    this.saveState(true);
    const goalTag = snapTask.skillGoal?.label ? ` -> ${snapTask.skillGoal.label}` : "";
    this.log(`mesh qm [peer]: saved active task [${snapTask.label}${goalTag}] to resume after ${reason}`);
  },

  async tryResumeLockedOrSuspendedTask(snap, includeDelegates = true) {
    const task = this.suspendedTask ?? this.lockedTask;
    if (!task || !this.settings.bool("autoTrain", true))
      return false;

    const hit = this.checkSkillGoalReached(task.skillGoal);
    if (hit) {
      this.completeSkillGoal(hit, task.label);
      return false;
    }

    const isMaxed = task.skill === "combat"
      ? MELEE_SKILLS.every((s) => Skills.xp(s) >= MAX_XP)
      : (SKILLS.includes(task.skill) && Skills.xp(task.skill) >= MAX_XP);
    if (isMaxed || this.isSkillDisabled(task.skill)) {
      this.lockedTask = null;
      this.suspendedTask = null;
      this.focus = null;
      this.saveState(true);
      return false;
    }

    const fromQm = !!this.suspendedTask;
    const goalTag = task.skillGoal?.label ? ` -> ${task.skillGoal.label}` : "";

    if (task.kind === "focus" && task.focus) {
      const origSkill = task.focus.skill;
      const origMode = task.focus.mode;
      const origIsMelee = origMode === "combat";
      const rawGoal = task.skillGoal ?? task.focus.skillGoal;
      const validGoal = this.isSkillGoalValidFor(rawGoal, origSkill, origIsMelee) ? rawGoal : null;
      this.focus = { ...task.focus };
      if (validGoal && !this.focus.foodRun && origMode !== "coal_resupply" && origMode !== "tan")
        this.focus.skillGoal = validGoal;
      else
        delete this.focus.skillGoal;

      const started = this.startTrainJob();
      if (started) {
        const sameFocus = !!this.focus && this.focus.skill === origSkill && this.focus.mode === origMode;
        this.suspendedTask = null;
        if (sameFocus) {
          if (this.activeJob && validGoal && !this.focus.foodRun)
            this.activeJob.skillGoal = validGoal;
          this.lockedTask = { ...task, focus: { ...this.focus }, skillGoal: validGoal ?? this.focus.skillGoal ?? null };
          this.log(`${fromQm ? "QM RESUME" : "TASK LOCK"}: continuing ${task.label}${validGoal?.label ? ` -> ${validGoal.label}` : ""}`);
        } else {
          // ensureFocus() pivoted because the old locked task was no longer runnable — keep the NEW task lock (never copy the old skillGoal!)
          const freshLock = this.captureCurrentTaskState();
          this.lockedTask = (freshLock && freshLock.label !== task.label) ? freshLock : null;
          this.log(`task lock cleared (${task.label}): pivoted to ${this.focus ? `${this.focus.skill} (${this.focus.mode})${this.formatFocusGoalTag(this.focus)}` : this.mode}`);
        }
        this.lastActivityId = "train_focus";
        this.saveState(true);
        return true;
      }
      this.log(`task lock cleared (${task.label}): no longer runnable — re-planning`);
      this.focus = null;
      this.lockedTask = null;
      this.suspendedTask = null;
      this.saveState(true);
      return false;
    }

    if (task.kind === "activity" && task.activityId) {
      const act = this.activities.find((a) => a.id === task.activityId);
      if (act && (!act.isDelegate || includeDelegates)) {
        let actPlan;
        try { actPlan = act.canRun(snap, {}); } catch { actPlan = null; }
        if (actPlan) {
          const started = await act.start(snap, actPlan);
          if (started) {
            if (this.activeJob && task.skillGoal)
              this.activeJob.skillGoal = task.skillGoal;
            if (this.delegate && task.skillGoal)
              this.delegate.skillGoal = task.skillGoal;
            this.suspendedTask = null;
            this.lockedTask = { ...task };
            this.lastActivityId = act.id;
            this.saveState(true);
            this.log(`${fromQm ? "QM RESUME" : "TASK LOCK"}: continuing ${task.label}${goalTag}`);
            return true;
          }
        }
      }
      this.log(`task lock cleared (${task.label}): supplies or requirements unavailable — re-planning`);
      this.lockedTask = null;
      this.suspendedTask = null;
      this.saveState(true);
      return false;
    }

    this.lockedTask = null;
    this.suspendedTask = null;
    return false;
  }
};
