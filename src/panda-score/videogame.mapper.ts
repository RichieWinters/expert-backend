import { isVideogameSlug, VideogameSlug } from './videogame.constants';

export function pandaVideogameSlug(
  videogame: { slug?: string } | null | undefined,
): VideogameSlug | null {
  const slug = videogame?.slug;
  return slug && isVideogameSlug(slug) ? slug : null;
}
