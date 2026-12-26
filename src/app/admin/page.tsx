'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Lock, Trash2, Unlock } from 'lucide-react';
import { useDiscord } from '@/lib/discord';
import { Lang, Screen, activity, ago, compact, fmt, isOnline } from '@/lib/screens';

type AdminScreen = Screen & { license_key: string | null; key_note: string };

interface KeyRow {
  key_code: string;
  tier: 'normal' | 'premium' | 'admin';
  max_devices: number;
  max_hwids: number;
  used_devices: number;
  active: boolean;
  hwid: string | null;
  hwids?: string[];
  hwid_lock: boolean;
  note: string;
  created_at: string;
}

export default function AdminPage() {
  const { user: owner, checked, isOwner, login: discordLogin, logout } = useDiscord();
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [note, setNote] = useState('');
  const [maxDevices, setMaxDevices] = useState(10);
  const [maxHwids, setMaxHwids] = useState(1);
  const [hwidLock, setHwidLock] = useState(true);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const [view, setView] = useState<'keys' | 'screens'>('keys');
  const [screens, setScreens] = useState<AdminScreen[]>([]);
  const [serverNow, setServerNow] = useState(0);
  const [onlyOnline, setOnlyOnline] = useState(true);

  // logged in but not an owner: nothing to manage here, back to the dashboard
  useEffect(() => {
    if (checked && owner && !isOwner) window.location.replace('/');
  }, [checked, owner, isOwner]);

  const api = useCallback(
    async (method: string, body?: unknown, qs = '') => {
      if (!owner) return null;
      const r = await fetch(`/api/admin/keys${qs}`, {
        method,
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${owner.token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const d = await r.json();
      if (!d.ok) setError(d.error || 'Error');
      return d;
    },
    [owner]
  );

  const load = useCallback(async () => {
    const d = await api('GET');
    if (d?.ok) setKeys(d.keys || []);
  }, [api]);

  useEffect(() => {
    if (isOwner) load();
  }, [isOwner, load]);

  const loadScreens = useCallback(async () => {
    if (!owner) return;
    const r = await fetch('/api/admin/screens', {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const d = await r.json();
    if (d.ok) {
      setScreens(d.screens || []);
      setServerNow(new Date(d.now).getTime());
    }
  }, [owner]);

  useEffect(() => {
    if (!isOwner || view !== 'screens') return;
    loadScreens();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') loadScreens();
    }, 60_000);
    return () => clearInterval(id);
  }, [isOwner, view, loadScreens]);

  const login = () => discordLogin('/admin');

  const create = async (tier: 'normal' | 'premium') => {
    setError('');
    const d = await api('POST', {
      tier,
      note,
      max_devices: tier === 'premium' ? -1 : Math.max(1, Number(maxDevices) || 10),
      max_hwids: Number(maxHwids) === -1 ? -1 : Math.max(1, Number(maxHwids) || 1),
      hwid_lock: hwidLock,
    });
    if (d?.ok) {
      setNote('');
      if (d.key?.key_code) copy(d.key.key_code);
      load();
    }
  };

  const patch = async (key: string, p: Record<string, unknown>) => {
    setError('');
    await api('PATCH', { key_code: key, ...p });
    load();
  };

  const remove = async (key: string) => {
    if (!window.confirm(`ลบคีย์ ${key}? ลบแล้วกู้คืนไม่ได้`)) return;
    await api('DELETE', undefined, `?key=${encodeURIComponent(key)}`);
    load();
  };

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(text);
    setTimeout(() => setCopied(''), 1500);
  };

  const openScreens = (key: string) => {
    try {
      localStorage.setItem('senzy_license_key', key);
    } catch {
      // ignore
    }
    window.location.href = '/';
  };

  const shown = keys.filter((k) => {
    const q = query.trim().toLowerCase();
    return !q || k.key_code.toLowerCase().includes(q) || (k.note || '').toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <a href="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="h-7 w-7 object-contain" />
            <span className="font-pixel text-lg">SENZY</span>
          </a>
          <span className="text-sm text-mute">จัดการคีย์</span>
          {owner && (
            <div className="ml-auto flex items-center gap-3 text-sm">
              <span className="text-mute">{owner.name}</span>
              <button onClick={logout} className="rounded-md px-2.5 py-1 text-mute hover:bg-raised hover:text-ink">
                ออกจากระบบ
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {!checked ? null : !owner ? (
          <div className="max-w-sm">
            <h1 className="text-xl font-semibold">เข้าสู่ระบบ</h1>
            <button
              onClick={login}
              className="mt-5 rounded-md bg-[#5865F2] px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110"
            >
              เข้าสู่ระบบด้วย Discord
            </button>
          </div>
        ) : !isOwner ? (
          null
        ) : (
          <>
            <div className="mb-6 inline-flex rounded-md border border-line p-0.5 text-sm">
              {(
                [
                  ['keys', 'คีย์'],
                  ['screens', 'ทุกจอ (ทุกคีย์)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setView(id)}
                  aria-pressed={view === id}
                  className={`rounded px-3 py-1.5 ${view === id ? 'bg-raised text-ink' : 'text-mute hover:text-ink'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {view === 'screens' ? (
              <AllScreens
                screens={screens}
                nowMs={serverNow || Date.now()}
                onlyOnline={onlyOnline}
                setOnlyOnline={setOnlyOnline}
                onReload={loadScreens}
                onDelete={async (q, label) => {
                  if (!owner || !window.confirm(label)) return;
                  await fetch(`/api/admin/screens?${q}`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${owner.token}` },
                  });
                  loadScreens();
                  load();
                }}
              />
            ) : (
            <>
            <section className="rounded-lg border border-line p-5">
              <h2 className="font-semibold">สร้างคีย์ใหม่</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_140px_140px]">
                <label className="text-sm text-mute">
                  หมายเหตุ
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="ชื่อลูกค้า"
                    className="mt-1.5 w-full rounded-md border border-line bg-panel px-3 py-2 text-ink placeholder:text-faint focus:border-gem focus:outline-none"
                  />
                </label>
                <label className="text-sm text-mute">
                  จอสูงสุด
                  <input
                    type="number"
                    min={1}
                    value={maxDevices}
                    onChange={(e) => setMaxDevices(Number(e.target.value))}
                    className="num mt-1.5 w-full rounded-md border border-line bg-panel px-3 py-2 text-ink focus:border-gem focus:outline-none"
                  />
                </label>
                <label className="text-sm text-mute">
                  เครื่อง (HWID)
                  <input
                    type="number"
                    min={-1}
                    value={maxHwids}
                    onChange={(e) => setMaxHwids(Number(e.target.value))}
                    title="-1 = ไม่จำกัด"
                    className="num mt-1.5 w-full rounded-md border border-line bg-panel px-3 py-2 text-ink focus:border-gem focus:outline-none"
                  />
                </label>
              </div>
              <label className="mt-4 inline-flex items-center gap-2 text-sm text-mute">
                <input type="checkbox" checked={hwidLock} onChange={(e) => setHwidLock(e.target.checked)} />
                ล็อกคีย์กับเครื่อง (HWID)
              </label>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  onClick={() => create('normal')}
                  className="rounded-md bg-gem px-4 py-2 text-sm font-semibold text-night hover:brightness-110"
                >
                  สร้างคีย์ปกติ ({maxDevices} จอ)
                </button>
                <button
                  onClick={() => create('premium')}
                  className="rounded-md border border-gold/60 px-4 py-2 text-sm font-semibold text-gold hover:bg-gold/10"
                >
                  สร้างคีย์ Premium (ไม่จำกัดจอ)
                </button>
              </div>
              {error && <p className="mt-3 text-sm text-ember">{error}</p>}
            </section>

            <section className="mt-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">
                  คีย์ทั้งหมด <span className="font-normal text-mute">({keys.length})</span>
                </h2>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหาคีย์หรือชื่อลูกค้า"
                  className="w-64 rounded-md border border-line bg-panel px-3 py-1.5 text-sm text-ink placeholder:text-faint focus:border-gem focus:outline-none"
                />
              </div>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[860px] text-sm">
                  <thead className="bg-panel text-left text-xs text-mute">
                    <tr>
                      <th className="py-2 pl-4 pr-2 font-medium">คีย์</th>
                      <th className="px-2 py-2 font-medium">ลูกค้า</th>
                      <th className="px-2 py-2 text-right font-medium" title="จอที่รันอยู่ตอนนี้ / จอสูงสุด">จอ (รันอยู่)</th>
                      <th className="px-2 py-2 text-right font-medium">เครื่อง</th>
                      <th className="py-2 pl-2 pr-4 text-right font-medium">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((k) => {
                      const hw = Array.isArray(k.hwids) ? k.hwids.length : k.hwid ? 1 : 0;
                      return (
                        <tr key={k.key_code} className={`border-t border-line ${k.active ? '' : 'opacity-50'}`}>
                          <td className="py-2.5 pl-4 pr-2">
                            <button
                              onClick={() => copy(k.key_code)}
                              className="num inline-flex items-center gap-1.5 text-ink hover:text-gem"
                              title="คัดลอก"
                            >
                              {k.key_code}
                              <Copy className="h-3.5 w-3.5 text-faint" />
                            </button>
                            <div className="text-xs">
                              {k.tier === 'admin' ? (
                                <span className="text-gold">Admin</span>
                              ) : k.tier === 'premium' ? (
                                <span className="text-gold">Premium</span>
                              ) : (
                                <span className="text-mute">ปกติ</span>
                              )}
                              {!k.active && <span className="ml-2 text-ember">ปิดใช้งาน</span>}
                              {copied === k.key_code && <span className="ml-2 text-leaf">คัดลอกแล้ว</span>}
                            </div>
                          </td>
                          <td className="max-w-[200px] truncate px-2 py-2.5 text-mute">{k.note || '-'}</td>
                          <td className="num px-2 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() =>
                                  k.max_devices > 1 && patch(k.key_code, { max_devices: k.max_devices - 1 })
                                }
                                disabled={k.max_devices <= 1}
                                className="h-6 w-6 rounded border border-line text-mute hover:text-ink disabled:opacity-30"
                                aria-label="ลดจอ 1"
                              >
                                −
                              </button>
                              <button
                                onClick={() => {
                                  const v = window.prompt(
                                    `จำนวนจอสูงสุดของ ${k.key_code} (ใส่ 0 = ไม่จำกัด)`,
                                    String(k.max_devices < 0 ? 0 : k.max_devices)
                                  );
                                  if (v === null) return;
                                  const n = Math.floor(Number(v));
                                  if (!Number.isFinite(n) || n < 0) return;
                                  patch(k.key_code, { max_devices: n === 0 ? -1 : n });
                                }}
                                className="min-w-[64px] rounded px-1.5 py-0.5 hover:bg-raised"
                                title="กดเพื่อตั้งจำนวนจอ"
                              >
                                {k.used_devices} / {k.max_devices < 0 ? '∞' : k.max_devices}
                              </button>
                              <button
                                onClick={() => k.max_devices > 0 && patch(k.key_code, { max_devices: k.max_devices + 1 })}
                                disabled={k.max_devices < 0}
                                className="h-6 w-6 rounded border border-line text-mute hover:text-ink disabled:opacity-30"
                                aria-label="เพิ่มจอ 1"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="num px-2 py-2.5 text-right">
                            {hw} / {k.max_hwids < 0 ? '∞' : k.max_hwids || 1}
                          </td>
                          <td className="py-2 pl-2 pr-4">
                            <div className="flex flex-wrap justify-end gap-1.5 text-xs">
                              <Act onClick={() => openScreens(k.key_code)}>ดูจอ</Act>
                              <Act
                                onClick={() => patch(k.key_code, { hwid_lock: !k.hwid_lock })}
                                title={k.hwid_lock ? 'ล็อก HWID อยู่' : 'ไม่ล็อก HWID'}
                              >
                                {k.hwid_lock ? (
                                  <Lock className="inline h-3 w-3 text-gold" />
                                ) : (
                                  <Unlock className="inline h-3 w-3" />
                                )}
                              </Act>
                              <Act onClick={() => patch(k.key_code, { max_hwids: (k.max_hwids || 1) + 1 })}>
                                +1 เครื่อง
                              </Act>
                              <Act onClick={() => patch(k.key_code, { reset_hwid: true })}>ล้างเครื่อง</Act>
                              <Act onClick={() => patch(k.key_code, { reset_devices: true })}>ล้างจอ</Act>
                              <Act onClick={() => patch(k.key_code, { active: !k.active })}>
                                {k.active ? 'ปิด' : 'เปิด'}
                              </Act>
                              <button
                                onClick={() => remove(k.key_code)}
                                className="rounded px-2 py-1 text-ember hover:bg-ember/10"
                                aria-label="ลบคีย์"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {shown.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-mute">
                          ไม่มีคีย์
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
            </>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Act({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button onClick={onClick} title={title} className="rounded border border-line px-2 py-1 text-mute hover:text-ink">
      {children}
    </button>
  );
}

function AllScreens({
  screens,
  nowMs,
  onlyOnline,
  setOnlyOnline,
  onReload,
  onDelete,
}: {
  screens: AdminScreen[];
  nowMs: number;
  onlyOnline: boolean;
  setOnlyOnline: (v: boolean) => void;
  onReload: () => void;
  onDelete: (query: string, confirmText: string) => void;
}) {
  const lang: Lang = 'th';
  const online = screens.filter((s) => isOnline(s, nowMs));
  const rows = onlyOnline ? online : screens;
  const gems = online.reduce((a, s) => a + (Number(s.gems) || 0), 0);
  const rate = online.reduce((a, s) => a + (Number(s.gems_per_hour) || 0), 0);
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
        <span className="text-mute">
          ออนไลน์ <b className="num text-ink">{online.length}</b> / {screens.length} จอ
        </span>
        <span className="text-mute">
          เพชรรวม <b className="num text-gem">{fmt(gems)}</b>
        </span>
        <span className="text-mute">
          ต่อชม. <b className="num text-leaf">+{fmt(rate)}</b>
        </span>
        <label className="ml-auto inline-flex items-center gap-2 text-mute">
          <input type="checkbox" checked={onlyOnline} onChange={(e) => setOnlyOnline(e.target.checked)} />
          เฉพาะจอที่ออนไลน์
        </label>
        <button onClick={onReload} className="rounded-md border border-line px-2.5 py-1 text-mute hover:text-ink">
          โหลดใหม่
        </button>
        {screens.length > online.length && (
          <button
            onClick={() =>
              onDelete('offline=1', `ลบจอที่ออฟไลน์ทั้งหมด ${screens.length - online.length} จอ? ลบแล้วกู้คืนไม่ได้`)
            }
            className="rounded-md border border-ember/50 px-2.5 py-1 text-ember hover:bg-ember/10"
          >
            ลบจอออฟไลน์ทั้งหมด
          </button>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-panel text-left text-xs text-mute">
            <tr>
              <th className="py-2 pl-4 pr-2 font-medium">ไอดี</th>
              <th className="px-2 py-2 font-medium">คีย์</th>
              <th className="px-2 py-2 font-medium">กำลังทำ</th>
              <th className="px-2 py-2 text-right font-medium">เพชร</th>
              <th className="px-2 py-2 text-right font-medium">ต่อชม.</th>
              <th className="px-2 py-2 text-right font-medium">ล่าสุด</th>
              <th className="py-2 pl-2 pr-4" />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const a = activity(s, lang);
              const on = isOnline(s, nowMs);
              return (
                <tr key={s.sync_key} className="border-t border-line">
                  <td className="py-2 pl-4 pr-2">
                    <div className="flex items-center gap-2">
                      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${on ? 'bg-leaf' : 'bg-faint'}`} />
                      <span className="truncate text-ink">{s.username}</span>
                      {s.has_secret && <span className="text-xs text-gold">★</span>}
                    </div>
                    <div className="pl-4 text-xs text-faint">Lv.{s.level}</div>
                  </td>
                  <td className="px-2 py-2">
                    <div className="num text-xs text-mute">{s.license_key || '-'}</div>
                    {s.key_note && <div className="truncate text-xs text-faint">{s.key_note}</div>}
                  </td>
                  <td className="max-w-[240px] px-2 py-2">
                    <div className="truncate text-ink">{a.what}</div>
                    {a.where && <div className="truncate text-xs text-mute">{a.where}</div>}
                  </td>
                  <td className="num px-2 py-2 text-right text-ink">{fmt(s.gems)}</td>
                  <td className="num px-2 py-2 text-right text-leaf">
                    {s.gems_per_hour > 0 ? `+${compact(s.gems_per_hour)}` : <span className="text-faint">0</span>}
                  </td>
                  <td className="px-2 py-2 text-right text-xs text-mute">{ago(s.updated_at, nowMs, lang)}</td>
                  <td className="py-2 pl-2 pr-4 text-right">
                    <button
                      onClick={() =>
                        onDelete(
                          `sync_key=${encodeURIComponent(s.sync_key)}`,
                          `ลบจอ ${s.username}? ถ้ายังรันอยู่จะกลับมาเองภายใน 5 นาที`
                        )
                      }
                      className="rounded px-2 py-1 text-xs text-ember hover:bg-ember/10"
                      aria-label={`ลบจอ ${s.username}`}
                    >
                      ลบ
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-mute">
                  ไม่มีจอ
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
