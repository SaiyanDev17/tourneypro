import type { Tournament } from '../types/tournament';

const GIST_FILENAME = 'tourneypro-tournaments.json';

export interface CloudSyncConfig {
  token: string;
  gistId: string;
}

function headers(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

/**
 * Finds an existing private TourneyPro Gist on the user's GitHub account.
 */
export async function findExistingTourneyGist(token: string): Promise<string | null> {
  const res = await fetch('https://api.github.com/gists?per_page=30', {
    headers: headers(token),
  });
  if (!res.ok) {
    throw new Error(`GitHub auth failed (${res.status}). Check your token's 'gist' scope.`);
  }
  const gists: Array<{ id: string; files?: Record<string, unknown> }> = await res.json();
  const match = gists.find((g) => g.files && GIST_FILENAME in g.files);
  return match ? match.id : null;
}

/**
 * Pulls tournaments array from a GitHub Gist.
 */
export async function pullFromCloudGist(
  token: string,
  gistId: string
): Promise<Tournament[]> {
  const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
    headers: headers(token),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch cloud gist (${res.status})`);
  }
  const data = await res.json();
  const file = data?.files?.[GIST_FILENAME];
  if (!file?.content) return [];
  const parsed = JSON.parse(file.content);
  return Array.isArray(parsed) ? parsed : [];
}

/**
 * Pushes tournaments array to an existing Gist or creates a new private Gist.
 */
export async function pushToCloudGist(
  token: string,
  gistId: string,
  tournaments: Tournament[]
): Promise<string> {
  const content = JSON.stringify(tournaments, null, 2);

  if (gistId) {
    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'PATCH',
      headers: headers(token),
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: { content },
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Cloud save failed (${res.status})`);
    }
    return gistId;
  }

  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      description: 'TourneyPro — Cricket 07 & FIFA 14 Tournament History',
      public: false,
      files: {
        [GIST_FILENAME]: { content },
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Failed to create cloud gist (${res.status})`);
  }
  const created = await res.json();
  return String(created.id);
}
