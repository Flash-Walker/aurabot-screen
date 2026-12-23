/**
 * screen（Aurabot V2 · API 3 移植版）
 *
 * 原 V1 模块（./legacy.mjs + ./lib，api:1）的 hdc 手机操作逻辑原样保留，
 * 这里提供一层 API-3 → V1 形状的适配层（工具 / 指令 / 口令 / 消息 / 发图 / 思考 / 规则）。
 */
import { Schema, h } from 'aurabot'
import { promises as fs } from 'node:fs'
import legacy from './legacy.mjs'

export const name = '手机屏幕'
export const version = '0.2.0'
export const description = '用 hdc 操作鸿蒙手机：命令开应用、点按滑、打字按键、看图看文字，还能自己去玩一阵、边看边记内容再回来汇报'
export const usage = '主人私聊用：/手机 看|状态|桌面|开 <应用> [像人]|停 <应用>|玩 <分钟> [应用] [想干嘛…] [像人]|停。工具：screen_see / screen_layout / screen_tap / screen_swipe / screen_type / screen_key / screen_open / screen_app / screen_status / screen_play / screen_stop。'

export const toolNames = ['screen_see', 'screen_layout', 'screen_tap', 'screen_swipe', 'screen_type', 'screen_key', 'screen_open', 'screen_app', 'screen_status', 'screen_play', 'screen_stop']

export const config = Schema.object({
  hdc: Schema.string().default('').title('hdc 路径').description('留空自动找：PATH → HM_SDK_HOME → D:\\ohos-sdk\\toolchains\\toolchains\\hdc.exe'),
  sn: Schema.string().default('').title('设备 SN').description('留空就用第一台；多台都连着时必须填（hdc list targets 能看到）'),
  wake: Schema.boolean().default(true).title('操作前先唤醒屏幕'),
  preferCommandOpen: Schema.boolean().default(true).title('开应用优先用系统命令（aa start）').description('开：一步到位、省时间省 token；关：退回「点图标 + 搜索」的像人流程'),
  allowShellLaunch: Schema.boolean().default(true).title('允许用系统命令开应用').description('完全关掉就只用「点图标」这一条路（某些受限机型可能需要）'),
  allowForceStop: Schema.boolean().default(true).title('允许用命令停掉点名的应用').description('关掉后只能停「这次自己开的」应用'),
  allowPost: Schema.boolean().default(false).title('允许她自己在手机上发评论/发消息').description('默认关。开了以后她才可能在刷手机时留言，仍然只在主人私聊生效'),
  stepMs: Schema.number().min(3000).max(30000).step(500).default(4500).title('自主玩时两个动作之间的间隔（毫秒）'),
  dumpEvery: Schema.number().min(1).max(10).step(1).default(3).title('自主玩时每几个动作看一次屏幕').description('越大越省 token，越小越不容易迷路；默认 3'),
  playMinutes: Schema.number().min(1).max(30).step(1).default(10).title('说「玩十分钟」但没说数字时的默认时长（分钟）'),
  autoPlay: Schema.boolean().default(true).title('主人说「去玩手机」时由模块直接开玩').description('默认开：识别到「去玩十分钟手机」「去知乎找几篇，半小时」就自己启动循环，不再赌她会不会调工具。关掉后只靠她自己决定调 screen_play'),
  playWant: Schema.number().min(0).max(12).step(1).default(3).title('自主玩时至少要读进几条内容才算「读过」').description('默认 3。没攒够就无视她的「收工」；填 0 = 不看收获，只看时间'),
  frameLines: Schema.number().min(12).max(60).step(1).default(28).title('自主玩时每帧给几行界面文字').description('默认 28。越大越不容易漏内容，也越费 token'),
  frameChars: Schema.number().min(20).max(200).step(10).default(60).title('自主玩时每条界面文字最多几个字').description('默认 60。太短会把长段落截成半句'),
  snippetChars: Schema.number().min(0).max(2000).step(100).default(500).title('自主玩时每帧附带的正文摘录字数上限').description('默认 500；填 0 = 不给摘录，只给清单'),
  doneGraceRatio: Schema.number().default(0.3).hidden(),
  minSteps: Schema.number().default(8).hidden(),
  maxDoneIgnores: Schema.number().default(4).hidden(),
  maxRecoverable: Schema.number().default(12).hidden(),
})

