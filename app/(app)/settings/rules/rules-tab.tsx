import { SeverityBadge, SEVERITY_ORDER } from "@/components/submissions/severity-badge"
import { Button } from "@/components/ui/button"
import { KIND_LABEL, isEditableKind, ruleSummary, ruleToDraft, scopeSummary, type RuleRow } from "@/lib/rules/form"
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/submissions/labels"
import { createClient } from "@/lib/supabase/server"
import { cn } from "cn"

import { RuleActiveButton } from "./rule-active-button"
import { RuleDialog } from "./rule-dialog"
import { SuggestedRules } from "./suggested-rules"

const LABELS = { product: PRODUCT_LABEL, channel: CHANNEL_LABEL }

/** Rules tab (compliance managers): suggestions from reviewers, then every rule. */
export async function RulesTab() {
  const supabase = await createClient()
  const { data } = await supabase
    .from("rules")
    .select(
      "id, title, regulation, citation, description, suggested_fix, severity, kind, params, products, channels, content_types, workspace_kinds, active",
    )
  const rules = ((data ?? []) as RuleRow[]).sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.title.localeCompare(b.title),
  )
  const off = rules.filter((r) => !r.active).length

  return (
    <div className="flex flex-col gap-8">
      <SuggestedRules />
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[15px] leading-[22px] font-semibold">Rules</h2>
          <p className="text-muted-foreground">
            {rules.length - off} on{off ? ` · ${off} switched off` : ""}. Every check uses the rules that are on.
          </p>
        </div>
        <div className="overflow-hidden rounded-lg border bg-card">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="h-9 border-b text-xs text-muted-foreground">
                <th className="px-3 font-medium">Rule</th>
                <th className="px-3 font-medium">Kind</th>
                <th className="px-3 font-medium">Severity</th>
                <th className="px-3 font-medium">Applies to</th>
                <th className="px-3" />
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id} className={cn("border-b last:border-0", !rule.active && "text-muted-foreground")}>
                  <td className="max-w-[440px] px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className={cn("font-medium", rule.active && "text-foreground")}>{rule.title}</span>
                      {rule.active ? null : (
                        <span className="rounded-sm border px-1.5 text-xs leading-5">Switched off</span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[13px] text-muted-foreground" title={ruleSummary(rule)}>
                      {ruleSummary(rule)}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{KIND_LABEL[rule.kind]}</td>
                  <td className="px-3 py-2.5">
                    <SeverityBadge severity={rule.severity} plain />
                  </td>
                  <td className="max-w-[220px] truncate px-3 py-2.5 text-[13px]" title={scopeSummary(rule, LABELS)}>
                    {rule.regulation} · {scopeSummary(rule, LABELS)}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      <RuleDialog
                        ruleId={rule.id}
                        fixedKind={!isEditableKind(rule.kind)}
                        initial={ruleToDraft(rule)}
                        trigger={
                          <Button size="sm" variant="ghost" aria-label={`Edit ${rule.title}`}>
                            Edit
                          </Button>
                        }
                      />
                      <RuleActiveButton id={rule.id} title={rule.title} active={rule.active} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
