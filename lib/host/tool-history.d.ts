/**
 * Tool declarations in force after a log prefix: the baseline series and the
 * developer-message additions resolved against their historical headers.
 *
 * `@deepseek-ai/dsh-session-store` keeps this fold internal and only exposes it
 * for a whole live Session (`Session.toolHistory()`). A trace detail replays an
 * arbitrary prefix, so it folds the same events here and returns the public
 * `ToolHistory` value the client already renders.
 */
import type { ToolHistory } from '@deepseek-ai/dsh-llm';
import type { SessionEvent } from '@deepseek-ai/dsh-session';
export interface ToolHistoryFold {
    apply(event: SessionEvent): void;
    snapshot(): ToolHistory;
}
/** Incremental fold over committed events, independent of model capability. */
export declare class ToolHistoryProjection implements ToolHistoryFold {
    /** Historical declarations indexed by the header sequence referenced by additions. */
    private readonly headers;
    /** Definitions retained in the current declaration series, including removed tools. */
    private readonly declared;
    /** Active definitions from the latest request header. */
    private active;
    /** Active names reconstructed from the baseline and recorded updates. */
    private readonly available;
    /** Header that starts the current declaration series; absent before the first header. */
    private baselineSeq;
    /** Baseline and resolved updates of the current series. */
    private history;
    /**
     * Consume the next committed event in log order.
     * @param event - a session event, including inherited events during restoration.
     */
    apply(event: SessionEvent): void;
    /**
     * Read the series history, or the complete active declarations when the
     * baseline and its updates do not account for every active name.
     * @returns the tool history this prefix describes.
     */
    snapshot(): ToolHistory;
}
//# sourceMappingURL=tool-history.d.ts.map