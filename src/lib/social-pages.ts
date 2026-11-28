/** Shared public copy for page metadata and the build-time social cards. */
export const socialPages = {
  home: { path: "/", title: "Josh Johnson", heading: "I'm Joshin'", label: "Josh Johnson", description: "Hey! I’m Josh Johnson. I’m passionate about solving interesting problems and currently work at Tern." },
  projects: { path: "/projects/", title: "Projects", heading: "My projects.", label: "Things I've made and things I'm building", description: "Projects by Josh Johnson: CardScout, Dishin, and Oak Apparel." },
  uses: { path: "/uses/", title: "Uses", heading: "What I use.", label: "A gear history, through time", description: "Explore Josh Johnson’s gear history: computers, cameras, lenses, desk equipment, audio, and game consoles through time." },
  music: { path: "/music/", title: "Music", heading: "A lifelong soundtrack.", label: "Favorites, discoveries, and recorded listening history", description: "Josh Johnson’s music collection, current favorites, and listening history across platforms." },
  artists: { path: "/music/artists/", title: "Artists", heading: "Ever listened?", label: "A collection of familiar names", description: "Explore the artists in Josh Johnson’s recorded listening history, from all-time favorites to a single play." },
  resume: { path: "/resume/", title: "Resume", heading: "Josh Johnson.", label: "Experience, education, and kind words", description: "Josh Johnson, Senior Engineering Manager at Tern. Experience in engineering, product, and building things that make people’s lives easier." },
} as const;

export type SocialPage = typeof socialPages[keyof typeof socialPages];
export const socialTitle = (title: string) => title === socialPages.home.title ? title : `${title} | Josh Johnson`;
