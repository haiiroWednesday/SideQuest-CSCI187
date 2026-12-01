// CONTROLLER: the provisional category the views colour a plan by.
import { EVENT_CATEGORIES, suggestedEventCategory, type EventCategory } from '../model/eventCategories'
export type { EventCategory }

export function categoryOfPlan(plan: { title: string; host?: string | null; description?: string | null; location?: string | null }): EventCategory {
  return suggestedEventCategory({ title: plan.title, hostName: plan.host ?? '', description: plan.description, location: plan.location })
}

/** Where a post will be listed, worked out from its name and host the same way Discover does (Nov 29). */
export function categoryForPost(draft: { title: string; hostName: string }): { id: EventCategory; label: string } | null {
  if (!draft.title.trim() && !draft.hostName.trim()) return null
  const id = suggestedEventCategory({ title: draft.title, hostName: draft.hostName })
  return { id, label: EVENT_CATEGORIES.find(category => category.id === id)!.label }
}
