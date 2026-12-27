import { useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronRight, Clock, XCircle } from 'lucide-react'
import type { AgentLog } from '../types'

export function AgentTimeline({ logs, pendingApproval }: { logs: AgentLog[]; pendingApproval?: boolean }) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  if (logs.length === 0) {
    return (
      <p className="text-sm text-[#64748B] py-4">
        No tool execution logs recorded yet for this complaint.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      {logs.map((log, idx) => {
        const isOpen = expandedId === log.id
        const Icon =
          log.execution_status === 'success'
            ? CheckCircle2
            : log.execution_status === 'error'
            ? XCircle
            : Clock
        const color =
          log.execution_status === 'success'
            ? 'text-[#0F766E]'
            : log.execution_status === 'error'
            ? 'text-[#DC2626]'
            : 'text-[#F59E0B]'

        return (
          <div key={log.id} className="border border-[#E2E8F0] rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setExpandedId(isOpen ? null : log.id)}
              className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 transition-colors"
            >
              <Icon className={`w-4 h-4 shrink-0 ${color}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-[#64748B]">{idx + 1}.</span>
                  <span className="text-sm font-medium text-[#101828] truncate">
                    {log.action || log.tool_name}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-[#64748B]">{log.tool_name}</p>
              </div>
              {log.duration_ms !== null && (
                <span className="text-[11px] text-[#64748B] tabular-nums">{log.duration_ms} ms</span>
              )}
              <span className={`text-xs font-medium capitalize ${color}`}>
                {log.execution_status}
              </span>
              {isOpen ? (
                <ChevronDown className="w-4 h-4 text-[#64748B]" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[#64748B]" />
              )}
            </button>

            {isOpen && (
              <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-2 text-xs">
                {log.error_message && (
                  <div className="p-2 rounded bg-red-50 border border-red-200 text-[#DC2626]">
                    {log.error_message}
                  </div>
                )}
                <div>
                  <p className="font-semibold text-[#101828] mb-1">Input</p>
                  <pre className="p-2 rounded bg-white border border-[#E2E8F0] overflow-x-auto text-[11px] text-[#101828]">
                    {JSON.stringify(log.input_data, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="font-semibold text-[#101828] mb-1">Output</p>
                  <pre className="p-2 rounded bg-white border border-[#E2E8F0] overflow-x-auto text-[11px] text-[#101828] max-h-60">
                    {JSON.stringify(log.output_data, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )
      })}

      {pendingApproval && (
        <div className="border border-amber-300 bg-amber-50 rounded-lg px-3.5 py-2.5 flex items-center gap-3">
          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-900">Administrator approval</p>
            <p className="text-[11px] text-amber-700">
              AI cannot approve its own work orders. Human review is required.
            </p>
          </div>
          <span className="text-xs font-semibold text-amber-800">Pending</span>
        </div>
      )}
    </div>
  )
}
