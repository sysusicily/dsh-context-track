/**
 * Tool declarations in force after a log prefix: the baseline series and the
 * developer-message additions resolved against their historical headers.
 *
 * `@deepseek-ai/dsh-session-store` keeps this fold internal and only exposes it
 * for a whole live Session (`Session.toolHistory()`). A trace detail replays an
 * arbitrary prefix, so it folds the same events here and returns the public
 * `ToolHistory` value the client already renders.
 */
import type { MessageId, ToolHistory, ToolSchema } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'

/** Baseline declarations and resolved updates of the current series. */
interface SeriesHistory {
  tools: readonly ToolSchema[]
  updates: { messageId: MessageId; additions: readonly ToolSchema[] }[]
}

export interface ToolHistoryFold {
  apply(event: SessionEvent): void
  snapshot(): ToolHistory
}

/** Incremental fold over committed events, independent of model capability. */
export class ToolHistoryProjection implements ToolHistoryFold {
  /** Historical declarations indexed by the header sequence referenced by additions. */
  private readonly headers = new Map<number, readonly ToolSchema[]>()
  /** Definitions retained in the current declaration series, including removed tools. */
  private readonly declared = new Map<string, ToolSchema>()
  /** Active definitions from the latest request header. */
  private active: readonly ToolSchema[] = []
  /** Active names reconstructed from the baseline and recorded updates. */
  private readonly available = new Set<string>()
  /** Header that starts the current declaration series; absent before the first header. */
  private baselineSeq: number | undefined
  /** Baseline and resolved updates of the current series. */
  private history: SeriesHistory = { tools: [], updates: [] }

  /**
   * Consume the next committed event in log order.
   * @param event - a session event, including inherited events during restoration.
   */
  apply(event: SessionEvent): void {
    if (event.type === 'request/header') {
      const tools = event.data.header.tools ?? []
      this.headers.set(event.seq, tools)
      const redeclared = tools.some((tool) => {
        const before = this.declared.get(tool.name)
        return before !== undefined && JSON.stringify(before) !== JSON.stringify(tool)
      })
      if (this.baselineSeq === undefined || event.data.reason === 'series' || event.data.startsSeries === true || redeclared) {
        this.baselineSeq = event.seq
        this.declared.clear()
        for (const tool of tools) this.declared.set(tool.name, tool)
        this.history = { tools, updates: [] }
        this.available.clear()
        for (const tool of tools) this.available.add(tool.name)
      }
      this.active = tools
      return
    }
    if (event.type !== 'developer/message') return
    const { message, headerSeq } = event.data
    const definitions = headerSeq === undefined ? [] : this.headers.get(headerSeq)
    const additions = message.content.flatMap((block) => {
      if (block.type !== 'tool-addition') return []
      const tool = definitions?.find(item => item.name === block.toolName)
      if (tool === undefined) throw new Error(`tool history: missing definition for ${block.toolName}`)
      return [tool]
    })
    for (const tool of additions) this.declared.set(tool.name, tool)
    for (const block of message.content) {
      if (block.type === 'tool-addition') this.available.add(block.toolName)
      else if (block.type === 'tool-removal') this.available.delete(block.toolName)
    }
    this.history = {
      tools: this.history.tools,
      updates: [...this.history.updates, { messageId: message.id, additions }],
    }
  }

  /**
   * Read the series history, or the complete active declarations when the
   * baseline and its updates do not account for every active name.
   * @returns the tool history this prefix describes.
   */
  snapshot(): ToolHistory {
    const activeNames = this.active.map(tool => tool.name)
    if (activeNames.length !== this.available.size || activeNames.some(name => !this.available.has(name))) {
      return { tools: this.active, updates: [] }
    }
    return this.history
  }
}
