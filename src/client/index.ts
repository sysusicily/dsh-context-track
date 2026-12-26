/**
 * One web client for the browser host and the Desktop Electron shell.
 * Entries: a conversation tab, a right-sidebar guide page, and a left-sidebar
 * panel row that opens the same panel in the centre.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-gateway/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import { TraceIcon, TraceTabTitle } from './Icon.js'
import { en, NS, zh } from './locales.js'
import { trackRemote } from './remote.js'
import './slots.js'
import { TraceMain, TracePage, type TrackInject } from './TracePage.js'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Context-trace panel copy. */
    'dsh-context-track': keyof typeof zh
  }
}

/** Conversation tab id. Registered at order 30, after the tab at order 20. */
export const VIEW_ID = 'context-track'

/** Right-sidebar type id and kind. A bare name could collide with another plugin. */
export const TAB_ID = 'dsh-context-track'

/**
 * Left-sidebar row and the centre panel it opens.
 * Order 30, after the rows at 0, 10, and 20.
 */
export const PANEL_ID = 'dsh-context-track'

/**
 * Cordis services this plugin waits for before `apply`.
 * `remote:track` (or `remote.track` on dsh 0.3.x) is not in this list: nothing
 * else mounts it, so waiting here would leave the plugin pending. `apply`
 * mounts it, then a child context injects whichever key the host registered.
 * Cordis only allows reading a service from a context that injects it.
 * `sidebarRightTabs` is also deferred: the conversation tab still registers
 * when a host has no right sidebar.
 */
export const inject = ['slots', 'locale', 'remote']

/**
 * Register the three entries. They share one panel and one remote.
 * @param ctx - browser plugin context.
 */
export async function apply(ctx: Context): Promise<void> {
  await ctx.remote.$mount(trackRemote)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-context-track: dictionaries')
  const t = ctx.locale.bind(NS)
  // dsh >=0.4 uses `remote:track`; dsh 0.3.x registers `remote.track`.
  const remoteTrackKey = ctx.get('remote:track', false) === undefined && ctx.get('remote.track', false) !== undefined
    ? 'remote.track'
    : 'remote:track'
  ctx.inject([remoteTrackKey], (trackCtx) => {
    const getNode = (sessionId: string, nodeId: string) => trackCtx.remote.track.getNode(sessionId, nodeId)
    const getTurn = (sessionId: string, turnId: string, attemptId: string) => (
      trackCtx.remote.track.getTurn(sessionId, turnId, attemptId)
    )
    trackCtx.slots.inject('conversation.view', () => trackCtx.slots.register({
      name: 'conversation.view',
      id: VIEW_ID,
      order: 30,
      locale: NS,
      label: () => t('panel'),
      inject: (): TrackInject => ({ getNode, getTurn }),
    }, TracePage))
    trackCtx.inject(['sidebarRightTabs'], (sideCtx) => {
      sideCtx.effect(() => sideCtx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_ID,
        title: () => t('panel'),
        guide: [{
          id: VIEW_ID,
          order: 30,
          title: () => t('panel'),
          description: () => t('guide'),
          icon: TraceIcon,
        }],
      }), 'dsh-context-track: sidebar type')
      sideCtx.slots.inject('sidebar.right.pane.tab', () => sideCtx.slots.register({
        name: 'sidebar.right.pane.tab',
        key: TAB_ID,
        locale: NS,
        inject: (): TrackInject => ({ getNode, getTurn }),
      }, TracePage))
      sideCtx.slots.inject('sidebar.right.pane.tab.title', () => sideCtx.slots.register({
        name: 'sidebar.right.pane.tab.title',
        key: TAB_ID,
        locale: NS,
      }, TraceTabTitle))
    })
    // The row and the centre page share one id. `slots.inject` waits until the
    // shell declares each seat, so a host without the left sidebar still mounts
    // the conversation tab and the right-sidebar page.
    trackCtx.slots.inject('sidebar.panellist', () => trackCtx.slots.register({
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: 30,
      locale: NS,
      label: () => t('panel'),
    }, TraceIcon))
    trackCtx.slots.inject('main', () => trackCtx.slots.register({
      name: 'main',
      key: PANEL_ID,
      locale: NS,
      inject: (): TrackInject => ({ getNode, getTurn }),
    }, TraceMain))
  })
}
