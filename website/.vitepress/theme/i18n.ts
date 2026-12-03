export interface I18nContent {
  meta: {
    appId: 'keeppace' | 'keepwise' | 'keepdesk' | 'keepflow'
    /** used for release asset names, e.g. KeepPace-windows-x64.exe */
    appName: string
    repoUrl: string
    releasesUrl: string
    /** true once a downloadable build is published on GitHub Releases */
    hasRelease: boolean
  }
  hero: {
    eyebrow: string
    title: string
    tagline: string
    subtitle: string
    primaryCta: string
    secondaryCta: string
    platforms: string[]
    image: string
    imageAlt: string
    mobileImage?: string
    mobileImageAlt?: string
  }
  features: {
    badge: string
    title: string
    desc: string
    items: Array<{
      id: string
      eyebrow: string
      title: string
      desc: string
      points: string[]
      image: string
      alt: string
      /** split: text beside image (alternating sides); wide: text above a full-width image */
      layout: 'split' | 'wide'
      frame: 'window' | 'phone'
      /** optional display cap in CSS px for narrow crops */
      maxWidth?: number
    }>
    moreTitle: string
    more: Array<{ icon: string; title: string; desc: string }>
  }
  privacy: {
    badge: string
    title: string
    desc: string
    items: Array<{ icon: string; title: string; desc: string }>
    linkText: string
    linkHref: string
  }
  getApp: {
    title: string
    desc: string
    downloadWin: string
    downloadWinSub: string
    downloadMac: string
    downloadMacSub: string
    allReleases: string
    guide: string
    guideHref: string
    source: string
    note: string
    noteNoRelease: string
  }
  family: {
    title: string
    desc: string
    currentLabel: string
    visit: string
  }
}

