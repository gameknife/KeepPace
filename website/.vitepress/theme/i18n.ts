export interface I18nContent {
  meta: {
    appId: 'keeppace' | 'keepwise' | 'keepdesk'
    repoUrl: string
    releasesUrl: string
    license: string
  }
  hero: {
    badge: string
    title1: string
    title2: string
    subtitle: string
    quickstart: string
    github: string
    docs: string
    scrollHint: string
    platformTags: string[]
    scenes: Array<{
      name: string
      title: string
      desc: string
      image: string
      frame: 'desktop' | 'mobile'
      hud: string[]
      highlights?: string[]
    }>
  }
  features: {
    badge: string
    title: string
    desc: string
    items: Array<{
      icon: string
      title: string
      summary: string
      glowColor: string
      points: string[]
    }>
  }
  showcase: {
    badge: string
    title: string
    desc: string
    paletteNote: string
    categories: Array<{ id: string; name: string }>
    cards: Array<{
      id: string
      name: string
      category: string
      categoryName: string
      subtitle: string
      desc: string
      tags: string[]
      meta: string
    }>
  }
  specs: {
    badge: string
    title: string
    desc: string
    metrics: Array<{
      val: string
      unit: string
      label: string
      sub: string
    }>
    tableTitle: string
    tableEnv: string
    tableHeaders: string[]
    rows: Array<{
      item: string
      value: string
      detail: string
      highlight?: boolean
    }>
    footerLabel: string
    footerCode: string
  }
  quickstart: {
    badge: string
    title: string
    desc: string
    copied: string
    copyBtn: string
    platforms: Array<{
      id: string
      name: string
      icon: string
      html: string
      raw: string
    }>
    footerTip: string
  }
  ecosystem: {
    badge: string
    title: string
    desc: string
    groups: Array<{
      category: string
      items: Array<{ name: string; role: string }>
    }>
    familyTitle: string
    familyDesc: string
    currentLabel: string
    visitSite: string
    visitRepo: string
    licenseTitle: string
    licenseDesc: string
    starBtn: string
  }
}

