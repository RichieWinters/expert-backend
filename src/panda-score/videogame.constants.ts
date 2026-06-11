export const PANDA_VIDEOGAMES = [
  { slug: 'league-of-legends', apiGame: 'lol' },
  { slug: 'cs-go', apiGame: 'csgo' },
  { slug: 'dota-2', apiGame: 'dota2' },
  { slug: 'ow', apiGame: 'ow' },
  { slug: 'pubg', apiGame: 'pubg' },
  { slug: 'cod-mw', apiGame: 'codmw' },
  { slug: 'r6-siege', apiGame: 'r6siege' },
  { slug: 'valorant', apiGame: 'valorant' },
  { slug: 'starcraft-2', apiGame: 'starcraft-2' },
  { slug: 'mlbb', apiGame: 'mlbb' },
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
