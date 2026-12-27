import React, { useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  Key,
  Loader2,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import type { Tournament } from '../types/tournament';
import {
  type CloudSyncConfig,
  findExistingTourneyGist,
  pullFromCloudGist,
  pushToCloudGist,
} from '../utils/cloudSync';

interface Props {
  geminiApiKey: string;
  onSaveApiKey: (key: string) => void;
  cloudConfig: CloudSyncConfig;
  onSaveCloudConfig: (cfg: CloudSyncConfig) => void;
  tournaments: Tournament[];
  onImportTournaments: (imported: Tournament[]) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  geminiApiKey,
  onSaveApiKey,
  cloudConfig,
  onSaveCloudConfig,
  tournaments,
  onImportTournaments,
  onClose,
}) => {
  const [keyInput, setKeyInput] = useState(geminiApiKey);
  const [tokenInput, setTokenInput] = useState(cloudConfig.token);
  const [gistIdInput, setGistIdInput] = useState(cloudConfig.gistId);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSaveKey = () => {
    onSaveApiKey(keyInput.trim());
    setErrorMsg('');
    setStatusMsg('Gemini API key saved locally in your browser.');
  };

  const handleConnectCloud = async () => {
    const token = tokenInput.trim();
    if (!token) {
      setErrorMsg('Please paste a GitHub token with "gist" scope.');
      return;
    }
    setCloudBusy(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      let gistId = gistIdInput.trim();
      if (!gistId) {
        const foundId = await findExistingTourneyGist(token);
        if (foundId) {
          gistId = foundId;
          setGistIdInput(foundId);
        }
      }

      if (gistId) {
        const cloudData = await pullFromCloudGist(token, gistId);
        if (cloudData.length > 0 && tournaments.length === 0) {
          onImportTournaments(cloudData);
          onSaveCloudConfig({ token, gistId });
          setStatusMsg(`Connected & pulled ${cloudData.length} tournament(s) from your private GitHub Gist!`);
        } else {
          await pushToCloudGist(token, gistId, tournaments);
          onSaveCloudConfig({ token, gistId });
          setStatusMsg(`Connected & synced ${tournaments.length} tournament(s) to your private GitHub Gist!`);
        }
      } else {
        const newGistId = await pushToCloudGist(token, '', tournaments);
        setGistIdInput(newGistId);
        onSaveCloudConfig({ token, gistId: newGistId });
        setStatusMsg(`Created private GitHub Gist (${newGistId.slice(0, 8)}...) & synced!`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cloud sync failed');
    } finally {
      setCloudBusy(false);
    }
  };

  const handlePullCloud = async () => {
    const token = tokenInput.trim();
    const gistId = gistIdInput.trim();
    if (!token || !gistId) return;
    setCloudBusy(true);
    setErrorMsg('');
    try {
      const cloudData = await pullFromCloudGist(token, gistId);
      onImportTournaments(cloudData);
      setStatusMsg(`Pulled ${cloudData.length} tournament(s) from cloud!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to pull from cloud');
    } finally {
      setCloudBusy(false);
    }
  };

  const handlePushCloud = async () => {
    const token = tokenInput.trim();
    const gistId = gistIdInput.trim();
    if (!token) return;
    setCloudBusy(true);
    setErrorMsg('');
    try {
      const savedId = await pushToCloudGist(token, gistId, tournaments);
      setGistIdInput(savedId);
      onSaveCloudConfig({ token, gistId: savedId });
      setStatusMsg(`Pushed ${tournaments.length} tournament(s) to cloud!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to push to cloud');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleDisconnectCloud = () => {
    setTokenInput('');
    setGistIdInput('');
    onSaveCloudConfig({ token: '', gistId: '' });
    setStatusMsg('Cloud sync disconnected.');
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(tournaments, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `game-tours-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed)) {
          onImportTournaments(parsed);
          setStatusMsg(`Imported ${parsed.length} tournament(s) successfully!`);
        } else {
          setErrorMsg('Invalid backup file format.');
        }
      } catch {
        setErrorMsg('Failed to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-6 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <Settings className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">Settings, Cloud Sync &amp; Backups</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Online Cloud Sync (Private GitHub Gist) */}
          <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cloud className="h-4 w-4 text-sky-400" />
                Online Cloud Sync (Private GitHub Gist)
              </div>
              <a
                href="https://github.com/settings/tokens/new?scopes=gist&description=TourneyPro+Cloud+Sync"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:underline"
              >
                Create Token <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-slate-400">
              Syncs your tournament history to a private GitHub Gist so you can access &amp; update
              your tournaments from any phone or PC.
            </p>

            <div className="space-y-2.5">
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="GitHub Personal Access Token (gist scope)"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-sky-500"
              />
              <input
                type="text"
                value={gistIdInput}
                onChange={(e) => setGistIdInput(e.target.value)}
                placeholder="Gist ID (leave blank to auto-find or create)"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-200 outline-none focus:border-sky-500"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={handleConnectCloud}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {cloudBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {cloudConfig.token ? 'Reconnect / Sync' : 'Connect & Sync'}
                </button>
                {cloudConfig.token && cloudConfig.gistId && (
                  <>
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={handlePullCloud}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      <CloudDownload className="h-3.5 w-3.5 text-emerald-400" />
                      Pull
                    </button>
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={handlePushCloud}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      <CloudUpload className="h-3.5 w-3.5 text-sky-400" />
                      Push
                    </button>
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={handleDisconnectCloud}
                      className="rounded-xl border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/10"
                    >
                      Disconnect
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Gemini Vision API Key */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              <Key className="h-4 w-4 text-amber-400" />
              Photo AI Extraction (Optional Gemini Vision Key)
            </div>
            <p className="mb-3 text-xs leading-relaxed text-slate-400">
              Built-in offline OCR works automatically without any key. Adding a free Gemini API
              key gives near-100% scorecard accuracy.
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="AIza... or AQ..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
              />
              <button
                onClick={handleSaveKey}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Save
              </button>
            </div>
          </div>

          {/* Local JSON Export/Import */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="mb-2 text-sm font-semibold text-white">Manual JSON Backup</div>
            <p className="mb-3 text-xs text-slate-400">
              Export or import a JSON backup file anytime.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleExport}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                Export All ({tournaments.length})
              </button>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800">
                <Upload className="h-4 w-4 text-sky-400" />
                Import JSON
                <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
              </label>
            </div>
          </div>

          {statusMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