export const zhCN: I18nContent = {
  meta: {
    appId: 'keeppace',
    repoUrl: 'https://github.com/gameknife/KeepPace',
    releasesUrl: 'https://github.com/gameknife/KeepPace/releases',
    license: 'MIT'
  },
  hero: {
    badge: '知系 · KEEP SUITE · 守心律 · 循节律',
    title1: '安静克制的个人健康手记。',
    title2: '本地优先、端到端加密的原生应用',
    subtitle:
      '知律 KeepPace 连接 Google Health / Fitbit Air，将体征简报、年度热力图、GPS 运动轨迹、睡眠恢复与随手手记收纳于本机 SQLite，并支持桌面与 Android 端到端加密同步。',
    quickstart: '快速上手',
    github: 'GitHub 仓库',
    docs: '文档手册 →',
    scrollHint: '向下滚动探索更多',
    platformTags: ['Windows / macOS / Linux', 'Android 移动端', '森系苔绿 · 4 套色板', 'MIT 开源'],
    scenes: [
      {
        name: '桌面端主视图',
        title: 'KeepPace.exe · 玉瓷浅色 · 森系苔绿',
        desc: '今日简报、核心体征、52 周年度热力图、生活打卡与近期运动轨迹一屏呈现',
        image: '/screenshots/keeppace-desktop-light.png',
        frame: 'desktop',
        hud: ['Tauri 2 + Rust', 'SQLite 本地库', 'Argon2id + XChaCha20']
      },
      {
        name: 'Android 移动端',
        title: 'KeepPace Android · 随身查看与即时打卡',
        desc: '共享 MobileHeader 与 4 项安静底部栏，随时回看今日体征并一键写库同步至 COS',
        image: '/screenshots/keeppace-mobile-light.png',
        frame: 'mobile',
        hud: ['Android 原生', 'COS 跨端合并', '生活标签即时同步'],
        highlights: [
          '与桌面端一致的森系苔绿 / 曜石深色视觉语言',
          '今天 · 运动 · 睡眠 · 趋势 四大安静视图',
          '零阻力生活打卡与随记，写库即触发端到端加密同步',
          '手机端不存放 Google OAuth 凭据，安全边界清晰'
        ]
      }
    ]
  },
  features: {
    badge: 'CORE CAPABILITIES',
    title: '为什么选择 知律 KeepPace？',
    desc: '告别嘈杂的社交排行与臃肿广告。用原生应用的速度与平静排版，长期留存并真正拥有属于你自己的健康轨迹。',
    items: [
      {
        icon: 'heart',
        title: '今日简报与年度热力图',
        summary: '按时段与个人历史基线生成温暖简报，尊重真实数据，缺失值留空不伪造零值。',
        glowColor: 'rgba(77, 141, 96, 0.14)',
        points: [
          '步数、主睡眠、静息心率、HRV 与近 6/7 日节律条一屏直观呈现',
          '年度健康热力图支持步数、锻炼距离、活动消耗、活跃区间与睡眠多指标切换',
          '滚动 52 周与自然年视图自由切换，全面适配玉瓷浅色与曜石深色主题',
          '按 90 天窗口分批原子抓取入库，杜绝不完整快照污染长期趋势'
        ]
      },
      {
        icon: 'map',
        title: '运动 GPS 轨迹与睡眠恢复',
        summary: '按需拉取并缓存 TCX 轨迹，在完全本地的地图层回放配速与心率，不上传一行轨迹数据。',
        glowColor: 'rgba(140, 122, 173, 0.14)',
        points: [
          '按运动类型与是否含 GPS 快速筛选训练记录，保留真实 activeDuration 有效时长',
          '本地打包 Leaflet + OpenStreetMap，支持深色调滤镜与纯轨迹模式',
          '原始 WGS84 路线本机叠加，20 秒滑动窗口估算轨迹配速，静止清晰标注',
          '主睡眠与小睡分离、深睡/核心/REM 分期可视化，结合体重实测与 BMI 追踪'
        ]
      },
      {
        icon: 'spark',
        title: '零阻力打卡与阶段分享海报',
        summary: '客观指标之外，把当天的咖啡、练爽了、轻食或一句随记轻巧留存，一键生成精美海报。',
        glowColor: 'rgba(77, 141, 96, 0.12)',
        points: [
          '点击生活标签（咖啡、练爽了、轻食、晚睡等）即时写库并自动触发同步',
          '一键生成 1080 × 1350 双主题（浅色 / 深色）高清 PNG 阶段手记海报',
          '桌面端自动归档至同目录 分享图片/（前缀 KeepPace-），开箱即可分享',
          '桌面 34px 留空悬浮标题栏 + 4 视图安静侧栏，专注阅读与记录本身'
        ]
      },
      {
        icon: 'shield',
        title: '本地优先与 COS 端到端加密同步',
        summary: '便携单文件即开即用，基于共享 crate keep-sync-cos 实现跨设备零知识密文同步。',
        glowColor: 'rgba(50, 102, 68, 0.14)',
        points: [
          'Argon2id（按 keeppace-sync-key::{workspace_id} 派生）+ XChaCha20-Poly1305 + BLAKE3',
          '独立 keeppace-sync 通道与 kpcsync1_ 分享码，与知衡、知序完全隔离',
          'Google OAuth 凭据（.private/ghealth/）严格留存本机，永不纳入云同步',
          '跨端合并保留桌面端 Fitbit 指标并对移动端生活标签取并集，内置脏锁自愈'
        ]
      }
    ]
  },
  showcase: {
    badge: 'VIEWS & WORKFLOWS',
    title: '双端安静布局，覆盖健康记录全流程',
    desc: '桌面端与 Android 移动端共享同一套 @keep-suite/tokens 设计系统，支持玉瓷浅色 / 曜石深色 × 4 套色板自由切换。',
    paletteNote: '默认森系苔绿（Sage），应用内可一键切换极光蓝调、翡翠私行、森系苔绿与晨曦暖金',
    categories: [
      { id: 'all', name: '全部视图' },
      { id: 'daily', name: '日常与节律' },
      { id: 'analysis', name: '运动与睡眠' },
      { id: 'output', name: '打卡与多端' }
    ],
    cards: [
      {
        id: 'today',
        name: '今天 · 今日简报',
        category: 'daily',
        categoryName: '日常与节律',
        subtitle: 'Warm Daily Brief',
        desc: '依据时段与个人历史基线生成温暖简报，汇集今日步数、主睡眠、静息心率、HRV 与近 6/7 日节律条，不伪造任何零值。',
        tags: ['今日简报', 'HRV', '静息心率', '真实基线'],
        meta: '桌面端 + Android'
      },
      {
        id: 'heatmap',
        name: '年度健康热力图',
        category: 'daily',
        categoryName: '日常与节律',
        subtitle: '52-Week / Calendar Matrix',
        desc: '按步数、锻炼距离、活动消耗、活跃区间与睡眠五种维度回看全年节律，点击任意日期直达当日健康手记。',
        tags: ['52 周滚动', '自然年', '多指标', '暗色适配'],
        meta: '玉瓷浅色 / 曜石深色'
      },
      {
        id: 'workouts',
        name: '运动与 GPS 足迹',
        category: 'analysis',
        categoryName: '运动与睡眠',
        subtitle: 'Offline Leaflet + TCX',
        desc: '按需拉取并本地缓存 Google Health TCX 轨迹，在离线 Leaflet + OpenStreetMap 上回放路线、配速与心率曲线。',
        tags: ['TCX 轨迹', 'WGS84', '滑动配速', '纯轨迹模式'],
        meta: '轨迹零上传'
      },
      {
        id: 'sleep',
        name: '睡眠与恢复分期',
        category: 'analysis',
        categoryName: '运动与睡眠',
        subtitle: 'Deep · Core · REM',
        desc: '主睡眠与日间小睡分离呈现，清晰拆解深睡、核心、REM 睡眠分期与近 7 日节律变化，辅助掌握恢复状态。',
        tags: ['主睡眠', '小睡分离', '分期可视化', '7 日节律'],
        meta: 'UTC+8 归属校准'
      },
      {
        id: 'body',
        name: '身体与长期趋势',
        category: 'analysis',
        categoryName: '运动与睡眠',
        subtitle: 'Weight & BMI Tracking',
        desc: '持续追踪实测体重与 BMI 变化曲线，把短期波动放入长期视角，轻松洞察体脂与训练节律之间的联动。',
        tags: ['体重实测', 'BMI 趋势', '长期曲线', '克转千克'],
        meta: 'SQLite 原子入库'
      },
      {
        id: 'poster',
        name: '生活打卡与分享海报',
        category: 'output',
        categoryName: '打卡与多端',
        subtitle: '1080 × 1350 Dual-Theme PNG',
        desc: '轻点生活标签写下一句随记，一键导出双主题高分辨率阶段手记海报，支持在 Android 移动端随时随手记录。',
        tags: ['生活标签', '随手手记', '双主题海报', 'COS 合并'],
        meta: '分享图片/KeepPace-*.png'
      }
    ]
  },
  specs: {
    badge: 'LOCAL-FIRST & PRIVACY',
    title: '透明的数据架构与端到端加密边界',
    desc: '所有健康数据与轨迹缓存均沉淀于你掌控的本地 SQLite 数据库；同步链路零知识加密，地图瓦片与 OAuth 凭据严格隔离。',
    metrics: [
      { val: '100%', unit: 'Local', label: '本地 SQLite 存储', sub: '.private/app/health.sqlite 完全掌控' },
      { val: 'XChaCha20', unit: '+ Argon2id', label: '端到端加密同步', sub: 'BLAKE3 校验，COS 仅存放密文' },
      { val: '45+', unit: 'Tests', label: '领域算法单测', sub: '前端算法 + Rust 跨端合并双保险' },
      { val: 'Single', unit: 'EXE', label: 'Windows 便携绿色版', sub: '双击即用，隔离 WebView2 缓存' }
    ],
    tableTitle: '知律 · KeepPace 产品规格与本地目录清单',
    tableEnv: 'Tauri 2 · React 19 · TypeScript 5.8 · Rust · SQLite',
    tableHeaders: ['项目', '规格 / 路径', '说明'],
    rows: [
      { item: '产品标识', value: 'com.gameknife.keeppace', detail: '知律 · KeepPace，隶属知系 Keep Suite', highlight: true },
      { item: '默认视觉主题', value: '森系苔绿 (sage)', detail: '支持 玉瓷浅色 / 曜石深色 × 4 套共享色板切换' },
      { item: '目标平台', value: 'Win / macOS / Linux + Android', detail: '桌面原生便携 App + Android 移动随身客户端' },
      { item: '核心数据库', value: '.private/app/health.sqlite', detail: '指标、运动、睡眠、体重、手记与 TCX 轨迹缓存', highlight: true },
      { item: 'OAuth 凭据隔离', value: '.private/ghealth/', detail: '严格本机留存，永不纳入 COS 同步；登录瞬间启用临时回环端口' },
      { item: 'COS 同步通道', value: 'keeppace-sync/{ws}', detail: '分享码前缀 kpcsync1_ · 快照扩展名 .kpcsnap · 仅同步 health.sqlite', highlight: true },
      { item: '导出与原始快照', value: '分享图片/ · data/', detail: '双主题 1080×1350 PNG 海报与原始 JSON 快照归档' }
    ],
    footerLabel: '一键校验与单测：',
    footerCode: 'npm run build && npm test && npm run test:rust'
  },
  quickstart: {
    badge: 'QUICK START',
    title: '从下载即用到源码构建，一步到位',
    desc: 'Windows 用户可直接双击便携版 KeepPace.exe 运行；开发者只需检出同级 keep-suite-kit 即可完成桌面与 Android 全端构建。',
    copied: '已复制命令',
    copyBtn: '复制命令',
    platforms: [
      {
        id: 'portable',
        name: '便携使用 (Windows)',
        icon: '⚡',
        html: `<span class="c-comment"># 1. 下载 KeepPace.exe（或自行构建），放入任意可写目录</span>
<span class="c-comment"># 2. 放入 Google Desktop OAuth 凭据（可选，用于同步 Google Health / Fitbit）</span>
mkdir -p .private/ghealth
cp client_secret.json .private/ghealth/client_secret.json

<span class="c-comment"># 3. 双击 KeepPace.exe 启动（自动在同目录创建 .private/app/health.sqlite）</span>
<span class="c-cmd">./KeepPace.exe</span>`,
        raw: `mkdir -p .private/ghealth\ncp client_secret.json .private/ghealth/client_secret.json\n./KeepPace.exe`
      },
      {
        id: 'dev',
        name: '本地开发与单测',
        icon: '🛠️',
        html: `<span class="c-comment"># 1. 同级目录检出共享套件 keep-suite-kit 并构建</span>
<span class="c-cmd">git clone</span> https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit
<span class="c-cmd">cd</span> ../keep-suite-kit && npm install && npm run build

<span class="c-comment"># 2. 安装 KeepPace 依赖并启动 Tauri 桌面开发模式</span>
<span class="c-cmd">cd</span> ../KeepPace && npm install
<span class="c-cmd">npx tauri dev</span>

<span class="c-comment"># 3. 运行 45 项前端领域算法单测与 Rust 单元测试</span>
<span class="c-cmd">npm test</span> && <span class="c-cmd">npm run test:rust</span>`,
        raw: `git clone https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit\ncd ../keep-suite-kit && npm install && npm run build\ncd ../KeepPace && npm install\nnpx tauri dev`
      },
      {
        id: 'build',
        name: 'Windows 单文件构建',
        icon: '📦',
        html: `<span class="c-comment"># 构建单文件便携版 KeepPace.exe（内嵌前端资源）</span>
<span class="c-cmd">.\\scripts\\build-app.ps1</span>

<span class="c-comment"># 可选：将 Google Desktop OAuth 客户端配置一并内置进 EXE</span>
<span class="c-cmd">.\\scripts\\build-app.ps1</span> -GoogleOAuthClientPath '.private\\ghealth\\client_secret.json'`,
        raw: `.\\scripts\\build-app.ps1`
      },
      {
        id: 'android',
        name: 'Android 构建',
        icon: '📱',
        html: `<span class="c-comment"># 前置要求：JDK 17 · Android SDK/NDK · adb · Rust target aarch64-linux-android</span>
<span class="c-cmd">npx tauri android init</span>

<span class="c-comment"># 同步知系固化应用图标</span>
<span class="c-cmd">python</span> ../keep-suite-kit/scripts/sync-app-icons.py

<span class="c-comment"># 构建 Android APK / AAB（数据通过 COS 密文通道从桌面端同步）</span>
<span class="c-cmd">npx tauri android build</span>`,
        raw: `npx tauri android init\npython ../keep-suite-kit/scripts/sync-app-icons.py\nnpx tauri android build`
      }
    ],
    footerTip: '需要配置 Google Health OAuth 只读权限与数据口径说明？请查阅文档手册中的「Google Health / Fitbit 授权」章节。'
  },
  ecosystem: {
    badge: 'TECH STACK & KEEP SUITE',
    title: '现代原生技术栈 · 知系产品家族',
    desc: '基于 Tauri 2 与 Rust 打造极低内存占用的原生体验，并与知序 KeepDesk、知衡 KeepWise 共享统一的 keep-suite-kit 设计与同步内核。',
    groups: [
      {
        category: '原生壳层与跨端运行时',
        items: [
          { name: 'Tauri 2', role: '桌面 + Android 原生容器与安全沙箱' },
          { name: 'Rust Stable', role: 'OAuth 抓取、SQLite 原子合并与加密引擎' },
          { name: 'keep-tauri-core', role: '便携路径解析、WebView2 隔离与无边框标题栏' },
          { name: 'SQLite', role: '本机 .private/app/health.sqlite 单文件持久化' }
        ]
      },
      {
        category: '前端界面与离线地图',
        items: [
          { name: 'React 19 + TS 5.8', role: '类型安全的响应式健康手记视图层' },
          { name: 'Vite 7', role: '极速开发热重载与内嵌资源构建' },
          { name: 'Leaflet + OSM', role: '本地打包离线叠加 WGS84 GPS 运动轨迹' },
          { name: '@keep-suite/tokens', role: '玉瓷浅色 / 曜石深色 × 4 套共享色板' }
        ]
      },
      {
        category: '健康数据源与口径',
        items: [
          { name: 'Google Health API', role: '官方只读 OAuth Scope（步数/睡眠/心率/位置）' },
          { name: 'Fitbit Air', role: '90 天分批抓取、完整成功后原子入库' },
          { name: 'TCX 按需缓存', role: '20 秒滑动窗口估算配速，保留原始坐标' },
          { name: '双主题分享海报', role: '1080 × 1350 PNG 阶段健康手记导出' }
        ]
      },
      {
        category: '加密同步与工程质量',
        items: [
          { name: 'keep-sync-cos', role: '共享腾讯云 COS 端到端加密同步引擎' },
          { name: 'Argon2id + XChaCha20', role: '工作空间派生密钥与对称认证加密' },
          { name: 'BLAKE3 校验', role: '快照完整性校验与进程内脏锁自愈' },
          { name: '45+ 单元测试', role: '覆盖日期归属、配速、热力图与跨端合并' }
        ]
      }
    ],
    familyTitle: '知系 · Keep Suite 产品家族',
    familyDesc: '三款克制安静的本地优先个人应用，共享品牌固化资产、Design Tokens 与独立隔离的端到端加密同步引擎。',
    currentLabel: '当前项目',
    visitSite: '项目主页',
    visitRepo: 'GitHub',
    licenseTitle: '自由开源 · MIT 协议',
    licenseDesc: 'KeepPace 由 gameknife 维护，所有代码公开透明，欢迎下载使用、查阅架构或参与改进。',
    starBtn: '在 GitHub 上 Star KeepPace'
  }
}

