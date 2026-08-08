export type PandaRawOpponent = {
  opponent: {
    id: number;
    name: string;
    image_url?: string | null;
  };
  type: string;
};

export type PandaRawResult = {
  team_id: number;
  score: number;
};

export type PandaRawMatch = {
  id: number;
  status: string;
  scheduled_at: string;
  opponents: PandaRawOpponent[];
  league?: { name?: string } | null;
  videogame?: { name?: string; slug?: string } | null;
  winner?: { id?: number; name?: string } | null;
  results?: PandaRawResult[] | null;
};

export type PandaRawIncident = {
  id: number;
  type: string;
  match_id?: number | null;
  modified_at: string;
};
