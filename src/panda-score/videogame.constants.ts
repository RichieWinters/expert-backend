export const PANDA_VIDEOGAMES = [
  { slug: 'league-of-legends', apiGame: 'lol' },
  { slug: 'cs-go', apiGame: 'csgo' },
  { slug: 'dota-2', apiGame: 'dota2' },
  { slug: 'ow', apiGame: 'ow' },
  { slug: 'pubg', apiGame: 'pubg' },
  { slug: 'rl', apiGame: 'rl' },
  { slug: 'cod-mw', apiGame: 'codmw' },
  { slug: 'r6-siege', apiGame: 'r6siege' },
  { slug: 'fifa', apiGame: 'fifa' },
  { slug: 'valorant', apiGame: 'valorant' },
  { slug: 'kog', apiGame: 'kog' },
  { slug: 'lol-wild-rift', apiGame: 'lol-wild-rift' },
  { slug: 'starcraft-2', apiGame: 'starcraft-2' },
  { slug: 'starcraft-brood-war', apiGame: 'starcraft-brood-war' },
  { slug: 'mlbb', apiGame: 'mlbb' },
  { slug: 'e-soccer', apiGame: 'e-soccer' },
  { slug: 'e-basketball', apiGame: 'e-basketball' },
  { slug: 'e-cricket', apiGame: 'e-cricket' },
  { slug: 'e-hockey', apiGame: 'e-hockey' },
] as const;

export const VIDEOGAME_SLUGS = PANDA_VIDEOGAMES.map((g) => g.slug);

export type VideogameSlug = (typeof PANDA_VIDEOGAMES)[number]['slug'];

export const PANDA_API_GAME_TO_SLUG = Object.fromEntries(
  PANDA_VIDEOGAMES.map((g) => [g.apiGame, g.slug]),
) as Record<string, VideogameSlug>;

export const isVideogameSlug = (value: string): value is VideogameSlug =>
  (VIDEOGAME_SLUGS as readonly string[]).includes(value);

export type PandaApiGame = (typeof PANDA_VIDEOGAMES)[number]['apiGame'];

export function apiGameFromSlug(slug: VideogameSlug): PandaApiGame {
  return PANDA_VIDEOGAMES.find((g) => g.slug === slug)!.apiGame;
}
