// CONTROLLER: where each My Schedule plan sits across its day in the week when plans overlap.
// Nov 30, Cyn (plans in the week carry their names and colours now): handle overlaps the way Google Calendar
// does. Plans that start within half an hour of each other split the width side by side. A plan that starts
// later steps in on top of the plan it overlaps, a little to the right, so the earlier plan's name (written at
// its top) stays in view above it. Pure: the view turns these fractions into CSS.
import { CELL, type WeekPlan } from './freeMarks'

/** Plans whose starts are closer than this many five-minute steps share the width side by side. */
export const SIDE_BY_SIDE_CELLS = 30 / CELL
/** How much of the plan underneath stays showing on the left when a later plan steps in on top of it. */
export const STEP_IN = 0.15

/**
 * left and width are fractions of the day's width. layer is the drawing order (later on top).
 * clear is how many steps at the top of the plan nothing is drawn over, so the view knows how much of
 * the name and time can show.
 */
export type PlanBox = { plan: WeekPlan; left: number; width: number; layer: number; clear: number }

type Group = { start: number; left: number; right: number; members: PlanBox[] }

const overlaps = (a: WeekPlan, b: WeekPlan) => a.first <= b.last && b.first <= a.last

export function weekPlanLayout(plans: readonly WeekPlan[]): PlanBox[] {
  // Earliest first; of two that start together, the longer one goes first so it ends up on the left.
  const sorted = [...plans].sort((a, b) => a.first - b.first || (b.last - b.first) - (a.last - a.first) || a.id.localeCompare(b.id))
  const placed: { box: PlanBox; group: Group }[] = []
  sorted.forEach((plan, layer) => {
    const under = placed.filter(p => overlaps(p.box.plan, plan))
    // Sorting by start means a group is complete before anything steps in on one of its members.
    const near = [...under].reverse().find(p => plan.first - p.group.start < SIDE_BY_SIDE_CELLS)
    let group: Group
    if (near) group = near.group
    else {
      const parent = under.at(-1)?.box
      group = parent
        ? { start: plan.first, left: parent.left + parent.width * STEP_IN, right: parent.left + parent.width, members: [] }
        : { start: plan.first, left: 0, right: 1, members: [] }
    }
    const box: PlanBox = { plan, left: 0, width: 0, layer, clear: plan.last - plan.first + 1 }
    group.members.push(box)
    const w = (group.right - group.left) / group.members.length
    group.members.forEach((m, i) => { m.left = group.left + i * w; m.width = w })
    placed.push({ box, group })
  })
  const boxes = placed.map(p => p.box)
  const sideBySide = (a: PlanBox, b: PlanBox) => a.left < b.left + b.width - 1e-9 && b.left < a.left + a.width - 1e-9
  for (const box of boxes) {
    for (const top of boxes) {
      if (top.layer > box.layer && overlaps(top.plan, box.plan) && sideBySide(top, box)) {
        box.clear = Math.min(box.clear, Math.max(0, top.plan.first - box.plan.first))
      }
    }
  }
  return boxes
}