export const zhCN: I18nContent = {
  meta: {
    appId: 'keeppace',
    appName: 'KeepPace',
    repoUrl: 'https://github.com/gameknife/KeepPace',
    releasesUrl: 'https://github.com/gameknife/KeepPace/releases',
    hasRelease: true
  },
  hero: {
    eyebrow: '知律 · KeepPace',
    title: '守心律，循节律。',
    tagline: '把手环里的数据，变成一本安静的森系健康手记',
    subtitle:
      '步数、睡眠分期、静息心率、HRV、跑步 GPS 轨迹与游泳分趟，加上你随手写下的一句话。KeepPace 从 Fitbit / Google Health 同步数据，在纸本手记里替你慢慢积累一整年的身体节律。没有排行榜，没有打卡焦虑。',
    primaryCta: '下载 KeepPace',
    secondaryCta: '看看它能做什么',
    platforms: ['Windows', 'macOS', 'Linux', 'Android'],
    image: '/screenshots/keeppace-desktop-light.webp',
    imageAlt: 'KeepPace 桌面端森系手记「今天」页面：羊齿草扉页、年度步履热力图与步数/睡眠/心率/HRV 卡片',
    mobileImage: '/screenshots/keeppace-mobile-light.webp',
    mobileImageAlt: 'KeepPace Android 端纸本手记「今天」页面与年度热力图'
  },
  features: {
    badge: '主要功能',
    title: '每天早上看一眼，就知道这一年的节奏怎么样',
    desc: '手环 App 告诉你今天走了多少步；KeepPace 用安静的纸本排版，陪你看见一整年的睡眠、运动与恢复曲线。',
    items: [
      {
        id: 'journal',
        eyebrow: '今日节律与随手手记',
        title: '数字之外，也记下今天身体的感觉',
        desc: '365 天年度热力图下方紧接步数、睡眠、静息心率与 HRV 的近期走势，以及小时级日内节律。点一下生活标签、写一句随手手记，回头复盘时你会清楚知道那几天状态为什么特别好。',
        points: [
          '和你自己的 30 天基线比较，不编造缺失日的零值',
          '生活打卡标签与随手手记自动入库，支持按天回看',
          '同屏汇总昨晚睡眠分期条、今日锻炼与最新体重'
        ],
        image: '/screenshots/feature-journal.webp',
        alt: 'KeepPace 今日详情：四项指标走势线、生活打卡标签与随手手记、睡眠分期条与今日锻炼',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'route',
        eyebrow: '运动足迹与 GPS 回放',
        title: '每一次奔跑，都能在本地地图上重新走一遍',
        desc: '按类型整理全部跑步、骑行、步行、力量与游泳记录。带 GPS 的锻炼支持在本地 Leaflet 地图或纯轨迹模式下拖动回放每一秒的配速、心率与海拔，游泳锻炼还支持分趟划水统计。',
        points: [
          '支持地图底图与简洁纯轨迹双模式，GPS 数据绝不外传',
          '时间轴滑块实时回放任意时刻配速、瞬时心率与海拔',
          '内置每周有氧活跃区间追踪与游泳分趟划水分析'
        ],
        image: '/screenshots/feature-route.webp',
        alt: 'KeepPace 运动路线回放抽屉：本地极简地图轨迹、拖动时间轴与实时配速心率海拔',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'sleep',
        eyebrow: '睡眠分期与恢复基线',
        title: '睡得够不够深，昨晚的恢复一看便知',
        desc: '把主睡眠与午后小睡分开记录，完整呈现深睡、浅睡、快速眼动（REM）与清醒分期时间线，并结合皮肤温差、呼吸频率、夜间血氧 SpO2 与 HRV 评估个人常态恢复区间。',
        points: [
          '直观的睡眠分期阶梯图，标注入睡、醒来与各阶段时长',
          '夜间生理基线卡片同时追踪皮肤温差、呼吸频率与血氧',
          '支持 7 天 / 30 天 / 90 天与自定义区间回看规律性'
        ],
        image: '/screenshots/feature-sleep.webp',
        alt: 'KeepPace 睡眠与恢复页面：主睡眠、静息心率、HRV、夜间生理恢复基线与睡眠分期时间线',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'poster',
        eyebrow: '森系手记分享海报',
        title: '把路线、趋势与一年步履，印成一张手记封面',
        desc: '全新「森系手记」封面排版：纸本底色配羊齿草枝叶与内置 Keep Serif 衬线字，支持「纸本浅色」与「林间夜读」双质感，覆盖运动路线（带公里标点）、长期趋势与年度热力图三种海报。',
        points: [
          '路线海报自动标注公里里程点，一行呈现时长、配速与心率',
          '1080 × 1350 / 1440 高清 PNG，跨平台字体排版完全一致',
          '可写一句当次感想落款，一键复制图片或保存本地相册'
        ],
        image: '/screenshots/feature-poster.webp',
        alt: 'KeepPace 分享路线手记海报弹窗：纸本浅色与林间夜读质感、公里标点轨迹与 Keep Serif 排版',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'mobile',
        eyebrow: '手机端',
        title: '出门在外，手记也揣在兜里',
        desc: 'Android 端同样换上森系手记纸本界面与底部四栏导航。早上在通勤路上看一眼昨晚的睡眠与热力图，跑完步顺手点个「练爽了」，手机和电脑通过 COS 端到端加密同步。',
        points: [
          '今天、运动、睡眠、趋势四个安静页面，触控流畅',
          '支持一键导出手记海报与全局隐私遮罩',
          '手机上的生活标签与随手记自动合并回桌面端'
        ],
        image: '/screenshots/keeppace-mobile-light.webp',
        alt: 'KeepPace Android 端纸本手记今天页面与年度步履热力图',
        layout: 'split',
        frame: 'phone'
      }
    ],
    moreTitle: '还有这些',
    more: [
      { icon: 'scale', title: '体重、BMI 与阶段里程碑', desc: '按 90 天或自定义区间追踪体重曲线、周变化节奏与目标距离。' },
      { icon: 'chart', title: '日内小时节律', desc: '展开查看任意一天的每小时步数分布、心率起伏与久坐提醒时段。' },
      { icon: 'watch', title: '直连 Fitbit / Google Health', desc: '仅申请只读 OAuth 权限，支持 macOS 与 Windows，随时可断开授权。' },
      { icon: 'download', title: '内置签名自动更新', desc: '启动自动检测 GitHub Releases 并校验 minisign 签名，原位升级保留全部健康库。' },
      { icon: 'palette', title: '纸本浅色与林间夜读', desc: '默认森系苔绿纸本，也支持夜读深色与四套知系色板自由切换。' },
      { icon: 'folder', title: '免安装单文件原生', desc: 'Windows 版单文件双击即用，macOS 通用包原生支持 Apple 芯片与 Intel。' }
    ]
  },
  privacy: {
    badge: '隐私',
    title: '你的身体数据，只属于你',
    desc: '健康数据比位置还私密。KeepPace 不建服务器、不要账号，所有记录都存在你自己的设备上。',
    items: [
      { icon: 'folder', title: '数据存在本机', desc: '同步下来的健康记录、睡眠分期与运动轨迹全部保存在本地 SQLite，随时可以备份带走。' },
      { icon: 'lock', title: '同步前先加密', desc: '电脑和手机之间同步时，数据先经 Argon2id + XChaCha20-Poly1305 加密才上传，云端看不到内容。' },
      { icon: 'map', title: '轨迹与凭据不外传', desc: '地图组件随应用打包，GPS 路线留在本机，Google OAuth 令牌绝不参与任何云同步。' },
      { icon: 'git', title: '代码完全公开', desc: '源码在 GitHub 上以 MIT 协议开源，读了什么数据、存在哪，任何人都可以审查。' }
    ],
    linkText: '了解同步与隐私的技术细节',
    linkHref: '/docs/sync-and-privacy'
  },
  getApp: {
    title: '从今天开始，给自己留一本健康手记',
    desc: 'Windows 版是一个免安装的单文件，双击就能用；macOS 版同时支持 Apple 芯片和 Intel 芯片。内置签名自动更新，后续升级点一下就好。',
    downloadWin: '下载 Windows 版',
    downloadWinSub: 'Windows 10 / 11 · 免安装单文件',
    downloadMac: '下载 macOS 版',
    downloadMacSub: 'macOS 11+ · Apple 芯片与 Intel',
    allReleases: '全部版本与更新说明',
    guide: '安装与连接指南',
    guideHref: '/docs/getting-started',
    source: '在 GitHub 上查看',
    note: '免费、MIT 协议开源。首次使用需要连接 Google Health / Fitbit 账号。macOS 版首次打开时，请在「访达」里右键点按应用并选择「打开」。',
    noteNoRelease: '安装包正在准备中，目前可以按安装指南从源码构建。免费、开源。'
  },
  family: {
    title: '知系 · Keep Suite',
    desc: 'KeepPace 是知系的一员。四款应用共享同一套纸本美学与加密同步基因，各管一件事，数据都只留在你自己手里。',
    currentLabel: '当前',
    visit: '去看看'
  }
}