export function apply(ctx) {
  const log = ctx.logger

  function owners() { return Array.isArray(ctx.root.config.owners) ? ctx.root.config.owners : [] }

  function ownerEndpoint() {
    const o = owners().find((x) => x && x.role === 5) || owners()[0]
    if (!o) return null
    let bot = o.botId ? ctx.bots.get(o.botId, o.platform) : undefined
    if (!bot) bot = ctx.bots.find((b) => b.platform === o.platform && b.status === 'online')
    return bot ? { owner: o, bot } : null
  }

  function v1ChatId(target) {
    if (!target) return ''
    return (target.type === 'group' ? 'group:' : target.type === 'private' ? 'private:' : target.type + ':') + target.id
  }

  function v1Message(session) {
    const target = session.target
    return {
      kind: session.type,
      chatId: v1ChatId(target),
      userId: session.userId,
      text: session.content,
      nickname: session.userName,
      __session: session,
    }
  }

  function parseChatId(chatId) {
    const s = String(chatId || '')
    const i = s.indexOf(':')
    if (i < 0) return null
    return { kind: s.slice(0, i), id: s.slice(i + 1) }
  }

  async function sendByChatId(chatId, content, options = {}) {
    const c = parseChatId(chatId)
    if (!c) throw Error('不知道这个聊天 ID：' + chatId)
    let bot = ownerEndpoint()?.bot
    if (!bot) bot = ctx.bots.find((b) => b.platform === 'qq' && b.status === 'online')
    if (!bot) bot = ctx.bots.find((b) => b.status === 'online')
    if (!bot) throw Error('没有在线的机器人')
    if (c.kind === 'private') return bot.sendPrivateMessage(c.id, content, { proactive: true, ...options })
    return bot.sendMessage(c.id, content, { proactive: true, ...options })
  }

  const api = {
    settings: () => ctx.config,
    log: ctx.logger,
    dataDir: (...parts) => ctx.dataDir(...parts.map((x) => String(x)).filter(Boolean)),
    isOwner: (userId) => owners().some((o) => String(o.userId) === String(userId)),
    reply: async (msg, text) => {
      if (msg && msg.__session) return msg.__session.send(String(text))
      if (msg && msg.chatId) return sendByChatId(msg.chatId, String(text))
    },
    send: (chatId, content) => sendByChatId(chatId, content),
    sendImage: async (chatId, file) => {
      const buf = await fs.readFile(file)
      const low = String(file).toLowerCase()
      const mime = low.endsWith('.png') ? 'image/png' : low.endsWith('.webp') ? 'image/webp' : 'image/jpeg'
      const el = h.image(`data:${mime};base64,${buf.toString('base64')}`)
      return sendByChatId(chatId, el)
    },
    ask: (options) => ctx.ask(options),
    think: async (prompt, options = {}) => {
      const ep = ownerEndpoint()
      if (!ep) throw Error('没有在线的主人机器人')
      return ctx.think(ep.bot, { type: 'private', id: String(ep.owner.userId) }, String(prompt), options)
    },
    defineTool: (spec) => spec,
    tool: (builder) => ctx.tool((where) => {
      const target = where.target
      const authority = where.session?.authority ?? 0
      if (!target || target.type !== 'private' || authority < 5) return []
      const chat = { chatId: v1ChatId(target), kind: target.type, userId: where.session?.userId ?? target.id }
      const level = 'full'
      const res = builder({ chat, level })
      return Array.isArray(res) ? res : res ? [res] : []
    }, toolNames),
    on: (event, handler) => {
      if (event !== 'message') return ctx.on(event, handler)
      return ctx.middleware(async (session, next) => {
        const claimed = await handler(v1Message(session))
        if (claimed === true) return
        return next()
      })
    },
    command: (c) => {
      const b = ctx.command(c.name)
      if (Array.isArray(c.aliases) && c.aliases.length) b.alias(...c.aliases)
      b.description(c.desc || c.name).authority(5)
      b.action(async (argv) => {
        try {
          const msg = v1Message(argv.session)
          const out = await c.run(String(argv.rawArgs || '').trim(), msg)
          if (out !== undefined && out !== null && out !== '') await argv.session.send(String(out))
        } catch (e) {
          log.warn('[screen] 指令失败：' + String(e?.message || e))
          await argv.session.send('手机操作失败：' + String(e?.message || e))
        }
      })
      return b
    },
    rule: (fn) => ctx.prompt.section('screen-rules', (where) => {
      const kind = where.target?.type === 'private' ? 'private' : 'social'
      const res = typeof fn === 'function' ? fn(kind, ctx.config) : fn
      return res || ''
    }),
    // V1 的面板接口 /status /play /shot 没移植（设置改用 V2 自动配置表单）
    route: () => () => {},
    onDispose: (fn) => ctx.on('dispose', fn),
  }

  legacy.setup(api)
  log.info('[screen] 手机屏幕模块已加载（V2 API 3 适配层）')
}