export const enUS: I18nContent = {
  meta: {
    appId: 'keeppace',
    repoUrl: 'https://github.com/gameknife/KeepPace',
    releasesUrl: 'https://github.com/gameknife/KeepPace/releases',
    license: 'MIT'
  },
  hero: {
    badge: 'KEEP SUITE · STAY IN RHYTHM',
    title1: 'A calm, local-first health journal.',
    title2: 'Native speed with end-to-end encrypted sync',
    subtitle:
      'KeepPace connects with Google Health / Fitbit Air to unify daily briefs, 52-week heatmaps, offline GPS workout replay, sleep stages, and zero-friction notes in a local SQLite database across desktop and Android.',
    quickstart: 'Quick Start',
    github: 'GitHub Repo',
    docs: 'Documentation →',
    scrollHint: 'Scroll to explore',
    platformTags: ['Windows / macOS / Linux', 'Android App', 'Sage Palette · 4 Themes', 'MIT License'],
    scenes: [
      {
        name: 'Desktop Overview',
        title: 'KeepPace.exe · Porcelain Light · Sage',
        desc: 'Daily brief, core vitals, 52-week health heatmap, lifestyle check-ins, and recent workouts in one serene workspace',
        image: '/screenshots/keeppace-desktop-light.png',
        frame: 'desktop',
        hud: ['Tauri 2 + Rust', 'Local SQLite', 'Argon2id + XChaCha20']
      },
      {
        name: 'Android Mobile',
        title: 'KeepPace Android · Vitals & Instant Check-ins',
        desc: 'Shared MobileHeader and calm 4-tab bottom bar for checking today’s vitals and syncing micro-notes anywhere',
        image: '/screenshots/keeppace-mobile-light.png',
        frame: 'mobile',
        hud: ['Native Android', 'COS Smart Merge', 'Instant Tag Sync'],
        highlights: [
          'Matching Sage light & Obsidian dark visual language',
          '4 calm tabs: Today, Workouts, Sleep, and Body Trends',
          'One-tap lifestyle check-ins trigger encrypted COS sync immediately',
          'Google OAuth credentials remain desktop-only for strict security boundaries'
        ]
      }
    ]
  },
  features: {
    badge: 'CORE CAPABILITIES',
    title: 'Why choose KeepPace?',
    desc: 'No noisy leaderboards or ad clutter. Own your long-term health timeline in a fast, quiet native app built on local-first principles.',
    items: [
      {
        icon: 'heart',
        title: 'Daily Brief & Annual Heatmap',
        summary: 'Warm context-aware daily briefings anchored to your personal baseline—missing values stay empty, never faked as zeros.',
        glowColor: 'rgba(77, 141, 96, 0.14)',
        points: [
          'Real steps, main sleep, resting heart rate, HRV, and 6/7-day rhythm strips at a glance',
          'Annual heatmap supports steps, distance, active calories, zone minutes, and sleep',
          'Switch seamlessly between rolling 52-week and calendar year across Light & Dark themes',
          '90-day batched fetching with atomic SQLite commits prevents partial snapshot pollution'
        ]
      },
      {
        icon: 'map',
        title: 'GPS Route Replay & Sleep Recovery',
        summary: 'On-demand TCX route caching rendered locally on bundled Leaflet + OpenStreetMap—zero GPS coordinates uploaded.',
        glowColor: 'rgba(140, 122, 173, 0.14)',
        points: [
          'Filter workouts by type or GPS availability using true activeDuration excluding pauses',
          'Bundled Leaflet + OpenStreetMap with dark-mode tile filter and pure-track mode',
          'Local WGS84 overlay with 20-second sliding pace window and clear stationary detection',
          'Main sleep vs. naps separation, Deep/Core/REM stages, plus weight and BMI tracking'
        ]
      },
      {
        icon: 'spark',
        title: 'Zero-Friction Notes & Share Posters',
        summary: 'Pair objective metrics with lightweight daily tags and export publication-grade 1080×1350 posters in one click.',
        glowColor: 'rgba(77, 141, 96, 0.12)',
        points: [
          'Tap lifestyle tags (coffee, great workout, light meal, late sleep) for instant SQLite persistence',
          'One-click 1080 × 1350 dual-theme (Porcelain Light / Obsidian Dark) PNG poster export',
          'Desktop automatically saves posters alongside the app in 分享图片/ (KeepPace-* prefix)',
          '34px borderless overlay titlebar and uncluttered 4-view navigation sidebar'
        ]
      },
      {
        icon: 'shield',
        title: 'Local-First & Encrypted COS Sync',
        summary: 'Portable single-executable desktop app paired with zero-knowledge multi-device sync via shared keep-sync-cos.',
        glowColor: 'rgba(50, 102, 68, 0.14)',
        points: [
          'Argon2id key derivation (keeppace-sync-key::{ws}) + XChaCha20-Poly1305 + BLAKE3',
          'Dedicated keeppace-sync channel and kpcsync1_ share code isolated from sibling apps',
          'Google OAuth secrets (.private/ghealth/) stay strictly local and are never synced',
          'Cross-device merge preserves desktop Fitbit data while unioning mobile lifestyle tags'
        ]
      }
    ]
  },
  showcase: {
    badge: 'VIEWS & WORKFLOWS',
    title: 'Calm dual-platform design for every health workflow',
    desc: 'Desktop and Android share @keep-suite/tokens with Porcelain Light / Obsidian Dark and 4 curated palettes.',
    paletteNote: 'Defaults to Forest Sage, with instant switching between Cobalt, Emerald, Sage, and Warm Gold',
    categories: [
      { id: 'all', name: 'All Views' },
      { id: 'daily', name: 'Daily & Rhythm' },
      { id: 'analysis', name: 'Workouts & Sleep' },
      { id: 'output', name: 'Notes & Mobile' }
    ],
    cards: [
      {
        id: 'today',
        name: 'Today · Daily Brief',
        category: 'daily',
        categoryName: 'Daily & Rhythm',
        subtitle: 'Warm Daily Brief',
        desc: 'Context-aware greeting with real steps, primary sleep, resting HR, HRV, and recent rhythm strips without fabricated zeros.',
        tags: ['Daily Brief', 'HRV', 'Resting HR', 'Baseline'],
        meta: 'Desktop + Android'
      },
      {
        id: 'heatmap',
        name: 'Annual Health Heatmap',
        category: 'daily',
        categoryName: 'Daily & Rhythm',
        subtitle: '52-Week / Calendar Matrix',
        desc: 'Visualize an entire year across steps, distance, active burn, zone minutes, and sleep; click any cell to inspect that day.',
        tags: ['Rolling 52W', 'Calendar Year', 'Multi-Metric', 'Dark Ready'],
        meta: 'Light & Dark Themes'
      },
      {
        id: 'workouts',
        name: 'Workouts & GPS Routes',
        category: 'analysis',
        categoryName: 'Workouts & Sleep',
        subtitle: 'Offline Leaflet + TCX',
        desc: 'Fetch and cache TCX tracks on demand, replaying route, sliding-window pace, and heart rate locally over OpenStreetMap.',
        tags: ['TCX Cache', 'WGS84', 'Sliding Pace', 'Track-Only Mode'],
        meta: 'Zero Route Upload'
      },
      {
        id: 'sleep',
        name: 'Sleep & Recovery',
        category: 'analysis',
        categoryName: 'Workouts & Sleep',
        subtitle: 'Deep · Core · REM',
        desc: 'Separate primary sleep from naps with Deep, Core, and REM stage breakdowns alongside 7-day consistency trends.',
        tags: ['Main Sleep', 'Nap Split', 'Stages', '7-Day Rhythm'],
        meta: 'UTC+8 Attribution'
      },
      {
        id: 'body',
        name: 'Body & Long-Term Trends',
        category: 'analysis',
        categoryName: 'Workouts & Sleep',
        subtitle: 'Weight & BMI Tracking',
        desc: 'Follow measured weight and BMI trajectories over time so short-term noise never obscures real progress.',
        tags: ['Weight Log', 'BMI Curve', 'Long-Term', 'Atomic SQLite'],
        meta: 'Local Database'
      },
      {
        id: 'poster',
        name: 'Check-ins & Share Posters',
        category: 'output',
        categoryName: 'Notes & Mobile',
        subtitle: '1080 × 1350 Dual-Theme PNG',
        desc: 'Tap lifestyle tags and jot down a short reflection; export crisp light or dark summary posters in one click.',
        tags: ['Lifestyle Tags', 'Micro-Notes', 'Dual Posters', 'COS Merge'],
        meta: '分享图片/KeepPace-*.png'
      }
    ]
  },
  specs: {
    badge: 'LOCAL-FIRST & PRIVACY',
    title: 'Transparent storage and zero-knowledge sync boundaries',
    desc: 'Every metric and cached GPS track lives in your local SQLite database, while sync traffic uses authenticated end-to-end encryption.',
    metrics: [
      { val: '100%', unit: 'Local', label: 'SQLite Storage', sub: '.private/app/health.sqlite under your control' },
      { val: 'XChaCha20', unit: '+ Argon2id', label: 'E2E Encrypted Sync', sub: 'BLAKE3 verified ciphertext on COS' },
      { val: '45+', unit: 'Tests', label: 'Domain Unit Tests', sub: 'Frontend algorithms + Rust merge coverage' },
      { val: 'Single', unit: 'EXE', label: 'Portable Windows App', sub: 'Double-click ready with isolated WebView2' }
    ],
    tableTitle: 'KeepPace Technical Specifications & Directory Layout',
    tableEnv: 'Tauri 2 · React 19 · TypeScript 5.8 · Rust · SQLite',
    tableHeaders: ['Item', 'Specification / Path', 'Details'],
    rows: [
      { item: 'Bundle ID', value: 'com.gameknife.keeppace', detail: 'KeepPace, part of the Keep Suite product family', highlight: true },
      { item: 'Default Palette', value: 'Forest Sage (sage)', detail: 'Porcelain Light / Obsidian Dark × 4 shared suite palettes' },
      { item: 'Target Platforms', value: 'Win / macOS / Linux + Android', detail: 'Native portable desktop app + Android companion' },
      { item: 'Core Database', value: '.private/app/health.sqlite', detail: 'Metrics, workouts, sleep, weight, journal notes, and TCX cache', highlight: true },
      { item: 'OAuth Isolation', value: '.private/ghealth/', detail: 'Strictly local-only, never synced to COS; ephemeral loopback auth port' },
      { item: 'COS Sync Channel', value: 'keeppace-sync/{ws}', detail: 'Share prefix kpcsync1_ · snapshot .kpcsnap · SQLite-only sync', highlight: true },
      { item: 'Exports & Archives', value: '分享图片/ · data/', detail: '1080×1350 PNG share posters and raw JSON snapshot archive' }
    ],
    footerLabel: 'Verify build & unit tests:',
    footerCode: 'npm run build && npm test && npm run test:rust'
  },
  quickstart: {
    badge: 'QUICK START',
    title: 'Run portably or build from source in minutes',
    desc: 'Launch KeepPace.exe directly on Windows, or check out sibling keep-suite-kit to develop and build for desktop and Android.',
    copied: 'Copied',
    copyBtn: 'Copy',
    platforms: [
      {
        id: 'portable',
        name: 'Portable (Windows)',
        icon: '⚡',
        html: `<span class="c-comment"># 1. Place KeepPace.exe in any writable folder</span>
<span class="c-comment"># 2. Optional: place Google Desktop OAuth credentials for Google Health / Fitbit</span>
mkdir -p .private/ghealth
cp client_secret.json .private/ghealth/client_secret.json

<span class="c-comment"># 3. Double-click KeepPace.exe (initializes .private/app/health.sqlite)</span>
<span class="c-cmd">./KeepPace.exe</span>`,
        raw: `mkdir -p .private/ghealth\ncp client_secret.json .private/ghealth/client_secret.json\n./KeepPace.exe`
      },
      {
        id: 'dev',
        name: 'Local Dev & Tests',
        icon: '🛠️',
        html: `<span class="c-comment"># 1. Clone and build sibling keep-suite-kit</span>
<span class="c-cmd">git clone</span> https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit
<span class="c-cmd">cd</span> ../keep-suite-kit && npm install && npm run build

<span class="c-comment"># 2. Install KeepPace dependencies and start Tauri dev mode</span>
<span class="c-cmd">cd</span> ../KeepPace && npm install
<span class="c-cmd">npx tauri dev</span>

<span class="c-comment"># 3. Run 45 domain algorithm tests and Rust unit tests</span>
<span class="c-cmd">npm test</span> && <span class="c-cmd">npm run test:rust</span>`,
        raw: `git clone https://github.com/gameknife/keep-suite-kit.git ../keep-suite-kit\ncd ../keep-suite-kit && npm install && npm run build\ncd ../KeepPace && npm install\nnpx tauri dev`
      },
      {
        id: 'build',
        name: 'Windows Single EXE',
        icon: '📦',
        html: `<span class="c-comment"># Build standalone portable KeepPace.exe with embedded frontend assets</span>
<span class="c-cmd">.\\scripts\\build-app.ps1</span>

<span class="c-comment"># Optional: embed Google Desktop OAuth client config into the executable</span>
<span class="c-cmd">.\\scripts\\build-app.ps1</span> -GoogleOAuthClientPath '.private\\ghealth\\client_secret.json'`,
        raw: `.\\scripts\\build-app.ps1`
      },
      {
        id: 'android',
        name: 'Android Build',
        icon: '📱',
        html: `<span class="c-comment"># Requires: JDK 17 · Android SDK/NDK · adb · Rust target aarch64-linux-android</span>
<span class="c-cmd">npx tauri android init</span>

<span class="c-comment"># Sync baked Keep Suite app icons</span>
<span class="c-cmd">python</span> ../keep-suite-kit/scripts/sync-app-icons.py

<span class="c-comment"># Build Android APK / AAB (syncs data via encrypted COS channel)</span>
<span class="c-cmd">npx tauri android build</span>`,
        raw: `npx tauri android init\npython ../keep-suite-kit/scripts/sync-app-icons.py\nnpx tauri android build`
      }
    ],
    footerTip: 'Looking for Google Health OAuth read-only scopes and pace calculation rules? See the Google Health Setup guide in the docs.'
  },
  ecosystem: {
    badge: 'TECH STACK & KEEP SUITE',
    title: 'Modern native stack · Keep Suite Family',
    desc: 'Built on Tauri 2 and Rust for low memory footprint and crisp native responsiveness, sharing brand assets and encrypted sync with KeepDesk and KeepWise.',
    groups: [
      {
        category: 'Native Shell & Runtime',
        items: [
          { name: 'Tauri 2', role: 'Desktop + Android native container & sandbox' },
          { name: 'Rust Stable', role: 'OAuth fetcher, SQLite merge & encryption core' },
          { name: 'keep-tauri-core', role: 'Portable path resolution & borderless titlebar' },
          { name: 'SQLite', role: 'Local .private/app/health.sqlite single-file store' }
        ]
      },
      {
        category: 'Frontend & Offline Maps',
        items: [
          { name: 'React 19 + TS 5.8', role: 'Type-safe reactive health journal views' },
          { name: 'Vite 7', role: 'Fast HMR and embedded production bundles' },
          { name: 'Leaflet + OSM', role: 'Local WGS84 GPS route replay without uploads' },
          { name: '@keep-suite/tokens', role: 'Porcelain Light / Obsidian Dark × 4 palettes' }
        ]
      },
      {
        category: 'Health Data & Export',
        items: [
          { name: 'Google Health API', role: 'Read-only OAuth scopes (activity, sleep, vitals)' },
          { name: 'Fitbit Air', role: '90-day batched fetch with atomic database commits' },
          { name: 'On-Demand TCX', role: '20s sliding-window pace while preserving raw GPS' },
          { name: 'Dual-Theme Posters', role: '1080 × 1350 PNG light/dark milestone posters' }
        ]
      },
      {
        category: 'Encrypted Sync & Quality',
        items: [
          { name: 'keep-sync-cos', role: 'Shared Tencent COS E2E encrypted sync crate' },
          { name: 'Argon2id + XChaCha20', role: 'Per-workspace key derivation & AEAD encryption' },
          { name: 'BLAKE3 Integrity', role: 'Snapshot verification & self-healing sync lock' },
          { name: '45+ Unit Tests', role: 'Date attribution, heatmaps, pace & merge tests' }
        ]
      }
    ],
    familyTitle: 'The Keep Suite Family',
    familyDesc: 'Three calm, local-first personal apps sharing unified brand assets, design tokens, and isolated end-to-end encrypted COS sync.',
    currentLabel: 'Current App',
    visitSite: 'Website',
    visitRepo: 'GitHub',
    licenseTitle: 'Open Source · MIT License',
    licenseDesc: 'KeepPace is maintained by gameknife. Explore the source, inspect the architecture, or build your own portable binary.',
    starBtn: 'Star KeepPace on GitHub'
  }
}
