'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Plus, Check, Trash2, X, Layers, Power, Pencil } from 'lucide-react';
import type { ProfileItem } from '@/types';
import { useI18n } from '@/context/I18nThemeContext';

const ACCENT_PRESETS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#ef4444'];

export default function ProfileSwitcher() {
  const { lang } = useI18n();
  const [profiles, setProfiles] = useState<ProfileItem[]>([]);
  const [activeId, setActiveId] = useState<string>('default');
  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Create form state
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newShort, setNewShort] = useState('');
  const [newColor, setNewColor] = useState(ACCENT_PRESETS[0]);
  const [cloneCurrent, setCloneCurrent] = useState(true);

  // Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editShort, setEditShort] = useState('');
  const [editColor, setEditColor] = useState(ACCENT_PRESETS[0]);

  const fetchProfiles = async () => {
    try {
      const res = await fetch('/api/profiles', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.profiles)) {
        setProfiles(data.profiles);
      }
      if (data.activeProfileId) {
        setActiveId(data.activeProfileId);
      }
    } catch { }
  };

  useEffect(() => {
    fetchProfiles();
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const activeProfile = profiles.find((p) => p.id === activeId) || profiles[0];

  const handleSwitch = (id: string) => {
    document.cookie = `active_profile_id=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
    setActiveId(id);
    setOpen(false);
    window.location.reload();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          brand_name: (newBrand || newName).trim(),
          brand_short: (newShort || newName.slice(0, 2)).trim().toUpperCase().slice(0, 4),
          accent_color: newColor,
          cloneFromProfileId: cloneCurrent ? activeId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Error');
        return;
      }
      setNewName('');
      setNewBrand('');
      setNewShort('');
      await fetchProfiles();
      if (data.profile?.id) {
        handleSwitch(data.profile.id);
      }
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (p: ProfileItem) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditBrand(p.brand_name || p.name);
    setEditShort(p.brand_short || '');
    setEditColor(p.accent_color || ACCENT_PRESETS[0]);
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/profiles/${encodeURIComponent(editingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          brand_name: (editBrand || editName).trim(),
          brand_short: (editShort || editName.slice(0, 2)).trim().toUpperCase().slice(0, 4),
          accent_color: editColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Error');
        return;
      }
      setEditingId(null);
      await fetchProfiles();
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleEnabled = async (p: ProfileItem) => {
    try {
      await fetch(`/api/profiles/${encodeURIComponent(p.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_enabled: p.is_enabled === 1 ? 0 : 1 }),
      });
      await fetchProfiles();
    } catch { }
  };

  const handleDelete = async (p: ProfileItem) => {
    if (p.id === 'default') return;
    try {
      const res = await fetch(`/api/profiles/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      if (res.ok) {
        if (activeId === p.id) {
          handleSwitch('default');
        } else {
          await fetchProfiles();
        }
      }
    } catch { }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-[var(--app-border)] text-xs font-semibold transition-colors max-w-[140px] sm:max-w-[190px] cursor-pointer"
        title={lang === 'vi' ? 'Chuyển đổi Workspace' : 'Switch Workspace'}
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: activeProfile?.accent_color || '#6366f1' }}
        />
        <span className="truncate">{activeProfile?.name || 'Financial News'}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-64 rounded-2xl app-card shadow-xl border border-[var(--app-border)] p-1.5 z-50">
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Layers className="w-3 h-3" />
            <span>{lang === 'vi' ? 'Workspaces' : 'Workspaces'}</span>
          </div>
          <div className="max-h-60 overflow-y-auto space-y-0.5">
            {profiles.map((p) => {
              const isCurrent = p.id === activeId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSwitch(p.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.accent_color || '#6366f1' }}
                    />
                    <span className="truncate">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.is_enabled === 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-500">
                        {lang === 'vi' ? 'Tắt' : 'Off'}
                      </span>
                    )}
                    {isCurrent && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-1 pt-1 border-t border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setModalOpen(true);
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Tạo / Quản lý Workspace' : 'Create / Manage Workspaces'}</span>
            </button>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl app-card shadow-2xl border border-[var(--app-border)] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--app-border)]">
              <h3 className="text-sm sm:text-base font-bold">
                {lang === 'vi' ? 'Quản lý Workspaces' : 'Manage Workspaces'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Existing workspaces list */}
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-[var(--app-border)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: p.accent_color || '#6366f1' }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {p.brand_name} ({p.id})
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => (editingId === p.id ? setEditingId(null) : startEdit(p))}
                        title={lang === 'vi' ? 'Sửa workspace' : 'Edit workspace'}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-500/10 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleEnabled(p)}
                        title={lang === 'vi' ? 'Bật/tắt Cron cho workspace này' : 'Toggle Cron for this workspace'}
                        className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                          p.is_enabled === 1
                            ? 'text-emerald-600 bg-emerald-500/10 hover:bg-emerald-500/20'
                            : 'text-slate-400 bg-slate-200/60 dark:bg-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      {p.id !== 'default' && (
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          title={lang === 'vi' ? 'Xóa workspace' : 'Delete workspace'}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {editingId === p.id && (
                    <form onSubmit={handleSaveEdit} className="pt-2 border-t border-[var(--app-border)] space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder={lang === 'vi' ? 'Tên workspace' : 'Workspace name'}
                          className="app-input h-8 px-2.5 rounded-lg text-xs"
                        />
                        <input
                          type="text"
                          value={editBrand}
                          onChange={(e) => setEditBrand(e.target.value)}
                          placeholder={lang === 'vi' ? 'Tên thương hiệu' : 'Brand name'}
                          className="app-input h-8 px-2.5 rounded-lg text-xs"
                        />
                        <input
                          type="text"
                          maxLength={4}
                          value={editShort}
                          onChange={(e) => setEditShort(e.target.value.toUpperCase())}
                          placeholder={lang === 'vi' ? 'Viết tắt (FN)' : 'Short (FN)'}
                          className="app-input h-8 px-2.5 rounded-lg text-xs font-mono uppercase"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {ACCENT_PRESETS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setEditColor(c)}
                              className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                                editColor === c ? 'ring-2 ring-offset-1 ring-slate-400 scale-110' : ''
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="btn btn-xs btn-ghost"
                          >
                            {lang === 'vi' ? 'Hủy' : 'Cancel'}
                          </button>
                          <button
                            type="submit"
                            disabled={loading || !editName.trim()}
                            className="btn btn-xs btn-primary"
                          >
                            {lang === 'vi' ? 'Lưu' : 'Save'}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>

            {/* Create new workspace form */}
            <form onSubmit={handleCreate} className="space-y-3 pt-2 border-t border-[var(--app-border)]">
              <div className="text-xs font-bold">
                {lang === 'vi' ? 'Tạo Workspace mới' : 'Create New Workspace'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={lang === 'vi' ? 'Tên workspace (vd: Crypto VN)' : 'Workspace name'}
                  className="app-input h-9 px-3 rounded-lg text-xs"
                />
                <input
                  type="text"
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value)}
                  placeholder={lang === 'vi' ? 'Tên thương hiệu (tuỳ chọn)' : 'Brand name (optional)'}
                  className="app-input h-9 px-3 rounded-lg text-xs"
                />
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                        newColor === c ? 'ring-2 ring-offset-1 ring-slate-400 scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cloneCurrent}
                    onChange={(e) => setCloneCurrent(e.target.checked)}
                    className="rounded"
                  />
                  <span>{lang === 'vi' ? 'Sao chép cài đặt hiện tại' : 'Clone current settings'}</span>
                </label>
              </div>
              {error && <div className="text-xs text-rose-500">{error}</div>}
              <button
                type="submit"
                disabled={loading || !newName.trim()}
                className="btn btn-md btn-primary w-full justify-center"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {loading
                    ? (lang === 'vi' ? 'Đang tạo...' : 'Creating...')
                    : (lang === 'vi' ? 'Tạo & Chuyển ngay' : 'Create & Switch')}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
