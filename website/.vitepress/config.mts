import { fileURLToPath } from 'node:url'
import { defineSuiteSite } from '@keep-suite/site/config'

export default await defineSuiteSite({
  app: 'keeppace',
  root: fileURLToPath(new URL('..', import.meta.url)),
  title: { zh: '知律 KeepPace：把手环数据写成一本健康手记', en: 'KeepPace: turn your Fitbit data into a private health journal' },
  description: {
    zh: '从 Fitbit 与 Google 健康同步步数、睡眠、心率和 GPS 路线，看清一整年的身体节律。数据只在你的电脑上，没有排行榜，也不用注册。',
    en: 'Sync steps, sleep, heart rate and GPS routes from Fitbit and Google Health, and see the rhythm of a whole year. Records stay on your computer.',
  },
  docs: {
    zh: [
      ['安装与更新', 'getting-started'],
      ['连接 Google 健康', 'google-health-setup'],
      ['同步与隐私', 'sync-and-privacy'],
      ['技术架构', 'architecture'],
    ],
    en: [
      ['Install and update', 'getting-started'],
      ['Connect Google Health', 'google-health-setup'],
      ['Sync and privacy', 'sync-and-privacy'],
      ['Architecture', 'architecture'],
    ],
  },
})
