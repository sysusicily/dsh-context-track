import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it } from 'vitest'
import { apply as applyClient } from '../src/client/index.ts'
import { childExpandable, defaultExpanded, emptyTrack, toggleExpanded } from '../src/shared/model.ts'
import { traceCss } from '../src/client/styles.ts'

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return path.endsWith('.ts') || path.endsWith('.tsx') ? [readFileSync(path, 'utf8')] : []
  })
}

describe('client', () => {
  it('keeps expansion in component state and leaves the projection untouched', () => {
    const track = emptyTrack()
    // The tree starts fully open, so any row's fallback is expanded.
    expect(defaultExpanded('turn', 'running')).toBe(true)
    expect(defaultExpanded('turn', 'ok')).toBe(true)
    expect(defaultExpanded('step', 'ok')).toBe(true)
    const open = toggleExpanded({}, 'sess:turn:1', false)
    expect(open).toEqual({ 'sess:turn:1': true })
    expect(toggleExpanded(open, 'sess:turn:1', false)).toEqual({ 'sess:turn:1': false })
    expect(track).toEqual(emptyTrack())
    expect(childExpandable('external')).toBe(false)
  })

  it('uses alias colors, one web client, and no desktop-only frame', () => {
    expect(traceCss).toContain('--dsw-alias-')
    expect(traceCss).not.toContain('--dsh-frame-leading-clearance')
    expect(traceCss).toContain('[data-platform=\'darwin\'] .dsh-context-track-main')
    expect(traceCss).toContain('[data-conversation-scroll]:has(.dsh-context-track) > [data-composer-seat]:not(:has([data-approval-key], [data-question-key], [data-plan-review-key]))')
    expect(traceCss).toContain('[data-conversation-scroll]:has(.dsh-context-track) ~ [data-width-handle]')
    expect(traceCss).toContain('--dsh-frame-top-clearance')
    const withoutPalette = traceCss.replace(/\/\* palette \*\/[\s\S]*?\/\* \/palette \*\//, '')
    expect(withoutPalette).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(traceCss).toContain('--dsh-cat-tools')
    expect(traceCss).toContain('--dsh-json-string')
    expect(traceCss).not.toContain('.dsh-context-track-json-string { color: var(--dsw-alias-state-success-primary)')
    expect(traceCss).not.toContain('.dsh-context-track-json-boolean { color: var(--dsw-alias-state-error-primary)')
    expect(traceCss).not.toMatch(/rgb\(|rgba\(/)
    const client = sources(join(process.cwd(), 'src/client')).join('\n')
    expect(client).not.toContain('iframe')
    expect(client).not.toMatch(/from ['"]highlight\.js['"]/)
    expect(client).not.toMatch(/from ['"]shiki['"]/)
    expect(client).not.toMatch(/from ['"]echarts['"]/)
    expect(client).not.toMatch(/from ['"]recharts['"]/)
    expect(client).not.toContain('BrowserWindow')
    expect(client).not.toMatch(/from ['"]\.\.\/host/)
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
      dsh: { client: { platform: string } }
    }
    const materialize = readFileSync(join(process.cwd(), 'src/host/materialize.ts'), 'utf8')
    const toolHistory = readFileSync(join(process.cwd(), 'src/host/tool-history.ts'), 'utf8')
    expect(materialize).not.toContain('deepseek-harness')
    // Offline replay folds the surface and the header through public exports, never a build-layout deep import.
    expect(materialize).toContain("from '@deepseek-ai/dsh-session-store'")
    expect(materialize).not.toContain('foldRequestHeader')
    expect(readFileSync(join(process.cwd(), 'lib/host/materialize.js'), 'utf8')).not.toContain('foldRequestHeader')
    expect(toolHistory).not.toContain('/lib/')
    expect(toolHistory).not.toMatch(/require\.resolve\(['"]@deepseek-ai/)
    const entry = readFileSync(join(process.cwd(), 'src/client/index.ts'), 'utf8')
    expect(entry).toContain("export const inject = ['slots', 'locale', 'remote']")
    expect(entry).toContain("name: 'conversation.view'")
    expect(entry).toContain("name: 'sidebar.right.pane.tab'")
    expect(entry).toContain("inject(['sidebarRightTabs']")
    expect(entry).toContain("name: 'sidebar.panellist'")
    expect(entry).toContain("name: 'main'")
    expect(entry).toContain('PANEL_ID')
    expect(entry).toContain("ctx.get('remote:track', false)")
    expect(entry).toContain("ctx.inject([remoteTrackKey]")
    expect(entry).not.toMatch(/[^k]ctx\.remote\.track/)
    expect(pkg.dsh.client.platform).toBe('web')
    const patch = readFileSync(join(process.cwd(), 'cordis.patch.yml'), 'utf8')
    expect(patch).toContain('id: dsh-context-track')
    expect(patch).not.toContain('client')
  })

  it('injects remote:track on dsh >=0.4 hosts and falls back to remote.track on 0.3.x hosts', async () => {
    for (const key of ['remote:track', 'remote.track'] as const) {
      const ctx = new Context()
      const injectedKeys: unknown[] = []
      const registeredSlots: string[] = []
      const origInject = ctx.inject.bind(ctx)
      ctx.inject = ((deps: unknown, cb: unknown) => {
        injectedKeys.push(deps)
        return origInject(deps as never, cb as never)
      }) as typeof ctx.inject
      ctx.provide('remote' as never, {
        async $mount() {
          ctx.provide(key as never, {
            getNode: async () => ({ ok: true }),
            getTurn: async () => ({ ok: true }),
          })
        },
      })
      ctx.provide('locale' as never, {
        register: () => () => {},
        bind: () => (k: string) => k,
      })
      ctx.provide('slots' as never, {
        inject(_name: string, cb: () => void) {
          cb()
          return () => {}
        },
        register(def: { name: string }) {
          registeredSlots.push(def.name)
          return () => {}
        },
      })
      await applyClient(ctx)
      expect(injectedKeys[0]).toEqual([key])
      expect(registeredSlots).toContain('conversation.view')
      expect(registeredSlots).toContain('sidebar.panellist')
      expect(registeredSlots).toContain('main')
    }
  })

  it('keeps engines.dsh and peerDependencies open for future host releases', () => {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
      engines: { dsh: string }
      peerDependencies: Record<string, string>
    }
    expect(pkg.engines.dsh).toBe('>=0.3.0-0')
    expect(pkg.peerDependencies['@deepseek-ai/cordis']).toBe('>=4.2.0-0')
    expect(pkg.peerDependencies.react).toBe('>=18.2.0')
    for (const [name, range] of Object.entries(pkg.peerDependencies)) {
      if (name.startsWith('@deepseek-ai/dsh-')) {
        expect(range).toBe('>=0.3.0-0')
      }
    }
  })
})
