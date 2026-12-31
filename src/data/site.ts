export const site = {
  title: 'honemik',
  author: 'honemik',
  description: "honemilk's blog",
  longDescription:
    'currently college student - creating game, making video on youtube, streaming on twitch, learning medicine',
  // The address is set once, as `site` in astro.config.mjs.
  url: import.meta.env.SITE,
  defaultImage: { src: '/og-image.png', width: 1200, height: 630 },
  nav: [
    { label: 'Home', href: '/' },
    { label: 'Posts', href: '/posts/' },
    { label: 'Archive', href: '/archive/' },
    { label: 'Tags', href: '/tags/' },
    { label: 'VGHTPE', href: '/VGHTPE/' },
    { label: 'About', href: '/about/' },
    { label: 'Search', href: '/search/' }
  ],
  social: [
    { label: 'GitHub', href: 'https://github.com/honemik' },
    { label: 'YouTube', href: 'https://www.youtube.com/channel/UCzh4frW6PbhS4ixgEX60c0g' },
    { label: 'Twitch', href: 'https://www.twitch.tv/honeymilky06' },
    { label: 'Odysee', href: 'https://odysee.com/@honeymilk:b' },
    { label: 'Podcast', href: 'https://open.firstory.me/rss/user/clguv3rts02b101tb7ryc0pha' },
    { label: 'Email', href: 'mailto:fuyu1106@proton.me' },
    { label: 'RSS', href: '/rss.xml' }
  ],
  resources: [
    { label: 'ARCANA', href: '/TAROT/', description: '選擇牌陣，或自由擺牌的塔羅牌桌。' },
    { label: 'TMSCN-wiki', href: '/TMSCN-wiki/TMSCN.html', description: 'A preserved static wiki page from the original site.' },
    { label: 'learnjpn', href: '/japanese/japanese-learning-summarize.html', description: 'Japanese learning notes copied from the source blog assets.' },
    { label: 'mednote', href: '/mednote/mednote.html', description: 'A local static medical note page from the previous site.' },
    { label: 'honeynote', href: 'https://honeynote.tiddlyhost.com/', description: 'External TiddlyWiki notebook.' }
  ]
};
