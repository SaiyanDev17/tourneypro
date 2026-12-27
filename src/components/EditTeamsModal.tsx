import React, { useState } from 'react';
import { Lock, Pencil, X } from 'lucide-react';
import type { Team, Tournament } from '../types/tournament';
import { GROUP_LABELS } from '../utils/calculations';

interface Props {
  tournament: Tournament;
  onClose: () => void;
  onSave: (updatedTeams: Team[]) => void;
}

function suggestShortTag(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const initials = words.map((w) => w[0]).join('').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (initials.length >= 2) return initials.slice(0, 3);
  }
  const clean = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return clean.slice(0, 3) || 'TM';
}

export const EditTeamsModal: React.FC<Props> = ({ tournament, onClose, onSave }) => {
  const [teams, setTeams] = useState<Team[]>(() => tournament.teams.map((t) => ({ ...t })));
  const [autoTagMap, setAutoTagMap] = useState<Record<string, boolean>>({});

  const updateTeamName = (id: string, name: string) => {
    setTeams((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const shouldAutoTag = autoTagMap[id] ?? true;
        const currentSuggested = suggestShortTag(t.name);
        const canAutoUpdate = shouldAutoTag && (t.shortName === currentSuggested || t.shortName === '');
        return {
          ...t,
          name,
          shortName: canAutoUpdate ? suggestShortTag(name) : t.shortName,
        };
      })
    );
  };

  const updateShortTag = (id: string, shortName: string) => {
    setAutoTagMap((prev) => ({ ...prev, [id]: false }));
    setTeams((prev) =>
      prev.map((t) => (t.id === id ? { ...t, shortName: shortName.toUpperCase() } : t))
    );
  };

  const updateColor = (id: string, color: string) => {
    setTeams((prev) => prev.map((t) => (t.id === id ? { ...t, color } : t)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = teams.map((t, idx) => ({
      ...t,
      name: t.name.trim() || `Team ${idx + 1}`,
      shortName: t.shortName.trim().toUpperCase() || suggestShortTag(t.name),
    }));
    onSave(cleaned);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
              <Pencil className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Edit Team Names</h2>
              <p className="flex items-center gap-1 text-xs text-slate-400">
                <Lock className="h-3 w-3 text-amber-400" />
                Groups stay locked — updates apply across all tables, matches &amp; stats
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className={`grid grid-cols-1 gap-4 ${tournament.groupCount === 1 ? '' : 'md:grid-cols-2'}`}>
            {Array.from({ length: tournament.groupCount }, (_, g) => {
              const groupTeams = teams.filter((t) => t.groupIndex === g);
              return (
                <div
                  key={g}
                  className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                    {tournament.groupCount === 1 ? 'Series Teams' : `Group ${GROUP_LABELS[g]}`}
                  </div>
                  {groupTeams.map((team) => (
                    <div
                      key={team.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-2"
                    >
                      <input
                        type="color"
                        value={team.color}
                        onChange={(e) => updateColor(team.id, e.target.value)}
                        title="Change team color"
                        className="h-7 w-7 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                      />
                      <input
                        type="text"
                        value={team.name}
                        onChange={(e) => updateTeamName(team.id, e.target.value)}
                        placeholder="Team name"
                        required
                        className="min-w-0 flex-1 rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-sky-500"
                      />
                      <input
                        type="text"
                        maxLength={4}
                        value={team.shortName}
                        onChange={(e) => updateShortTag(team.id, e.target.value)}
                        placeholder="TAG"
                        className="w-14 shrink-0 rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1.5 text-center font-mono text-xs font-bold text-slate-300 outline-none focus:border-sky-500"
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-sky-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/20 hover:bg-sky-400"
            >
              Save Team Names
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