export const enUS: I18nContent = {
  meta: {
    appId: 'keeppace',
    appName: 'KeepPace',
    repoUrl: 'https://github.com/gameknife/KeepPace',
    releasesUrl: 'https://github.com/gameknife/KeepPace/releases',
    hasRelease: true
  },
  hero: {
    eyebrow: 'KeepPace',
    title: 'Find your rhythm.',
    tagline: 'Turn your tracker’s data into a calm paper-toned health journal',
    subtitle:
      'Steps, sleep stages, resting heart rate, HRV, GPS running tracks and swim splits — plus a line or two in your own words. KeepPace syncs from Fitbit / Google Health and quietly builds a year of your body’s rhythm on your own computer. No leaderboards, no streak anxiety.',
    primaryCta: 'Download KeepPace',
    secondaryCta: 'See what it does',
    platforms: ['Windows', 'macOS', 'Linux', 'Android'],
    image: '/screenshots/keeppace-desktop-light.webp',
    imageAlt: 'KeepPace desktop paper-toned Today view with botanical cover, annual heatmap and key health metrics',
    mobileImage: '/screenshots/keeppace-mobile-light.webp',
    mobileImageAlt: 'KeepPace Android paper-toned Today screen with annual heatmap'
  },
  features: {
    badge: 'Features',
    title: 'One look each morning tells you how your year is unfolding',
    desc: 'Your tracker app tells you today’s steps. KeepPace lays out a calm paper journal showing how your sleep, movement and recovery evolve across the year.',
    items: [
      {
        id: 'journal',
        eyebrow: 'Daily rhythm & notes',
        title: 'Beyond the numbers, note how your body felt',
        desc: 'Beneath the 365-day heatmap sit your step, sleep, resting heart rate and HRV sparklines alongside hourly intraday rhythms. Tap everyday tags and jot a quick note so you always remember why a day felt great.',
        points: [
          'Compared with your own 30-day baseline — missing days stay blank, never fake zeros',
          'One-tap lifestyle tags and daily notes stored alongside your metrics',
          'Last night’s sleep stage bar, today’s workouts and latest weigh-in at a glance'
        ],
        image: '/screenshots/feature-journal.webp',
        alt: 'KeepPace Today details with metric sparklines, lifestyle check-in tags, note editor and sleep stage bar',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'route',
        eyebrow: 'Workouts & GPS playback',
        title: 'Relive every run on a private local map',
        desc: 'Organize runs, walks, rides, strength sessions and swims. GPS workouts replay smoothly on a bundled Leaflet map or clean track-only view with scrubbed pace, heart rate and elevation — plus per-length swim splits.',
        points: [
          'Switch between map basemap and clean track-only view; routes never leave your device',
          'Interactive timeline scrubber showing pace, heart rate and altitude at every point',
          'Weekly active zone minutes tracking and swimming length/stroke breakdown'
        ],
        image: '/screenshots/feature-route.webp',
        alt: 'KeepPace GPS workout route sheet with local map playback, scrubber and live pace and heart rate',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'sleep',
        eyebrow: 'Sleep stages & recovery',
        title: 'See how deeply you slept and how steadily you recovered',
        desc: 'Separates main sleep from naps and charts deep, light, REM and awake stages alongside overnight skin temperature delta, breathing rate, SpO2 and HRV baselines.',
        points: [
          'Detailed sleep stage hypnogram with bedtime, wake time and stage durations',
          'Overnight physiological recovery baseline for skin temp, breathing rate and SpO2',
          'Explore 7, 30, 90-day or custom date windows to spot long-term sleep patterns'
        ],
        image: '/screenshots/feature-sleep.webp',
        alt: 'KeepPace Sleep & Recovery view with overnight baseline metrics and sleep stage hypnogram',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'poster',
        eyebrow: 'Botanical journal posters',
        title: 'Turn runs, trends and a full year of steps into cover-worthy prints',
        desc: 'Redesigned in the Keep Suite paper-cover aesthetic with fern linework and bundled Keep Serif typography. Export route posters (with kilometer markers), trend curves or annual heatmaps in Light Paper or Forest Night.',
        points: [
          'Route posters label every kilometer beside the track with duration, pace and HR',
          'Crisp 1080 × 1350 / 1440 PNG exports with identical typography on every machine',
          'Add an optional personal caption and copy or save in one click'
        ],
        image: '/screenshots/feature-poster.webp',
        alt: 'KeepPace share poster modal previewing a paper-toned route poster with kilometer markers',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'mobile',
        eyebrow: 'On your phone',
        title: 'Carry your health journal wherever you go',
        desc: 'The Android app shares the exact same paper aesthetic and four calm tabs. Check last night’s sleep on the commute, tap “great workout” right after a run, and sync back to desktop end-to-end encrypted.',
        points: [
          'Today, Workouts, Sleep and Trends tailored for one-handed use',
          'Export journal posters and toggle privacy mask right from your phone',
          'Mobile check-in tags and notes merge cleanly with desktop Fitbit data'
        ],
        image: '/screenshots/keeppace-mobile-light.webp',
        alt: 'KeepPace Android paper-toned Today view and annual heatmap',
        layout: 'split',
        frame: 'phone'
      }
    ],
    moreTitle: 'And also',
    more: [
      { icon: 'scale', title: 'Weight, BMI & milestones', desc: 'Track weigh-ins across 90-day or custom curves with weekly pace and goal distance.' },
      { icon: 'chart', title: 'Hourly intraday rhythm', desc: 'Inspect hour-by-hour steps, heart rate range and sedentary periods for any day.' },
      { icon: 'watch', title: 'Works with Fitbit', desc: 'Read-only Google Health OAuth on both Windows and macOS — revoke anytime.' },
      { icon: 'download', title: 'Signed built-in updates', desc: 'Checks GitHub Releases on launch, verifies minisign signatures and updates in place.' },
      { icon: 'palette', title: 'Light paper & forest night', desc: 'Sage paper default plus dark mode and all four Keep Suite palettes.' },
      { icon: 'folder', title: 'Portable native app', desc: 'Single portable .exe on Windows and universal .dmg for Apple silicon and Intel.' }
    ]
  },
  privacy: {
    badge: 'Privacy',
    title: 'Your body’s data belongs to you',
    desc: 'Health data is more personal than your location. KeepPace has no server and no accounts — every record lives on your own devices.',
    items: [
      { icon: 'folder', title: 'Stored on your device', desc: 'Synced health records, sleep stages and routes stay in a local SQLite database you control.' },
      { icon: 'lock', title: 'Encrypted before sync', desc: 'Between desktop and phone, data is Argon2id + XChaCha20-Poly1305 encrypted before upload.' },
      { icon: 'map', title: 'Routes & tokens stay local', desc: 'Leaflet ships inside the app, GPS routes never upload, and OAuth tokens never sync to the cloud.' },
      { icon: 'git', title: 'Fully open source', desc: 'MIT-licensed on GitHub. Anyone can inspect every API read and local storage path.' }
    ],
    linkText: 'Technical details on sync and privacy',
    linkHref: '/en/docs/sync-and-privacy'
  },
  getApp: {
    title: 'Start your health journal today',
    desc: 'On Windows it is a single portable file — just double-click. The Mac version runs natively on both Apple silicon and Intel, with signed in-place auto-updates built right in.',
    downloadWin: 'Download for Windows',
    downloadWinSub: 'Windows 10 / 11 · portable .exe',
    downloadMac: 'Download for macOS',
    downloadMacSub: 'macOS 11+ · Apple silicon & Intel',
    allReleases: 'All releases & notes',
    guide: 'Install & setup guide',
    guideHref: '/en/docs/getting-started',
    source: 'View on GitHub',
    note: 'Free and MIT-licensed. You will connect your Google Health / Fitbit account on first use. On macOS, right-click the app in Finder and choose Open the first time.',
    noteNoRelease: 'Installers are on the way. For now, follow the guide to build from source. Free and open source.'
  },
  family: {
    title: 'The Keep Suite',
    desc: 'KeepPace is part of the Keep Suite: four apps sharing one paper-toned craft and encrypted sync core, each focused on one part of life, all keeping your data yours.',
    currentLabel: 'You are here',
    visit: 'Take a look'
  }
}
