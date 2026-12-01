export interface I18nContent {
  meta: {
    appId: 'keeppace' | 'keepwise' | 'keepdesk'
    /** used for release asset names, e.g. KeepWise-windows-x64.exe */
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
    tagline: '把手环里的数据，变成一本安静的健康手记',
    subtitle:
      '步数、睡眠、心率、跑步轨迹，加上你随手写下的一句话。KeepPace 从 Fitbit / Google Health 同步数据，在自己的电脑上替你慢慢积累一整年的身体节律。没有排行榜，没有打卡焦虑。',
    primaryCta: '下载 KeepPace',
    secondaryCta: '看看它能做什么',
    platforms: ['Windows', 'macOS', 'Linux', 'Android'],
    image: '/screenshots/keeppace-desktop-light.webp',
    imageAlt: 'KeepPace 桌面端「今天」页面',
    mobileImage: '/screenshots/keeppace-mobile-light.webp',
    mobileImageAlt: 'KeepPace Android 端「今天」页面'
  },
  features: {
    badge: '主要功能',
    title: '每天早上看一眼，就知道自己状态如何',
    desc: '手环 App 告诉你今天走了多少步；KeepPace 告诉你这一年过得怎么样。',
    items: [
      {
        id: 'today',
        eyebrow: '今天',
        title: '早安，昨晚睡了 7 小时 52 分。',
        desc: '每天打开，先用一句话告诉你昨晚睡得怎样、今天动了多少。步数、睡眠、静息心率和 HRV 摆在一起，配上这一周的小趋势线。',
        points: ['和你自己的平时状态比较，而不是和别人比', '一周七天点一下就能切换回看', '没有数据的日子就是空着，不会编一个 0'],
        image: '/screenshots/feature-today.webp',
        alt: 'KeepPace 今天页面：问候语、一周日期条、步数、睡眠、静息心率与 HRV 卡片',
        layout: 'wide',
        frame: 'window'
      },
      {
        id: 'heatmap',
        eyebrow: '年度热力图',
        title: '一整年的坚持，铺成一面墙',
        desc: '每一个格子是一天。颜色越深，那天动得越多。点任意一格，就能回到那天的完整记录。',
        points: ['步数、锻炼距离、活动消耗、活跃时长等多种视角', '最近 52 周或按自然年查看', '浅色、深色主题下都好看'],
        image: '/screenshots/feature-heatmap.webp',
        alt: '年度健康热力图，365 个格子按步数深浅着色',
        layout: 'wide',
        frame: 'window'
      },
      {
        id: 'journal',
        eyebrow: '生活打卡与手记',
        title: '数字之外，也记下今天的感觉',
        desc: '喝了咖啡、练得很爽、吃得清淡、有点累——点一下标签就记住了。想多说两句，就写一句随手记。回头看数据时，你会知道那几天为什么不一样。',
        points: ['常用生活标签一点即记', '一句话随手记，和当天的数据放在一起', '可以生成一张精致的手记海报分享出去'],
        image: '/screenshots/feature-journal.webp',
        alt: '生活打卡标签与随手手记输入框',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'workouts',
        eyebrow: '运动与足迹',
        title: '每一次跑步，都能重新走一遍',
        desc: '运动记录按类型列好，带 GPS 的跑步和骑行可以在地图上回放路线，看每一段的配速和心率。地图在本地加载，你的路线不会被传到任何地方。',
        points: ['距离、配速、平均心率一目了然', '在地图上回放完整路线', '只看轨迹的简洁模式'],
        image: '/screenshots/feature-workouts.webp',
        alt: '近期运动列表：晨间滨江有氧跑、公园晚风散步',
        layout: 'split',
        frame: 'window',
        maxWidth: 460
      },
      {
        id: 'mobile',
        eyebrow: '手机端',
        title: '出门在外，也带着它',
        desc: 'Android 版和桌面版长得一样、数据相通。早上在地铁上看一眼昨晚的睡眠，跑完步顺手点个「练爽了」。',
        points: ['今天、运动、睡眠、趋势四个页面', '手机上的打卡自动同步回电脑', '同步全程加密'],
        image: '/screenshots/keeppace-mobile-light.webp',
        alt: 'KeepPace Android 端今天页面',
        layout: 'split',
        frame: 'phone'
      }
    ],
    moreTitle: '还有这些',
    more: [
      { icon: 'moon', title: '睡眠与恢复', desc: '主睡眠和小睡分开记，深睡、核心睡眠、REM 各占多少一看便知。' },
      { icon: 'scale', title: '体重与 BMI', desc: '记录每次称重，把短期波动放进长期曲线里看。' },
      { icon: 'image', title: '分享海报', desc: '一键生成浅色或深色的高清手记海报，适合发到朋友圈。' },
      { icon: 'watch', title: '连接 Fitbit', desc: '通过 Google Health 授权同步，只读权限，随时可以断开。' },
      { icon: 'palette', title: '浅色与深色', desc: '四套配色、两种明暗，夜里看也不刺眼。' },
      { icon: 'folder', title: '免安装', desc: 'Windows 版是一个单文件，双击就能用。' }
    ]
  },
  privacy: {
    badge: '隐私',
    title: '你的身体数据，只属于你',
    desc: '健康数据比位置还私密。KeepPace 不建服务器、不要账号，所有记录都存在你自己的设备上。',
    items: [
      { icon: 'folder', title: '数据存在本机', desc: '同步下来的健康记录和运动轨迹都保存在你的电脑上，随时可以备份带走。' },
      { icon: 'lock', title: '同步前先加密', desc: '电脑和手机之间同步时，数据在设备上加密后才上传，云端看不到内容。' },
      { icon: 'map', title: '轨迹不外传', desc: '地图组件随应用一起打包，你的 GPS 路线始终留在本机。' },
      { icon: 'git', title: '代码完全公开', desc: '源码在 GitHub 上以 MIT 协议开源，读了什么数据、存在哪，都可以查。' }
    ],
    linkText: '了解同步与隐私的技术细节',
    linkHref: '/docs/sync-and-privacy'
  },
  getApp: {
    title: '从今天开始，给自己留一份健康手记',
    desc: 'Windows 版是一个免安装的单文件，双击就能用；macOS 版同时支持 Apple 芯片和 Intel 芯片。',
    downloadWin: '下载 Windows 版',
    downloadWinSub: 'Windows 10 / 11 · 免安装',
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
    desc: 'KeepPace 是知系的一员。三款应用风格一致、各管一件事，数据都只留在你自己手里。',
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
    tagline: 'Turn your tracker’s data into a calm health journal',
    subtitle:
      'Steps, sleep, heart rate, running routes — plus a line or two in your own words. KeepPace syncs from Fitbit / Google Health and quietly builds a year of your body’s rhythm on your own computer. No leaderboards, no streak anxiety.',
    primaryCta: 'Download KeepPace',
    secondaryCta: 'See what it does',
    platforms: ['Windows', 'macOS', 'Linux', 'Android'],
    image: '/screenshots/keeppace-desktop-light.webp',
    imageAlt: 'KeepPace desktop Today view',
    mobileImage: '/screenshots/keeppace-mobile-light.webp',
    mobileImageAlt: 'KeepPace on Android'
  },
  features: {
    badge: 'Features',
    title: 'One look each morning tells you how you’re doing',
    desc: 'Your tracker app tells you today’s steps. KeepPace tells you how your year is going.',
    items: [
      {
        id: 'today',
        eyebrow: 'Today',
        title: 'Good morning — you slept 7 h 52 m.',
        desc: 'Every day opens with one sentence about last night’s sleep and today’s activity. Steps, sleep, resting heart rate and HRV sit side by side with this week’s trend lines.',
        points: ['Compared with your own baseline, not other people', 'Tap any day this week to look back', 'Missing data stays blank — never a made-up zero'],
        image: '/screenshots/feature-today.webp',
        alt: 'Today view with greeting, week strip, steps, sleep, resting heart rate and HRV',
        layout: 'wide',
        frame: 'window'
      },
      {
        id: 'heatmap',
        eyebrow: 'Year heatmap',
        title: 'A whole year of effort, laid out as one wall',
        desc: 'Each square is a day — the darker, the more you moved. Tap any square to jump back to that day’s full record.',
        points: ['Steps, workout distance, active energy, active minutes and more', 'Last 52 weeks or calendar year', 'Looks great in light and dark'],
        image: '/screenshots/feature-heatmap.webp',
        alt: 'Year heatmap with 365 squares shaded by step count',
        layout: 'wide',
        frame: 'window'
      },
      {
        id: 'journal',
        eyebrow: 'Check-ins & notes',
        title: 'Beyond the numbers, note how the day felt',
        desc: 'Coffee, a great workout, eating light, a bit tired — tap a tag and it’s saved. Add a line if you want. When you look back at the data, you’ll know why those days were different.',
        points: ['Everyday tags in one tap', 'A quick note saved alongside the day’s data', 'Turn it into a beautiful poster to share'],
        image: '/screenshots/feature-journal.webp',
        alt: 'Lifestyle check-in tags and a quick note field',
        layout: 'split',
        frame: 'window'
      },
      {
        id: 'workouts',
        eyebrow: 'Workouts & routes',
        title: 'Relive every run',
        desc: 'Workouts are listed by type, and GPS runs and rides can be replayed on a map with pace and heart rate for every stretch. Maps load locally, so your routes never leave your computer.',
        points: ['Distance, pace and average heart rate at a glance', 'Replay the full route on a map', 'A clean route-only mode'],
        image: '/screenshots/feature-workouts.webp',
        alt: 'Recent workouts list with a morning run and an evening walk',
        layout: 'split',
        frame: 'window',
        maxWidth: 460
      },
      {
        id: 'mobile',
        eyebrow: 'On your phone',
        title: 'Take it with you',
        desc: 'The Android app looks the same and shares the same data. Check last night’s sleep on the morning commute, and tap “great workout” right after your run.',
        points: ['Today, Workouts, Sleep and Trends', 'Check-ins on your phone sync back to desktop', 'Encrypted end to end'],
        image: '/screenshots/keeppace-mobile-light.webp',
        alt: 'KeepPace Android Today view',
        layout: 'split',
        frame: 'phone'
      }
    ],
    moreTitle: 'And also',
    more: [
      { icon: 'moon', title: 'Sleep & recovery', desc: 'Main sleep and naps kept apart, with deep, core and REM stages clearly shown.' },
      { icon: 'scale', title: 'Weight & BMI', desc: 'Log every weigh-in and see short-term swings on a long-term curve.' },
      { icon: 'image', title: 'Share posters', desc: 'Create a crisp light or dark journal poster in one tap.' },
      { icon: 'watch', title: 'Works with Fitbit', desc: 'Syncs through Google Health with read-only access you can revoke anytime.' },
      { icon: 'palette', title: 'Light & dark', desc: 'Four palettes in light and dark — easy on the eyes at night.' },
      { icon: 'folder', title: 'No installer', desc: 'On Windows it’s a single file. Double-click to run.' }
    ]
  },
  privacy: {
    badge: 'Privacy',
    title: 'Your body’s data belongs to you',
    desc: 'Health data is more personal than your location. KeepPace has no server and no accounts — every record lives on your own devices.',
    items: [
      { icon: 'folder', title: 'Stored on your device', desc: 'Synced health records and routes are saved on your computer, ready to back up or take with you.' },
      { icon: 'lock', title: 'Encrypted before sync', desc: 'Between desktop and phone, data is encrypted on-device before upload. The cloud can’t read it.' },
      { icon: 'map', title: 'Routes stay private', desc: 'The map engine ships inside the app, and your GPS routes stay on your computer.' },
      { icon: 'git', title: 'Fully open source', desc: 'MIT-licensed on GitHub. Anyone can check what is read and where it is stored.' }
    ],
    linkText: 'Technical details on sync and privacy',
    linkHref: '/en/docs/sync-and-privacy'
  },
  getApp: {
    title: 'Start your health journal today',
    desc: 'On Windows it is a single portable file — just double-click. The Mac version runs natively on both Apple silicon and Intel.',
    downloadWin: 'Download for Windows',
    downloadWinSub: 'Windows 10 / 11 · portable',
    downloadMac: 'Download for macOS',
    downloadMacSub: 'macOS 11+ · Apple silicon & Intel',
    allReleases: 'All releases & notes',
    guide: 'Setup guide',
    guideHref: '/en/docs/getting-started',
    source: 'View on GitHub',
    note: 'Free and MIT-licensed. You will connect your Google Health / Fitbit account on first use. On macOS, right-click the app in Finder and choose Open the first time.',
    noteNoRelease: 'Installers are on the way. For now, follow the guide to build from source. Free and open source.'
  },
  family: {
    title: 'The Keep Suite',
    desc: 'KeepPace is part of the Keep Suite: three apps with one look, each doing one job, all keeping your data in your hands.',
    currentLabel: 'You are here',
    visit: 'Take a look'
  }
}
